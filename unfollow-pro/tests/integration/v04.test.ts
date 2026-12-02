import { test, beforeEach, after, afterEach } from "node:test";
import assert from "node:assert/strict";
import { db, makeUser, resetDb } from "./helpers";
import { saveImport } from "../../src/lib/imports/service";
import { listsDataStatus, providerStatuses } from "../../src/lib/providers";
import { beat, workerStatus } from "../../src/lib/worker/heartbeat";
import {
  submitActions, completeManualAction, nextManualAction, cancelActions, retryActions, getBatch, listBatches,
} from "../../src/lib/actions/service";
import { getCandidates } from "../../src/lib/actions/candidates";
import { setReviewStatus } from "../../src/lib/review/service";
import { registerFollowExecutor, registerUnfollowExecutor, unregisterTypedExecutor, executorStatus } from "../../src/lib/engine/executors";
import { metaSessionManager } from "../../src/lib/engine/sessions";
import { claimNext, recoverStaleJobs, runJob } from "../../src/lib/queue/queue";
import { recoverStaleActions } from "../../src/lib/actions/service";
import { handlers } from "../../src/lib/jobs";
import { completeConnection } from "../../src/lib/connection/service";

process.env.INSTAGRAM_APP_ID = "123";
process.env.INSTAGRAM_APP_SECRET = "segredo-app";
process.env.APP_URL = "https://app.exemplo.test";
process.env.TOKEN_ENCRYPTION_KEY = Buffer.alloc(32, 3).toString("base64");

beforeEach(resetDb);
afterEach(() => unregisterTypedExecutor("teste"));
after(() => db.$disconnect());

const p = (...n: string[]) => n.map((username) => ({ username }));
const TOKEN = "IGAAtokenSecretoMuitoLongo1234567890abcdef";
const fakeMeta = (followers: number, follows: number) => async (input: string) => {
  const u = new URL(input);
  const body =
    u.pathname === "/oauth/access_token" ? { access_token: "curto", user_id: 1, permissions: ["instagram_business_basic"] }
    : u.pathname === "/access_token" ? { access_token: TOKEN, expires_in: 5184000 }
    : { user_id: "1", username: "marca", account_type: "BUSINESS", followers_count: followers, follows_count: follows };
  return new Response(JSON.stringify(body), { status: 200 });
};

test("provedores e completude: sem dados, completas, divergentes e desatualizadas", async () => {
  const u = await makeUser();
  let st = await listsDataStatus(u.id);
  assert.deepEqual([st.freshness, st.consideredComplete], ["none", false]);
  await saveImport(u.id, { followers: p("a", "b"), following: p("a", "c"), files: [] });
  st = await listsDataStatus(u.id);
  assert.deepEqual([st.source?.key, st.freshness, st.consideredComplete], ["file-export", "current", true]);

  const providers = await providerStatuses(u.id);
  assert.equal(providers.find((x) => x.key === "file-export")?.coverage.followers, "complete");
  const api = providers.find((x) => x.key === "meta-instagram-api")!;
  assert.deepEqual([api.coverage.followers, api.availability.available], ["counts_only", false]);

  // Conexão oficial sincronizada DEPOIS da importação com totais diferentes → listas não são completas
  await completeConnection(u.id, "code", fakeMeta(3, 2));
  st = await listsDataStatus(u.id);
  assert.equal(st.consideredComplete, false);
  assert.deepEqual(st.divergence, { followersList: 2, followersOfficial: 3, followingList: 2, followingOfficial: 2 });
  // Totais iguais → coerente
  await db.instagramConnection.update({ where: { userId: u.id }, data: { followersCount: 2 } });
  assert.equal((await listsDataStatus(u.id)).consideredComplete, true);
  // Idade
  await db.importBatch.updateMany({ data: { createdAt: new Date(Date.now() - 9 * 86_400_000) } });
  st = await listsDataStatus(u.id);
  assert.equal(st.freshness, "stale");
});

test("sessão: estados reais e segredos nunca persistidos em logs", async () => {
  const u = await makeUser();
  assert.equal((await metaSessionManager.status(u.id)).state, "absent");
  await completeConnection(u.id, "code", fakeMeta(10, 5));
  const s = await metaSessionManager.status(u.id);
  assert.deepEqual([s.state, s.account, s.accountType], ["active", "marca", "BUSINESS"]);
  assert.ok(s.tokenDaysLeft! >= 59);
  await metaSessionManager.markExpired(u.id, `falhou com access_token=${TOKEN}`);
  const e = await metaSessionManager.status(u.id);
  assert.equal(e.state, "expired");
  assert.ok(!e.lastError!.includes(TOKEN));

  const dump = JSON.stringify([
    await db.activityLog.findMany(),
    await db.job.findMany(),
    await db.instagramConnection.findMany({ select: { lastError: true, username: true } }),
  ]);
  assert.ok(!dump.includes(TOKEN) && !dump.includes("segredo-app"), "nenhum token ou segredo em logs");
  const enc = (await db.instagramConnection.findUniqueOrThrow({ where: { userId: u.id } })).accessTokenEnc;
  assert.ok(!enc.includes(TOKEN), "token cifrado no banco");
});

test("worker: sinal de vida online/offline", async () => {
  assert.equal((await workerStatus()).online.length, 0);
  await beat("w-teste");
  await beat("w-teste", "maintenance.purge_logs");
  let w = await workerStatus();
  assert.equal(w.online.length, 1);
  assert.equal(w.online[0].processed, 1);
  await db.workerHeartbeat.update({ where: { workerId: "w-teste" }, data: { lastSeenAt: new Date(Date.now() - 5 * 60_000) } });
  w = await workerStatus();
  assert.equal(w.online.length, 0);
  assert.ok(w.lastSeenAt);
});

test("lotes: conclusão persistida, reaberta ao recolocar e histórico detalhado", async () => {
  const u = await makeUser();
  await saveImport(u.id, { followers: p("a"), following: p("a", "b", "c"), files: [] });
  const r = await submitActions(u.id, { type: "UNFOLLOW", usernames: ["b", "c"] });
  const b = (await nextManualAction(u.id, "UNFOLLOW"))!;
  await completeManualAction(u.id, b.id, { outcome: "done" });
  const c = (await nextManualAction(u.id, "UNFOLLOW"))!;
  await cancelActions(u.id, [c.id]);
  assert.equal((await db.actionBatch.findUniqueOrThrow({ where: { id: r.batchId! } })).completedAt, null, "aguardando confirmação mantém o lote aberto");
  await saveImport(u.id, { followers: p("a"), following: p("a", "c"), files: [] });
  const done = await db.actionBatch.findUniqueOrThrow({ where: { id: r.batchId! } });
  assert.ok(done.completedAt, "concluído após confirmação");
  const [prog] = await listBatches(u.id);
  assert.deepEqual({ total: prog.total, processed: prog.processed, confirmed: prog.confirmed, cancelled: prog.cancelled, pending: prog.pending }, { total: 2, processed: 1, confirmed: 1, cancelled: 1, pending: 0 });
  await retryActions(u.id, [c.id]);
  assert.equal((await db.actionBatch.findUniqueOrThrow({ where: { id: r.batchId! } })).completedAt, null, "reaberto ao recolocar");
  const detail = await getBatch(u.id, r.batchId!);
  assert.equal(detail.actions.length, 2);
  assert.deepEqual(detail.actions.find((x) => x.username === "c")!.events.map((e) => e.kind), ["created", "cancelled", "retried"]);
  const other = await makeUser();
  await assert.rejects(getBatch(other.id, r.batchId!), /Lote não encontrado/);
});

test("candidatos das centrais: processados, na fila e 'manter'", async () => {
  const u = await makeUser();
  await saveImport(u.id, { followers: p("a", "fa1", "fa2"), following: p("a", "n1", "n2", "n3"), files: [] });
  const review = await db.reviewItem.findFirstOrThrow({ where: { userId: u.id, username: "n3" } });
  await setReviewStatus(u.id, { ids: [review.id], status: "KEEP" });
  await submitActions(u.id, { type: "UNFOLLOW", usernames: ["n1"] });
  const n2 = await submitActions(u.id, { type: "UNFOLLOW", usernames: ["n2"] });
  const a2 = await db.relationshipAction.findFirstOrThrow({ where: { batchId: n2.batchId! } });
  await completeManualAction(u.id, a2.id, { outcome: "failed", reason: "x" });

  const un = (await getCandidates(u.id, "UNFOLLOW"))!;
  const by = Object.fromEntries(un.items.map((i) => [i.username, i]));
  assert.deepEqual(Object.keys(by), ["n1", "n2", "n3"]);
  assert.deepEqual([by.n1.inQueue, by.n1.locked, by.n2.inQueue, by.n2.locked, by.n2.lastAction?.status, by.n3.keep, by.n3.lastAction], [true, true, false, false, "FAILED", true, null]);
  // Executada e aguardando confirmação: processada, mas bloqueada contra nova ação
  const a1 = await db.relationshipAction.findFirstOrThrow({ where: { userId: u.id, username: "n1" } });
  await completeManualAction(u.id, a1.id, { outcome: "done" });
  const n1 = (await getCandidates(u.id, "UNFOLLOW"))!.items.find((i) => i.username === "n1")!;
  assert.deepEqual([n1.inQueue, n1.locked, n1.lastAction?.status], [false, true, "AWAITING_CONFIRMATION"]);
  const fo = (await getCandidates(u.id, "FOLLOW"))!;
  assert.deepEqual(fo.items.map((i) => i.username), ["fa1", "fa2"]);
});

test("executores por tipo conectados sem alterar o motor + recuperação após reinício", async () => {
  const followed: string[] = [];
  registerFollowExecutor({ key: "teste", follow: async (a) => { followed.push(a.username); } });
  assert.deepEqual([executorStatus().follow?.key, executorStatus().unfollow], ["teste:follow", null]);
  const u = await makeUser();
  const r = await submitActions(u.id, { type: "FOLLOW", usernames: ["x1", "x2"] });
  assert.equal(r.mode, "AUTOMATIC");
  assert.equal((await submitActions(u.id, { type: "UNFOLLOW", usernames: ["y1"] })).mode, "MANUAL", "unfollow sem executor continua assistido");

  // Simula reinício: worker pegou o job, marcou a ação como RUNNING e caiu.
  const job = (await claimNext("w-caiu"))!;
  const actionId = (job.payload as { actionId: string }).actionId;
  await db.relationshipAction.update({ where: { id: actionId }, data: { status: "RUNNING" } });
  await db.$executeRawUnsafe(`UPDATE "Job" SET "lockedAt" = now() - interval '1 hour' WHERE id = '${job.id}'`);
  await db.$executeRawUnsafe(`UPDATE "RelationshipAction" SET "updatedAt" = now() - interval '1 hour' WHERE id = '${actionId}'`);
  assert.equal(await recoverStaleJobs(), 1);
  assert.equal(await recoverStaleActions(), 1);

  let j;
  while ((j = await claimNext("w-novo"))) assert.equal(await runJob(j, handlers), "done");
  assert.deepEqual(followed.sort(), ["x1", "x2"], "cada perfil executado uma única vez");
  const [batch] = await listBatches(u.id, "FOLLOW");
  assert.deepEqual([batch.executed, batch.pending], [2, 0]);

  registerUnfollowExecutor({ key: "teste", unfollow: async () => {} });
  assert.equal(executorStatus().unfollow?.key, "teste:unfollow");
});

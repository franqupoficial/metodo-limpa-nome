import { test, beforeEach, after, afterEach } from "node:test";
import assert from "node:assert/strict";
import { db, makeUser, resetDb } from "./helpers";
import {
  cancelActions, completeManualAction, nextManualAction, retryActions, setQueuePaused, skipAction, submitActions,
  actionStats, recoverStaleActions, ActionError,
} from "../../src/lib/actions/service";
import { saveImport } from "../../src/lib/imports/service";
import { listCurrentReview } from "../../src/lib/review/service";
import { createSegment, addProfilesFromText, getSegmentDetail } from "../../src/lib/segments/service";
import { registerExecutor, unregisterExecutor, type RelationshipActionInput } from "../../src/lib/integrations/actions";
import { claimNext, runJob } from "../../src/lib/queue/queue";
import { handlers } from "../../src/lib/jobs";
import { RestrictionError } from "../../src/lib/queue/errors";
import { SessionExpiredError } from "../../src/lib/instagram-api/errors";

beforeEach(resetDb);
afterEach(() => unregisterExecutor("teste"));
after(() => db.$disconnect());

const p = (...n: string[]) => n.map((username) => ({ username }));

test("fila manual: criação, deduplicação, conflito e descarte do que já está refletido", async () => {
  const u = await makeUser();
  await saveImport(u.id, { followers: p("a"), following: p("a", "b", "c"), files: [] });
  const r1 = await submitActions(u.id, { type: "UNFOLLOW", usernames: ["b", "@C", "c", "zz_nao_sigo", "inválido!!"], source: "REVIEW" });
  assert.equal(r1.mode, "MANUAL");
  assert.equal(r1.created, 2);
  assert.deepEqual(r1.alreadyDone, ["zz_nao_sigo"]);
  assert.deepEqual(r1.invalid, ["inválido!!"]);
  const r2 = await submitActions(u.id, { type: "UNFOLLOW", usernames: ["b"] });
  assert.deepEqual(r2.duplicates, ["b"]);
  const r3 = await submitActions(u.id, { type: "FOLLOW", usernames: ["novo"] });
  assert.equal(r3.created, 1);
  const r4 = await submitActions(u.id, { type: "UNFOLLOW", usernames: ["a"] });
  assert.equal(r4.created, 1);
  const r5 = await submitActions(u.id, { type: "FOLLOW", usernames: ["a"] });
  assert.deepEqual(r5.alreadyDone, ["a"], "já segue: follow descartado");
  // Concorrência: duas submissões simultâneas não duplicam
  const [x, y] = await Promise.all([
    submitActions(u.id, { type: "FOLLOW", usernames: ["corrida"] }),
    submitActions(u.id, { type: "FOLLOW", usernames: ["corrida"] }),
  ]);
  assert.equal(x.created + y.created, 1);
  assert.equal(await db.relationshipAction.count({ where: { username: "corrida" } }), 1);
});

test("execução assistida: ordem, adiar, concluir, falhar, pausar, cancelar e recolocar", async () => {
  const u = await makeUser();
  await submitActions(u.id, { type: "FOLLOW", usernames: ["p1", "p2", "p3"] });
  let next = await nextManualAction(u.id);
  assert.equal(next?.username, "p1");
  await skipAction(u.id, next!.id);
  next = await nextManualAction(u.id);
  assert.equal(next?.username, "p2");
  await completeManualAction(u.id, next!.id, { outcome: "done" });
  await assert.rejects(completeManualAction(u.id, next!.id, { outcome: "done" }), ActionError, "não registra duas vezes");
  const p3 = (await nextManualAction(u.id))!;
  assert.equal(p3.username, "p3");
  await completeManualAction(u.id, p3.id, { outcome: "failed", reason: "Perfil privado" });

  await setQueuePaused(u.id, true);
  assert.equal(await nextManualAction(u.id), null, "pausada não entrega ações");
  await setQueuePaused(u.id, false);
  const p1 = (await nextManualAction(u.id))!;
  assert.equal(p1.username, "p1");
  assert.equal(await cancelActions(u.id, [p1.id]), 1);
  assert.equal(await nextManualAction(u.id), null);

  const s = await actionStats(u.id);
  assert.deepEqual([s.awaiting, s.failed, s.byStatus.CANCELLED, s.executedToday], [1, 1, 1, 1]);
  const r = await retryActions(u.id, [p1.id, p3.id]);
  assert.equal(r.requeued, 2);
  assert.equal((await actionStats(u.id)).pending, 2);
  const events = await db.actionEvent.findMany({ where: { actionId: p3.id }, orderBy: { createdAt: "asc" } });
  assert.deepEqual(events.map((e) => e.kind), ["created", "failed", "retried"]);
  const other = await makeUser();
  await assert.rejects(completeManualAction(other.id, p1.id, { outcome: "done" }), ActionError, "isolamento entre contas");
});

test("confirmação pela importação e efeitos na revisão e nos segmentos", async () => {
  const u = await makeUser();
  await saveImport(u.id, { followers: p("a"), following: p("a", "b", "c", "d"), files: [] });
  const seg = await createSegment(u.id, { name: "Moda" });
  await addProfilesFromText(u.id, seg.id, "loja_x loja_y", "MANUAL");
  await submitActions(u.id, { type: "UNFOLLOW", usernames: ["b", "c", "d"], source: "REVIEW" });
  await submitActions(u.id, { type: "FOLLOW", usernames: ["loja_x", "loja_y"], source: "SEGMENT", segmentId: seg.id });
  const actions = await db.relationshipAction.findMany({ where: { userId: u.id } });
  const id = (n: string) => actions.find((a) => a.username === n)!.id;
  for (const n of ["b", "c", "loja_x", "loja_y"]) await completeManualAction(u.id, id(n), { outcome: "done" });

  const review = Object.fromEntries((await listCurrentReview(u.id)).map((i) => [i.username, i.status]));
  assert.deepEqual(review, { b: "UNFOLLOWED", c: "UNFOLLOWED", d: "PENDING" });
  const segNow = Object.fromEntries((await getSegmentDetail(u.id, seg.id)).profiles.map((x) => [x.username, x.status]));
  assert.deepEqual(segNow, { loja_x: "FOLLOWED", loja_y: "FOLLOWED" });

  // Nova exportação: b deixou de ser seguido, c não; loja_x passou a ser seguida, loja_y não; d saiu por fora.
  const s = await saveImport(u.id, { followers: p("a"), following: p("a", "c", "loja_x"), files: [] });
  assert.deepEqual([s.actionsConfirmed, s.actionsNotConfirmed], [3, 2]);
  const st = Object.fromEntries((await db.relationshipAction.findMany({ where: { userId: u.id } })).map((a) => [a.username, a.status]));
  assert.deepEqual(st, { b: "CONFIRMED", c: "NOT_CONFIRMED", d: "CONFIRMED", loja_x: "CONFIRMED", loja_y: "NOT_CONFIRMED" });
  // Não confirmada libera o perfil para nova ação
  assert.equal((await submitActions(u.id, { type: "UNFOLLOW", usernames: ["c"] })).created, 1);
});

test("motor automático com executor autorizado: sucesso, restrição, sessão expirada, falha e duplicidade", async () => {
  const calls: string[] = [];
  let behavior: (a: RelationshipActionInput) => Promise<void> = async () => {};
  registerExecutor({ key: "teste", supports: ["FOLLOW", "UNFOLLOW"], execute: async (a) => { calls.push(a.username); await behavior(a); } });
  const u = await makeUser();
  await db.instagramConnection.create({ data: { userId: u.id, igUserId: "1", username: "conta", accessTokenEnc: "x" } });

  const r = await submitActions(u.id, { type: "FOLLOW", usernames: ["ok_1"] });
  assert.equal(r.mode, "AUTOMATIC");
  assert.equal(await nextManualAction(u.id), null, "automáticas não vão para a fila manual");
  assert.equal(await runJob((await claimNext("w"))!, handlers), "done");
  assert.equal((await db.relationshipAction.findFirstOrThrow({ where: { username: "ok_1" } })).status, "AWAITING_CONFIRMATION");
  // Job reprocessado (ex.: entregue de novo) não executa outra vez
  const done = await db.relationshipAction.findFirstOrThrow({ where: { username: "ok_1" } });
  await handlers["relationship.action"]({ actionId: done.id }, (await db.job.findUniqueOrThrow({ where: { id: done.jobId! } })));
  assert.deepEqual(calls, ["ok_1"]);

  // Restrição: ação volta a pendente, integração pausada
  behavior = async () => { throw new RestrictionError("limite"); };
  await submitActions(u.id, { type: "FOLLOW", usernames: ["lim"] });
  assert.equal(await runJob((await claimNext("w"))!, handlers), "paused");
  assert.equal((await db.relationshipAction.findFirstOrThrow({ where: { username: "lim" } })).status, "PENDING");
  assert.equal((await db.integrationState.findUniqueOrThrow({ where: { provider: "teste" } })).paused, true);
  await db.integrationState.update({ where: { provider: "teste" }, data: { paused: false } });

  // Sessão expirada: fila do usuário pausada, conexão expirada, job em PAUSED
  behavior = async () => { throw new SessionExpiredError("token expirado"); };
  assert.equal(await runJob((await claimNext("w"))!, handlers), "paused");
  assert.equal((await db.user.findUniqueOrThrow({ where: { id: u.id } })).actionsPaused, true);
  assert.equal((await db.instagramConnection.findUniqueOrThrow({ where: { userId: u.id } })).status, "EXPIRED");
  assert.equal(await claimNext("w"), null, "nada roda com a fila pausada");
  behavior = async () => {};
  await setQueuePaused(u.id, false);
  assert.equal(await runJob((await claimNext("w"))!, handlers), "done");

  // Erro comum: tentativas controladas até falhar
  behavior = async () => { throw new Error("instável"); };
  await submitActions(u.id, { type: "UNFOLLOW", usernames: ["instavel"] });
  for (let i = 0; i < 3; i++) {
    await db.job.updateMany({ where: { status: "QUEUED" }, data: { runAt: new Date() } });
    await runJob((await claimNext("w"))!, handlers);
  }
  const failed = await db.relationshipAction.findFirstOrThrow({ where: { username: "instavel" }, include: { events: true } });
  assert.equal(failed.status, "FAILED");
  assert.equal(failed.attempts, 3);
  assert.equal(failed.events.filter((e) => e.kind === "running").length, 3);

  // Cancelamento antes da execução cancela o job
  behavior = async () => {};
  await submitActions(u.id, { type: "FOLLOW", usernames: ["cancelar"] });
  const c = await db.relationshipAction.findFirstOrThrow({ where: { username: "cancelar" } });
  await cancelActions(u.id, [c.id]);
  assert.equal((await db.job.findUniqueOrThrow({ where: { id: c.jobId! } })).status, "CANCELLED");
  assert.equal(await claimNext("w"), null);

  // Recuperação de ação interrompida
  await db.relationshipAction.update({ where: { id: c.id }, data: { status: "RUNNING" } });
  await db.$executeRawUnsafe(`UPDATE "RelationshipAction" SET "updatedAt" = now() - interval '1 hour' WHERE id = '${c.id}'`);
  assert.equal(await recoverStaleActions(), 1);
});

test("sem executor, um job de ação falha de forma definitiva (nada é simulado)", async () => {
  const u = await makeUser();
  registerExecutor({ key: "teste", supports: ["FOLLOW"], execute: async () => {} });
  await submitActions(u.id, { type: "FOLLOW", usernames: ["alvo"] });
  unregisterExecutor("teste");
  assert.equal(await runJob((await claimNext("w"))!, handlers), "failed");
  const a = await db.relationshipAction.findFirstOrThrow({ where: { username: "alvo" } });
  assert.equal(a.status, "FAILED");
  assert.match(a.lastError!, /Nenhuma integração oficial/);
});

test("lotes: progresso real por status, cancelamento do lote e próxima ação por tipo", async () => {
  const { listBatches, cancelBatch } = await import("../../src/lib/actions/service");
  const u = await makeUser();
  await saveImport(u.id, { followers: p("a"), following: p("a", "b", "c", "d"), files: [] });
  const un = await submitActions(u.id, { type: "UNFOLLOW", usernames: ["b", "c", "d"], source: "RELATIONSHIPS" });
  const fo = await submitActions(u.id, { type: "FOLLOW", usernames: ["novo_1", "novo_2"] });
  assert.ok(un.batchId && fo.batchId && un.batchId !== fo.batchId);
  assert.equal((await submitActions(u.id, { type: "UNFOLLOW", usernames: ["b"] })).batchId, null, "envio sem ações novas não cria lote");
  assert.equal(await db.actionBatch.count(), 2);

  assert.equal((await nextManualAction(u.id, "FOLLOW"))?.username, "novo_1");
  const nb = (await nextManualAction(u.id, "UNFOLLOW"))!;
  assert.equal(nb.username, "b");
  await completeManualAction(u.id, nb.id, { outcome: "done" });
  const nc = (await nextManualAction(u.id, "UNFOLLOW"))!;
  await completeManualAction(u.id, nc.id, { outcome: "failed", reason: "x" });

  let [batch] = await listBatches(u.id, "UNFOLLOW");
  assert.deepEqual(
    { total: batch.total, pending: batch.pending, executed: batch.executed, failed: batch.failed },
    { total: 3, pending: 1, executed: 1, failed: 1 },
  );
  assert.equal(await cancelBatch(u.id, batch.id), 1);
  await saveImport(u.id, { followers: p("a"), following: p("a", "c", "d"), files: [] });
  [batch] = await listBatches(u.id, "UNFOLLOW");
  assert.deepEqual({ confirmed: batch.confirmed, cancelled: batch.cancelled, pending: batch.pending }, { confirmed: 1, cancelled: 1, pending: 0 });
  const other = await makeUser();
  assert.equal(await cancelBatch(other.id, batch.id), 0, "isolamento entre contas");
});

import { test, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { db, makeUser, resetDb } from "./helpers";
import { claimNext, enqueue, ensureRecurring, recoverStaleJobs, resumeIntegration, runJob, type JobHandler } from "../../src/lib/queue/queue";
import { FatalJobError, RestrictionError } from "../../src/lib/queue/errors";
import { handlers, RECURRING } from "../../src/lib/jobs";
import { INTEGRATIONS, providerFor } from "../../src/lib/integrations/registry";
import { executorFor } from "../../src/lib/integrations/actions";

beforeEach(resetDb);
after(() => db.$disconnect());

test("sucesso, nova tentativa com espera e falha definitiva após o limite", async () => {
  let calls = 0;
  const h: Record<string, JobHandler> = {
    ok: async () => {},
    flaky: async () => {
      calls++;
      throw new Error("instável");
    },
  };
  await enqueue("ok");
  const j1 = (await claimNext("w"))!;
  assert.equal(await runJob(j1, h), "done");

  const flaky = await enqueue("flaky", {}, { maxAttempts: 2 });
  assert.equal(await runJob((await claimNext("w"))!, h), "retry");
  const after1 = await db.job.findUniqueOrThrow({ where: { id: flaky.id } });
  assert.ok(after1.runAt > new Date(), "nova tentativa é agendada para depois");
  assert.equal(await claimNext("w"), null, "não roda antes do horário");
  await db.job.update({ where: { id: flaky.id }, data: { runAt: new Date() } });
  assert.equal(await runJob((await claimNext("w"))!, h), "failed");
  assert.equal(calls, 2);
  assert.ok(await db.activityLog.findFirst({ where: { type: "job.failed" } }));
});

test("restrição pausa a integração inteira até reativação manual", async () => {
  const h: Record<string, JobHandler> = {
    act: async () => {
      throw new RestrictionError("limite de uso atingido");
    },
  };
  await enqueue("act", {}, { provider: "prov" });
  await enqueue("act", {}, { provider: "prov" });
  await enqueue("other", {}, { provider: "internal" });
  const first = (await claimNext("w"))!;
  assert.equal(first.provider, "prov");
  assert.equal(await runJob(first, h), "paused");

  // Com "prov" pausada, só o job de outra integração é entregue.
  const next = (await claimNext("w"))!;
  assert.equal(next.provider, "internal");
  assert.equal(await claimNext("w"), null);
  const state = await db.integrationState.findUniqueOrThrow({ where: { provider: "prov" } });
  assert.equal(state.paused, true);
  const kept = await db.job.findUniqueOrThrow({ where: { id: first.id } });
  assert.deepEqual([kept.status, kept.attempts], ["QUEUED", 0], "a restrição não consome tentativas");

  await resumeIntegration("prov");
  assert.ok(await claimNext("w"));
});

test("jobs concorrentes não são entregues duas vezes; jobs presos voltam para a fila", async () => {
  for (let i = 0; i < 5; i++) await enqueue("x");
  const claimed = await Promise.all(Array.from({ length: 8 }, (_, i) => claimNext(`w${i}`)));
  const ids = claimed.filter(Boolean).map((j) => j!.id);
  assert.equal(ids.length, 5);
  assert.equal(new Set(ids).size, 5);
  await db.job.updateMany({ data: { lockedAt: new Date(Date.now() - 60 * 60_000) } });
  assert.equal(await recoverStaleJobs(), 5);
});

test("tarefas recorrentes reais e ação de follow/unfollow sem integração oficial", async () => {
  await ensureRecurring(RECURRING);
  await ensureRecurring(RECURRING);
  assert.equal(await db.job.count(), 2, "não duplica agendamentos");

  const u = await makeUser();
  await db.session.create({ data: { userId: u.id, tokenHash: "velha", expiresAt: new Date(Date.now() - 1) } });
  await db.job.updateMany({ data: { runAt: new Date() } });
  let j;
  while ((j = await claimNext("w"))) assert.equal(await runJob(j, handlers), "done");
  assert.equal(await db.session.count(), 0);

  // Sem executor oficial, a ação falha de forma definitiva (sem simulação e sem novas tentativas).
  assert.equal(executorFor("unfollow"), null);
  await enqueue("relationship.action", { type: "unfollow", userId: u.id, username: "alguem" });
  assert.equal(await runJob((await claimNext("w"))!, handlers), "failed");
  assert.match((await db.job.findFirstOrThrow({ where: { type: "relationship.action" } })).lastError!, /Nenhuma integração oficial/);
  assert.ok(new FatalJobError("x") instanceof Error);
});

test("registro: nenhuma ação automatizada anunciada como ativa", () => {
  assert.equal(providerFor("unfollow")?.key, "manual");
  assert.equal(providerFor("follow")?.key, "manual");
  assert.equal(providerFor("follow_lists")?.key, "file-export");
  assert.equal(providerFor("profile_discovery"), null);
  assert.ok(INTEGRATIONS.filter((i) => i.key.startsWith("meta-")).every((i) => i.status !== "active"));
});

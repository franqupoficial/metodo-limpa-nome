import type { Job, Prisma } from "@prisma/client";
import { db } from "../db";
import { logActivity } from "../activity";
import { FatalJobError } from "./errors";
import { errorMessage } from "../security/redact";
import { defaultLimitManager } from "../engine/limits";

export const STALE_LOCK_MINUTES = 15;

export interface EnqueueOptions {
  provider?: string;
  runAt?: Date;
  maxAttempts?: number;
  userId?: string | null;
}

export async function enqueue(type: string, payload: Prisma.InputJsonValue = {}, opts: EnqueueOptions = {}) {
  return db.job.create({
    data: {
      type,
      payload,
      provider: opts.provider ?? "internal",
      runAt: opts.runAt ?? new Date(),
      maxAttempts: opts.maxAttempts ?? 3,
      userId: opts.userId ?? null,
    },
  });
}

/** Reserva o próximo job disponível de forma atômica (vários workers podem rodar em paralelo). */
export async function claimNext(workerId: string): Promise<Job | null> {
  const rows = await db.$queryRaw<Job[]>`
    UPDATE "Job" SET status = 'RUNNING', "lockedAt" = now(), "lockedBy" = ${workerId}, attempts = attempts + 1
    WHERE id = (
      SELECT j.id FROM "Job" j
      WHERE j.status = 'QUEUED' AND j."runAt" <= now()
        AND NOT EXISTS (SELECT 1 FROM "IntegrationState" s WHERE s.provider = j.provider AND s.paused)
      ORDER BY j."runAt" ASC
      FOR UPDATE SKIP LOCKED
      LIMIT 1
    )
    RETURNING *`;
  return rows[0] ?? null;
}

/** Devolve à fila jobs presos em RUNNING (ex.: worker reiniciado no meio da execução). */
export async function recoverStaleJobs() {
  const r = await db.job.updateMany({
    where: { status: "RUNNING", lockedAt: { lt: new Date(Date.now() - STALE_LOCK_MINUTES * 60_000) } },
    data: { status: "QUEUED", lockedAt: null, lockedBy: null },
  });
  return r.count;
}

export async function pauseIntegration(provider: string, reason: string) {
  await db.integrationState.upsert({
    where: { provider },
    create: { provider, paused: true, pausedReason: reason, pausedAt: new Date() },
    update: { paused: true, pausedReason: reason, pausedAt: new Date() },
  });
  await logActivity({ type: "integration.paused", level: "ERROR", message: `Integração "${provider}" pausada: ${reason}`, meta: { provider } });
}

/** Reativação é sempre manual: a pausa existe justamente para não insistir diante de restrições. */
export async function resumeIntegration(provider: string) {
  await db.integrationState.upsert({
    where: { provider },
    create: { provider, paused: false },
    update: { paused: false, pausedReason: null, pausedAt: null },
  });
  await logActivity({ type: "integration.resumed", message: `Integração "${provider}" reativada.`, meta: { provider } });
}

export type JobHandler = (payload: Prisma.JsonValue, job: Job) => Promise<void>;

export async function runJob(job: Job, handlers: Record<string, JobHandler>) {
  const handler = handlers[job.type];
  try {
    if (!handler) throw new FatalJobError(`Tipo de job desconhecido: ${job.type}`);
    await handler(job.payload, job);
    await db.job.update({ where: { id: job.id }, data: { status: "DONE", finishedAt: new Date(), lockedAt: null, lastError: null } });
    return "done" as const;
  } catch (e) {
    const message = errorMessage(e);
    const category = defaultLimitManager.classify(e);
    if (category === "paused") {
      await db.job.update({
        where: { id: job.id },
        data: { status: "PAUSED", attempts: { decrement: 1 }, lockedAt: null, lockedBy: null, lastError: message },
      });
      return "paused" as const;
    }
    if (category === "restricted") {
      // Não consome tentativa: o job aguarda a integração ser reativada manualmente.
      await db.job.update({
        where: { id: job.id },
        data: { status: "QUEUED", attempts: { decrement: 1 }, lockedAt: null, lockedBy: null, lastError: message },
      });
      await pauseIntegration(job.provider, message);
      return "paused" as const;
    }
    const final = category === "fatal" || job.attempts >= job.maxAttempts;
    if (final) {
      await db.job.update({ where: { id: job.id }, data: { status: "FAILED", finishedAt: new Date(), lockedAt: null, lastError: message } });
      await logActivity({
        userId: job.userId,
        type: "job.failed",
        level: "ERROR",
        message: `Tarefa "${job.type}" falhou: ${message}`,
        meta: { jobId: job.id, attempts: job.attempts },
      });
      return "failed" as const;
    }
    const delay = defaultLimitManager.backoffSeconds(job.attempts);
    await db.job.update({
      where: { id: job.id },
      data: { status: "QUEUED", runAt: new Date(Date.now() + delay * 1000), lockedAt: null, lockedBy: null, lastError: message },
    });
    return "retry" as const;
  }
}

/** Garante que exista uma execução agendada de cada tarefa recorrente. */
export async function ensureRecurring(schedules: Array<{ type: string; everyMinutes: number }>) {
  for (const s of schedules) {
    const pending = await db.job.findFirst({ where: { type: s.type, status: { in: ["QUEUED", "RUNNING"] } }, select: { id: true } });
    if (pending) continue;
    const last = await db.job.findFirst({ where: { type: s.type, status: "DONE" }, orderBy: { finishedAt: "desc" }, select: { finishedAt: true } });
    const next = last?.finishedAt ? new Date(last.finishedAt.getTime() + s.everyMinutes * 60_000) : new Date();
    await enqueue(s.type, {}, { runAt: next, maxAttempts: 3 });
  }
}

export async function queueOverview() {
  const [groups, failed, lastDone, paused] = await Promise.all([
    db.job.groupBy({ by: ["status"], _count: true }),
    db.job.findMany({ where: { status: "FAILED" }, orderBy: { finishedAt: "desc" }, take: 10 }),
    db.job.findFirst({ where: { status: "DONE" }, orderBy: { finishedAt: "desc" }, select: { finishedAt: true, type: true } }),
    db.integrationState.findMany({ where: { paused: true } }),
  ]);
  return {
    counts: Object.fromEntries(groups.map((g) => [g.status, g._count])) as Record<string, number>,
    failed,
    lastDone,
    paused,
  };
}

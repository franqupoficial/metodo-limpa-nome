import { db } from "../db";
import { purgeExpiredSessions } from "../auth/service";
import { runRelationshipActionJob } from "../actions/executor-job";
import { META_PROVIDER, refreshConnectionToken, SYNC_EVERY_HOURS } from "../connection/service";
import { metaApiProvider } from "../providers";
import { FatalJobError } from "../queue/errors";
import { enqueue, type JobHandler } from "../queue/queue";

export const LOG_RETENTION_DAYS = 180;

const userIdOf = (payload: unknown) => {
  const id = (payload as { userId?: string } | null)?.userId;
  if (!id) throw new FatalJobError("Payload sem userId.");
  return id;
};

export const handlers: Record<string, JobHandler> = {
  "maintenance.purge_sessions": async () => {
    await purgeExpiredSessions();
  },
  "maintenance.purge_logs": async () => {
    await db.activityLog.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - LOG_RETENTION_DAYS * 86_400_000) } } });
  },
  "relationship.action": runRelationshipActionJob,
  "instagram.sync": async (payload) => {
    await metaApiProvider.sync!(userIdOf(payload));
  },
  "instagram.refresh_token": async (payload) => {
    await refreshConnectionToken(userIdOf(payload));
  },
  /** Agenda sincronização e renovação de token para as conexões ativas, sem duplicar jobs. */
  "instagram.schedule": async () => {
    const due = new Date(Date.now() - SYNC_EVERY_HOURS * 3_600_000);
    const conns = await db.instagramConnection.findMany({ where: { status: "CONNECTED" }, select: { userId: true, lastSyncAt: true } });
    for (const c of conns) {
      for (const type of ["instagram.sync", "instagram.refresh_token"]) {
        if (type === "instagram.sync" && c.lastSyncAt && c.lastSyncAt > due) continue;
        const pending = await db.job.findFirst({ where: { type, userId: c.userId, status: { in: ["QUEUED", "RUNNING", "PAUSED"] } }, select: { id: true } });
        if (!pending) await enqueue(type, { userId: c.userId }, { provider: META_PROVIDER, userId: c.userId });
      }
    }
  },
};

export const RECURRING = [
  { type: "maintenance.purge_sessions", everyMinutes: 60 },
  { type: "maintenance.purge_logs", everyMinutes: 24 * 60 },
  { type: "instagram.schedule", everyMinutes: 60 },
];

import { db } from "../db";
import { purgeExpiredSessions } from "../auth/service";
import { FatalJobError } from "../queue/errors";
import type { JobHandler } from "../queue/queue";
import { executorFor, type RelationshipActionType } from "../integrations/actions";

export const LOG_RETENTION_DAYS = 180;

export const handlers: Record<string, JobHandler> = {
  "maintenance.purge_sessions": async () => {
    await purgeExpiredSessions();
  },
  "maintenance.purge_logs": async () => {
    await db.activityLog.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - LOG_RETENTION_DAYS * 86_400_000) } } });
  },
  /** Pronto para executores oficiais futuros. Sem executor registrado, falha de forma definitiva. */
  "relationship.action": async (payload) => {
    const p = payload as { type?: RelationshipActionType; userId?: string; username?: string };
    if (!p?.type || !p.userId || !p.username) throw new FatalJobError("Payload inválido.");
    const executor = executorFor(p.type);
    if (!executor) throw new FatalJobError(`Nenhuma integração oficial disponível para "${p.type}".`);
    await executor.execute({ type: p.type, userId: p.userId, username: p.username });
  },
};

export const RECURRING = [
  { type: "maintenance.purge_sessions", everyMinutes: 60 },
  { type: "maintenance.purge_logs", everyMinutes: 24 * 60 },
];

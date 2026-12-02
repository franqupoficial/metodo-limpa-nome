import type { Job, Prisma } from "@prisma/client";
import { db } from "../db";
import { logActivity } from "../activity";
import { executorFor } from "../integrations/actions";
import { refreshBatchCompletion } from "./service";
import { FatalJobError, PauseJobError } from "../queue/errors";
import { defaultLimitManager } from "../engine/limits";
import { metaSessionManager } from "../engine/sessions";
import { errorMessage } from "../security/redact";

async function event(actionId: string, kind: string, message: string) {
  await db.actionEvent.create({ data: { actionId, kind, message } });
}

/**
 * Handler do job `relationship.action` (execução AUTOMÁTICA por integração oficial).
 * Sincroniza o estado da ação com o resultado do job:
 *  - cancelada/não pendente → nada é executado (proteção contra execução duplicada);
 *  - fila do usuário pausada → job PAUSED;
 *  - sessão expirada → fila do usuário pausada + conexão marcada como expirada;
 *  - restrição/limite → ação volta a pendente e a integração é pausada (runJob);
 *  - erro comum → nova tentativa controlada; na última, ação FAILED.
 */
export async function runRelationshipActionJob(payload: Prisma.JsonValue, job: Job) {
  const actionId = (payload as { actionId?: string } | null)?.actionId;
  if (!actionId) throw new FatalJobError("Payload inválido.");
  const action = await db.relationshipAction.findUnique({ where: { id: actionId }, include: { user: { select: { actionsPaused: true } } } });
  if (!action || action.status !== "PENDING") return; // cancelada, já executada ou confirmada
  if (action.user.actionsPaused) throw new PauseJobError("Fila do usuário pausada.");

  const executor = executorFor(action.type);
  if (!executor) {
    await db.relationshipAction.update({ where: { id: action.id }, data: { status: "FAILED", dedupeKey: null, lastError: "Nenhuma integração oficial disponível." } });
    await event(action.id, "failed", "Nenhuma integração oficial disponível para executar automaticamente.");
    throw new FatalJobError(`Nenhuma integração oficial disponível para "${action.type}".`);
  }

  const claimed = await db.relationshipAction.updateMany({
    where: { id: action.id, status: "PENDING" },
    data: { status: "RUNNING", attempts: { increment: 1 } },
  });
  if (claimed.count === 0) return;
  await event(action.id, "running", `Execução iniciada (tentativa ${job.attempts} de ${job.maxAttempts}).`);

  try {
    await executor.execute({ actionId: action.id, type: action.type, userId: action.userId, username: action.username });
  } catch (e) {
    const message = errorMessage(e);
    const category = defaultLimitManager.classify(e);
    if (category === "session_expired") {
      await db.relationshipAction.update({ where: { id: action.id }, data: { status: "PENDING", lastError: message } });
      await event(action.id, "session_expired", "Sessão expirada: fila pausada até a reconexão.");
      await db.user.update({ where: { id: action.userId }, data: { actionsPaused: true } });
      await db.job.updateMany({ where: { userId: action.userId, type: "relationship.action", status: "QUEUED" }, data: { status: "PAUSED" } });
      await metaSessionManager.markExpired(action.userId, message);
      await logActivity({ userId: action.userId, type: "connection.expired", level: "WARN", message: "Sessão expirada durante a execução. Fila pausada; reconecte e retome." });
      throw new PauseJobError(message);
    }
    const final = category === "fatal" || (category !== "restricted" && job.attempts >= job.maxAttempts);
    await db.relationshipAction.update({
      where: { id: action.id },
      data: final ? { status: "FAILED", dedupeKey: null, lastError: message } : { status: "PENDING", lastError: message },
    });
    if (final) await refreshBatchCompletion([action.batchId]);
    await event(action.id, final ? "failed" : "error", final ? `Falhou: ${message}` : `Erro: ${message}. ${category === "restricted" ? "Integração pausada." : "Nova tentativa agendada."}`);
    throw e;
  }

  await db.relationshipAction.update({ where: { id: action.id }, data: { status: "AWAITING_CONFIRMATION", executedAt: new Date(), lastError: null } });
  await event(action.id, "executed", `Executada por ${executor.key}. Aguardando confirmação na próxima importação.`);
  await refreshBatchCompletion([action.batchId]);
}

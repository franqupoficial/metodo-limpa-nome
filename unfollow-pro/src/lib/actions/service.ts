import type { ActionSource, ActionStatus, ActionType, Prisma, RelationshipAction } from "@prisma/client";
import { z } from "zod";
import { db } from "../db";
import { logActivity } from "../activity";
import { normalizeUsername } from "../instagram/username";
import { executorFor } from "../integrations/actions";
import { enqueue } from "../queue/queue";
import { followingListValidator } from "../engine/validators";

export const ACTION_TYPE_LABEL: Record<ActionType, string> = { FOLLOW: "Seguir", UNFOLLOW: "Deixar de seguir" };
export const ACTION_STATUS_LABEL: Record<ActionStatus, string> = {
  PENDING: "Pendente",
  RUNNING: "Em execução",
  AWAITING_CONFIRMATION: "Aguardando confirmação",
  CONFIRMED: "Confirmada",
  NOT_CONFIRMED: "Não confirmada",
  FAILED: "Falhou",
  CANCELLED: "Cancelada",
};

/** Estados em que a ação ainda ocupa o perfil (impede duplicadas e conflitos). */
export const ACTIVE: ActionStatus[] = ["PENDING", "RUNNING", "AWAITING_CONFIRMATION"];
export const MAX_PER_SUBMISSION = 1000;

export class ActionError extends Error {}

/**
 * Mantém `completedAt` dos lotes consistente: preenchida quando nenhuma ação está pendente,
 * em execução ou aguardando confirmação; limpa se uma ação volta para a fila.
 */
export async function refreshBatchCompletion(batchIds: Array<string | null | undefined>) {
  const ids = [...new Set(batchIds.filter((b): b is string => !!b))];
  for (const id of ids) {
    const open = await db.relationshipAction.count({ where: { batchId: id, status: { in: ["PENDING", "RUNNING", "AWAITING_CONFIRMATION"] } } });
    if (open > 0) {
      await db.actionBatch.updateMany({ where: { id, NOT: { completedAt: null } }, data: { completedAt: null } });
    } else {
      const last = await db.relationshipAction.findFirst({ where: { batchId: id }, orderBy: { updatedAt: "desc" }, select: { updatedAt: true } });
      await db.actionBatch.updateMany({ where: { id, completedAt: null }, data: { completedAt: last?.updatedAt ?? new Date() } });
    }
  }
}

const dedupeKey = (userId: string, username: string) => `${userId}:${username}`;

type Tx = Prisma.TransactionClient;

async function event(tx: Tx | typeof db, actionId: string, kind: string, message: string) {
  await tx.actionEvent.create({ data: { actionId, kind, message } });
}

const submitSchema = z.object({
  type: z.enum(["FOLLOW", "UNFOLLOW"]),
  usernames: z.array(z.string().max(100)).min(1, "Selecione pelo menos um perfil.").max(MAX_PER_SUBMISSION),
  source: z.enum(["REVIEW", "RELATIONSHIPS", "SEGMENT", "MANUAL"]).default("MANUAL"),
  segmentId: z.string().max(40).optional(),
});

export interface SubmitResult {
  created: number;
  duplicates: string[]; // já existe ação ativa do mesmo tipo
  conflicts: string[]; // existe ação ativa do tipo oposto
  alreadyDone: string[]; // a última importação já mostra o resultado desejado
  invalid: string[];
  mode: "MANUAL" | "AUTOMATIC";
  batchId: string | null;
}

/**
 * Cria ações de follow/unfollow. Proteções:
 *  - um perfil só pode ter UMA ação ativa por vez (índice único `dedupeKey`), evitando duplicadas e conflitos;
 *  - com importação disponível, ações já refletidas nos dados (seguir quem você já segue etc.) são descartadas.
 * Sem executor oficial, as ações são MANUAIS. Com executor registrado, viram jobs na fila do worker.
 */
export async function submitActions(userId: string, raw: unknown): Promise<SubmitResult> {
  const input = submitSchema.parse(raw);
  if (input.segmentId) {
    const seg = await db.segment.findFirst({ where: { id: input.segmentId, userId }, select: { id: true } });
    if (!seg) throw new ActionError("Segmento não encontrado.");
  }
  const invalid: string[] = [];
  const names = [...new Set(input.usernames.map((u) => {
    const n = normalizeUsername(u);
    if (!n) invalid.push(u);
    return n;
  }).filter((u): u is string => !!u))];

  const last = await db.importBatch.findFirst({ where: { userId }, orderBy: { createdAt: "desc" }, select: { following: true } });
  const following = last ? new Set(last.following) : null;
  const alreadyDone = following
    ? names.filter((u) => (input.type === "FOLLOW" ? following.has(u) : !following.has(u)))
    : [];
  const candidates = names.filter((u) => !alreadyDone.includes(u));

  const active = await db.relationshipAction.findMany({
    where: { userId, username: { in: candidates }, status: { in: ACTIVE } },
    select: { username: true, type: true },
  });
  const duplicates = active.filter((a) => a.type === input.type).map((a) => a.username);
  const conflicts = active.filter((a) => a.type !== input.type).map((a) => a.username);
  const busy = new Set(active.map((a) => a.username));
  const toCreate = candidates.filter((u) => !busy.has(u));

  const executor = executorFor(input.type);
  const mode = executor ? "AUTOMATIC" : "MANUAL";
  const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { actionsPaused: true } });
  const maxPos = (await db.relationshipAction.aggregate({ where: { userId }, _max: { position: true } }))._max.position ?? 0;

  const batch = toCreate.length
    ? await db.actionBatch.create({ data: { userId, type: input.type, source: input.source as ActionSource } })
    : null;
  let created = 0;
  for (const [i, username] of toCreate.entries()) {
    try {
      const action = await db.relationshipAction.create({
        data: {
          userId,
          type: input.type,
          username,
          mode,
          provider: executor?.key ?? "manual",
          source: input.source as ActionSource,
          segmentId: input.segmentId ?? null,
          batchId: batch?.id ?? null,
          dedupeKey: dedupeKey(userId, username),
          position: maxPos + i + 1,
        },
      });
      await event(db, action.id, "created", mode === "AUTOMATIC" ? `Enfileirada para execução automática (${executor!.key}).` : "Adicionada à fila de execução assistida.");
      if (executor) {
        const job = await enqueue("relationship.action", { actionId: action.id }, { provider: executor.key, userId, maxAttempts: 3 });
        if (user.actionsPaused) await db.job.update({ where: { id: job.id }, data: { status: "PAUSED" } });
        await db.relationshipAction.update({ where: { id: action.id }, data: { jobId: job.id } });
      }
      created++;
    } catch (e) {
      // Corrida com outra requisição criando a mesma ação: o índice único protege.
      if ((e as { code?: string }).code === "P2002") duplicates.push(username);
      else throw e;
    }
  }

  if (batch) {
    if (created > 0) await db.actionBatch.update({ where: { id: batch.id }, data: { total: created } });
    else await db.actionBatch.delete({ where: { id: batch.id } });
  }
  if (created > 0) {
    await logActivity({
      userId,
      type: "action.created",
      message: `${created} ação(ões) de "${ACTION_TYPE_LABEL[input.type]}" adicionada(s) à fila.`,
      meta: { type: input.type, created, mode },
    });
  }
  return { created, duplicates, conflicts, alreadyDone, invalid, mode, batchId: created > 0 ? batch!.id : null };
}

async function owned(userId: string, id: string) {
  const a = await db.relationshipAction.findFirst({ where: { id, userId } });
  if (!a) throw new ActionError("Ação não encontrada.");
  return a;
}

/** Próxima ação manual a executar (respeita a pausa da fila). */
export async function nextManualAction(userId: string, type?: ActionType) {
  const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { actionsPaused: true } });
  if (user.actionsPaused) return null;
  return db.relationshipAction.findFirst({
    where: { userId, status: "PENDING", mode: "MANUAL", ...(type ? { type } : {}) },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
  });
}

/** Efeitos de uma ação executada nos módulos existentes (revisão e segmentos). */
async function applySideEffects(tx: Tx, a: RelationshipAction) {
  const now = new Date();
  if (a.type === "UNFOLLOW") {
    await tx.reviewItem.updateMany({ where: { userId: a.userId, username: a.username, status: { not: "KEEP" } }, data: { status: "UNFOLLOWED", statusAt: now } });
  } else if (a.segmentId) {
    await tx.segmentProfile.updateMany({ where: { segmentId: a.segmentId, username: a.username }, data: { status: "FOLLOWED" } });
  }
}

const outcomeSchema = z.object({ outcome: z.enum(["done", "failed"]), reason: z.string().trim().max(300).optional() });

/** Registro do resultado de uma ação manual, informado pelo usuário após agir no Instagram. */
export async function completeManualAction(userId: string, actionId: string, raw: unknown) {
  const { outcome, reason } = outcomeSchema.parse(raw);
  const a = await owned(userId, actionId);
  if (a.mode !== "MANUAL" || a.status !== "PENDING") throw new ActionError("Esta ação não está pendente.");
  await db.$transaction(async (tx) => {
    if (outcome === "done") {
      const upd = await tx.relationshipAction.updateMany({
        where: { id: a.id, status: "PENDING" },
        data: { status: "AWAITING_CONFIRMATION", executedAt: new Date(), attempts: { increment: 1 } },
      });
      if (upd.count === 0) throw new ActionError("Esta ação já foi registrada.");
      await event(tx, a.id, "executed", "Executada por você no Instagram. Aguardando confirmação na próxima importação.");
      await applySideEffects(tx, a);
    } else {
      await tx.relationshipAction.update({
        where: { id: a.id },
        data: { status: "FAILED", dedupeKey: null, attempts: { increment: 1 }, lastError: reason || "Não foi possível executar." },
      });
      await event(tx, a.id, "failed", `Não executada: ${reason || "sem motivo informado"}.`);
    }
  });
  await refreshBatchCompletion([a.batchId]);
  await logActivity({
    userId,
    type: outcome === "done" ? "action.executed" : "action.failed",
    level: outcome === "done" ? "INFO" : "WARN",
    message: `${ACTION_TYPE_LABEL[a.type]} @${a.username}: ${outcome === "done" ? "executada" : `falhou (${reason || "sem motivo"})`}.`,
  });
}

/** Adia uma ação manual para o fim da fila. */
export async function skipAction(userId: string, actionId: string) {
  const a = await owned(userId, actionId);
  if (a.status !== "PENDING") throw new ActionError("Esta ação não está pendente.");
  const maxPos = (await db.relationshipAction.aggregate({ where: { userId }, _max: { position: true } }))._max.position ?? 0;
  await db.relationshipAction.update({ where: { id: a.id }, data: { position: maxPos + 1 } });
  await event(db, a.id, "skipped", "Adiada para o fim da fila.");
}

const idsSchema = z.array(z.string().min(1).max(40)).min(1).max(MAX_PER_SUBMISSION);

/** Cancela ações pendentes (e seus jobs). Ações em execução não podem ser interrompidas no meio. */
export async function cancelActions(userId: string, rawIds: unknown) {
  const ids = idsSchema.parse(rawIds);
  const targets = await db.relationshipAction.findMany({ where: { userId, id: { in: ids }, status: "PENDING" } });
  for (const a of targets) {
    await db.$transaction(async (tx) => {
      const r = await tx.relationshipAction.updateMany({ where: { id: a.id, status: "PENDING" }, data: { status: "CANCELLED", dedupeKey: null } });
      if (r.count === 0) return;
      if (a.jobId) await tx.job.updateMany({ where: { id: a.jobId, status: { in: ["QUEUED", "PAUSED"] } }, data: { status: "CANCELLED", finishedAt: new Date() } });
      await event(tx, a.id, "cancelled", "Cancelada por você.");
    });
  }
  await refreshBatchCompletion(targets.map((t) => t.batchId));
  if (targets.length) await logActivity({ userId, type: "action.cancelled", message: `${targets.length} ação(ões) cancelada(s).` });
  return targets.length;
}

/** Recoloca na fila ações que falharam, não foram confirmadas ou foram canceladas. */
export async function retryActions(userId: string, rawIds: unknown) {
  const ids = idsSchema.parse(rawIds);
  const targets = await db.relationshipAction.findMany({
    where: { userId, id: { in: ids }, status: { in: ["FAILED", "NOT_CONFIRMED", "CANCELLED"] } },
  });
  let requeued = 0;
  const skipped: string[] = [];
  const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { actionsPaused: true } });
  const maxPos = (await db.relationshipAction.aggregate({ where: { userId }, _max: { position: true } }))._max.position ?? 0;
  for (const a of targets) {
    try {
      const executor = executorFor(a.type);
      await db.relationshipAction.update({
        where: { id: a.id },
        data: {
          status: "PENDING",
          dedupeKey: dedupeKey(userId, a.username),
          lastError: null,
          executedAt: null,
          mode: executor ? "AUTOMATIC" : "MANUAL",
          provider: executor?.key ?? "manual",
          position: maxPos + requeued + 1,
        },
      });
      await event(db, a.id, "retried", "Recolocada na fila.");
      if (executor) {
        const job = await enqueue("relationship.action", { actionId: a.id }, { provider: executor.key, userId, maxAttempts: 3 });
        if (user.actionsPaused) await db.job.update({ where: { id: job.id }, data: { status: "PAUSED" } });
        await db.relationshipAction.update({ where: { id: a.id }, data: { jobId: job.id } });
      }
      requeued++;
    } catch (e) {
      if ((e as { code?: string }).code === "P2002") skipped.push(a.username);
      else throw e;
    }
  }
  await refreshBatchCompletion(targets.map((t) => t.batchId));
  return { requeued, skipped };
}

export async function setQueuePaused(userId: string, paused: boolean) {
  await db.$transaction([
    db.user.update({ where: { id: userId }, data: { actionsPaused: paused } }),
    db.job.updateMany({
      where: { userId, type: "relationship.action", status: paused ? "QUEUED" : "PAUSED" },
      data: { status: paused ? "PAUSED" : "QUEUED" },
    }),
  ]);
  await logActivity({ userId, type: paused ? "action.queue_paused" : "action.queue_resumed", message: paused ? "Fila de ações pausada." : "Fila de ações retomada." });
}

/**
 * Confirma ações com os dados oficiais de uma nova importação:
 *  - aguardando confirmação: CONFIRMED se o resultado aparece, NOT_CONFIRMED se não;
 *  - pendentes já refletidas nos dados (ex.: você deixou de seguir por fora): CONFIRMED.
 * Observação: a exportação do Instagram é gerada no momento do pedido; ações feitas depois do pedido só
 * aparecem numa exportação seguinte — por isso "não confirmada" pode ser recolocada na fila.
 */
export async function confirmWithImport(userId: string, followingList: string[]) {
  const following = new Set(followingList);
  const candidates = await db.relationshipAction.findMany({ where: { userId, status: { in: ["AWAITING_CONFIRMATION", "PENDING"] } } });
  let confirmed = 0;
  let notConfirmed = 0;
  const now = new Date();
  for (const a of candidates) {
    const reflected = followingListValidator.verdict(a, following) === "confirmed";
    if (a.status === "PENDING") {
      if (!reflected) continue;
      const r = await db.relationshipAction.updateMany({ where: { id: a.id, status: "PENDING" }, data: { status: "CONFIRMED", dedupeKey: null, confirmedAt: now } });
      if (r.count) {
        if (a.jobId) await db.job.updateMany({ where: { id: a.jobId, status: { in: ["QUEUED", "PAUSED"] } }, data: { status: "CANCELLED", finishedAt: now } });
        await event(db, a.id, "confirmed", "Os dados importados já mostram o resultado; nada a executar.");
        confirmed++;
      }
      continue;
    }
    await db.relationshipAction.update({
      where: { id: a.id },
      data: reflected
        ? { status: "CONFIRMED", dedupeKey: null, confirmedAt: now }
        : { status: "NOT_CONFIRMED", dedupeKey: null, lastError: "A importação não refletiu a ação." },
    });
    await event(db, a.id, reflected ? "confirmed" : "not_confirmed", reflected ? "Confirmada pela importação." : "A importação não refletiu a ação. Se a exportação foi pedida antes da ação, importe uma nova; caso contrário, recoloque na fila.");
    if (reflected) confirmed++;
    else notConfirmed++;
  }
  await refreshBatchCompletion(candidates.map((c) => c.batchId));
  if (confirmed || notConfirmed) {
    await logActivity({ userId, type: "action.confirmation", message: `Importação confirmou ${confirmed} ação(ões); ${notConfirmed} não confirmada(s).`, meta: { confirmed, notConfirmed } });
  }
  return { confirmed, notConfirmed };
}

export async function listActions(userId: string, statuses?: ActionStatus[], take = 500) {
  return db.relationshipAction.findMany({
    where: { userId, ...(statuses ? { status: { in: statuses } } : {}) },
    orderBy: statuses?.includes("PENDING") ? [{ position: "asc" }] : [{ updatedAt: "desc" }],
    take,
    include: { events: { orderBy: { createdAt: "asc" } } },
  });
}

export async function actionStats(userId: string) {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const [groups, today, user] = await Promise.all([
    db.relationshipAction.groupBy({ by: ["status"], where: { userId }, _count: true }),
    db.relationshipAction.count({ where: { userId, executedAt: { gte: startOfDay } } }),
    db.user.findUniqueOrThrow({ where: { id: userId }, select: { actionsPaused: true } }),
  ]);
  const c = Object.fromEntries(groups.map((g) => [g.status, g._count])) as Partial<Record<ActionStatus, number>>;
  return {
    byStatus: c,
    pending: (c.PENDING ?? 0) + (c.RUNNING ?? 0),
    awaiting: c.AWAITING_CONFIRMATION ?? 0,
    completed: (c.CONFIRMED ?? 0) + (c.AWAITING_CONFIRMATION ?? 0),
    confirmed: c.CONFIRMED ?? 0,
    failed: (c.FAILED ?? 0) + (c.NOT_CONFIRMED ?? 0),
    executedToday: today,
    paused: user.actionsPaused,
  };
}

export async function recentActionEvents(userId: string, take = 10) {
  return db.actionEvent.findMany({
    where: { action: { userId } },
    orderBy: { createdAt: "desc" },
    take,
    include: { action: { select: { type: true, username: true } } },
  });
}

/** Ações automáticas presas em RUNNING (worker reiniciado) voltam a pendente. */
export async function recoverStaleActions(staleMinutes = 15) {
  const stale = await db.relationshipAction.findMany({
    where: { status: "RUNNING", updatedAt: { lt: new Date(Date.now() - staleMinutes * 60_000) } },
    select: { id: true },
  });
  for (const a of stale) {
    await db.relationshipAction.update({ where: { id: a.id }, data: { status: "PENDING" } });
    await event(db, a.id, "recovered", "Execução interrompida; ação devolvida à fila.");
  }
  return stale.length;
}

export interface BatchProgress {
  id: string;
  type: ActionType;
  source: ActionSource;
  createdAt: Date;
  completedAt: Date | null;
  total: number;
  pending: number;
  /** Executadas (aguardando confirmação, confirmadas, não confirmadas ou falhas). */
  processed: number;
  executed: number; // aguardando confirmação
  confirmed: number;
  failed: number; // falhou ou não confirmada
  cancelled: number;
}

/** Lotes recentes com o progresso real de cada um (contagem por status das ações). */
export async function listBatches(userId: string, type?: ActionType, take = 10): Promise<BatchProgress[]> {
  const batches = await db.actionBatch.findMany({
    where: { userId, ...(type ? { type } : {}) },
    orderBy: { createdAt: "desc" },
    take,
  });
  if (!batches.length) return [];
  const groups = await db.relationshipAction.groupBy({
    by: ["batchId", "status"],
    where: { batchId: { in: batches.map((b) => b.id) } },
    _count: true,
  });
  return batches.map((b) => {
    const c = (s: ActionStatus) => groups.find((g) => g.batchId === b.id && g.status === s)?._count ?? 0;
    return {
      id: b.id,
      type: b.type,
      source: b.source,
      createdAt: b.createdAt,
      completedAt: b.completedAt,
      total: b.total,
      processed: c("AWAITING_CONFIRMATION") + c("CONFIRMED") + c("NOT_CONFIRMED") + c("FAILED"),
      pending: c("PENDING") + c("RUNNING"),
      executed: c("AWAITING_CONFIRMATION"),
      confirmed: c("CONFIRMED"),
      failed: c("FAILED") + c("NOT_CONFIRMED"),
      cancelled: c("CANCELLED"),
    };
  });
}

/** Cancela todas as ações ainda pendentes de um lote. */
export async function cancelBatch(userId: string, batchId: string) {
  const ids = (
    await db.relationshipAction.findMany({ where: { userId, batchId, status: "PENDING" }, select: { id: true } })
  ).map((a) => a.id);
  return ids.length ? cancelActions(userId, ids) : 0;
}

/** Lote com todas as ações e o histórico detalhado de cada uma. */
export async function getBatch(userId: string, batchId: string) {
  const batch = await db.actionBatch.findFirst({ where: { id: batchId, userId } });
  if (!batch) throw new ActionError("Lote não encontrado.");
  await refreshBatchCompletion([batch.id]);
  const [progress] = (await listBatches(userId, undefined, 200)).filter((b) => b.id === batch.id);
  const actions = await db.relationshipAction.findMany({
    where: { batchId: batch.id },
    orderBy: [{ position: "asc" }],
    include: { events: { orderBy: { createdAt: "asc" } } },
  });
  return { batch: progress ?? null, actions };
}

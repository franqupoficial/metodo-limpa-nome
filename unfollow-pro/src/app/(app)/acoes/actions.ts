"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { userMessage } from "@/lib/server/errors";
import {
  ActionError, cancelActions, cancelBatch, completeManualAction, retryActions, setQueuePaused, skipAction, submitActions, type SubmitResult,
} from "@/lib/actions/service";

type R<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

function refresh() {
  for (const p of ["/acoes", "/dashboard", "/resultados", "/relacoes", "/segmentos"]) revalidatePath(p, p === "/segmentos" ? "layout" : "page");
}

async function guard<T>(fn: (userId: string) => Promise<T>): Promise<R<T>> {
  const user = await requireUser();
  try {
    const data = await fn(user.id);
    refresh();
    return { ok: true, data };
  } catch (e) {
    return { ok: false, error: userMessage(e, [ActionError]) };
  }
}

export async function submitActionsAction(input: { type: "FOLLOW" | "UNFOLLOW"; usernames: string[]; source: string; segmentId?: string }): Promise<R<SubmitResult>> {
  return guard((u) => submitActions(u, input));
}
export async function completeAction(id: string, outcome: "done" | "failed", reason?: string) {
  return guard((u) => completeManualAction(u, id, { outcome, reason }));
}
export async function skipActionAction(id: string) {
  return guard((u) => skipAction(u, id));
}
export async function cancelActionsAction(ids: string[]) {
  return guard((u) => cancelActions(u, ids));
}
export async function retryActionsAction(ids: string[]) {
  return guard((u) => retryActions(u, ids));
}
export async function setPausedAction(paused: boolean) {
  return guard((u) => setQueuePaused(u, paused));
}
export async function cancelBatchAction(batchId: string) {
  return guard((u) => cancelBatch(u, batchId));
}

"use server";

import { revalidatePath } from "next/cache";
import { isAdmin } from "@/lib/auth/admin";
import { requireUser } from "@/lib/auth/session";
import { metaSessionManager } from "@/lib/engine/sessions";
import { resumeIntegration } from "@/lib/queue/queue";
import { logActivity } from "@/lib/activity";

export async function resumeIntegrationAction(provider: string) {
  const user = await requireUser();
  if (!isAdmin(user.email)) throw new Error("Sem permissão.");
  await resumeIntegration(String(provider).slice(0, 60));
  revalidatePath("/integracoes");
}

/** Valida a sessão oficial com uma chamada real à API (atualiza estado e totais). */
export async function validateSessionAction() {
  const user = await requireUser();
  const s = await metaSessionManager.validate(user.id);
  await logActivity({ userId: user.id, type: "connection.validated", level: s.state === "active" ? "INFO" : "WARN", message: `Validação da conexão: ${s.state}.` });
  revalidatePath("/integracoes");
}

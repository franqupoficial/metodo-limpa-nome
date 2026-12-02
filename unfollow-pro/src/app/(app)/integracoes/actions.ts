"use server";

import { revalidatePath } from "next/cache";
import { isAdmin } from "@/lib/auth/admin";
import { requireUser } from "@/lib/auth/session";
import { resumeIntegration } from "@/lib/queue/queue";

export async function resumeIntegrationAction(provider: string) {
  const user = await requireUser();
  if (!isAdmin(user.email)) throw new Error("Sem permissão.");
  await resumeIntegration(String(provider).slice(0, 60));
  revalidatePath("/integracoes");
}

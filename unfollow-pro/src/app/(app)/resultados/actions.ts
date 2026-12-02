"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { setReviewStatus } from "@/lib/review/service";
import { userMessage } from "@/lib/server/errors";

export async function setReviewStatusAction(ids: string[], status: string): Promise<{ ok: boolean; error?: string }> {
  const user = await requireUser();
  try {
    await setReviewStatus(user.id, { ids, status });
    revalidatePath("/resultados");
    revalidatePath("/dashboard");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: userMessage(e) };
  }
}

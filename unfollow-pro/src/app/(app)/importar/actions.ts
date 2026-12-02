"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { ImportValidationError, saveImport, type ImportSummary } from "@/lib/imports/service";
import { userMessage } from "@/lib/server/errors";

export async function saveImportAction(input: unknown): Promise<{ ok: true; summary: ImportSummary } | { ok: false; error: string }> {
  const user = await requireUser();
  try {
    const summary = await saveImport(user.id, input);
    revalidatePath("/", "layout");
    return { ok: true, summary };
  } catch (e) {
    return { ok: false, error: userMessage(e, [ImportValidationError]) };
  }
}

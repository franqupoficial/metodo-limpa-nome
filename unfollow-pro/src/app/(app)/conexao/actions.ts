"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { disconnect, META_PROVIDER } from "@/lib/connection/service";
import { db } from "@/lib/db";
import { enqueue } from "@/lib/queue/queue";

export async function syncNowAction() {
  const user = await requireUser();
  const pending = await db.job.findFirst({ where: { type: "instagram.sync", userId: user.id, status: { in: ["QUEUED", "RUNNING", "PAUSED"] } } });
  if (!pending) await enqueue("instagram.sync", { userId: user.id }, { provider: META_PROVIDER, userId: user.id });
  revalidatePath("/conexao");
}

export async function disconnectAction() {
  const user = await requireUser();
  await disconnect(user.id);
  revalidatePath("/", "layout");
}

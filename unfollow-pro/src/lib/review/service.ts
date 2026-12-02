import type { ReviewStatus } from "@prisma/client";
import { z } from "zod";
import { db } from "../db";
import { logActivity } from "../activity";

export const REVIEW_LABEL: Record<ReviewStatus, string> = {
  PENDING: "Pendente",
  KEEP: "Manter",
  UNFOLLOWED: "Deixei de seguir",
};

export async function listCurrentReview(userId: string) {
  return db.reviewItem.findMany({
    where: { userId, current: true },
    orderBy: { username: "asc" },
    select: { id: true, username: true, status: true, followedAt: true, firstSeenAt: true, statusAt: true },
  });
}

const statusInput = z.object({
  ids: z.array(z.string().min(1).max(40)).min(1).max(5000),
  status: z.enum(["PENDING", "KEEP", "UNFOLLOWED"]),
});

/**
 * Registra a decisão do usuário. "UNFOLLOWED" é uma marcação manual: a ação acontece no Instagram,
 * pelo próprio usuário. A próxima importação confirma (o perfil some da lista) ou reabre o item.
 */
export async function setReviewStatus(userId: string, raw: unknown) {
  const { ids, status } = statusInput.parse(raw);
  const r = await db.reviewItem.updateMany({
    where: { userId, id: { in: ids } },
    data: { status, statusAt: new Date() },
  });
  if (r.count > 0) {
    await logActivity({
      userId,
      type: "review.status",
      message: `${r.count} perfil(is) marcado(s) como "${REVIEW_LABEL[status]}".`,
      meta: { status, count: r.count },
    });
  }
  return r.count;
}

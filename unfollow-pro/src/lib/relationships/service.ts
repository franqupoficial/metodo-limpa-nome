import { db } from "../db";
import { classifyRelationships } from "../analysis/relationships";

/** Relacionamentos da conta com base nas duas importações mais recentes. */
export async function getRelationships(userId: string) {
  const [latest, previous] = await db.importBatch.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: 2,
    select: { createdAt: true, followers: true, following: true },
  });
  if (!latest) return null;
  return {
    importedAt: latest.createdAt,
    previousImportedAt: previous?.createdAt ?? null,
    followingSet: new Set(latest.following),
    ...classifyRelationships(latest, previous),
  };
}

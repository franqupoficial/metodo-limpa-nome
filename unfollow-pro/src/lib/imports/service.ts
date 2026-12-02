import { z } from "zod";
import { compareLists } from "../analysis/compare";
import { db } from "../db";
import { logActivity } from "../activity";
import { normalizeUsername, profileUrl } from "../instagram/username";
import type { Profile } from "../instagram/types";
import { confirmWithImport } from "../actions/service";

export const MAX_PROFILES_PER_LIST = 200_000;

const profileInput = z.object({
  username: z.string().max(64),
  timestamp: z.number().int().positive().optional(),
});

/** Dados enviados pelo navegador: apenas usernames já extraídos dos arquivos oficiais. */
export const importInputSchema = z.object({
  followers: z.array(profileInput).max(MAX_PROFILES_PER_LIST),
  following: z.array(profileInput).max(MAX_PROFILES_PER_LIST),
  files: z.array(z.string().max(300)).max(50),
  stats: z
    .object({ duplicatesRemoved: z.number().int().min(0), invalidEntries: z.number().int().min(0) })
    .default({ duplicatesRemoved: 0, invalidEntries: 0 }),
});
export type ImportInput = z.infer<typeof importInputSchema>;

export class ImportValidationError extends Error {}

/** Revalida no servidor: nada que chega do navegador é confiado sem normalização. */
function sanitize(list: ImportInput["followers"]): { profiles: Profile[]; rejected: number } {
  const map = new Map<string, Profile>();
  let rejected = 0;
  for (const item of list) {
    const u = normalizeUsername(item.username);
    if (!u) {
      rejected++;
      continue;
    }
    if (!map.has(u)) map.set(u, { username: u, href: profileUrl(u), ...(item.timestamp ? { timestamp: item.timestamp } : {}) });
  }
  return { profiles: [...map.values()], rejected };
}

function chunks<T>(arr: T[], size = 5000): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

export interface ImportSummary {
  batchId: string;
  followersCount: number;
  followingCount: number;
  notFollowingBack: number;
  newSinceLastImport: number;
  noLongerListed: number;
  reopened: number;
  newFollowers: number | null;
  lostFollowers: number | null;
  actionsConfirmed: number;
  actionsNotConfirmed: number;
}

/**
 * Salva uma importação e sincroniza a fila de revisão:
 *  - perfis que não seguem de volta ficam `current = true`;
 *  - perfis que deixaram de aparecer (passaram a seguir, ou você deixou de seguir) ficam `current = false`;
 *  - perfis marcados como "deixei de seguir" mas que ainda aparecem em "seguindo" voltam para PENDING;
 *  - a decisão "manter" é preservada entre importações.
 */
export async function saveImport(userId: string, raw: unknown): Promise<ImportSummary> {
  const input = importInputSchema.parse(raw);
  const followers = sanitize(input.followers);
  const following = sanitize(input.following);
  if (followers.profiles.length === 0 && following.profiles.length === 0) {
    throw new ImportValidationError("As listas estão vazias.");
  }
  if (following.profiles.length === 0) {
    throw new ImportValidationError("A lista de seguindo está vazia: não há o que comparar.");
  }

  const result = compareLists(followers.profiles, following.profiles);
  const nfb = result.notFollowingBack;
  const nfbNames = nfb.map((p) => p.username);
  const now = new Date();

  const summary = await db.$transaction(
    async (tx) => {
      const previousBatch = await tx.importBatch.findFirst({ where: { userId }, orderBy: { createdAt: "desc" }, select: { followers: true } });
      const previousFollowers = previousBatch ? new Set(previousBatch.followers) : null;
      const previouslyCurrent = new Set(
        (await tx.reviewItem.findMany({ where: { userId, current: true }, select: { username: true } })).map(
          (r) => r.username,
        ),
      );
      const existing = new Set(
        (await tx.reviewItem.findMany({ where: { userId }, select: { username: true } })).map((r) => r.username),
      );

      const batch = await tx.importBatch.create({
        data: {
          userId,
          followers: followers.profiles.map((p) => p.username),
          following: following.profiles.map((p) => p.username),
          followersCount: result.followersCount,
          followingCount: result.followingCount,
          notFollowingBack: nfb.length,
          details: {
            files: input.files,
            duplicatesRemoved: input.stats.duplicatesRemoved,
            invalidEntries: input.stats.invalidEntries + followers.rejected + following.rejected,
          },
        },
      });

      await tx.reviewItem.updateMany({ where: { userId, current: true }, data: { current: false } });

      const toCreate = nfb.filter((p) => !existing.has(p.username));
      for (const part of chunks(toCreate)) {
        await tx.reviewItem.createMany({
          data: part.map((p) => ({
            userId,
            username: p.username,
            followedAt: p.timestamp ? new Date(p.timestamp * 1000) : null,
            firstSeenAt: now,
            lastSeenAt: now,
          })),
          skipDuplicates: true,
        });
      }
      let reopened = 0;
      for (const part of chunks(nfbNames)) {
        await tx.reviewItem.updateMany({
          where: { userId, username: { in: part } },
          data: { current: true, lastSeenAt: now },
        });
        reopened += (
          await tx.reviewItem.updateMany({
            where: { userId, username: { in: part }, status: "UNFOLLOWED" },
            data: { status: "PENDING", statusAt: now },
          })
        ).count;
      }

      const nfbSet = new Set(nfbNames);
      return {
        batchId: batch.id,
        followersCount: result.followersCount,
        followingCount: result.followingCount,
        notFollowingBack: nfb.length,
        newSinceLastImport: nfbNames.filter((u) => !previouslyCurrent.has(u)).length,
        noLongerListed: [...previouslyCurrent].filter((u) => !nfbSet.has(u)).length,
        reopened,
        newFollowers: previousFollowers ? followers.profiles.filter((p) => !previousFollowers.has(p.username)).length : null,
        lostFollowers: previousFollowers
          ? (() => {
              const now = new Set(followers.profiles.map((p) => p.username));
              return [...previousFollowers].filter((u) => !now.has(u)).length;
            })()
          : null,
        actionsConfirmed: 0,
        actionsNotConfirmed: 0,
      };
    },
    { timeout: 60_000 },
  );

  const confirmation = await confirmWithImport(userId, following.profiles.map((p) => p.username));
  summary.actionsConfirmed = confirmation.confirmed;
  summary.actionsNotConfirmed = confirmation.notConfirmed;

  await logActivity({
    userId,
    type: "import.created",
    message: `Importação: ${summary.followersCount} seguidores, ${summary.followingCount} seguindo, ${summary.notFollowingBack} não seguem de volta.`,
    meta: { ...summary, files: input.files },
  });
  return summary;
}

export async function latestImport(userId: string) {
  return db.importBatch.findFirst({ where: { userId }, orderBy: { createdAt: "desc" } });
}

export async function listImports(userId: string, take = 20) {
  return db.importBatch.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take,
    select: { id: true, createdAt: true, followersCount: true, followingCount: true, notFollowingBack: true, details: true },
  });
}

import type { ActionStatus, ActionType } from "@prisma/client";
import { db } from "../db";
import { getRelationships } from "../relationships/service";
import { ACTIVE } from "./service";

export interface Candidate {
  username: string;
  /** Data em que você passou a seguir (somente unfollow; vem do arquivo oficial). */
  followedAt: Date | null;
  /** Marcado como "Manter" na revisão (não recomendado deixar de seguir). */
  keep: boolean;
  /** Última ação registrada para o perfil (qualquer tipo). */
  lastAction: { type: ActionType; status: ActionStatus; updatedAt: Date } | null;
  /** Pendente ou em execução. */
  inQueue: boolean;
  /** Possui ação ativa (inclui "aguardando confirmação"): não pode receber outra ação. */
  locked: boolean;
}

/**
 * Candidatos de cada central, a partir das listas oficiais mais recentes:
 *  - UNFOLLOW: perfis que você segue e não seguem você de volta;
 *  - FOLLOW: perfis que seguem você e você não segue de volta.
 */
export async function getCandidates(userId: string, type: ActionType) {
  const rel = await getRelationships(userId);
  if (!rel) return null;
  const usernames = type === "UNFOLLOW" ? rel.notFollowingBack : rel.fans;
  const [actions, review] = await Promise.all([
    db.relationshipAction.findMany({
      where: { userId, username: { in: usernames } },
      orderBy: { updatedAt: "desc" },
      select: { username: true, type: true, status: true, updatedAt: true },
    }),
    type === "UNFOLLOW"
      ? db.reviewItem.findMany({ where: { userId, username: { in: usernames } }, select: { username: true, followedAt: true, status: true } })
      : Promise.resolve([]),
  ]);
  const last = new Map<string, Candidate["lastAction"]>();
  for (const a of actions) if (!last.has(a.username)) last.set(a.username, { type: a.type, status: a.status, updatedAt: a.updatedAt });
  const rv = new Map(review.map((r) => [r.username, r]));
  const items: Candidate[] = usernames.map((u) => {
    const la = last.get(u) ?? null;
    return {
      username: u,
      followedAt: rv.get(u)?.followedAt ?? null,
      keep: rv.get(u)?.status === "KEEP",
      lastAction: la,
      inQueue: !!la && (la.status === "PENDING" || la.status === "RUNNING"),
      locked: !!la && ACTIVE.includes(la.status),
    };
  });
  return { importedAt: rel.importedAt, items };
}

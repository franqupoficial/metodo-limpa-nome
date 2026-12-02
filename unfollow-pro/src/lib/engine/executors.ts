import { executorFor, registerExecutor, unregisterExecutor, type RelationshipActionExecutor } from "../integrations/actions";
import type { FollowExecutor, UnfollowExecutor } from "./types";

/** Conecta um executor autorizado de FOLLOW ao motor (fila, worker e lotes não mudam). */
export function registerFollowExecutor(e: FollowExecutor) {
  registerExecutor({ key: `${e.key}:follow`, supports: ["FOLLOW"], execute: (a) => e.follow(a) });
}

/** Conecta um executor autorizado de UNFOLLOW ao motor. */
export function registerUnfollowExecutor(e: UnfollowExecutor) {
  registerExecutor({ key: `${e.key}:unfollow`, supports: ["UNFOLLOW"], execute: (a) => e.unfollow(a) });
}

export function unregisterTypedExecutor(key: string) {
  unregisterExecutor(`${key}:follow`);
  unregisterExecutor(`${key}:unfollow`);
}

export function executorStatus(): { follow: RelationshipActionExecutor | null; unfollow: RelationshipActionExecutor | null } {
  return { follow: executorFor("FOLLOW"), unfollow: executorFor("UNFOLLOW") };
}

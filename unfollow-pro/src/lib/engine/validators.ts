import type { ResultValidator } from "./types";

/**
 * Validador baseado na lista oficial de "seguindo" (arquivo de exportação do Instagram):
 * FOLLOW é confirmado se o perfil aparece; UNFOLLOW, se não aparece.
 */
export const followingListValidator: ResultValidator<Set<string>> = {
  key: "following-list",
  verdict(action, following) {
    const present = following.has(action.username);
    return (action.type === "FOLLOW" ? present : !present) ? "confirmed" : "not_confirmed";
  },
};

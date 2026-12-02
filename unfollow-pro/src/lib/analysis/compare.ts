import type { Profile } from "../instagram/types";

export interface MergedList {
  profiles: Profile[];
  /** Usernames que apareceram em mais de um arquivo da mesma lista (contados uma única vez). */
  duplicatesAcrossFiles: number;
}

/** Une perfis de vários arquivos da mesma lista, sem repetir usernames. */
export function mergeProfiles(lists: Profile[][]): MergedList {
  const map = new Map<string, Profile>();
  let duplicatesAcrossFiles = 0;
  for (const list of lists) {
    for (const p of list) {
      if (map.has(p.username)) duplicatesAcrossFiles++;
      else map.set(p.username, p);
    }
  }
  return { profiles: [...map.values()], duplicatesAcrossFiles };
}

export interface Comparison {
  followersCount: number;
  followingCount: number;
  /** Perfis que o usuário segue e que não o seguem de volta, em ordem alfabética. */
  notFollowingBack: Profile[];
}

export function compareLists(followers: Profile[], following: Profile[]): Comparison {
  const followerSet = new Set(followers.map((p) => p.username));
  const followingSet = new Set(following.map((p) => p.username));
  const notFollowingBack = [...new Map(following.map((p) => [p.username, p])).values()]
    .filter((p) => !followerSet.has(p.username))
    .sort((a, b) => (a.username < b.username ? -1 : a.username > b.username ? 1 : 0));
  return { followersCount: followerSet.size, followingCount: followingSet.size, notFollowingBack };
}

export function filterProfiles(profiles: Profile[], query: string): Profile[] {
  const q = query.trim().replace(/^@/, "").toLowerCase();
  if (!q) return profiles;
  return profiles.filter((p) => p.username.includes(q));
}

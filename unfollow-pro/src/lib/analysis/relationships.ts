/** Classificação completa dos relacionamentos a partir de listas oficiais (puro, sem banco). */
export interface RelationshipSets {
  notFollowingBack: string[]; // você segue, não seguem você
  mutual: string[]; // seguem um ao outro
  fans: string[]; // seguem você, você não segue
  newFollowers: string[] | null; // desde a importação anterior (null sem importação anterior)
  lostFollowers: string[] | null; // deixaram de seguir desde a importação anterior
}

const sorted = (a: Iterable<string>) => [...a].sort((x, y) => (x < y ? -1 : x > y ? 1 : 0));

export function classifyRelationships(
  latest: { followers: string[]; following: string[] },
  previous?: { followers: string[] } | null,
): RelationshipSets {
  const followers = new Set(latest.followers);
  const following = new Set(latest.following);
  const prev = previous ? new Set(previous.followers) : null;
  return {
    notFollowingBack: sorted([...following].filter((u) => !followers.has(u))),
    mutual: sorted([...following].filter((u) => followers.has(u))),
    fans: sorted([...followers].filter((u) => !following.has(u))),
    newFollowers: prev ? sorted([...followers].filter((u) => !prev.has(u))) : null,
    lostFollowers: prev ? sorted([...prev].filter((u) => !followers.has(u))) : null,
  };
}

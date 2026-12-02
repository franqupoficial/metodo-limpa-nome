import { db } from "../db";
import { latestImport } from "../imports/service";
import { actionStats, recentActionEvents } from "../actions/service";
import { getConnection } from "../connection/service";
import { getRelationships } from "../relationships/service";

export async function getDashboard(userId: string) {
  const [last, reviewGroups, segmentCount, segmentProfiles, activities, actions, events, connection, rel] = await Promise.all([
    latestImport(userId),
    db.reviewItem.groupBy({ by: ["status"], where: { userId, current: true }, _count: true }),
    db.segment.count({ where: { userId } }),
    db.segmentProfile.groupBy({ by: ["status"], where: { segment: { userId } }, _count: true }),
    db.activityLog.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 8 }),
    actionStats(userId),
    recentActionEvents(userId, 8),
    getConnection(userId),
    getRelationships(userId),
  ]);
  const review = Object.fromEntries(reviewGroups.map((g) => [g.status, g._count])) as Record<string, number>;
  const seg = Object.fromEntries(segmentProfiles.map((g) => [g.status, g._count])) as Record<string, number>;
  return {
    lastImport: last
      ? {
          createdAt: last.createdAt,
          followersCount: last.followersCount,
          followingCount: last.followingCount,
          notFollowingBack: last.notFollowingBack,
        }
      : null,
    review: { pending: review.PENDING ?? 0, keep: review.KEEP ?? 0, unfollowed: review.UNFOLLOWED ?? 0 },
    segments: {
      count: segmentCount,
      profiles: Object.values(seg).reduce((a, b) => a + b, 0),
      toFollow: seg.TO_FOLLOW ?? 0,
      followed: seg.FOLLOWED ?? 0,
    },
    activities,
    actions,
    actionEvents: events,
    connection,
    relationships: rel
      ? {
          identified: rel.mutual.length + rel.notFollowingBack.length + rel.fans.length,
          mutual: rel.mutual.length,
          fans: rel.fans.length,
          newFollowers: rel.newFollowers ? rel.newFollowers.length : null,
          lostFollowers: rel.lostFollowers ? rel.lostFollowers.length : null,
          previousImportedAt: rel.previousImportedAt,
        }
      : null,
  };
}

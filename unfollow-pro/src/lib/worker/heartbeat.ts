import { db } from "../db";

export const ONLINE_SECONDS = 90;

export async function beat(workerId: string, jobType?: string) {
  await db.workerHeartbeat.upsert({
    where: { workerId },
    create: { workerId, lastJobType: jobType ?? null, processed: jobType ? 1 : 0 },
    update: { lastSeenAt: new Date(), ...(jobType ? { lastJobType: jobType, processed: { increment: 1 } } : {}) },
  });
}

export async function workerStatus() {
  const workers = await db.workerHeartbeat.findMany({ orderBy: { lastSeenAt: "desc" }, take: 10 });
  const cutoff = Date.now() - ONLINE_SECONDS * 1000;
  return {
    online: workers.filter((w) => w.lastSeenAt.getTime() >= cutoff),
    lastSeenAt: workers[0]?.lastSeenAt ?? null,
    workers,
  };
}

import { db } from "../../src/lib/db";

if (!process.env.DATABASE_URL?.includes("test")) {
  throw new Error("Testes de integração exigem um banco de teste (DATABASE_URL com 'test').");
}

export async function resetDb() {
  await db.$executeRawUnsafe(
    `TRUNCATE "WorkerHeartbeat","ActionEvent","RelationshipAction","ActionBatch","InstagramConnection","ActivityLog","Job","IntegrationState","SegmentProfile","Segment","ReviewItem","ImportBatch","Session","User" CASCADE`,
  );
}

let n = 0;
export async function makeUser() {
  const { registerUser } = await import("../../src/lib/auth/service");
  return registerUser({ name: "Usuário Teste", email: `teste${Date.now()}${n++}@exemplo.test`, password: "senha123" });
}

export { db };

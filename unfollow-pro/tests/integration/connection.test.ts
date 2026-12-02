import { test, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { db, makeUser, resetDb } from "./helpers";
import { completeConnection, connectionConfigured, disconnect, getConnection, refreshConnectionToken, syncConnection } from "../../src/lib/connection/service";
import { decrypt } from "../../src/lib/crypto";
import { handlers } from "../../src/lib/jobs";
import { claimNext, runJob } from "../../src/lib/queue/queue";

// Credenciais de app apenas para o teste; as respostas HTTP da Meta são substituídas por um fetch local.
process.env.INSTAGRAM_APP_ID = "123";
process.env.INSTAGRAM_APP_SECRET = "segredo";
process.env.APP_URL = "https://app.exemplo.test";
process.env.TOKEN_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");

beforeEach(resetDb);
after(() => db.$disconnect());

type Route = (url: URL, init?: RequestInit) => { status?: number; body: unknown };
function fakeFetch(route: Route) {
  const seen: string[] = [];
  const f = async (input: string, init?: RequestInit) => {
    const url = new URL(input);
    seen.push(`${init?.method ?? "GET"} ${url.origin}${url.pathname}`);
    const r = route(url, init);
    return new Response(JSON.stringify(r.body), { status: r.status ?? 200, headers: { "content-type": "application/json" } });
  };
  return { f, seen };
}

const okRoutes: Route = (url) => {
  if (url.pathname === "/oauth/access_token") return { body: { access_token: "curto", user_id: 999, permissions: ["instagram_business_basic"] } };
  if (url.pathname === "/access_token") return { body: { access_token: "longo-1", token_type: "bearer", expires_in: 5184000 } };
  if (url.pathname.endsWith("/me")) return { body: { user_id: "999", username: "MinhaMarca", account_type: "BUSINESS", followers_count: 1520, follows_count: 310, media_count: 42 } };
  if (url.pathname === "/refresh_access_token") return { body: { access_token: "longo-2", expires_in: 5184000 } };
  return { status: 404, body: {} };
};

test("OAuth oficial: troca de código, token de longa duração criptografado e perfil", async () => {
  assert.equal(connectionConfigured().ok, true);
  const u = await makeUser();
  const { f, seen } = fakeFetch(okRoutes);
  const c = await completeConnection(u.id, "codigo", f);
  assert.deepEqual(seen, [
    "POST https://api.instagram.com/oauth/access_token",
    "GET https://graph.instagram.com/access_token",
    "GET https://graph.instagram.com/v23.0/me",
  ]);
  assert.equal(c.username, "minhamarca");
  assert.equal(c.followersCount, 1520);
  assert.notEqual(c.accessTokenEnc, "longo-1");
  assert.equal(decrypt(c.accessTokenEnc), "longo-1");
  const safe = await getConnection(u.id);
  assert.ok(safe && !("accessTokenEnc" in safe), "token nunca sai do servidor");
});

test("sincronização, renovação de token e sessão expirada", async () => {
  const u = await makeUser();
  await completeConnection(u.id, "codigo", fakeFetch(okRoutes).f);
  await syncConnection(u.id, fakeFetch((url) => (url.pathname.endsWith("/me") ? { body: { user_id: "999", username: "minhamarca", followers_count: 1600, follows_count: 300 } } : { status: 404, body: {} })).f);
  assert.equal((await getConnection(u.id))?.followersCount, 1600);

  assert.equal(await refreshConnectionToken(u.id, fakeFetch(okRoutes).f), false, "longe do vencimento: não renova");
  await db.instagramConnection.update({ where: { userId: u.id }, data: { tokenExpiresAt: new Date(Date.now() + 86_400_000) } });
  assert.equal(await refreshConnectionToken(u.id, fakeFetch(okRoutes).f), true);
  assert.equal(decrypt((await db.instagramConnection.findUniqueOrThrow({ where: { userId: u.id } })).accessTokenEnc), "longo-2");

  const expired = fakeFetch(() => ({ status: 400, body: { error: { message: "Error validating access token", type: "OAuthException", code: 190 } } }));
  assert.equal(await syncConnection(u.id, expired.f), null);
  const c = await getConnection(u.id);
  assert.equal(c?.status, "EXPIRED");
  assert.match(c!.lastError!, /access token/);
  assert.ok(await db.activityLog.findFirst({ where: { type: "connection.expired" } }));

  await disconnect(u.id);
  assert.equal(await getConnection(u.id), null);
});

test("limite de uso da API pausa a integração (sem insistir)", async () => {
  const u = await makeUser();
  await completeConnection(u.id, "codigo", fakeFetch(okRoutes).f);
  await db.instagramConnection.update({ where: { userId: u.id }, data: { lastSyncAt: new Date(Date.now() - 7 * 3_600_000) } });
  const original = globalThis.fetch;
  globalThis.fetch = (async () => new Response(JSON.stringify({ error: { message: "Application request limit reached", code: 4 } }), { status: 400 })) as typeof fetch;
  try {
    await handlers["instagram.schedule"]({}, {} as never);
    await db.job.updateMany({ data: { runAt: new Date() } });
    const outcomes: Record<string, string> = {};
    let job;
    while ((job = await claimNext("w"))) outcomes[job.type] = await runJob(job, handlers);
    assert.equal(outcomes["instagram.sync"], "paused");
    const queued = await db.job.findMany({ where: { provider: "meta-instagram-api", status: "QUEUED" } });
    assert.ok(queued.length >= 1, "com a integração pausada, os demais jobs aguardam na fila");
    assert.equal((await db.integrationState.findUniqueOrThrow({ where: { provider: "meta-instagram-api" } })).paused, true);
  } finally {
    globalThis.fetch = original;
  }
});

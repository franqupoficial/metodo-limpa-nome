import { test, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { db, resetDb } from "./helpers";
import {
  AuthError, authenticate, createSession, destroySession, purgeExpiredSessions, registerUser, userFromSessionToken,
} from "../../src/lib/auth/service";

beforeEach(resetDb);
after(() => db.$disconnect());

test("cadastro valida dados, normaliza e-mail e guarda só o hash", async () => {
  await assert.rejects(registerUser({ name: "A", email: "x", password: "1" }));
  await assert.rejects(registerUser({ name: "Ana", email: "ana@ex.test", password: "somenteletras" }));
  const u = await registerUser({ name: "Ana", email: "  ANA@Ex.Test ", password: "senha123" });
  assert.equal(u.email, "ana@ex.test");
  assert.notEqual(u.passwordHash, "senha123");
  assert.match(u.passwordHash, /^\$2[aby]\$12\$/);
  await assert.rejects(registerUser({ name: "Ana", email: "ana@ex.test", password: "senha123" }), AuthError);
});

test("login, sessão por token com hash e logout", async () => {
  await registerUser({ name: "Bia", email: "bia@ex.test", password: "senha123" });
  await assert.rejects(authenticate({ email: "bia@ex.test", password: "errada1" }), /incorretos/);
  await assert.rejects(authenticate({ email: "nao@ex.test", password: "senha123" }), /incorretos/);
  const u = await authenticate({ email: "BIA@ex.test", password: "senha123" });
  const { token } = await createSession(u.id);
  const stored = await db.session.findFirstOrThrow({ where: { userId: u.id } });
  assert.notEqual(stored.tokenHash, token);
  assert.equal((await userFromSessionToken(token))?.email, "bia@ex.test");
  assert.equal(await userFromSessionToken("token-invalido"), null);
  await destroySession(token);
  assert.equal(await userFromSessionToken(token), null);
});

test("bloqueio após tentativas falhas e limpeza de sessões expiradas", async () => {
  const u = await registerUser({ name: "Caio", email: "caio@ex.test", password: "senha123" });
  for (let i = 0; i < 8; i++) await assert.rejects(authenticate({ email: "caio@ex.test", password: "errada1" }));
  await assert.rejects(authenticate({ email: "caio@ex.test", password: "senha123" }), /Muitas tentativas/);

  await db.session.create({ data: { userId: u.id, tokenHash: "x", expiresAt: new Date(Date.now() - 1000) } });
  const { token } = await createSession(u.id);
  assert.equal(await purgeExpiredSessions(), 1);
  assert.ok(await userFromSessionToken(token));
});

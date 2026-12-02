import { db } from "../db";
import { logActivity } from "../activity";
import { decrypt, encrypt, hasEncryptionKey } from "../crypto";
import { appConfig, exchangeCode, fetchProfile, refreshToken, type FetchLike } from "../instagram-api/client";
import { SessionExpiredError } from "../instagram-api/errors";
import { errorMessage } from "../security/redact";

export const META_PROVIDER = "meta-instagram-api";
export const SYNC_EVERY_HOURS = 6;
export const REFRESH_BEFORE_DAYS = 10;

/** A conexão só pode ser oferecida quando o app da Meta e a chave de criptografia estão configurados. */
export function connectionConfigured(): { ok: boolean; missing: string[] } {
  const missing: string[] = [];
  if (!process.env.INSTAGRAM_APP_ID) missing.push("INSTAGRAM_APP_ID");
  if (!process.env.INSTAGRAM_APP_SECRET) missing.push("INSTAGRAM_APP_SECRET");
  if (!process.env.APP_URL) missing.push("APP_URL");
  if (!hasEncryptionKey()) missing.push("TOKEN_ENCRYPTION_KEY");
  return { ok: missing.length === 0, missing };
}

export async function getConnection(userId: string) {
  const c = await db.instagramConnection.findUnique({ where: { userId } });
  if (!c) return null;
  const { accessTokenEnc: _secret, ...safe } = c;
  return safe;
}

/** Conclui o OAuth: troca o código, lê o perfil oficial e salva o token criptografado. */
export async function completeConnection(userId: string, code: string, f: FetchLike = fetch) {
  const cfg = appConfig();
  if (!cfg || !hasEncryptionKey()) throw new Error("Integração com o Instagram não configurada no servidor.");
  const token = await exchangeCode(cfg, code, f);
  const profile = await fetchProfile(token.accessToken, f);
  const data = {
    igUserId: profile.userId || token.userId,
    username: profile.username,
    accountType: profile.accountType,
    status: "CONNECTED" as const,
    accessTokenEnc: encrypt(token.accessToken),
    tokenExpiresAt: token.expiresAt,
    scopes: token.scopes,
    followersCount: profile.followersCount,
    followsCount: profile.followsCount,
    mediaCount: profile.mediaCount,
    lastSyncAt: new Date(),
    lastError: null,
  };
  const conn = await db.instagramConnection.upsert({ where: { userId }, create: { userId, ...data }, update: data });
  await logActivity({ userId, type: "connection.connected", message: `Conta @${conn.username} conectada.` });
  return conn;
}

export async function disconnect(userId: string) {
  const c = await db.instagramConnection.findUnique({ where: { userId } });
  if (!c) return;
  await db.instagramConnection.delete({ where: { userId } });
  await logActivity({ userId, type: "connection.disconnected", message: `Conta @${c.username} desconectada.` });
}

async function markExpired(userId: string, message: string) {
  await db.instagramConnection.update({ where: { userId }, data: { status: "EXPIRED", lastError: errorMessage(message) } });
  await logActivity({ userId, type: "connection.expired", level: "WARN", message: `Sessão do Instagram expirada: reconecte a conta. (${message})` });
}

/** Atualiza os totais oficiais. Token expirado marca a conexão como EXPIRED (sem novas tentativas). */
export async function syncConnection(userId: string, f: FetchLike = fetch) {
  const c = await db.instagramConnection.findUnique({ where: { userId } });
  if (!c || c.status === "EXPIRED") return null;
  try {
    const p = await fetchProfile(decrypt(c.accessTokenEnc), f);
    return await db.instagramConnection.update({
      where: { userId },
      data: {
        username: p.username,
        accountType: p.accountType,
        followersCount: p.followersCount,
        followsCount: p.followsCount,
        mediaCount: p.mediaCount,
        lastSyncAt: new Date(),
        lastError: null,
        status: "CONNECTED",
      },
    });
  } catch (e) {
    if (e instanceof SessionExpiredError) {
      await markExpired(userId, e.message);
      return null;
    }
    await db.instagramConnection.update({ where: { userId }, data: { lastError: errorMessage(e) } });
    throw e;
  }
}

/** Renova tokens que expiram em breve. */
export async function refreshConnectionToken(userId: string, f: FetchLike = fetch) {
  const c = await db.instagramConnection.findUnique({ where: { userId } });
  if (!c || c.status === "EXPIRED") return false;
  if (c.tokenExpiresAt && c.tokenExpiresAt.getTime() - Date.now() > REFRESH_BEFORE_DAYS * 86_400_000) return false;
  try {
    const t = await refreshToken(decrypt(c.accessTokenEnc), f);
    await db.instagramConnection.update({ where: { userId }, data: { accessTokenEnc: encrypt(t.accessToken), tokenExpiresAt: t.expiresAt } });
    return true;
  } catch (e) {
    if (e instanceof SessionExpiredError) {
      await markExpired(userId, e.message);
      return false;
    }
    throw e;
  }
}

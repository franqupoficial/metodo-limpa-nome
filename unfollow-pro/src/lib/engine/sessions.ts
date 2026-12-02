import { db } from "../db";
import { connectionConfigured, META_PROVIDER, syncConnection } from "../connection/service";
import { errorMessage } from "../security/redact";
import type { SessionManager, SessionStatus } from "./types";

async function read(userId: string): Promise<SessionStatus> {
  const cfg = connectionConfigured();
  const c = await db.instagramConnection.findUnique({
    where: { userId },
    select: { username: true, accountType: true, status: true, tokenExpiresAt: true, lastSyncAt: true, lastError: true },
  });
  const daysLeft = c?.tokenExpiresAt ? Math.floor((c.tokenExpiresAt.getTime() - Date.now()) / 86_400_000) : null;
  let state: SessionStatus["state"];
  if (!c) state = cfg.ok ? "absent" : "not_configured";
  else if (c.status === "EXPIRED" || (daysLeft !== null && c.tokenExpiresAt!.getTime() < Date.now())) state = "expired";
  else if (c.status === "ERROR") state = "error";
  else state = "active";
  return {
    provider: META_PROVIDER,
    state,
    account: c?.username ?? null,
    accountType: c?.accountType ?? null,
    tokenExpiresAt: c?.tokenExpiresAt ?? null,
    tokenDaysLeft: daysLeft,
    lastValidatedAt: c?.lastSyncAt ?? null,
    lastError: c?.lastError ?? null,
    missingConfig: cfg.missing,
  };
}

/** Sessão OAuth oficial (Business Login for Instagram). O token fica cifrado e nunca sai do servidor. */
export const metaSessionManager: SessionManager = {
  provider: META_PROVIDER,
  status: read,
  async validate(userId) {
    try {
      await syncConnection(userId);
    } catch {
      // o erro já foi registrado na conexão (lastError) sem segredos
    }
    return read(userId);
  },
  async markExpired(userId, reason) {
    await db.instagramConnection.updateMany({ where: { userId }, data: { status: "EXPIRED", lastError: errorMessage(reason) } });
  },
};

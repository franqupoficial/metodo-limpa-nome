import { mapMetaError, type MetaErrorBody } from "./errors";
import { errorMessage } from "../security/redact";

/**
 * Cliente da API oficial "Instagram API with Instagram Login" (Business Login for Instagram).
 * Disponível apenas para contas profissionais (Business/Creator).
 * O que a API oferece: identidade da conta e totais (followers_count, follows_count, media_count).
 * O que NÃO oferece: listas de seguidores/seguindo e ações de seguir/deixar de seguir.
 * Docs: https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/business-login
 */

export const GRAPH_VERSION = "v23.0";
export const SCOPES = ["instagram_business_basic"];

export interface InstagramAppConfig {
  appId: string;
  appSecret: string;
  redirectUri: string;
}

export function appConfig(): InstagramAppConfig | null {
  const appId = process.env.INSTAGRAM_APP_ID;
  const appSecret = process.env.INSTAGRAM_APP_SECRET;
  const base = process.env.APP_URL;
  if (!appId || !appSecret || !base) return null;
  return { appId, appSecret, redirectUri: `${base.replace(/\/$/, "")}/api/instagram/callback` };
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

async function call<T>(f: FetchLike, url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await f(url, { ...init, signal: AbortSignal.timeout(15_000) });
  } catch (e) {
    throw new Error(`Falha de rede ao acessar a API do Instagram: ${errorMessage(e)}`);
  }
  const text = await res.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  if (!res.ok || (body && typeof body === "object" && "error" in body)) throw mapMetaError(res.status, body as MetaErrorBody);
  return body as T;
}

export function authorizeUrl(cfg: InstagramAppConfig, state: string): string {
  const u = new URL("https://www.instagram.com/oauth/authorize");
  u.searchParams.set("client_id", cfg.appId);
  u.searchParams.set("redirect_uri", cfg.redirectUri);
  u.searchParams.set("response_type", "code");
  u.searchParams.set("scope", SCOPES.join(","));
  u.searchParams.set("state", state);
  u.searchParams.set("enable_fb_login", "0");
  return u.toString();
}

export interface TokenResult {
  accessToken: string;
  expiresAt: Date | null;
  userId: string;
  scopes: string[];
}

/** Troca o código de autorização por token curto e, em seguida, por token de longa duração (60 dias). */
export async function exchangeCode(cfg: InstagramAppConfig, code: string, f: FetchLike = fetch): Promise<TokenResult> {
  const form = new URLSearchParams({
    client_id: cfg.appId,
    client_secret: cfg.appSecret,
    grant_type: "authorization_code",
    redirect_uri: cfg.redirectUri,
    code,
  });
  type Short = { access_token?: string; user_id?: string | number; permissions?: string[] | string; data?: Array<{ access_token: string; user_id: string | number; permissions?: string }> };
  const short = await call<Short>(f, "https://api.instagram.com/oauth/access_token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form.toString(),
  });
  const s = short.data?.[0] ?? short;
  if (!s.access_token) throw new Error("Resposta de token inválida.");
  const perms = typeof s.permissions === "string" ? s.permissions.split(",") : (s.permissions ?? []);

  const long = new URL("https://graph.instagram.com/access_token");
  long.searchParams.set("grant_type", "ig_exchange_token");
  long.searchParams.set("client_secret", cfg.appSecret);
  long.searchParams.set("access_token", s.access_token);
  const l = await call<{ access_token: string; expires_in?: number }>(f, long.toString());
  return {
    accessToken: l.access_token,
    expiresAt: l.expires_in ? new Date(Date.now() + l.expires_in * 1000) : null,
    userId: String(s.user_id ?? ""),
    scopes: perms.map((p) => p.trim()).filter(Boolean),
  };
}

/** Renova um token de longa duração (precisa ter ao menos 24h e estar válido). */
export async function refreshToken(token: string, f: FetchLike = fetch): Promise<{ accessToken: string; expiresAt: Date | null }> {
  const u = new URL("https://graph.instagram.com/refresh_access_token");
  u.searchParams.set("grant_type", "ig_refresh_token");
  u.searchParams.set("access_token", token);
  const r = await call<{ access_token: string; expires_in?: number }>(f, u.toString());
  return { accessToken: r.access_token, expiresAt: r.expires_in ? new Date(Date.now() + r.expires_in * 1000) : null };
}

export interface InstagramProfile {
  userId: string;
  username: string;
  accountType: string | null;
  followersCount: number | null;
  followsCount: number | null;
  mediaCount: number | null;
}

export async function fetchProfile(token: string, f: FetchLike = fetch): Promise<InstagramProfile> {
  const u = new URL(`https://graph.instagram.com/${GRAPH_VERSION}/me`);
  u.searchParams.set("fields", "user_id,username,account_type,followers_count,follows_count,media_count");
  u.searchParams.set("access_token", token);
  type Me = { id?: string; user_id?: string | number; username?: string; account_type?: string; followers_count?: number; follows_count?: number; media_count?: number };
  const me = await call<Me>(f, u.toString());
  if (!me.username) throw new Error("Resposta de perfil inválida.");
  return {
    userId: String(me.user_id ?? me.id ?? ""),
    username: me.username.toLowerCase(),
    accountType: me.account_type ?? null,
    followersCount: typeof me.followers_count === "number" ? me.followers_count : null,
    followsCount: typeof me.follows_count === "number" ? me.follows_count : null,
    mediaCount: typeof me.media_count === "number" ? me.media_count : null,
  };
}

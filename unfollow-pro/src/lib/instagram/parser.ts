import { ImportError, type ListKind, type ParsedFile, type Profile } from "./types";
import { normalizeUsername, profileUrl, usernameFromHref } from "./username";

/**
 * Lê os arquivos oficiais de "Baixar suas informações" do Instagram:
 *  - followers_1.json (followers_2.json, ...) → array de { string_list_data: [{ href, value, timestamp }] }
 *  - following.json → { relationships_following: [{ title, string_list_data: [{ href, value?, timestamp }] }] }
 *  - Equivalentes em HTML (followers_1.html, following.html).
 */

const FOLLOWERS_NAME = /(^|\/)followers(_\d+)?\.(json|html?)$/i;
const FOLLOWING_NAME = /(^|\/)following\.(json|html?)$/i;

/** Classifica pelo nome original do arquivo. Útil para HTML e para filtrar o conteúdo de um ZIP. */
export function kindFromFileName(name: string): ListKind | null {
  if (FOLLOWERS_NAME.test(name)) return "followers";
  if (FOLLOWING_NAME.test(name)) return "following";
  return null;
}

/** Chaves de outras listas do Instagram que não servem para esta análise. */
const OTHER_RELATIONSHIP_KEYS: Record<string, string> = {
  relationships_following_hashtags: "hashtags seguidas",
  relationships_close_friends: "amigos próximos",
  relationships_follow_requests_sent: "solicitações enviadas",
  relationships_follow_requests_received: "solicitações recebidas",
  relationships_permanent_follow_requests: "solicitações recentes",
  relationships_unfollowed_users: "perfis que você deixou de seguir",
  relationships_blocked_users: "contas bloqueadas",
  relationships_restricted_users: "contas restritas",
  relationships_hide_stories_from: "contas ocultas dos stories",
  relationships_dismissed_suggested_users: "sugestões dispensadas",
};

export function parseInstagramFile(name: string, text: string): ParsedFile {
  const trimmed = text.replace(/^﻿/, "").trim();
  if (!trimmed) throw new ImportError(`"${name}" está vazio.`);

  if (trimmed.startsWith("{") || trimmed.startsWith("[")) return parseJson(name, trimmed);
  if (/<html|<a\s/i.test(trimmed)) return parseHtml(name, trimmed);
  throw new ImportError(`"${name}" não é um arquivo JSON ou HTML exportado pelo Instagram.`);
}

// ---------- JSON ----------

interface RawEntry {
  title?: unknown;
  string_list_data?: Array<{ href?: unknown; value?: unknown; timestamp?: unknown }>;
}

function parseJson(name: string, text: string): ParsedFile {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new ImportError(`"${name}" não contém um JSON válido.`);
  }

  let kind: ListKind;
  let entries: unknown;
  if (Array.isArray(data)) {
    kind = "followers";
    entries = data;
  } else if (data && typeof data === "object") {
    const obj = data as Record<string, unknown>;
    if ("relationships_following" in obj) {
      kind = "following";
      entries = obj.relationships_following;
    } else if ("relationships_followers" in obj) {
      kind = "followers";
      entries = obj.relationships_followers;
    } else {
      const other = Object.keys(obj).find((k) => k in OTHER_RELATIONSHIP_KEYS);
      if (other) {
        throw new ImportError(
          `"${name}" é a lista de ${OTHER_RELATIONSHIP_KEYS[other]}. Envie os arquivos de seguidores (followers_1.json) e seguindo (following.json).`,
        );
      }
      throw new ImportError(`"${name}" não tem o formato de seguidores ou seguindo do Instagram.`);
    }
  } else {
    throw new ImportError(`"${name}" não tem o formato de seguidores ou seguindo do Instagram.`);
  }

  if (!Array.isArray(entries)) {
    throw new ImportError(`"${name}" não tem o formato de seguidores ou seguindo do Instagram.`);
  }
  // Um array com itens que não seguem a estrutura oficial indica outro arquivo.
  const looksOfficial = entries.every(
    (e) => e && typeof e === "object" && Array.isArray((e as RawEntry).string_list_data),
  );
  if (!looksOfficial) {
    throw new ImportError(`"${name}" não tem o formato de seguidores ou seguindo do Instagram.`);
  }

  const raw: Array<{ username: string | null; timestamp?: number }> = (entries as RawEntry[]).map((entry) => {
    const item = entry.string_list_data?.[0] ?? {};
    const username =
      normalizeUsername(item.value) ?? normalizeUsername(entry.title) ?? usernameFromHref(item.href);
    const ts = typeof item.timestamp === "number" && item.timestamp > 0 ? item.timestamp : undefined;
    return { username, timestamp: ts };
  });

  return finalize(kind, "json", raw);
}

// ---------- HTML ----------

function parseHtml(name: string, html: string): ParsedFile {
  const kind = kindFromFileName(name) ?? kindFromHtmlTitle(html);
  if (!kind) {
    throw new ImportError(
      `Não foi possível identificar se "${name}" é a lista de seguidores ou de seguindo. Mantenha o nome original do arquivo (followers_1.html ou following.html).`,
    );
  }
  const raw: Array<{ username: string | null }> = [];
  const anchor = /<a\b[^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*>/gi;
  let m: RegExpExecArray | null;
  while ((m = anchor.exec(html))) {
    const href = m[1].replace(/&amp;/g, "&");
    if (!/instagram\.com/i.test(href)) continue;
    raw.push({ username: usernameFromHref(href) });
  }
  if (raw.length === 0) {
    throw new ImportError(`"${name}" não contém perfis do Instagram.`);
  }
  return finalize(kind, "html", raw);
}

function kindFromHtmlTitle(html: string): ListKind | null {
  const title = /<title>([^<]*)<\/title>/i.exec(html)?.[1]?.trim().toLowerCase() ?? "";
  if (/^(followers|seguidores)$/.test(title)) return "followers";
  if (/^(following|seguindo)$/.test(title)) return "following";
  return null;
}

// ---------- comum ----------

function finalize(
  kind: ListKind,
  format: "json" | "html",
  raw: Array<{ username: string | null; timestamp?: number }>,
): ParsedFile {
  const seen = new Set<string>();
  const profiles: Profile[] = [];
  let duplicatesInFile = 0;
  let invalidEntries = 0;
  for (const r of raw) {
    if (!r.username) {
      invalidEntries++;
      continue;
    }
    if (seen.has(r.username)) {
      duplicatesInFile++;
      continue;
    }
    seen.add(r.username);
    profiles.push({ username: r.username, href: profileUrl(r.username), ...(r.timestamp ? { timestamp: r.timestamp } : {}) });
  }
  return { kind, format, profiles, duplicatesInFile, invalidEntries };
}

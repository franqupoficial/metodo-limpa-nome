// Usernames do Instagram: 1–30 caracteres, letras, números, ponto e sublinhado.
const USERNAME_RE = /^[a-z0-9._]{1,30}$/;

const RESERVED_PATHS = new Set(["_u", "accounts", "explore", "p", "reel", "reels", "stories", "direct", "about", "legal"]);

export function normalizeUsername(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const u = raw.trim().replace(/^@/, "").toLowerCase();
  return USERNAME_RE.test(u) ? u : null;
}

/** Extrai o username de links como https://www.instagram.com/fulano ou https://www.instagram.com/_u/fulano. */
export function usernameFromHref(href: unknown): string | null {
  if (typeof href !== "string") return null;
  let url: URL;
  try {
    url = new URL(href.trim());
  } catch {
    return null;
  }
  if (!/(^|\.)instagram\.com$/i.test(url.hostname)) return null;
  const parts = url.pathname.split("/").filter(Boolean);
  if (parts[0] === "_u") parts.shift();
  const candidate = parts[0];
  if (!candidate || RESERVED_PATHS.has(candidate.toLowerCase())) return null;
  return normalizeUsername(decodeURIComponent(candidate));
}

export function profileUrl(username: string): string {
  return `https://www.instagram.com/${username}/`;
}

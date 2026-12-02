/**
 * Remove segredos de textos que vão para logs, erros persistidos e mensagens:
 * tokens de acesso, segredos de app, códigos OAuth, senhas, cookies e cabeçalhos Authorization.
 */
const PATTERNS: Array<[RegExp, string]> = [
  [/((?:access_token|client_secret|refresh_token|fb_exchange_token|code|token|password|senha|sessionid|csrftoken)=)[^&\s"']+/gi, "$1[REDACTED]"],
  [/("(?:access_token|client_secret|refresh_token|token|password|senha|accessTokenEnc|cookie)"\s*:\s*")[^"]*/gi, "$1[REDACTED]"],
  [/(Bearer\s+)[A-Za-z0-9._~+/=-]+/gi, "$1[REDACTED]"],
  [/(cookie:\s*)[^\n]+/gi, "$1[REDACTED]"],
  // Tokens do Instagram/Meta (prefixos IG.../EAA...) longos
  [/\b(?:IG[A-Za-z0-9]{2}|EAA)[A-Za-z0-9_-]{20,}\b/g, "[REDACTED_TOKEN]"],
  // Segredos cifrados pelo app (v1.iv.tag.data)
  [/\bv1\.[A-Za-z0-9+/=]{8,}\.[A-Za-z0-9+/=]{8,}\.[A-Za-z0-9+/=]{4,}/g, "[REDACTED_SECRET]"],
];

export function redact(text: string): string {
  let out = text;
  for (const [re, rep] of PATTERNS) out = out.replace(re, rep);
  return out;
}

export function redactJson<T>(value: T): T {
  return JSON.parse(redact(JSON.stringify(value ?? null))) as T;
}

export function errorMessage(e: unknown): string {
  return redact(e instanceof Error ? e.message : String(e)).slice(0, 1000);
}

import { normalizeUsername, usernameFromHref } from "./username";

const HEADER = /^(username|usuario|usuário|perfil|profile|seguindo_desde)$/i;

export interface UsernameListResult {
  usernames: string[];
  invalid: string[];
  duplicates: number;
}

function toUsername(rawToken: string): string | null {
  const token = rawToken.trim().replace(/^"|"$/g, "");
  if (!token) return null;
  return /instagram\.com/i.test(token)
    ? usernameFromHref(token.startsWith("http") ? token : `https://${token}`)
    : normalizeUsername(token);
}

/**
 * Lê usernames de texto colado ou de arquivos CSV/TXT.
 *  - CSV com cabeçalho (1ª coluna "username"/"perfil", como os exportados pelo UNFOLLOW PRO):
 *    apenas a primeira coluna de cada linha é lida; as demais colunas (status, datas, notas) são ignoradas.
 *  - Qualquer outro texto: todos os itens separados por linha, espaço, vírgula, ponto e vírgula ou tab.
 * Aceita "@usuario", "usuario" e links do Instagram.
 */
export function parseUsernameList(text: string, maxItems = 5000): UsernameListResult {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const firstCell = lines[0]?.split(/[;,\t]/)[0]?.trim().replace(/^"|"$/g, "") ?? "";
  const csvMode = HEADER.test(firstCell);

  const seen = new Set<string>();
  const usernames: string[] = [];
  const invalid: string[] = [];
  let duplicates = 0;

  const push = (u: string) => {
    if (seen.has(u)) {
      duplicates++;
      return;
    }
    seen.add(u);
    usernames.push(u);
  };

  for (const [i, line] of lines.entries()) {
    if (csvMode) {
      if (i === 0) continue;
      const cell = line.split(/[;,\t]/)[0];
      const u = toUsername(cell);
      if (u) push(u);
      else invalid.push(cell.slice(0, 60));
    } else {
      for (const token of line.split(/[\s,;]+/)) {
        if (!token || HEADER.test(token)) continue;
        const u = toUsername(token);
        if (u) push(u);
        else invalid.push(token.slice(0, 60));
        if (usernames.length >= maxItems) break;
      }
    }
    if (usernames.length >= maxItems) break;
  }
  return { usernames, invalid, duplicates };
}

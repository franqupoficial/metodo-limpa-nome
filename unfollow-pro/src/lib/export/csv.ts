import type { Profile } from "../instagram/types";

/** Separador ";" abre corretamente no Excel em português; Google Sheets detecta automaticamente. */
const SEP = ";";

function cell(value: string): string {
  // Evita injeção de fórmulas ao abrir o CSV em planilhas.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[";\n\r,]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function formatDate(timestamp?: number): string {
  if (!timestamp) return "";
  const d = new Date(timestamp * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

/** CSV genérico: cabeçalho + linhas, com escape e BOM para o Excel reconhecer UTF-8. */
export function rowsToCsv(header: string[], rows: string[][]): string {
  const lines = [header.join(SEP), ...rows.map((r) => r.map(cell).join(SEP))];
  return "﻿" + lines.join("\r\n") + "\r\n";
}

export function profilesToCsv(profiles: Profile[]): string {
  return rowsToCsv(
    ["username", "perfil", "seguindo_desde"],
    profiles.map((p) => [p.username, p.href, formatDate(p.timestamp)]),
  );
}

export function csvFileName(kind = "nao-seguem-de-volta", date = new Date()): string {
  return `unfollow-pro_${kind}_${date.toISOString().slice(0, 10)}.csv`;
}

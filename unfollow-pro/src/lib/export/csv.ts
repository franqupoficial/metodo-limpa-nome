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

export function profilesToCsv(profiles: Profile[]): string {
  const header = ["username", "perfil", "seguindo_desde"].join(SEP);
  const rows = profiles.map((p) => [p.username, p.href, formatDate(p.timestamp)].map(cell).join(SEP));
  // BOM para o Excel reconhecer UTF-8.
  return "﻿" + [header, ...rows].join("\r\n") + "\r\n";
}

export function csvFileName(date = new Date()): string {
  const iso = date.toISOString().slice(0, 10);
  return `unfollow-pro_nao-seguem-de-volta_${iso}.csv`;
}

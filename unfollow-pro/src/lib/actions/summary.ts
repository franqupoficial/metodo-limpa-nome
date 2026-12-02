import type { SubmitResult } from "./service";

/** Mensagem legível do resultado de uma submissão de ações. */
export function describeSubmit(r: SubmitResult, verb: string): string {
  const parts = [`${r.created} perfil(is) adicionado(s) à fila para ${verb}`];
  if (r.duplicates.length) parts.push(`${r.duplicates.length} já estavam na fila`);
  if (r.conflicts.length) parts.push(`${r.conflicts.length} com ação oposta em andamento`);
  if (r.alreadyDone.length) parts.push(`${r.alreadyDone.length} já refletido(s) na última importação`);
  if (r.invalid.length) parts.push(`${r.invalid.length} inválido(s)`);
  return parts.join(" · ") + ".";
}

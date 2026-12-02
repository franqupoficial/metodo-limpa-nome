/** Administradores do sistema (monitoramento da fila), definidos por e-mail em ADMIN_EMAILS (separados por vírgula). */
export function isAdmin(email: string): boolean {
  const list = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  return list.includes(email.toLowerCase());
}

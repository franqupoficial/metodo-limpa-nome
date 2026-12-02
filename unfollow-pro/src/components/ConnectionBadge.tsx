import { Badge } from "./ui";

export function ConnectionBadge({ status, configured }: { status?: "CONNECTED" | "EXPIRED" | "ERROR" | null; configured: boolean }) {
  if (status === "CONNECTED") return <Badge tone="green">Conectada</Badge>;
  if (status === "EXPIRED") return <Badge tone="amber">Sessão expirada</Badge>;
  if (status === "ERROR") return <Badge tone="red">Erro</Badge>;
  if (!configured) return <Badge tone="neutral">Não configurada</Badge>;
  return <Badge tone="neutral">Desconectada</Badge>;
}

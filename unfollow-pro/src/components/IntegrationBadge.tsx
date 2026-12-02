import type { IntegrationStatus } from "@/lib/integrations/registry";
import { Badge } from "./ui";

export function IntegrationBadge({ status }: { status: IntegrationStatus }) {
  if (status === "active") return <Badge tone="green">Ativa</Badge>;
  if (status === "requires_approval") return <Badge tone="amber">Requer aprovação</Badge>;
  if (status === "not_configured") return <Badge tone="amber">Não configurada</Badge>;
  return <Badge tone="neutral">Indisponível</Badge>;
}

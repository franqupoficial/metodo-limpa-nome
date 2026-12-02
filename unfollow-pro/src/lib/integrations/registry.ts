/**
 * Registro das integrações e do que cada uma pode fazer OFICIALMENTE.
 * É a fonte de verdade exibida no app: nenhuma tela oferece uma ação automática que não esteja aqui.
 *
 * Situação na documentação da Meta (dez/2026):
 *  - "Instagram API with Instagram Login" (contas Business/Creator): identidade e TOTAIS
 *    (followers_count, follows_count). Não há listas de seguidores/seguindo nem endpoints de follow/unfollow.
 *  - Hashtag Search exige Facebook Login + aprovação "Public Content Access" e retorna publicações, não perfis.
 */
import { connectionConfigured } from "../connection/service";
import { executorFor } from "./actions";

export type Capability = "follow_lists" | "account_metrics" | "follow" | "unfollow" | "profile_discovery";

export const CAPABILITY_LABEL: Record<Capability, string> = {
  follow_lists: "Listas de seguidores e seguindo",
  account_metrics: "Totais oficiais da conta (seguidores/seguindo)",
  follow: "Seguir perfis",
  unfollow: "Deixar de seguir",
  profile_discovery: "Descoberta de perfis por nicho",
};

export type IntegrationStatus = "active" | "not_configured" | "unavailable" | "requires_approval";

export interface IntegrationDescriptor {
  key: string;
  name: string;
  status: IntegrationStatus;
  capabilities: Capability[];
  description: string;
  docsUrl?: string;
}

export function getIntegrations(): IntegrationDescriptor[] {
  const meta = connectionConfigured();
  const autoFollow = executorFor("FOLLOW");
  const autoUnfollow = executorFor("UNFOLLOW");
  return [
    {
      key: "file-export",
      name: "Arquivos oficiais do Instagram",
      status: "active",
      capabilities: ["follow_lists"],
      description: "Listas completas lidas dos arquivos de “Baixar suas informações”. Funciona para qualquer tipo de conta, sem senha.",
    },
    {
      key: "meta-instagram-api",
      name: "App oficial da Meta (Business Login for Instagram)",
      status: meta.ok ? "active" : "not_configured",
      capabilities: meta.ok ? ["account_metrics"] : [],
      description: meta.ok
        ? "Configurado no servidor: permite conectar contas Business/Creator e sincronizar os totais oficiais. O estado da SUA conexão aparece acima. Não fornece listas nem follow/unfollow."
        : `Requer configuração no servidor: ${meta.missing.join(", ")}. Disponível apenas para contas Business/Creator.`,
      docsUrl: "https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/business-login",
    },
    {
      key: "manual",
      name: "Execução assistida",
      status: "active",
      capabilities: [...(autoFollow ? [] : ["follow" as const]), ...(autoUnfollow ? [] : ["unfollow" as const])],
      description: "Fila de ações executadas por você no Instagram com o assistente do app; a próxima importação confirma cada ação.",
    },
    {
      key: "automatic-actions",
      name: "Follow/unfollow automático",
      status: autoFollow || autoUnfollow ? "active" : "unavailable",
      capabilities: [...(autoFollow ? ["follow" as const] : []), ...(autoUnfollow ? ["unfollow" as const] : [])],
      description:
        autoFollow || autoUnfollow
          ? "Executado pelo worker por integração autorizada."
          : "Não existe endpoint oficial do Instagram para seguir/deixar de seguir. O motor (fila, worker, tentativas, pausa e logs) está pronto para um executor autorizado.",
    },
    {
      key: "meta-hashtag-search",
      name: "Busca por hashtag (Meta)",
      status: "requires_approval",
      capabilities: [],
      description: "Exige aprovação da Meta (Public Content Access), limite de 30 hashtags por semana e retorna publicações, não perfis.",
      docsUrl: "https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-facebook-login/hashtag-search",
    },
  ];
}

/** Integração ativa que oferece a capacidade (automática tem prioridade sobre manual). */
export function providerFor(capability: Capability): IntegrationDescriptor | null {
  const active = getIntegrations().filter((i) => i.status === "active" && i.capabilities.includes(capability));
  return active.find((i) => i.key !== "manual") ?? active[0] ?? null;
}

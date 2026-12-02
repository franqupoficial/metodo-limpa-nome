/**
 * Registro das integrações e do que cada uma pode fazer OFICIALMENTE.
 * É a fonte de verdade exibida no dashboard: nenhuma tela oferece uma ação que não esteja aqui como disponível.
 *
 * Situação verificada na documentação da Meta (dez/2026):
 *  - A API oficial (Instagram API com Instagram Login) só atende contas Business/Creator e expõe
 *    apenas os TOTAIS (followers_count, follows_count) — não as listas de seguidores/seguindo.
 *  - Não existe endpoint oficial para seguir ou deixar de seguir.
 *  - Hashtag Search exige Facebook Login + aprovação "Public Content Access" e retorna publicações, não perfis.
 * Por isso a API da Meta NÃO foi implementada: ela não entrega os recursos de que o produto precisa.
 */

export type Capability = "follow_lists" | "follow" | "unfollow" | "profile_discovery";

export const CAPABILITY_LABEL: Record<Capability, string> = {
  follow_lists: "Listas de seguidores e seguindo",
  follow: "Seguir perfis",
  unfollow: "Deixar de seguir",
  profile_discovery: "Descoberta de perfis por nicho",
};

export type IntegrationStatus = "active" | "unavailable" | "requires_approval";

export interface IntegrationDescriptor {
  key: string;
  name: string;
  status: IntegrationStatus;
  capabilities: Capability[];
  description: string;
  docsUrl?: string;
}

export const INTEGRATIONS: IntegrationDescriptor[] = [
  {
    key: "file-export",
    name: "Arquivos oficiais do Instagram",
    status: "active",
    capabilities: ["follow_lists"],
    description:
      "Listas lidas dos arquivos de “Baixar suas informações”. Funciona para qualquer tipo de conta, sem senha.",
  },
  {
    key: "manual",
    name: "Execução manual assistida",
    status: "active",
    capabilities: ["follow", "unfollow"],
    description:
      "Você segue ou deixa de seguir no próprio Instagram e registra a decisão aqui. A próxima importação confirma o resultado.",
  },
  {
    key: "meta-instagram-api",
    name: "API oficial do Instagram (Meta)",
    status: "unavailable",
    capabilities: [],
    description:
      "Não oferece listas de seguidores/seguindo nem ações de seguir/deixar de seguir. Não implementada por não entregar esses recursos.",
    docsUrl: "https://developers.facebook.com/documentation/instagram-platform/overview",
  },
  {
    key: "meta-hashtag-search",
    name: "Busca por hashtag (Meta)",
    status: "requires_approval",
    capabilities: [],
    description:
      "Exige aprovação da Meta (Public Content Access), limite de 30 hashtags por semana e retorna publicações, não perfis. Avaliar para descoberta de nicho.",
    docsUrl: "https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-facebook-login/hashtag-search",
  },
];

/** Integração ativa que oferece a capacidade, se houver. */
export function providerFor(capability: Capability): IntegrationDescriptor | null {
  return INTEGRATIONS.find((i) => i.status === "active" && i.capabilities.includes(capability)) ?? null;
}

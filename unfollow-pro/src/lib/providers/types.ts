/**
 * Camada de provedores de dados de relacionamentos. Cada provedor declara exatamente o que fornece:
 *  - "complete": lista completa de usernames;
 *  - "counts_only": apenas o total;
 *  - "none": nada.
 * Novos provedores autorizados são adicionados em `providers/index.ts` sem alterar análise, ações ou UI.
 */
export type Coverage = "complete" | "counts_only" | "none";

export interface ProviderAvailability {
  available: boolean;
  /** Motivo quando indisponível (configuração faltando, conta não conectada, etc.). */
  reason: string | null;
}

export interface ProviderStatus {
  key: string;
  name: string;
  coverage: { followers: Coverage; following: Coverage };
  /** Sincroniza sozinho (worker), sem ação do usuário. */
  automatic: boolean;
  availability: ProviderAvailability;
  lastSyncAt: Date | null;
  /** Números da última leitura, quando houver. */
  followers: number | null;
  following: number | null;
}

export interface SyncResult {
  ok: boolean;
  message: string;
}

export interface RelationshipDataProvider {
  key: string;
  name: string;
  coverage: { followers: Coverage; following: Coverage };
  automatic: boolean;
  status(userId: string): Promise<ProviderStatus>;
  /** Sincronização automática (somente provedores automáticos). */
  sync?(userId: string): Promise<SyncResult>;
}

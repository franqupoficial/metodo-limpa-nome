/**
 * Contrato para executores AUTOMATIZADOS de follow/unfollow.
 *
 * Hoje não há nenhum executor registrado, porque não existe meio oficial para isso. As ações são
 * manuais (o usuário age no Instagram e registra no app). Quando houver uma integração autorizada:
 *  1. implemente `RelationshipActionExecutor` em `integrations/<provedor>/`;
 *  2. registre-o em `EXECUTORS` e no `INTEGRATIONS` (registry.ts) com status "active";
 *  3. as ações passam a ser enfileiradas como jobs `relationship.action` com `provider = executor.key`,
 *     herdando novas tentativas, logs e a pausa automática diante de limites ou restrições (lib/queue).
 */

export type RelationshipActionType = "follow" | "unfollow";

export interface RelationshipAction {
  type: RelationshipActionType;
  userId: string;
  username: string;
}

export interface RelationshipActionExecutor {
  key: string;
  supports: RelationshipActionType[];
  /**
   * Deve lançar `RestrictionError` (lib/queue/errors) diante de limite de uso, bloqueio ou permissão
   * revogada — isso pausa a integração inteira. Nunca deve tentar contornar limites.
   */
  execute(action: RelationshipAction): Promise<void>;
}

const EXECUTORS: RelationshipActionExecutor[] = [];

export function executorFor(type: RelationshipActionType): RelationshipActionExecutor | null {
  return EXECUTORS.find((e) => e.supports.includes(type)) ?? null;
}

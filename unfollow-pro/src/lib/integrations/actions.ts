/**
 * Contrato para executores AUTOMATIZADOS de follow/unfollow.
 *
 * Nenhum executor está registrado em produção: não existe endpoint oficial do Instagram para seguir
 * ou deixar de seguir. Por isso as ações são criadas em modo MANUAL (o usuário executa no Instagram
 * com o assistente do app e a próxima importação confirma).
 *
 * Quando houver um meio autorizado:
 *  1. implemente `RelationshipActionExecutor` em `integrations/<provedor>/`;
 *  2. chame `registerExecutor()` na inicialização (web e worker) e descreva-o em `registry.ts`;
 *  3. novas ações passam a ser AUTOMATIC e são processadas pelo worker (jobs `relationship.action`),
 *     com tentativas controladas, pausa/retomada, cancelamento, logs e confirmação.
 */

export type RelationshipActionType = "FOLLOW" | "UNFOLLOW";

export interface RelationshipActionInput {
  actionId: string;
  type: RelationshipActionType;
  userId: string;
  username: string;
}

export interface RelationshipActionExecutor {
  key: string;
  supports: RelationshipActionType[];
  /**
   * Executa a ação de forma idempotente. Lance:
   *  - `SessionExpiredError` (instagram-api/errors) se a sessão autorizada expirou;
   *  - `RestrictionError` (queue/errors) diante de limite, bloqueio ou verificação — pausa a integração;
   *  - `FatalJobError` para erros definitivos.
   * Nunca tente contornar limites ou verificações.
   */
  execute(action: RelationshipActionInput): Promise<void>;
}

const EXECUTORS: RelationshipActionExecutor[] = [];

export function registerExecutor(executor: RelationshipActionExecutor) {
  if (!EXECUTORS.some((e) => e.key === executor.key)) EXECUTORS.push(executor);
}

export function unregisterExecutor(key: string) {
  const i = EXECUTORS.findIndex((e) => e.key === key);
  if (i >= 0) EXECUTORS.splice(i, 1);
}

export function executorFor(type: RelationshipActionType): RelationshipActionExecutor | null {
  return EXECUTORS.find((e) => e.supports.includes(type)) ?? null;
}

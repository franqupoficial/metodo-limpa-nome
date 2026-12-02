import type { Profile } from "../instagram/types";

/**
 * Contrato para fontes de dados de relacionamentos.
 *
 * Hoje existe apenas a importação de arquivos oficiais (`file-export`), processada no navegador.
 * Futuras integrações autorizadas (ex.: API oficial da Meta com OAuth) devem implementar esta
 * mesma interface, entregando listas de `Profile` — a análise (`lib/analysis`) e a exportação
 * (`lib/export`) não precisam mudar.
 *
 * Regra do produto: nenhuma fonte pode pedir ou armazenar a senha do Instagram.
 */
export interface RelationshipData {
  followers: Profile[];
  following: Profile[];
  /** Origem dos dados, exibida ao usuário. */
  source: SourceKind;
}

export type SourceKind = "file-export";

export interface RelationshipSource<Input> {
  kind: SourceKind;
  label: string;
  load(input: Input): Promise<RelationshipData>;
}

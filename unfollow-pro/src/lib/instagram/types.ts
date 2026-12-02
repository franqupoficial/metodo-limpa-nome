/** Tipo de lista presente em um arquivo exportado pelo Instagram. */
export type ListKind = "followers" | "following";

export const LIST_LABEL: Record<ListKind, string> = {
  followers: "Seguidores",
  following: "Seguindo",
};

/** Um perfil lido de um arquivo oficial. Nenhum campo é inventado: o que não existe no arquivo fica ausente. */
export interface Profile {
  username: string;
  href: string;
  /** Data (Unix, segundos) informada pelo Instagram, quando presente no arquivo. */
  timestamp?: number;
}

export interface ParsedFile {
  kind: ListKind;
  format: "json" | "html";
  profiles: Profile[];
  /** Usernames repetidos dentro do próprio arquivo (descartados). */
  duplicatesInFile: number;
  /** Registros sem um username válido (descartados). */
  invalidEntries: number;
}

/** Erro de validação com mensagem pronta para o usuário. */
export class ImportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ImportError";
  }
}

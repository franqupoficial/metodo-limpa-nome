import { parseInstagramFile } from "../instagram/parser";
import { ImportError, LIST_LABEL, type ListKind, type ParsedFile } from "../instagram/types";
import type { SourceFile } from "./sources";

export interface ImportedFile extends ParsedFile {
  id: string;
  name: string;
  /** Impressão digital do conteúdo, usada para rejeitar arquivos repetidos. */
  fingerprint: string;
}

export interface ImportState {
  files: ImportedFile[];
}

export const emptyImportState: ImportState = { files: [] };

export interface ImportOutcome {
  state: ImportState;
  errors: string[];
  warnings: string[];
}

/** Impressão digital do conteúdo normalizado (dois hashes FNV-1a 32 bits + tamanho). Rápido e síncrono. */
export function fingerprint(text: string): string {
  const normalized = text.replace(/^\uFEFF/, "").trim();
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193 ^ 0x9e3779b9;
  for (let i = 0; i < normalized.length; i++) {
    const c = normalized.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 ^ c, 0x5bd1e995);
  }
  return `${(h1 >>> 0).toString(16)}${(h2 >>> 0).toString(16)}:${normalized.length}`;
}

let counter = 0;
const nextId = () => `f${Date.now().toString(36)}${(counter++).toString(36)}`;

/**
 * Valida e adiciona arquivos ao estado atual, sem efeitos colaterais.
 * Regras:
 *  - arquivo inválido → erro, não é adicionado;
 *  - conteúdo idêntico a um arquivo já importado → erro de duplicado;
 *  - "seguindo" é um arquivo único na exportação; um segundo arquivo diferente é rejeitado
 *    para evitar misturar exportações de contas ou datas diferentes;
 *  - "seguidores" pode vir dividido (followers_1, followers_2, ...).
 */
export function addSources(state: ImportState, sources: SourceFile[]): ImportOutcome {
  const files = [...state.files];
  const errors: string[] = [];
  const warnings: string[] = [];

  for (const src of sources) {
    try {
      const fp = fingerprint(src.text);
      const dup = files.find((f) => f.fingerprint === fp);
      if (dup) throw new ImportError(`"${src.name}" é duplicado: o mesmo conteúdo já foi importado em "${dup.name}".`);

      const parsed = parseInstagramFile(src.name, src.text);
      if (parsed.kind === "following") {
        const existing = files.find((f) => f.kind === "following");
        if (existing) {
          throw new ImportError(
            `"${src.name}" foi ignorado: já existe uma lista de seguindo ("${existing.name}"). Remova-a para importar outra.`,
          );
        }
      }
      if (parsed.profiles.length === 0 && parsed.invalidEntries === 0) {
        warnings.push(`"${src.name}" (${LIST_LABEL[parsed.kind]}) não contém nenhum perfil.`);
      }
      if (parsed.invalidEntries > 0) {
        warnings.push(`${parsed.invalidEntries} registro(s) sem username válido foram ignorados em "${src.name}".`);
      }
      files.push({ ...parsed, id: nextId(), name: src.name, fingerprint: fp });
    } catch (e) {
      errors.push(e instanceof ImportError ? e.message : `Não foi possível processar "${src.name}".`);
    }
  }
  return { state: { files }, errors, warnings };
}

export function removeFile(state: ImportState, id: string): ImportState {
  return { files: state.files.filter((f) => f.id !== id) };
}

export function filesOf(state: ImportState, kind: ListKind): ImportedFile[] {
  return state.files.filter((f) => f.kind === kind);
}

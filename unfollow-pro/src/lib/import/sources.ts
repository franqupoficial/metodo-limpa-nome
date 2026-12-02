import { unzipSync } from "fflate";
import { ImportError } from "../instagram/types";
import { kindFromFileName } from "../instagram/parser";

/** Conteúdo bruto de um arquivo candidato, já extraído de ZIP quando for o caso. */
export interface SourceFile {
  /** Nome exibido ao usuário (inclui o ZIP de origem, quando houver). */
  name: string;
  text: string;
}

const MAX_FILE_BYTES = 50 * 1024 * 1024; // 50 MB por arquivo de lista
const MAX_ZIP_BYTES = 2 * 1024 * 1024 * 1024; // 2 GB: exportações completas podem ser grandes

export function isZipName(name: string): boolean {
  return /\.zip$/i.test(name);
}

export function isSupportedName(name: string): boolean {
  return /\.(json|html?|zip)$/i.test(name);
}

const decoder = new TextDecoder("utf-8");

/**
 * Extrai de um ZIP apenas os arquivos de seguidores e seguindo.
 * Os demais arquivos da exportação nem chegam a ser descompactados.
 */
export function extractFromZip(zipName: string, bytes: Uint8Array): SourceFile[] {
  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(bytes, {
      filter: (f) => kindFromFileName(f.name) !== null && f.originalSize <= MAX_FILE_BYTES,
    });
  } catch {
    throw new ImportError(`"${zipName}" não é um arquivo ZIP válido.`);
  }
  const files = Object.entries(entries)
    .filter(([path]) => !path.split("/").some((p) => p.startsWith("__MACOSX") || p.startsWith("._")))
    .map(([path, data]) => ({ name: `${zipName} › ${path.split("/").pop()}`, text: decoder.decode(data) }));
  if (files.length === 0) {
    throw new ImportError(
      `"${zipName}" não contém os arquivos de seguidores e seguindo. Na exportação do Instagram, inclua "Seguidores e seguindo".`,
    );
  }
  return files;
}

/** Lê arquivos escolhidos no navegador (JSON, HTML ou ZIP). Erros por arquivo não interrompem os demais. */
export async function readBrowserFiles(
  files: File[],
): Promise<{ sources: SourceFile[]; errors: string[] }> {
  const sources: SourceFile[] = [];
  const errors: string[] = [];
  for (const file of files) {
    try {
      if (!isSupportedName(file.name)) {
        throw new ImportError(`"${file.name}" não é suportado. Envie arquivos .json, .html ou o .zip da exportação.`);
      }
      if (isZipName(file.name)) {
        if (file.size > MAX_ZIP_BYTES) throw new ImportError(`"${file.name}" é grande demais.`);
        sources.push(...extractFromZip(file.name, new Uint8Array(await file.arrayBuffer())));
      } else {
        if (file.size > MAX_FILE_BYTES) throw new ImportError(`"${file.name}" é grande demais (máx. 50 MB).`);
        sources.push({ name: file.name, text: await file.text() });
      }
    } catch (e) {
      errors.push(e instanceof ImportError ? e.message : `Não foi possível ler "${file.name}".`);
    }
  }
  return { sources, errors };
}

"use client";

import type { ImportedFile } from "@/lib/import/session";
import { LIST_LABEL, type ListKind } from "@/lib/instagram/types";

interface Props {
  files: ImportedFile[];
  onRemove: (id: string) => void;
}

const nf = new Intl.NumberFormat("pt-BR");

export function ImportPanel({ files, onRemove }: Props) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {(["followers", "following"] as ListKind[]).map((kind) => {
        const list = files.filter((f) => f.kind === kind);
        const ok = list.length > 0;
        return (
          <div key={kind} className="min-w-0 rounded-2xl border border-line bg-panel-2 p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium">{LIST_LABEL[kind]}</h3>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs ${
                  ok ? "bg-accent-soft text-accent" : "bg-white/5 text-muted"
                }`}
              >
                {ok ? "Importado" : "Pendente"}
              </span>
            </div>
            {ok ? (
              <ul className="mt-3 space-y-2">
                {list.map((f) => (
                  <li key={f.id} className="flex items-center justify-between gap-3 text-sm">
                    <div className="min-w-0">
                      <p className="truncate text-white/90" title={f.name}>
                        {f.name}
                      </p>
                      <p className="text-xs text-muted">
                        {nf.format(f.profiles.length)} perfis · {f.format.toUpperCase()}
                        {f.duplicatesInFile > 0 && ` · ${nf.format(f.duplicatesInFile)} repetidos ignorados`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemove(f.id)}
                      aria-label={`Remover ${f.name}`}
                      className="shrink-0 rounded-lg px-2 py-1 text-xs text-muted hover:bg-white/5 hover:text-white"
                    >
                      Remover
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-muted">
                {kind === "followers" ? "followers_1.json (ou .html)" : "following.json (ou .html)"}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}

"use client";

import { useActionState, useState, useTransition } from "react";
import { createPresetAction, createSegmentAction } from "@/app/(app)/segmentos/actions";
import { btn, input } from "../ui";

export function NewSegment({ presets }: { presets: Array<{ key: string; name: string; description: string }> }) {
  const [state, action, pending] = useActionState(createSegmentAction, { ok: true } as Awaited<ReturnType<typeof createSegmentAction>>);
  const [presetError, setPresetError] = useState<string | null>(null);
  const [creating, start] = useTransition();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_1.2fr]">
      <form action={action} className="space-y-3 rounded-2xl border border-line bg-panel p-5">
        <h2 className="font-medium">Novo segmento</h2>
        <input name="name" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={60} placeholder="Nome (ex.: Clínicas em SP)" className={input} />
        <input name="description" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={300} placeholder="Descrição (opcional)" className={input} />
        {!state.ok && <p className="text-sm text-red-300">{state.error}</p>}
        <button disabled={pending} className={btn.primary}>
          {pending ? "Criando…" : "Criar segmento"}
        </button>
      </form>
      <div className="rounded-2xl border border-line bg-panel p-5">
        <h2 className="font-medium">Segmentos sugeridos</h2>
        {presets.length === 0 ? (
          <p className="mt-3 text-sm text-muted">Todos os segmentos sugeridos já foram criados.</p>
        ) : (
          <div className="mt-3 flex flex-wrap gap-2">
            {presets.map((p) => (
              <button
                key={p.key}
                type="button"
                title={p.description}
                disabled={creating}
                onClick={() =>
                  start(async () => {
                    setPresetError(null);
                    const r = await createPresetAction(p.key);
                    if (!r.ok) setPresetError(r.error);
                  })
                }
                className="rounded-full border border-line px-3 py-1.5 text-sm text-white/80 transition hover:border-accent hover:text-white disabled:opacity-50"
              >
                + {p.name}
              </button>
            ))}
          </div>
        )}
        {presetError && <p className="mt-2 text-sm text-red-300">{presetError}</p>}
        <p className="mt-4 text-xs text-muted">
          Segmentos organizam perfis que você mesmo adiciona (digitando, colando ou importando CSV). Não há fonte oficial
          que liste perfis por nicho automaticamente.
        </p>
      </div>
    </div>
  );
}

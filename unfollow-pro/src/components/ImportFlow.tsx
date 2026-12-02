"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { mergeProfiles } from "@/lib/analysis/compare";
import { addSources, emptyImportState, filesOf, removeFile, type ImportState } from "@/lib/import/session";
import { readBrowserFiles } from "@/lib/import/sources";
import type { ImportSummary } from "@/lib/imports/service";
import { saveImportAction } from "@/app/(app)/importar/actions";
import { Dropzone } from "./Dropzone";
import { ImportPanel } from "./ImportPanel";
import { Messages } from "./Messages";
import { btn, nf } from "./ui";

export function ImportFlow() {
  const [state, setState] = useState<ImportState>(emptyImportState);
  const [errors, setErrors] = useState<string[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [reading, setReading] = useState(false);
  const [saving, startSaving] = useTransition();
  const [summary, setSummary] = useState<ImportSummary | null>(null);

  const followersFiles = filesOf(state, "followers");
  const followingFiles = filesOf(state, "following");
  const ready = followersFiles.length > 0 && followingFiles.length > 0;
  const merged = useMemo(
    () => ({
      followers: mergeProfiles(followersFiles.map((f) => f.profiles)),
      following: mergeProfiles(followingFiles.map((f) => f.profiles)),
    }),
    [followersFiles, followingFiles],
  );

  function clearMessages() {
    setErrors([]);
    setWarnings([]);
  }

  async function handleFiles(files: File[]) {
    setReading(true);
    setSummary(null);
    try {
      const read = await readBrowserFiles(files);
      const outcome = addSources(state, read.sources);
      setState(outcome.state);
      setErrors([...read.errors, ...outcome.errors]);
      setWarnings(outcome.warnings);
    } finally {
      setReading(false);
    }
  }

  function save() {
    startSaving(async () => {
      const files = state.files.map((f) => f.name);
      const stats = {
        duplicatesRemoved:
          state.files.reduce((a, f) => a + f.duplicatesInFile, 0) +
          merged.followers.duplicatesAcrossFiles +
          merged.following.duplicatesAcrossFiles,
        invalidEntries: state.files.reduce((a, f) => a + f.invalidEntries, 0),
      };
      // Apenas usernames e datas são enviados; os arquivos permanecem no seu dispositivo.
      const strip = (ps: typeof merged.followers.profiles) => ps.map(({ username, timestamp }) => (timestamp ? { username, timestamp } : { username }));
      const res = await saveImportAction({
        followers: strip(merged.followers.profiles),
        following: strip(merged.following.profiles),
        files,
        stats,
      });
      if (res.ok) {
        setSummary(res.summary);
        setState(emptyImportState);
        clearMessages();
      } else {
        setErrors([res.error]);
      }
    });
  }

  if (summary) {
    return (
      <div className="rounded-2xl border border-accent/40 bg-accent-soft p-6">
        <h2 className="text-lg font-semibold">Importação concluída</h2>
        <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ["Seguidores", summary.followersCount],
            ["Seguindo", summary.followingCount],
            ["Não seguem de volta", summary.notFollowingBack],
            ["Novos desde a última", summary.newSinceLastImport],
          ].map(([k, v]) => (
            <div key={k} className="rounded-xl bg-ink/60 p-3">
              <dd className="text-2xl font-semibold tabular-nums">{nf.format(v as number)}</dd>
              <dt className="text-xs text-muted">{k}</dt>
            </div>
          ))}
        </dl>
        {(summary.newFollowers !== null || summary.actionsConfirmed > 0 || summary.actionsNotConfirmed > 0) && (
          <p className="mt-4 text-sm text-white/80">
            {summary.newFollowers !== null &&
              `${nf.format(summary.newFollowers)} novo(s) seguidor(es) e ${nf.format(summary.lostFollowers ?? 0)} deixaram de seguir desde a importação anterior. `}
            {summary.actionsConfirmed > 0 && `${nf.format(summary.actionsConfirmed)} ação(ões) confirmada(s). `}
            {summary.actionsNotConfirmed > 0 && `${nf.format(summary.actionsNotConfirmed)} ação(ões) não confirmada(s) — veja em Ações.`}
          </p>
        )}
        {(summary.noLongerListed > 0 || summary.reopened > 0) && (
          <p className="mt-4 text-sm text-white/80">
            {summary.noLongerListed > 0 && `${nf.format(summary.noLongerListed)} perfil(is) saíram da lista (passaram a seguir você ou você deixou de segui-los). `}
            {summary.reopened > 0 &&
              `${nf.format(summary.reopened)} perfil(is) marcados como “deixei de seguir” ainda aparecem em seguindo e voltaram para pendentes.`}
          </p>
        )}
        <div className="mt-5 flex flex-wrap gap-2">
          <Link href="/relacoes" className={btn.primary}>
            Ver relacionamentos
          </Link>
          <Link href="/acoes" className={btn.secondary}>
            Ações
          </Link>
          <button type="button" onClick={() => setSummary(null)} className={btn.secondary}>
            Importar novamente
          </button>
        </div>
      </div>
    );
  }

  return (
    <section className="space-y-4 rounded-2xl border border-line bg-panel p-4 sm:p-6">
      <Dropzone onFiles={handleFiles} busy={reading || saving} />
      <ImportPanel
        files={state.files}
        onRemove={(id) => {
          setState((s) => removeFile(s, id));
          clearMessages();
        }}
      />
      <Messages errors={errors} warnings={warnings} onDismiss={clearMessages} />
      {state.files.length > 0 && (
        <div className="flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted">
            {ready
              ? `${nf.format(merged.followers.profiles.length)} seguidores e ${nf.format(merged.following.profiles.length)} seguindo prontos para comparar.`
              : `Falta importar: ${followersFiles.length === 0 ? "seguidores" : "seguindo"}.`}
          </p>
          <div className="flex gap-2">
            <button type="button" onClick={() => { setState(emptyImportState); clearMessages(); }} className={btn.ghost}>
              Limpar
            </button>
            <button type="button" disabled={!ready || saving} onClick={save} className={btn.primary}>
              {saving ? "Salvando…" : "Salvar e comparar"}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

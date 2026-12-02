"use client";

import { useMemo, useState } from "react";
import { compareLists } from "@/lib/analysis/compare";
import { addSources, emptyImportState, removeFile, type ImportState } from "@/lib/import/session";
import { readBrowserFiles } from "@/lib/import/sources";
import { toRelationshipData } from "@/lib/sources/fileExport";
import { Dropzone } from "./Dropzone";
import { HowToExport } from "./HowToExport";
import { ImportPanel } from "./ImportPanel";
import { Messages } from "./Messages";
import { ResultsList } from "./ResultsList";
import { StatCards } from "./StatCards";

export function UnfollowApp() {
  const [state, setState] = useState<ImportState>(emptyImportState);
  const [errors, setErrors] = useState<string[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  async function handleFiles(files: File[]) {
    setBusy(true);
    try {
      const read = await readBrowserFiles(files);
      const outcome = addSources(state, read.sources);
      setState(outcome.state);
      setErrors([...read.errors, ...outcome.errors]);
      setWarnings(outcome.warnings);
    } finally {
      setBusy(false);
    }
  }

  const data = useMemo(() => toRelationshipData(state), [state]);
  const hasFollowers = state.files.some((f) => f.kind === "followers");
  const hasFollowing = state.files.some((f) => f.kind === "following");
  const ready = hasFollowers && hasFollowing;
  const result = useMemo(() => (ready ? compareLists(data.followers, data.following) : null), [ready, data]);

  const crossDuplicates = data.duplicates.followers + data.duplicates.following;

  return (
    <div className="space-y-6">
      <section className="space-y-4 rounded-3xl border border-line bg-panel p-4 sm:p-6">
        <Dropzone onFiles={handleFiles} busy={busy} />
        <ImportPanel
          files={state.files}
          onRemove={(id) => {
            setState((s) => removeFile(s, id));
            setErrors([]);
            setWarnings([]);
          }}
        />
        <Messages
          errors={errors}
          warnings={warnings}
          onDismiss={() => {
            setErrors([]);
            setWarnings([]);
          }}
        />
        {crossDuplicates > 0 && (
          <p className="text-xs text-muted">
            {crossDuplicates} username(s) repetido(s) entre arquivos da mesma lista foram contados uma única vez.
          </p>
        )}
        {state.files.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted">
              {ready
                ? "Listas processadas."
                : `Falta importar: ${!hasFollowers ? "seguidores" : "seguindo"}.`}
            </p>
            <button
              type="button"
              onClick={() => {
                setState(emptyImportState);
                setErrors([]);
                setWarnings([]);
              }}
              className="text-sm text-muted hover:text-white"
            >
              Recomeçar
            </button>
          </div>
        )}
      </section>

      {result ? (
        <>
          <StatCards
            followers={result.followersCount}
            following={result.followingCount}
            notFollowingBack={result.notFollowingBack.length}
          />
          <ResultsList profiles={result.notFollowingBack} />
        </>
      ) : (
        <HowToExport />
      )}
    </div>
  );
}

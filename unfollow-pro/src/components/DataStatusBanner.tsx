import Link from "next/link";
import type { ListsDataStatus } from "@/lib/providers";
import { dateTime, nf } from "./ui";

const FRESH = { current: "atualizadas (menos de 24 h)", recent: "recentes (menos de 7 dias)", stale: "desatualizadas (mais de 7 dias)", none: "" };

/** Origem, horário e nível de atualização das listas em uso — sem apresentar listas divergentes como completas. */
export function DataStatusBanner({ status }: { status: ListsDataStatus }) {
  if (!status.lastSyncAt) return null;
  const warn = !status.consideredComplete || status.freshness === "stale";
  return (
    <div className={`mb-4 rounded-xl border px-4 py-3 text-sm ${warn ? "border-amber-400/30 bg-amber-400/10 text-amber-100" : "border-line bg-panel text-muted"}`}>
      <p>
        <span className="text-white/90">Origem:</span> {status.source?.name} · <span className="text-white/90">última sincronização:</span>{" "}
        {dateTime.format(status.lastSyncAt)} · listas {FRESH[status.freshness]}
        {status.consideredComplete ? " · completas no momento da exportação" : " · INCOMPLETAS em relação ao estado atual"}
      </p>
      {status.divergence && (
        <p className="mt-1">
          Totais oficiais agora: {nf.format(status.divergence.followersOfficial)} seguidores e {nf.format(status.divergence.followingOfficial)} seguindo; listas
          importadas: {nf.format(status.divergence.followersList)} e {nf.format(status.divergence.followingList)}.{" "}
          <Link href="/importar" className="underline">Atualize as listas</Link>.
        </p>
      )}
      {!status.divergence && status.freshness === "stale" && (
        <p className="mt-1">
          <Link href="/importar" className="underline">Atualize as listas</Link> para resultados atuais.
        </p>
      )}
    </div>
  );
}

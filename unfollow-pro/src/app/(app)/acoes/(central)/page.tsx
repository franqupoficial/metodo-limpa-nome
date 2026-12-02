import Link from "next/link";
import { ActionCenter } from "@/components/ActionCenter";
import { AutoRefresh } from "@/components/AutoRefresh";
import { BatchList } from "@/components/BatchList";
import { CandidateList } from "@/components/CandidateList";
import { DataStatusBanner } from "@/components/DataStatusBanner";
import { getCandidates } from "@/lib/actions/candidates";
import { listsDataStatus } from "@/lib/providers";
import { btn, PageHeader, Stat, nf } from "@/components/ui";
import { actionStats, listActions, listBatches, nextManualAction } from "@/lib/actions/service";
import { requireUser } from "@/lib/auth/session";
import { executorFor } from "@/lib/integrations/actions";

export const metadata = { title: "Ações — UNFOLLOW PRO" };

const VIEWS = [
  { key: "", label: "Todas", type: undefined },
  { key: "follow", label: "Follow", type: "FOLLOW" as const },
  { key: "unfollow", label: "Unfollow", type: "UNFOLLOW" as const },
];

export default async function Page({ searchParams }: { searchParams: Promise<{ tipo?: string }> }) {
  const user = await requireUser();
  const { tipo = "" } = await searchParams;
  const view = VIEWS.find((v) => v.key === tipo) ?? VIEWS[0];
  const [all, stats, next, batches, candidates, dataStatus] = await Promise.all([
    listActions(user.id),
    actionStats(user.id),
    nextManualAction(user.id, view.type),
    listBatches(user.id, view.type),
    view.type ? getCandidates(user.id, view.type) : Promise.resolve(null),
    listsDataStatus(user.id),
  ]);
  const rows = view.type ? all.filter((r) => r.type === view.type) : all;
  const pendingOf = (t?: "FOLLOW" | "UNFOLLOW") => all.filter((r) => (!t || r.type === t) && (r.status === "PENDING" || r.status === "RUNNING")).length;
  const automatic = view.type ? !!executorFor(view.type) : !!(executorFor("FOLLOW") || executorFor("UNFOLLOW"));
  const map = (r: (typeof all)[number]) => ({
    id: r.id, type: r.type, username: r.username, status: r.status, mode: r.mode, lastError: r.lastError, updatedAt: r.updatedAt,
    events: r.events.map((e) => ({ id: e.id, kind: e.kind, message: e.message, createdAt: e.createdAt })),
  });
  const pick = view.type ? "#selecionar" : "/relacoes";
  return (
    <>
      <AutoRefresh />
      <PageHeader
        title={view.type === "FOLLOW" ? "Central de follow" : view.type === "UNFOLLOW" ? "Central de unfollow" : "Ações de follow e unfollow"}
        description={
          automatic
            ? "Ações automáticas são processadas pelo worker por integração autorizada."
            : "Execução automática indisponível: o Instagram não oferece meio autorizado para seguir ou deixar de seguir. As ações são executadas por você com este assistente e confirmadas pelos dados oficiais."
        }
        actions={
          <Link href={pick} className={btn.primary}>
            {view.type === "FOLLOW" ? "Selecionar perfis para seguir" : view.type === "UNFOLLOW" ? "Selecionar quem não segue de volta" : "Selecionar perfis"}
          </Link>
        }
      />
      <nav className="mb-4 flex gap-1 rounded-2xl border border-line bg-panel p-2">
        {VIEWS.map((v) => (
          <Link
            key={v.key}
            href={v.key ? `/acoes?tipo=${v.key}` : "/acoes"}
            className={`rounded-lg px-3 py-1.5 text-sm transition ${v.key === view.key ? "bg-accent-soft text-white" : "text-muted hover:text-white"}`}
          >
            {v.label} <span className="ml-1 text-xs text-muted tabular-nums">{nf.format(pendingOf(v.type))}</span>
          </Link>
        ))}
      </nav>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Pendentes" value={nf.format(pendingOf(view.type))} />
        <Stat label="Executadas hoje" value={nf.format(stats.executedToday)} />
        <Stat label="Confirmadas" value={nf.format(rows.filter((r) => r.status === "CONFIRMED").length)} highlight />
        <Stat label="Falhas" value={nf.format(rows.filter((r) => r.status === "FAILED" || r.status === "NOT_CONFIRMED").length)} />
      </div>
      {view.type && <DataStatusBanner status={dataStatus} />}
      <div className="space-y-4">
        {view.type && candidates && <CandidateList type={view.type} rows={candidates.items} />}
        {view.type && !candidates && (
          <p className="rounded-2xl border border-dashed border-line px-6 py-8 text-center text-sm text-muted">
            Nenhuma lista disponível. <Link href="/importar" className="text-accent hover:underline">Importe as listas</Link> para identificar os perfis.
          </p>
        )}
        <ActionCenter key={view.key} rows={rows.map(map)} paused={stats.paused} next={next ? map({ ...next, events: [] }) : null} />
        <BatchList batches={batches} />
      </div>
    </>
  );
}

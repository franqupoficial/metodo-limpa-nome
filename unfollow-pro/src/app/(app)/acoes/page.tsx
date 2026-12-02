import { AutoRefresh } from "@/components/AutoRefresh";
import { ActionCenter } from "@/components/ActionCenter";
import { PageHeader, Stat, nf } from "@/components/ui";
import { actionStats, listActions, nextManualAction } from "@/lib/actions/service";
import { requireUser } from "@/lib/auth/session";
import { executorFor } from "@/lib/integrations/actions";

export const metadata = { title: "Ações — UNFOLLOW PRO" };

export default async function Page() {
  const user = await requireUser();
  const [rows, stats, next] = await Promise.all([listActions(user.id), actionStats(user.id), nextManualAction(user.id)]);
  const automatic = !!(executorFor("FOLLOW") || executorFor("UNFOLLOW"));
  const map = (r: (typeof rows)[number]) => ({
    id: r.id, type: r.type, username: r.username, status: r.status, mode: r.mode, lastError: r.lastError, updatedAt: r.updatedAt,
    events: r.events.map((e) => ({ id: e.id, kind: e.kind, message: e.message, createdAt: e.createdAt })),
  });
  return (
    <>
      <AutoRefresh />
      <PageHeader
        title="Ações de follow e unfollow"
        description={
          automatic
            ? "Ações automáticas são processadas pelo worker por integração autorizada."
            : "Não existe meio oficial do Instagram para seguir ou deixar de seguir automaticamente. As ações são executadas por você, com este assistente, e confirmadas pelos dados oficiais."
        }
      />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Pendentes" value={nf.format(stats.pending)} />
        <Stat label="Executadas hoje" value={nf.format(stats.executedToday)} />
        <Stat label="Confirmadas" value={nf.format(stats.confirmed)} highlight />
        <Stat label="Falhas" value={nf.format(stats.failed)} />
      </div>
      <ActionCenter rows={rows.map(map)} paused={stats.paused} next={next ? map({ ...next, events: [] }) : null} />
    </>
  );
}

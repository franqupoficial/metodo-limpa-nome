import { IntegrationBadge } from "@/components/IntegrationBadge";
import { btn, Card, dateTime, nf, PageHeader } from "@/components/ui";
import { isAdmin } from "@/lib/auth/admin";
import { requireUser } from "@/lib/auth/session";
import { CAPABILITY_LABEL, getIntegrations, providerFor, type Capability } from "@/lib/integrations/registry";
import { queueOverview } from "@/lib/queue/queue";
import { resumeIntegrationAction } from "./actions";

export const metadata = { title: "Integrações — UNFOLLOW PRO" };

export default async function Page() {
  const user = await requireUser();
  const admin = isAdmin(user.email);
  const queue = admin ? await queueOverview() : null;

  return (
    <>
      <PageHeader title="Integrações" description="O que o UNFOLLOW PRO consegue fazer hoje, e por qual meio. Nada aqui é simulado." />

      <Card>
        <h2 className="font-medium">Capacidades</h2>
        <ul className="mt-3 divide-y divide-line">
          {(Object.keys(CAPABILITY_LABEL) as Capability[]).map((c) => {
            const p = providerFor(c);
            return (
              <li key={c} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <span>{CAPABILITY_LABEL[c]}</span>
                <span className={p ? "text-white/80" : "text-muted"}>{p ? p.name : "Sem fonte oficial disponível"}</span>
              </li>
            );
          })}
        </ul>
      </Card>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {getIntegrations().map((i) => (
          <Card key={i.key}>
            <div className="flex items-start justify-between gap-3">
              <h2 className="font-medium">{i.name}</h2>
              <IntegrationBadge status={i.status} />
            </div>
            <p className="mt-2 text-sm text-muted">{i.description}</p>
            {i.docsUrl && (
              <a href={i.docsUrl} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block text-xs text-accent hover:underline">
                Documentação oficial
              </a>
            )}
          </Card>
        ))}
      </div>

      {queue && (
        <Card className="mt-4">
          <h2 className="font-medium">Processamento em segundo plano</h2>
          <p className="mt-1 text-sm text-muted">
            {queue.lastDone?.finishedAt
              ? `Última tarefa concluída: ${queue.lastDone.type} em ${dateTime.format(queue.lastDone.finishedAt)}.`
              : "Nenhuma tarefa concluída ainda — verifique se o worker está em execução."}
          </p>
          <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {(["QUEUED", "RUNNING", "DONE", "FAILED"] as const).map((s) => (
              <div key={s} className="rounded-xl bg-panel-2 p-3">
                <dd className="text-xl font-semibold tabular-nums">{nf.format(queue.counts[s] ?? 0)}</dd>
                <dt className="text-xs text-muted">{{ QUEUED: "Na fila", RUNNING: "Executando", DONE: "Concluídas", FAILED: "Com falha" }[s]}</dt>
              </div>
            ))}
          </dl>
          {queue.paused.length > 0 && (
            <div className="mt-4 space-y-2">
              {queue.paused.map((p) => (
                <form key={p.provider} action={resumeIntegrationAction.bind(null, p.provider)} className="flex items-center justify-between gap-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm">
                  <span>
                    <strong>{p.provider}</strong> pausada: {p.pausedReason}
                  </span>
                  <button className={btn.secondary}>Reativar</button>
                </form>
              ))}
            </div>
          )}
          {queue.failed.length > 0 && (
            <ul className="mt-4 divide-y divide-line text-sm">
              {queue.failed.map((j) => (
                <li key={j.id} className="py-2">
                  <span className="text-white/80">{j.type}</span> <span className="text-muted">— {j.lastError}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </>
  );
}

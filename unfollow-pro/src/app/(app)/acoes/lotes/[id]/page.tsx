import Link from "next/link";
import { notFound } from "next/navigation";
import { AutoRefresh } from "@/components/AutoRefresh";
import { BatchList } from "@/components/BatchList";
import { Badge, dateTime } from "@/components/ui";
import { ActionError, ACTION_STATUS_LABEL, getBatch } from "@/lib/actions/service";
import { requireUser } from "@/lib/auth/session";

export const metadata = { title: "Lote — UNFOLLOW PRO" };

const TONE = { PENDING: "neutral", RUNNING: "accent", AWAITING_CONFIRMATION: "accent", CONFIRMED: "green", NOT_CONFIRMED: "amber", FAILED: "red", CANCELLED: "neutral" } as const;

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  let data;
  try {
    data = await getBatch(user.id, id);
  } catch (e) {
    if (e instanceof ActionError) notFound();
    throw e;
  }
  return (
    <>
      <AutoRefresh />
      <Link href="/acoes" className="mb-4 inline-block text-sm text-muted hover:text-white">← Ações</Link>
      <p className="mb-2 font-mono text-xs text-muted">Lote {id}</p>
      {data.batch && <BatchList batches={[data.batch]} />}
      <section className="mt-4 rounded-2xl border border-line bg-panel">
        <h2 className="border-b border-line px-4 py-3 font-medium">Histórico detalhado</h2>
        <ul className="divide-y divide-line">
          {data.actions.map((a) => (
            <li key={a.id} className="px-4 py-3">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-medium">@{a.username}</span>
                <Badge tone={TONE[a.status]}>{ACTION_STATUS_LABEL[a.status]}</Badge>
                {a.mode === "AUTOMATIC" ? <Badge tone="accent">Automática</Badge> : <Badge>Assistida</Badge>}
                {a.lastError && <span className="text-xs text-red-300">{a.lastError}</span>}
              </div>
              <ol className="mt-1.5 space-y-0.5 border-l border-line pl-3 text-xs text-muted">
                {a.events.map((e) => (
                  <li key={e.id}>
                    <span className="tabular-nums text-white/60">{dateTime.format(e.createdAt)}</span> — {e.message}
                  </li>
                ))}
              </ol>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

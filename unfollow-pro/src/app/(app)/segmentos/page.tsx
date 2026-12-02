import Link from "next/link";
import { NewSegment } from "@/components/segments/NewSegment";
import { Empty, nf, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { SEGMENT_PRESETS } from "@/lib/segments/presets";
import { listSegments, SEGMENT_STATUS_LABEL } from "@/lib/segments/service";

export const metadata = { title: "Segmentos — UNFOLLOW PRO" };

export default async function Page() {
  const user = await requireUser();
  const segments = await listSegments(user.id);
  const used = new Set(segments.map((s) => s.presetKey).filter(Boolean));
  const usedNames = new Set(segments.map((s) => s.name.toLowerCase()));
  const presets = SEGMENT_PRESETS.filter((p) => !used.has(p.key) && !usedNames.has(p.name.toLowerCase())).map((p) => ({ ...p }));

  return (
    <>
      <PageHeader title="Segmentos" description="Organize potenciais perfis relevantes por nicho e acompanhe o que fazer com cada um." />
      <NewSegment presets={presets} />
      <div className="mt-6">
        {segments.length === 0 ? (
          <Empty title="Nenhum segmento ainda">Crie um segmento ou comece por um dos sugeridos.</Empty>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {segments.map((s) => (
              <Link key={s.id} href={`/segmentos/${s.id}`} className="group rounded-2xl border border-line bg-panel p-5 transition hover:border-accent/50">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="font-medium group-hover:text-accent">{s.name}</h2>
                  <span className="text-2xl font-semibold tabular-nums">{nf.format(s.total)}</span>
                </div>
                {s.description && <p className="mt-1 line-clamp-2 text-sm text-muted">{s.description}</p>}
                <div className="mt-4 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
                  {(["TO_REVIEW", "TO_FOLLOW", "FOLLOWED", "DISCARDED"] as const).map((k) => (
                    <span key={k}>
                      {SEGMENT_STATUS_LABEL[k]}: <span className="text-white/80 tabular-nums">{nf.format(s.byStatus[k] ?? 0)}</span>
                    </span>
                  ))}
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

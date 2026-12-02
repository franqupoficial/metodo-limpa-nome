import { DataStatusBanner } from "@/components/DataStatusBanner";
import { listsDataStatus } from "@/lib/providers";
import Link from "next/link";
import { RelationshipList } from "@/components/RelationshipList";
import { btn, dateTime, Empty, nf, PageHeader } from "@/components/ui";
import { ACTIVE } from "@/lib/actions/service";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { getRelationships } from "@/lib/relationships/service";

export const metadata = { title: "Relacionamentos — UNFOLLOW PRO" };

const TABS = [
  { key: "nao-seguem", label: "Não seguem de volta", field: "notFollowingBack", types: ["UNFOLLOW"], help: "Você segue, mas não seguem você." },
  { key: "mutuos", label: "Seguem de volta", field: "mutual", types: ["UNFOLLOW"], help: "Vocês se seguem mutuamente." },
  { key: "fas", label: "Você não segue de volta", field: "fans", types: ["FOLLOW"], help: "Seguem você, mas você não os segue." },
  { key: "novos", label: "Novos seguidores", field: "newFollowers", types: ["FOLLOW"], help: "Passaram a seguir você desde a importação anterior." },
  { key: "perdidos", label: "Deixaram de seguir", field: "lostFollowers", types: ["UNFOLLOW"], help: "Seguiam você na importação anterior e não seguem mais." },
] as const;

export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const user = await requireUser();
  const { tab = "nao-seguem" } = await searchParams;
  const current = TABS.find((t) => t.key === tab) ?? TABS[0];
  const rel = await getRelationships(user.id);
  if (!rel) {
    return (
      <>
        <PageHeader title="Relacionamentos" />
        <Empty title="Nenhuma importação ainda">
          <Link href="/importar" className="text-accent hover:underline">Importe suas listas</Link> para classificar seus relacionamentos.
        </Empty>
      </>
    );
  }
  const counts = Object.fromEntries(TABS.map((t) => [t.key, rel[t.field]?.length ?? null]));
  const list = rel[current.field];
  const [active, segments] = await Promise.all([
    db.relationshipAction.findMany({ where: { userId: user.id, status: { in: ACTIVE } }, select: { username: true, type: true } }),
    db.segment.findMany({ where: { userId: user.id }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const queued = Object.fromEntries(active.map((a) => [a.username, a.type]));
  // O motor descarta ações já refletidas nos dados (ex.: deixar de seguir quem você não segue mais).
  const types = [...current.types];

  return (
    <>
      <PageHeader
        title="Relacionamentos"
        description={`Importação de ${dateTime.format(rel.importedAt)}${rel.previousImportedAt ? `, comparada com ${dateTime.format(rel.previousImportedAt)}` : ""}.`}
        actions={<Link href="/importar" className={btn.secondary}>Nova importação</Link>}
      />
      <DataStatusBanner status={await listsDataStatus(user.id)} />
      <nav className="mb-4 flex gap-1 overflow-x-auto rounded-2xl border border-line bg-panel p-2">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={`/relacoes?tab=${t.key}`}
            className={`shrink-0 rounded-lg px-3 py-1.5 text-sm transition ${t.key === current.key ? "bg-accent-soft text-white" : "text-muted hover:text-white"}`}
          >
            {t.label} <span className="ml-1 text-xs text-muted tabular-nums">{counts[t.key] === null ? "—" : nf.format(counts[t.key] as number)}</span>
          </Link>
        ))}
      </nav>
      <p className="mb-4 text-sm text-muted">{current.help}</p>
      {list === null ? (
        <Empty title="Requer duas importações">Esta comparação usa a importação anterior. Faça uma nova importação no futuro para ver as mudanças.</Empty>
      ) : (
        <RelationshipList
          key={current.key}
          usernames={list}
          types={types as Array<"FOLLOW" | "UNFOLLOW">}
          queued={queued}
          segments={segments}
          exportName={current.key}
        />
      )}
    </>
  );
}

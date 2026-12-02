import Link from "next/link";
import { ACTIVITY_LABEL } from "@/lib/activity";
import { requireUser } from "@/lib/auth/session";
import { getDashboard } from "@/lib/dashboard/service";
import { INTEGRATIONS } from "@/lib/integrations/registry";
import { Badge, btn, Card, dateTime, Empty, nf, PageHeader, Stat } from "@/components/ui";
import { IntegrationBadge } from "@/components/IntegrationBadge";

export const metadata = { title: "Dashboard — UNFOLLOW PRO" };

export default async function Page() {
  const user = await requireUser();
  const d = await getDashboard(user.id);
  const imp = d.lastImport;

  return (
    <>
      <PageHeader
        title={`Olá, ${user.name.split(" ")[0]}`}
        description={
          imp ? `Dados da importação de ${dateTime.format(imp.createdAt)}.` : "Importe suas listas para ver seus números."
        }
        actions={
          <Link href="/importar" className={btn.primary}>
            {imp ? "Nova importação" : "Importar listas"}
          </Link>
        }
      />

      {imp ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Seguidores" value={nf.format(imp.followersCount)} />
          <Stat label="Seguindo" value={nf.format(imp.followingCount)} />
          <Stat label="Não seguem de volta" value={nf.format(imp.notFollowingBack)} highlight hint={`${nf.format(d.review.pending)} pendentes de revisão`} />
          <Stat label="Perfis identificados" value={nf.format(d.segments.profiles)} hint={`em ${nf.format(d.segments.count)} segmento(s)`} />
        </div>
      ) : (
        <Empty title="Nenhuma importação ainda">
          Exporte “Seguidores e seguindo” no Instagram e importe aqui.{" "}
          <Link href="/importar" className="text-accent hover:underline">
            Importar agora
          </Link>
        </Empty>
      )}

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card>
          <div className="flex items-center justify-between">
            <h2 className="font-medium">Revisão</h2>
            <Link href="/resultados" className="text-sm text-accent hover:underline">
              Abrir
            </Link>
          </div>
          <dl className="mt-4 grid grid-cols-3 gap-3 text-center">
            {[
              ["Pendentes", d.review.pending],
              ["Manter", d.review.keep],
              ["Deixei de seguir", d.review.unfollowed],
            ].map(([k, v]) => (
              <div key={k} className="rounded-xl bg-panel-2 p-3">
                <dd className="text-xl font-semibold tabular-nums">{nf.format(v as number)}</dd>
                <dt className="mt-0.5 text-xs text-muted">{k}</dt>
              </div>
            ))}
          </dl>
          <h2 className="mt-6 font-medium">Segmentos</h2>
          <dl className="mt-4 grid grid-cols-3 gap-3 text-center">
            {[
              ["Segmentos", d.segments.count],
              ["Para seguir", d.segments.toFollow],
              ["Já segui", d.segments.followed],
            ].map(([k, v]) => (
              <div key={k} className="rounded-xl bg-panel-2 p-3">
                <dd className="text-xl font-semibold tabular-nums">{nf.format(v as number)}</dd>
                <dt className="mt-0.5 text-xs text-muted">{k}</dt>
              </div>
            ))}
          </dl>
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <h2 className="font-medium">Atividade recente</h2>
            <Link href="/atividades" className="text-sm text-accent hover:underline">
              Ver tudo
            </Link>
          </div>
          {d.activities.length === 0 ? (
            <p className="mt-4 text-sm text-muted">Sem atividades.</p>
          ) : (
            <ul className="mt-3 divide-y divide-line">
              {d.activities.map((a) => (
                <li key={a.id} className="py-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm">{ACTIVITY_LABEL[a.type] ?? a.type}</span>
                    <span className="shrink-0 text-xs text-muted">{dateTime.format(a.createdAt)}</span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-muted">{a.message}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card className="mt-4">
        <div className="flex items-center justify-between">
          <h2 className="font-medium">Status das integrações</h2>
          <Link href="/integracoes" className="text-sm text-accent hover:underline">
            Detalhes
          </Link>
        </div>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {INTEGRATIONS.map((i) => (
            <li key={i.key} className="flex items-center justify-between gap-3 rounded-xl bg-panel-2 px-3 py-2.5">
              <span className="truncate text-sm">{i.name}</span>
              <IntegrationBadge status={i.status} />
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-muted">
          <Badge tone="neutral">Importante</Badge> Não existe meio oficial para seguir ou deixar de seguir automaticamente.
          Essas ações são feitas por você no Instagram e registradas aqui.
        </p>
      </Card>
    </>
  );
}

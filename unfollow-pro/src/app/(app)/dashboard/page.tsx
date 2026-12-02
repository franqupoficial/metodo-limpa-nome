import { DataStatusBanner } from "@/components/DataStatusBanner";
import { listsDataStatus } from "@/lib/providers";
import { AutoRefresh } from "@/components/AutoRefresh";
import Link from "next/link";
import { ConnectionBadge } from "@/components/ConnectionBadge";
import { Badge, btn, Card, dateTime, Empty, nf, PageHeader, Stat } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { connectionConfigured } from "@/lib/connection/service";
import { getDashboard } from "@/lib/dashboard/service";
import { getRelationships } from "@/lib/relationships/service";

export const metadata = { title: "Dashboard — UNFOLLOW PRO" };

const TYPE = { FOLLOW: "Seguir", UNFOLLOW: "Deixar de seguir" } as const;

export default async function Page() {
  const user = await requireUser();
  const [d, rel] = await Promise.all([getDashboard(user.id), getRelationships(user.id)]);
  const imp = d.lastImport;
  const conn = d.connection;
  const cfg = connectionConfigured();
  const recentFollowers = rel?.newFollowers?.slice(0, 8) ?? null;

  return (
    <>
      <AutoRefresh />
      <PageHeader
        title={`Olá, ${user.name.split(" ")[0]}`}
        description={imp ? `Listas da importação de ${dateTime.format(imp.createdAt)}.` : "Importe suas listas para começar."}
        actions={
          <>
            <Link href="/acoes" className={btn.secondary}>Ações</Link>
            <Link href="/importar" className={btn.primary}>{imp ? "Nova importação" : "Importar listas"}</Link>
          </>
        }
      />

      <DataStatusBanner status={await listsDataStatus(user.id)} />
      {imp ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat
            label="Seguidores"
            value={nf.format(imp.followersCount)}
            hint={conn?.followersCount != null ? `Oficial agora: ${nf.format(conn.followersCount)}` : undefined}
          />
          <Stat
            label="Seguindo"
            value={nf.format(imp.followingCount)}
            hint={conn?.followsCount != null ? `Oficial agora: ${nf.format(conn.followsCount)}` : undefined}
          />
          <Stat label="Não seguem de volta" value={nf.format(imp.notFollowingBack)} highlight hint={`${nf.format(d.review.pending)} pendentes de revisão`} />
          <Stat
            label="Novos seguidores"
            value={d.relationships?.newFollowers != null ? nf.format(d.relationships.newFollowers) : "—"}
            hint={d.relationships?.lostFollowers != null ? `${nf.format(d.relationships.lostFollowers)} deixaram de seguir` : "requer duas importações"}
          />
        </div>
      ) : (
        <Empty title="Nenhuma importação ainda">
          Exporte “Seguidores e seguindo” no Instagram e <Link href="/importar" className="text-accent hover:underline">importe aqui</Link>.
        </Empty>
      )}

      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Ações pendentes" value={nf.format(d.actions.pending)} hint={d.actions.paused ? "Fila pausada" : `${nf.format(d.actions.executedToday)} executadas hoje`} />
        <Stat label="Ações concluídas" value={nf.format(d.actions.completed)} hint={`${nf.format(d.actions.confirmed)} confirmadas pelos dados`} />
        <Stat label="Falhas" value={nf.format(d.actions.failed)} hint="falhas ou não confirmadas" />
        <Stat
          label="Perfis identificados"
          value={d.relationships ? nf.format(d.relationships.identified) : "—"}
          hint={`${nf.format(d.segments.profiles)} em segmentos`}
        />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <div className="flex items-center justify-between">
            <h2 className="font-medium">Conexão com o Instagram</h2>
            <ConnectionBadge status={conn?.status} configured={cfg.ok} />
          </div>
          <p className="mt-2 text-sm text-muted">
            {conn
              ? `@${conn.username}${conn.lastSyncAt ? ` · sincronizada em ${dateTime.format(conn.lastSyncAt)}` : ""}`
              : cfg.ok
                ? "Conecte uma conta profissional para acompanhar os totais oficiais."
                : "Conexão oficial ainda não configurada no servidor. As listas continuam disponíveis pela importação."}
          </p>
          <Link href="/conexao" className="mt-3 inline-block text-sm text-accent hover:underline">
            {conn ? "Gerenciar conexão" : "Ver detalhes"}
          </Link>

          <h2 className="mt-6 font-medium">Seguidores recentes</h2>
          {recentFollowers === null ? (
            <p className="mt-2 text-sm text-muted">Disponível a partir da segunda importação.</p>
          ) : recentFollowers.length === 0 ? (
            <p className="mt-2 text-sm text-muted">Nenhum novo seguidor desde a importação anterior.</p>
          ) : (
            <ul className="mt-2 flex flex-wrap gap-2">
              {recentFollowers.map((u) => (
                <li key={u}>
                  <a href={`https://www.instagram.com/${u}/`} target="_blank" rel="noopener noreferrer" className="rounded-full border border-line px-3 py-1 text-sm hover:border-accent">
                    @{u}
                  </a>
                </li>
              ))}
              {(rel?.newFollowers?.length ?? 0) > recentFollowers.length && (
                <li>
                  <Link href="/relacoes?tab=novos" className="rounded-full px-3 py-1 text-sm text-accent hover:underline">
                    ver todos
                  </Link>
                </li>
              )}
            </ul>
          )}
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <h2 className="font-medium">Histórico de execução</h2>
            <Link href="/acoes" className="text-sm text-accent hover:underline">Abrir fila</Link>
          </div>
          {d.actionEvents.length === 0 ? (
            <p className="mt-4 text-sm text-muted">Nenhuma ação registrada.</p>
          ) : (
            <ul className="mt-3 divide-y divide-line">
              {d.actionEvents.map((e) => (
                <li key={e.id} className="py-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="truncate text-sm">
                      {TYPE[e.action.type]} <span className="text-white/80">@{e.action.username}</span>
                    </span>
                    <span className="shrink-0 text-xs text-muted">{dateTime.format(e.createdAt)}</span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-muted">{e.message}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {d.relationships && (
        <Card className="mt-4">
          <h2 className="font-medium">Relacionamentos</h2>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ["Seguem de volta", d.relationships.mutual, "mutuos"],
              ["Você não segue de volta", d.relationships.fans, "fas"],
              ["Não seguem de volta", imp?.notFollowingBack ?? 0, "nao-seguem"],
              ["Deixaram de seguir", d.relationships.lostFollowers, "perdidos"],
            ].map(([label, value, tab]) => (
              <Link key={tab as string} href={`/relacoes?tab=${tab}`} className="rounded-xl bg-panel-2 p-3 transition hover:bg-white/5">
                <p className="text-xl font-semibold tabular-nums">{value === null ? "—" : nf.format(value as number)}</p>
                <p className="text-xs text-muted">{label}</p>
              </Link>
            ))}
          </div>
          <p className="mt-3 text-xs text-muted">
            <Badge>Importante</Badge> Não existe meio oficial para seguir ou deixar de seguir automaticamente; as ações são executadas por você com o assistente e confirmadas pela importação seguinte.
          </p>
        </Card>
      )}
    </>
  );
}

import { AutoRefresh } from "@/components/AutoRefresh";
import { ConnectionBadge } from "@/components/ConnectionBadge";
import { btn, Card, dateTime, nf, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { connectionConfigured, getConnection } from "@/lib/connection/service";
import { db } from "@/lib/db";
import { disconnectAction, syncNowAction } from "./actions";

export const metadata = { title: "Conexão — UNFOLLOW PRO" };

const ERRORS: Record<string, string> = {
  config: "A integração com o Instagram ainda não foi configurada no servidor.",
  estado: "A solicitação de conexão expirou ou é inválida. Tente novamente.",
  negado: "A autorização foi cancelada no Instagram.",
  falha: "Não foi possível concluir a conexão. Verifique se a conta é profissional (Business ou Creator) e tente novamente.",
};

export default async function Page({ searchParams }: { searchParams: Promise<{ ok?: string; erro?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const [conn, cfg, pendingSync] = await Promise.all([
    getConnection(user.id),
    Promise.resolve(connectionConfigured()),
    db.job.findFirst({ where: { type: "instagram.sync", userId: user.id, status: { in: ["QUEUED", "RUNNING"] } }, select: { id: true } }),
  ]);

  return (
    <>
      <AutoRefresh />
      <PageHeader title="Conexão com o Instagram" description="Conexão oficial pelo Business Login for Instagram. Você digita a senha somente no próprio Instagram; aqui guardamos apenas um token de acesso criptografado." />
      {sp.ok && <p className="mb-4 rounded-xl bg-accent-soft px-4 py-3 text-sm">Conta conectada com sucesso.</p>}
      {sp.erro && <p className="mb-4 rounded-xl bg-red-500/10 px-4 py-3 text-sm text-red-200">{ERRORS[sp.erro] ?? "Erro na conexão."}</p>}

      <Card>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-semibold">{conn ? `@${conn.username}` : "Nenhuma conta conectada"}</h2>
              <ConnectionBadge status={conn?.status} configured={cfg.ok} />
            </div>
            {conn && (
              <p className="mt-1 text-sm text-muted">
                {conn.accountType ? `Conta ${conn.accountType.toLowerCase().replace("_", " ")} · ` : ""}
                {conn.lastSyncAt ? `sincronizada em ${dateTime.format(conn.lastSyncAt)}` : "ainda não sincronizada"}
                {conn.tokenExpiresAt ? ` · token válido até ${dateTime.format(conn.tokenExpiresAt)} (renovação automática)` : ""}
              </p>
            )}
            {conn?.status === "EXPIRED" && <p className="mt-2 text-sm text-amber-200">A sessão expirou ou foi revogada. Reconecte para retomar a sincronização.</p>}
            {conn?.lastError && conn.status !== "EXPIRED" && <p className="mt-2 text-sm text-red-300">Último erro: {conn.lastError}</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            {cfg.ok && (
              <a href="/api/instagram/connect" className={btn.primary}>
                {conn ? "Reconectar" : "Conectar Instagram"}
              </a>
            )}
            {conn?.status === "CONNECTED" && (
              <form action={syncNowAction}>
                <button disabled={!!pendingSync} className={btn.secondary}>{pendingSync ? "Sincronização na fila" : "Sincronizar agora"}</button>
              </form>
            )}
            {conn && (
              <form action={disconnectAction}>
                <button className={btn.danger}>Desconectar</button>
              </form>
            )}
          </div>
        </div>

        {conn && (
          <dl className="mt-5 grid grid-cols-3 gap-3">
            {[
              ["Seguidores", conn.followersCount],
              ["Seguindo", conn.followsCount],
              ["Publicações", conn.mediaCount],
            ].map(([k, v]) => (
              <div key={k as string} className="rounded-xl bg-panel-2 p-3">
                <dd className="text-2xl font-semibold tabular-nums">{v === null || v === undefined ? "—" : nf.format(v as number)}</dd>
                <dt className="text-xs text-muted">{k} (oficial)</dt>
              </div>
            ))}
          </dl>
        )}

        {!cfg.ok && (
          <div className="mt-5 rounded-xl border border-line bg-panel-2 p-4 text-sm text-muted">
            <p className="font-medium text-white/90">Dependência externa: app da Meta</p>
            <p className="mt-1">
              Para habilitar a conexão, o administrador deve criar um app no Meta for Developers com o produto “Instagram API with Instagram
              Login” e configurar no servidor: <span className="text-white/80">{cfg.missing.join(", ")}</span>. Veja o README.
            </p>
          </div>
        )}
      </Card>

      <Card className="mt-4">
        <h2 className="font-medium">O que a conexão oficial oferece</h2>
        <ul className="mt-3 space-y-2 text-sm text-muted">
          <li><span className="text-white/90">Sim:</span> identidade da conta e totais oficiais de seguidores, seguindo e publicações, atualizados automaticamente.</li>
          <li><span className="text-white/90">Não:</span> listas de quem segue ou é seguido — use a importação dos arquivos oficiais.</li>
          <li><span className="text-white/90">Não:</span> seguir ou deixar de seguir pela API — use a fila de execução assistida em Ações.</li>
          <li><span className="text-white/90">Requisito:</span> conta profissional (Business ou Creator).</li>
        </ul>
      </Card>
    </>
  );
}

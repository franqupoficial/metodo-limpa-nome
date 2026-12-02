import Link from "next/link";
import { AutoRefresh } from "@/components/AutoRefresh";
import { IntegrationBadge } from "@/components/IntegrationBadge";
import { Badge, btn, Card, dateTime, nf, PageHeader } from "@/components/ui";
import { ACTIVITY_LABEL } from "@/lib/activity";
import { isAdmin } from "@/lib/auth/admin";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { executorStatus } from "@/lib/engine/executors";
import { metaSessionManager } from "@/lib/engine/sessions";
import { CAPABILITY_LABEL, getIntegrations, providerFor, type Capability } from "@/lib/integrations/registry";
import { listsDataStatus, providerStatuses } from "@/lib/providers";
import { queueOverview } from "@/lib/queue/queue";
import { workerStatus } from "@/lib/worker/heartbeat";
import { resumeIntegrationAction, validateSessionAction } from "./actions";

export const metadata = { title: "Integrações — UNFOLLOW PRO" };

const SESSION = {
  active: { label: "Ativa", tone: "green" },
  expired: { label: "Expirada", tone: "amber" },
  error: { label: "Com erro", tone: "red" },
  absent: { label: "Não conectada", tone: "neutral" },
  not_configured: { label: "Não configurada", tone: "neutral" },
} as const;
const COVERAGE = { complete: "lista completa", counts_only: "somente total", none: "—" };

function Row({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 py-2 sm:flex-row sm:items-center sm:justify-between">
      <dt className="text-sm text-muted">{k}</dt>
      <dd className="text-sm text-white/90 sm:text-right">{children}</dd>
    </div>
  );
}

export default async function Page() {
  const user = await requireUser();
  const admin = isAdmin(user.email);
  const [session, providers, lists, worker, errors, failedActions, queue] = await Promise.all([
    metaSessionManager.status(user.id),
    providerStatuses(user.id),
    listsDataStatus(user.id),
    workerStatus(),
    db.activityLog.findMany({ where: { userId: user.id, level: { in: ["WARN", "ERROR"] } }, orderBy: { createdAt: "desc" }, take: 8 }),
    db.relationshipAction.findMany({ where: { userId: user.id, status: { in: ["FAILED", "NOT_CONFIRMED"] } }, orderBy: { updatedAt: "desc" }, take: 5 }),
    admin ? queueOverview() : Promise.resolve(null),
  ]);
  const exec = executorStatus();
  const s = SESSION[session.state];

  const pending: string[] = [];
  if (session.missingConfig.length) pending.push(`Configurar no servidor: ${session.missingConfig.join(", ")} (app no Meta for Developers).`);
  if (session.state === "absent") pending.push("Conectar uma conta Business/Creator em Conexão.");
  if (session.state === "expired") pending.push("Reconectar a conta: a sessão oficial expirou ou foi revogada.");
  if (session.state !== "not_configured") pending.push("Para clientes externos: revisão do app na Meta (Advanced Access a instagram_business_basic).");
  pending.push("Follow/unfollow automáticos: a Meta não oferece endpoint oficial. Sem executor autorizado, as ações seguem no modo assistido.");
  pending.push("Listas completas de seguidores/seguindo: não disponíveis por API; dependem da exportação oficial pedida pelo titular.");
  pending.push("Descoberta por nicho: Hashtag Search requer aprovação Public Content Access.");

  return (
    <>
      <AutoRefresh seconds={30} />
      <PageHeader title="Integrações e diagnóstico" description="Estado real de cada parte do sistema. Nada aparece como ativo sem estar funcionando." />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <div className="flex items-center justify-between">
            <h2 className="font-medium">Conexão com o Instagram</h2>
            <Badge tone={s.tone}>{s.label}</Badge>
          </div>
          <dl className="mt-2 divide-y divide-line">
            <Row k="Conta">{session.account ? `@${session.account}` : "—"}</Row>
            <Row k="Tipo de conta">{session.accountType ?? "—"}</Row>
            <Row k="Token">
              {session.tokenExpiresAt
                ? session.tokenDaysLeft! < 0
                  ? "expirado"
                  : `válido até ${dateTime.format(session.tokenExpiresAt)} (${session.tokenDaysLeft} dia(s); renovação automática)`
                : "—"}
            </Row>
            <Row k="Última validação">{session.lastValidatedAt ? dateTime.format(session.lastValidatedAt) : "—"}</Row>
            {session.lastError && <Row k="Último erro"><span className="text-red-300">{session.lastError}</span></Row>}
          </dl>
          <div className="mt-3 flex flex-wrap gap-2">
            {(session.state === "active" || session.state === "error") && (
              <form action={validateSessionAction}>
                <button className={btn.secondary}>Validar agora</button>
              </form>
            )}
            <Link href="/conexao" className={btn.ghost}>Gerenciar conexão</Link>
          </div>
        </Card>

        <Card>
          <h2 className="font-medium">Origem dos dados</h2>
          <ul className="mt-2 divide-y divide-line">
            {providers.map((p) => (
              <li key={p.key} className="py-2.5 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span>{p.name}</span>
                  {p.availability.available ? <Badge tone="green">Disponível</Badge> : <Badge>Indisponível</Badge>}
                </div>
                <p className="mt-0.5 text-xs text-muted">
                  Seguidores: {COVERAGE[p.coverage.followers]} · seguindo: {COVERAGE[p.coverage.following]} · {p.automatic ? "sincronização automática" : "manual"}
                  {p.lastSyncAt ? ` · última: ${dateTime.format(p.lastSyncAt)}` : " · nunca sincronizado"}
                  {p.followers !== null ? ` · ${nf.format(p.followers)} seguidores / ${nf.format(p.following ?? 0)} seguindo` : ""}
                  {p.availability.reason ? ` · ${p.availability.reason}` : ""}
                </p>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted">
            Listas em uso:{" "}
            {lists.lastSyncAt
              ? `${lists.source?.name}, ${dateTime.format(lists.lastSyncAt)} — ${lists.consideredComplete ? "completas no momento da exportação" : "divergem dos totais oficiais atuais"}`
              : "nenhuma"}
            .
          </p>
        </Card>

        <Card>
          <h2 className="font-medium">Execução</h2>
          <dl className="mt-2 divide-y divide-line">
            <Row k="Executor de follow">{exec.follow ? <Badge tone="green">{exec.follow.key}</Badge> : <Badge>Nenhum autorizado · modo assistido</Badge>}</Row>
            <Row k="Executor de unfollow">{exec.unfollow ? <Badge tone="green">{exec.unfollow.key}</Badge> : <Badge>Nenhum autorizado · modo assistido</Badge>}</Row>
            <Row k="Worker">
              {worker.online.length > 0 ? (
                <Badge tone="green">Online ({worker.online.length})</Badge>
              ) : (
                <Badge tone="red">Offline</Badge>
              )}
            </Row>
            <Row k="Último sinal do worker">{worker.lastSeenAt ? dateTime.format(worker.lastSeenAt) : "nunca"}</Row>
            {worker.online[0] && <Row k="Tarefas processadas (worker atual)">{nf.format(worker.online[0].processed)}</Row>}
          </dl>
        </Card>

        <Card>
          <h2 className="font-medium">Capacidades</h2>
          <ul className="mt-2 divide-y divide-line">
            {(Object.keys(CAPABILITY_LABEL) as Capability[]).map((c) => {
              const p = providerFor(c);
              return (
                <li key={c} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span>{CAPABILITY_LABEL[c]}</span>
                  <span className={p ? "text-right text-white/80" : "text-right text-muted"}>{p ? p.name : "Sem fonte oficial"}</span>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>

      <Card className="mt-4">
        <h2 className="font-medium">Erros recentes</h2>
        {errors.length === 0 && failedActions.length === 0 ? (
          <p className="mt-2 text-sm text-muted">Nenhum erro recente.</p>
        ) : (
          <ul className="mt-2 divide-y divide-line text-sm">
            {errors.map((e) => (
              <li key={e.id} className="py-2">
                <span className="text-xs text-muted tabular-nums">{dateTime.format(e.createdAt)}</span> · {ACTIVITY_LABEL[e.type] ?? e.type}: <span className="text-muted">{e.message}</span>
              </li>
            ))}
            {failedActions.map((a) => (
              <li key={a.id} className="py-2">
                <span className="text-xs text-muted tabular-nums">{dateTime.format(a.updatedAt)}</span> · Ação {a.type === "FOLLOW" ? "seguir" : "deixar de seguir"} @{a.username}:{" "}
                <span className="text-muted">{a.lastError}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="mt-4">
        <h2 className="font-medium">Dependências externas pendentes</h2>
        <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-muted">
          {pending.map((p) => <li key={p}>{p}</li>)}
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
          <h2 className="font-medium">Fila de tarefas (administração)</h2>
          <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
            {(["QUEUED", "PAUSED", "RUNNING", "DONE", "FAILED"] as const).map((st) => (
              <div key={st} className="rounded-xl bg-panel-2 p-3">
                <dd className="text-xl font-semibold tabular-nums">{nf.format(queue.counts[st] ?? 0)}</dd>
                <dt className="text-xs text-muted">{{ QUEUED: "Na fila", PAUSED: "Pausadas", RUNNING: "Executando", DONE: "Concluídas", FAILED: "Com falha" }[st]}</dt>
              </div>
            ))}
          </dl>
          {queue.paused.length > 0 && (
            <div className="mt-4 space-y-2">
              {queue.paused.map((p) => (
                <form key={p.provider} action={resumeIntegrationAction.bind(null, p.provider)} className="flex items-center justify-between gap-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm">
                  <span><strong>{p.provider}</strong> pausada: {p.pausedReason}</span>
                  <button className={btn.secondary}>Reativar</button>
                </form>
              ))}
            </div>
          )}
          {queue.failed.length > 0 && (
            <ul className="mt-4 divide-y divide-line text-sm">
              {queue.failed.map((j) => (
                <li key={j.id} className="py-2"><span className="text-white/80">{j.type}</span> <span className="text-muted">— {j.lastError}</span></li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </>
  );
}

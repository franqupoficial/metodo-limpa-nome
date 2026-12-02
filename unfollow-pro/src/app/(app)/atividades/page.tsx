import { Badge, dateTime, Empty, PageHeader } from "@/components/ui";
import { ACTIVITY_LABEL } from "@/lib/activity";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";

export const metadata = { title: "Histórico — UNFOLLOW PRO" };

export default async function Page() {
  const user = await requireUser();
  const logs = await db.activityLog.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 200 });
  return (
    <>
      <PageHeader title="Histórico de atividades" description="Últimos 200 registros da sua conta. Registros são mantidos por 180 dias." />
      {logs.length === 0 ? (
        <Empty title="Sem atividades" />
      ) : (
        <ul className="divide-y divide-line rounded-2xl border border-line bg-panel">
          {logs.map((l) => (
            <li key={l.id} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:gap-4">
              <span className="w-36 shrink-0 text-xs text-muted tabular-nums">{dateTime.format(l.createdAt)}</span>
              <span className="w-56 shrink-0 text-sm">
                {ACTIVITY_LABEL[l.type] ?? l.type}{" "}
                {l.level !== "INFO" && <Badge tone={l.level === "ERROR" ? "red" : "amber"}>{l.level === "ERROR" ? "Erro" : "Aviso"}</Badge>}
              </span>
              <span className="min-w-0 text-sm text-muted">{l.message}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

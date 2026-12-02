import type { LogLevel, Prisma } from "@prisma/client";
import { db } from "./db";
import { redact, redactJson } from "./security/redact";

/** Tipos de atividade registrados. Mantidos em um só lugar para filtros e rótulos. */
export const ACTIVITY_LABEL: Record<string, string> = {
  "auth.register": "Conta criada",
  "auth.login": "Login",
  "auth.login_failed": "Tentativa de login recusada",
  "auth.logout": "Logout",
  "import.created": "Listas importadas",
  "review.status": "Revisão de perfis",
  "segment.created": "Segmento criado",
  "segment.deleted": "Segmento excluído",
  "segment.profiles_added": "Perfis adicionados ao segmento",
  "segment.profiles_status": "Status de perfis do segmento",
  "segment.profiles_removed": "Perfis removidos do segmento",
  "job.failed": "Tarefa com falha",
  "action.created": "Ações adicionadas à fila",
  "action.executed": "Ação executada",
  "action.failed": "Ação não executada",
  "action.cancelled": "Ações canceladas",
  "action.confirmation": "Confirmação de ações",
  "action.queue_paused": "Fila de ações pausada",
  "action.queue_resumed": "Fila de ações retomada",
  "connection.connected": "Instagram conectado",
  "connection.disconnected": "Instagram desconectado",
  "connection.expired": "Sessão do Instagram expirada",
  "connection.error": "Falha na conexão do Instagram",
  "connection.validated": "Validação da conexão",
  "integration.paused": "Integração pausada",
  "integration.resumed": "Integração reativada",
};

export async function logActivity(input: {
  userId?: string | null;
  type: string;
  message: string;
  level?: LogLevel;
  meta?: Prisma.InputJsonValue;
}) {
  await db.activityLog.create({
    data: {
      userId: input.userId ?? null,
      type: input.type,
      message: redact(input.message),
      level: input.level ?? "INFO",
      meta: redactJson(input.meta ?? {}) as Prisma.InputJsonValue,
    },
  });
}

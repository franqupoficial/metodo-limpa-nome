import type { LogLevel, Prisma } from "@prisma/client";
import { db } from "./db";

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
      message: input.message,
      level: input.level ?? "INFO",
      meta: input.meta ?? {},
    },
  });
}

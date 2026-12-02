import { SessionExpiredError } from "../instagram-api/errors";
import { FatalJobError, PauseJobError, RestrictionError } from "../queue/errors";
import type { ErrorCategory, LimitManager } from "./types";

/**
 * Política padrão: limites e bloqueios pausam a integração (sem insistir); sessão expirada pausa a fila
 * do usuário; erros definitivos falham; os demais têm nova tentativa com espera exponencial (30 s, 60 s, 120 s…).
 */
export const defaultLimitManager: LimitManager = {
  classify(error: unknown): ErrorCategory {
    if (error instanceof SessionExpiredError) return "session_expired";
    if (error instanceof PauseJobError) return "paused";
    if (error instanceof RestrictionError) return "restricted";
    if (error instanceof FatalJobError) return "fatal";
    return "transient";
  },
  backoffSeconds(attempt: number) {
    return Math.min(30 * 2 ** Math.max(0, attempt - 1), 3600);
  },
};

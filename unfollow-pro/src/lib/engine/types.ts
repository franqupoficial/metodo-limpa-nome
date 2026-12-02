/**
 * Contratos do motor de execução. Worker, filas e lotes dependem apenas destas interfaces:
 * novos executores, provedores de sessão ou validadores são conectados sem alterar o motor.
 */
import type { RelationshipActionInput } from "../integrations/actions";

/** Executor autorizado de FOLLOW. */
export interface FollowExecutor {
  key: string;
  follow(input: RelationshipActionInput): Promise<void>;
}

/** Executor autorizado de UNFOLLOW. */
export interface UnfollowExecutor {
  key: string;
  unfollow(input: RelationshipActionInput): Promise<void>;
}

export type SessionState = "active" | "expired" | "error" | "absent" | "not_configured";

export interface SessionStatus {
  provider: string;
  state: SessionState;
  account: string | null;
  accountType: string | null;
  tokenExpiresAt: Date | null;
  /** Dias até expirar o token (negativo = expirado). */
  tokenDaysLeft: number | null;
  lastValidatedAt: Date | null;
  lastError: string | null;
  missingConfig: string[];
}

/** Gerenciador de sessões autorizadas (tokens OAuth). Nunca lida com senhas. */
export interface SessionManager {
  provider: string;
  status(userId: string): Promise<SessionStatus>;
  /** Valida a sessão contra o provedor (chamada real) e atualiza o estado. */
  validate(userId: string): Promise<SessionStatus>;
  markExpired(userId: string, reason: string): Promise<void>;
}

export type Verdict = "confirmed" | "not_confirmed" | "unknown";

/** Valida o resultado de uma ação a partir de dados oficiais. */
export interface ResultValidator<Evidence> {
  key: string;
  verdict(action: { type: "FOLLOW" | "UNFOLLOW"; username: string }, evidence: Evidence): Verdict;
}

export type ErrorCategory = "session_expired" | "restricted" | "fatal" | "paused" | "transient";

/** Classifica erros e decide a política: nova tentativa, pausa da integração, falha definitiva. */
export interface LimitManager {
  classify(error: unknown): ErrorCategory;
  /** Espera antes da próxima tentativa, em segundos. */
  backoffSeconds(attempt: number): number;
}

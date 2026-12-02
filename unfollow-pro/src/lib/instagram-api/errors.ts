import { FatalJobError, RestrictionError } from "../queue/errors";

/** Token inválido, expirado ou revogado: a conexão do usuário precisa ser refeita. */
export class SessionExpiredError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SessionExpiredError";
  }
}

export interface MetaErrorBody {
  error?: { message?: string; type?: string; code?: number; error_subcode?: number };
  error_message?: string;
  error_type?: string;
  code?: number;
}

// https://developers.facebook.com/docs/graph-api/guides/error-handling
const RATE_LIMIT_CODES = new Set([4, 17, 32, 613, 80002]);
const PERMISSION_CODES = new Set([10, 200, 3]);

/**
 * Traduz erros da Graph API para o motor de execução:
 *  - 190 / OAuthException de token → SessionExpiredError (reconexão necessária)
 *  - limites de uso → RestrictionError (pausa a integração; nada é forçado)
 *  - permissão negada → RestrictionError
 *  - demais 4xx → FatalJobError; 5xx/rede → erro comum (nova tentativa controlada)
 */
export function mapMetaError(status: number, body: MetaErrorBody | null): Error {
  const e = body?.error;
  const code = e?.code ?? body?.code;
  const message = e?.message ?? body?.error_message ?? `HTTP ${status}`;
  if (code === 190 || (status === 401 && /token/i.test(message))) return new SessionExpiredError(message);
  if (code !== undefined && RATE_LIMIT_CODES.has(code)) return new RestrictionError(`Limite de uso da API do Instagram: ${message}`);
  if (status === 429) return new RestrictionError(`Limite de uso da API do Instagram: ${message}`);
  if (code !== undefined && PERMISSION_CODES.has(code)) return new RestrictionError(`Permissão negada pela API do Instagram: ${message}`);
  if (status >= 400 && status < 500) return new FatalJobError(`API do Instagram: ${message}`);
  return new Error(`API do Instagram indisponível: ${message}`);
}

/** Limite de uso, bloqueio, permissão revogada: pausa a integração e não tenta de novo automaticamente. */
export class RestrictionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RestrictionError";
  }
}

/** Erro definitivo (dados inválidos, ação não suportada): falha o job sem novas tentativas. */
export class FatalJobError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FatalJobError";
  }
}

/** O job deve aguardar (ex.: fila do usuário pausada, sessão expirada) sem consumir tentativa. */
export class PauseJobError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PauseJobError";
  }
}

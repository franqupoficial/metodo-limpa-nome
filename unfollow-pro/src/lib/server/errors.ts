import { ZodError } from "zod";

/** Converte erros conhecidos em mensagens para o usuário; erros inesperados viram mensagem genérica. */
export function userMessage(e: unknown, known: Array<new (...a: never[]) => Error> = []): string {
  if (e instanceof ZodError) return e.issues[0]?.message ?? "Dados inválidos.";
  if (known.some((K) => e instanceof K)) return (e as Error).message;
  console.error(e);
  return "Não foi possível concluir a operação. Tente novamente.";
}

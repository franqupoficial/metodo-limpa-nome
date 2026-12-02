import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { db } from "../db";
import { logActivity } from "../activity";
import { hashPassword, verifyPassword } from "./password";

export const SESSION_DAYS = 30;
const LOGIN_WINDOW_MIN = 15;
const LOGIN_MAX_FAILURES = 8;
/** Hash bcrypt de uma senha descartável, usado quando o e-mail não existe. */
const DUMMY_HASH = "$2b$12$4PXzZb2uYaaW115kkT5JfejJr24DTtN9AZ7XY9u/ASALXZZNMA3QW";

export class AuthError extends Error {}

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Informe seu nome.").max(80),
  email: z.string().trim().toLowerCase().email("E-mail inválido.").max(160),
  password: z
    .string()
    .min(8, "A senha precisa ter pelo menos 8 caracteres.")
    .max(128)
    .refine((p) => /[a-zA-Z]/.test(p) && /\d/.test(p), "A senha precisa ter letras e números."),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("E-mail inválido."),
  password: z.string().min(1, "Informe a senha.").max(128),
});

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function registerUser(input: unknown) {
  const data = registerSchema.parse(input);
  const exists = await db.user.findUnique({ where: { email: data.email }, select: { id: true } });
  if (exists) throw new AuthError("Já existe uma conta com este e-mail.");
  const user = await db.user.create({
    data: { name: data.name, email: data.email, passwordHash: await hashPassword(data.password) },
  });
  await logActivity({ userId: user.id, type: "auth.register", message: "Conta criada." });
  return user;
}

export async function authenticate(input: unknown) {
  const { email, password } = loginSchema.parse(input);
  const since = new Date(Date.now() - LOGIN_WINDOW_MIN * 60_000);
  const failures = await db.activityLog.count({
    where: { type: "auth.login_failed", createdAt: { gte: since }, meta: { path: ["email"], equals: email } },
  });
  if (failures >= LOGIN_MAX_FAILURES) {
    throw new AuthError(`Muitas tentativas. Tente novamente em ${LOGIN_WINDOW_MIN} minutos.`);
  }
  const user = await db.user.findUnique({ where: { email } });
  // Compara mesmo quando o usuário não existe, para não revelar e-mails cadastrados pelo tempo de resposta.
  const ok = await verifyPassword(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !ok) {
    await logActivity({
      userId: user?.id ?? null,
      type: "auth.login_failed",
      level: "WARN",
      message: "Tentativa de login com credenciais inválidas.",
      meta: { email },
    });
    throw new AuthError("E-mail ou senha incorretos.");
  }
  await logActivity({ userId: user.id, type: "auth.login", message: "Login realizado." });
  return user;
}

export async function createSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await db.session.create({ data: { userId, tokenHash: hashToken(token), expiresAt } });
  return { token, expiresAt };
}

export async function userFromSessionToken(token: string | undefined | null) {
  if (!token) return null;
  const session = await db.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: { select: { id: true, name: true, email: true } } },
  });
  if (!session || session.expiresAt < new Date()) return null;
  return session.user;
}

export async function destroySession(token: string | undefined | null) {
  if (!token) return;
  await db.session.deleteMany({ where: { tokenHash: hashToken(token) } });
}

export async function purgeExpiredSessions() {
  const r = await db.session.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  return r.count;
}

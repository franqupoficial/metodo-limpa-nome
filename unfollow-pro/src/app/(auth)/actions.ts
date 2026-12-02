"use server";

import { redirect } from "next/navigation";
import { AuthError, authenticate, createSession, destroySession, registerUser } from "@/lib/auth/service";
import { clearSessionCookie, readSessionToken, setSessionCookie } from "@/lib/auth/session";
import { userMessage } from "@/lib/server/errors";
import { logActivity } from "@/lib/activity";
import { userFromSessionToken } from "@/lib/auth/service";

/** Em caso de erro, devolve os campos digitados (nunca a senha) para não apagar o formulário. */
export type FormState = { error?: string; values?: { name?: string; email?: string } };

function keep(fd: FormData) {
  return { name: String(fd.get("name") ?? "").slice(0, 80), email: String(fd.get("email") ?? "").slice(0, 160) };
}

export async function registerAction(_: FormState, fd: FormData): Promise<FormState> {
  try {
    const user = await registerUser({ name: fd.get("name"), email: fd.get("email"), password: fd.get("password") });
    const s = await createSession(user.id);
    await setSessionCookie(s.token, s.expiresAt);
  } catch (e) {
    return { error: userMessage(e, [AuthError]), values: keep(fd) };
  }
  redirect("/dashboard");
}

export async function loginAction(_: FormState, fd: FormData): Promise<FormState> {
  try {
    const user = await authenticate({ email: fd.get("email"), password: fd.get("password") });
    const s = await createSession(user.id);
    await setSessionCookie(s.token, s.expiresAt);
  } catch (e) {
    return { error: userMessage(e, [AuthError]), values: keep(fd) };
  }
  redirect("/dashboard");
}

export async function logoutAction() {
  const token = await readSessionToken();
  const user = await userFromSessionToken(token);
  await destroySession(token);
  await clearSessionCookie();
  if (user) await logActivity({ userId: user.id, type: "auth.logout", message: "Logout realizado." });
  redirect("/entrar");
}

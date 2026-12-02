"use client";

import Link from "next/link";
import { useActionState } from "react";
import { btn, input } from "@/components/ui";
import type { FormState } from "./actions";

interface Props {
  mode: "login" | "register";
  action: (s: FormState, fd: FormData) => Promise<FormState>;
}

export function AuthForm({ mode, action }: Props) {
  const [state, formAction, pending] = useActionState(action, {});
  const register = mode === "register";
  return (
    <form action={formAction} className="space-y-4">
      {register && (
        <label className="block">
          <span className="mb-1.5 block text-sm text-white/80">Nome</span>
          <input name="name" defaultValue={state.values?.name} key={`n-${state.values?.name}`} required minLength={2} maxLength={80} autoComplete="name" className={input} />
        </label>
      )}
      <label className="block">
        <span className="mb-1.5 block text-sm text-white/80">E-mail</span>
        <input name="email" type="email" defaultValue={state.values?.email} key={`e-${state.values?.email}`} required autoComplete="email" className={input} />
      </label>
      <label className="block">
        <span className="mb-1.5 block text-sm text-white/80">Senha</span>
        <input
          name="password"
          type="password"
          required
          minLength={register ? 8 : 1}
          autoComplete={register ? "new-password" : "current-password"}
          className={input}
        />
        {register && <span className="mt-1.5 block text-xs text-muted">Mínimo de 8 caracteres, com letras e números.</span>}
      </label>
      {state.error && (
        <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className={`${btn.primary} w-full py-2.5`}>
        {pending ? "Aguarde…" : register ? "Criar conta" : "Entrar"}
      </button>
      <p className="text-center text-sm text-muted">
        {register ? "Já tem conta? " : "Ainda não tem conta? "}
        <Link href={register ? "/entrar" : "/cadastro"} className="text-accent hover:underline">
          {register ? "Entrar" : "Criar conta"}
        </Link>
      </p>
    </form>
  );
}

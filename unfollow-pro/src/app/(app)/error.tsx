"use client";

import { btn } from "@/components/ui";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div role="alert" className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6">
      <h1 className="text-lg font-semibold">Não foi possível carregar esta página</h1>
      <p className="mt-1 text-sm text-red-100/80">
        Ocorreu um erro inesperado. Tente novamente; se persistir, consulte o diagnóstico em Integrações.
        {error.digest && <span className="block pt-1 font-mono text-xs">Código: {error.digest}</span>}
      </p>
      <button type="button" onClick={reset} className={`${btn.secondary} mt-4`}>Tentar novamente</button>
    </div>
  );
}

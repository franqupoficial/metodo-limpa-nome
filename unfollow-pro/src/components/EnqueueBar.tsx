"use client";

import Link from "next/link";
import { useTransition } from "react";
import { submitActionsAction } from "@/app/(app)/acoes/actions";
import { describeSubmit } from "@/lib/actions/summary";
import { btn } from "./ui";

export interface EnqueueResult {
  ok: boolean;
  text: string;
}

interface Props {
  usernames: string[];
  types: Array<"FOLLOW" | "UNFOLLOW">;
  source: "REVIEW" | "RELATIONSHIPS" | "SEGMENT";
  segmentId?: string;
  onResult: (r: EnqueueResult) => void;
}

/** Botões de enfileiramento de follow/unfollow para uma seleção de perfis. */
export function EnqueueButtons({ usernames, types, source, segmentId, onResult }: Props) {
  const [pending, start] = useTransition();
  function submit(type: "FOLLOW" | "UNFOLLOW") {
    start(async () => {
      const r = await submitActionsAction({ type, usernames, source, segmentId });
      onResult(r.ok ? { ok: true, text: describeSubmit(r.data!, type === "FOLLOW" ? "seguir" : "deixar de seguir") } : { ok: false, text: r.error });
    });
  }
  return (
    <>
      {types.map((t) => (
        <button key={t} type="button" disabled={pending || usernames.length === 0} onClick={() => submit(t)} className={btn.primary}>
          {t === "FOLLOW" ? "Enfileirar follow" : "Enfileirar unfollow"}
        </button>
      ))}
    </>
  );
}

/** Mensagem do último enfileiramento (fica visível mesmo após limpar a seleção). */
export function EnqueueNotice({ result }: { result: EnqueueResult | null }) {
  if (!result) return null;
  return (
    <p role="status" className={`mx-4 mb-3 rounded-lg px-3 py-2 text-sm ${result.ok ? "bg-accent-soft text-white/90" : "bg-red-500/10 text-red-200"}`}>
      {result.text}{" "}
      {result.ok && (
        <Link href="/acoes" className="text-accent hover:underline">
          Abrir fila de ações
        </Link>
      )}
    </p>
  );
}

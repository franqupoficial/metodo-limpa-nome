"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Logo } from "./Logo";

const NAV = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/acoes?tipo=follow", label: "Follow" },
  { href: "/acoes?tipo=unfollow", label: "Unfollow" },
  { href: "/acoes", label: "Todas as ações" },
  { href: "/relacoes", label: "Relacionamentos" },
  { href: "/resultados", label: "Não seguem de volta" },
  { href: "/segmentos", label: "Segmentos" },
  { href: "/importar", label: "Importar listas" },
  { href: "/conexao", label: "Conexão" },
  { href: "/atividades", label: "Histórico" },
  { href: "/integracoes", label: "Integrações" },
];

export function Sidebar({ name, email, logout }: { name: string; email: string; logout: () => Promise<void> }) {
  const path = usePathname();
  const search = useSearchParams().toString();
  const [open, setOpen] = useState(false);
  const links = (
    <nav className="space-y-1">
      {NAV.map((n) => {
        const [hrefPath, hrefQuery] = n.href.split("?");
        const active = hrefQuery
          ? path === hrefPath && search === hrefQuery
          : (path === hrefPath && !(hrefPath === "/acoes" && search.startsWith("tipo="))) || path.startsWith(`${hrefPath}/`);
        return (
          <Link
            key={n.href}
            href={n.href}
            onClick={() => setOpen(false)}
            className={`block rounded-lg px-3 py-2 text-sm transition ${
              active ? "bg-accent-soft text-white" : "text-muted hover:bg-white/5 hover:text-white"
            }`}
          >
            <span className={`mr-2 inline-block h-1.5 w-1.5 rounded-full align-middle ${active ? "bg-accent" : "bg-transparent"}`} />
            {n.label}
          </Link>
        );
      })}
    </nav>
  );
  const account = (
    <div className="border-t border-line pt-4">
      <p className="truncate text-sm font-medium">{name}</p>
      <p className="truncate text-xs text-muted">{email}</p>
      <form action={logout} className="mt-3">
        <button className="text-xs text-muted hover:text-white">Sair</button>
      </form>
    </div>
  );
  return (
    <>
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-ink/90 px-4 py-3 backdrop-blur lg:hidden">
        <Link href="/dashboard">
          <Logo />
        </Link>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-label="Menu"
          className="rounded-lg border border-line px-3 py-1.5 text-sm text-white/80"
        >
          {open ? "Fechar" : "Menu"}
        </button>
      </header>
      {open && (
        <div className="fixed inset-x-0 top-[57px] bottom-0 z-20 space-y-4 overflow-y-auto bg-ink p-4 lg:hidden">
          {links}
          {account}
        </div>
      )}
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col justify-between border-r border-line bg-panel/40 p-4 lg:flex">
        <div className="space-y-8">
          <Link href="/dashboard" className="block px-2 pt-1">
            <Logo />
          </Link>
          {links}
        </div>
        {account}
      </aside>
    </>
  );
}

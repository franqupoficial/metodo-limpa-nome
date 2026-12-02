import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/Logo";
import { btn } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

const FEATURES = [
  {
    title: "Quem não segue de volta",
    text: "Comparação exata a partir dos arquivos oficiais exportados pelo Instagram, com revisão e histórico entre importações.",
  },
  {
    title: "Segmentos de interesse",
    text: "Organize perfis por nicho — carros de luxo, fitness, odontologia, imóveis — e acompanhe o status de cada um.",
  },
  {
    title: "Sem senha, sem atalhos",
    text: "Nenhuma credencial do Instagram é solicitada. Sem automações não autorizadas: suas ações acontecem no próprio app.",
  },
];

export default async function Home() {
  if (await getCurrentUser()) redirect("/dashboard");
  return (
    <div className="relative overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 -top-48 mx-auto h-[440px] max-w-3xl rounded-full bg-accent/20 blur-[130px]" />
      <header className="relative mx-auto flex max-w-6xl items-center justify-between px-5 py-6">
        <Logo />
        <nav className="flex items-center gap-2">
          <Link href="/entrar" className={btn.ghost}>
            Entrar
          </Link>
          <Link href="/cadastro" className={btn.primary}>
            Criar conta
          </Link>
        </nav>
      </header>
      <main className="relative mx-auto max-w-6xl px-5 pb-24">
        <section className="py-16 text-center sm:py-24">
          <h1 className="mx-auto max-w-3xl text-4xl font-semibold tracking-tight sm:text-6xl">
            Gestão de seguidores com <span className="text-accent">precisão</span>.
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-base text-muted sm:text-lg">
            Identifique quem não segue você de volta e organize perfis relevantes por segmento — com dados oficiais.
          </p>
          <div className="mt-8 flex justify-center gap-3">
            <Link href="/cadastro" className={`${btn.primary} px-6 py-3`}>
              Começar agora
            </Link>
            <Link href="/entrar" className={`${btn.secondary} px-6 py-3`}>
              Já tenho conta
            </Link>
          </div>
        </section>
        <section className="grid gap-4 sm:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="rounded-2xl border border-line bg-panel p-6">
              <div className="mb-4 h-1 w-8 rounded-full bg-accent" />
              <h2 className="font-medium">{f.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted">{f.text}</p>
            </div>
          ))}
        </section>
      </main>
      <footer className="relative border-t border-line py-8 text-center text-xs text-muted">
        UNFOLLOW PRO não é afiliado ao Instagram ou à Meta.
      </footer>
    </div>
  );
}

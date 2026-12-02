import { UnfollowApp } from "@/components/UnfollowApp";
import { Logo } from "@/components/Logo";

export default function Home() {
  return (
    <div className="relative overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 -top-40 mx-auto h-[420px] max-w-3xl rounded-full bg-accent/20 blur-[120px]"
      />
      <header className="relative mx-auto flex max-w-5xl items-center justify-between px-5 py-6">
        <Logo />
        <span className="rounded-full border border-line px-3 py-1 text-xs text-muted">MVP</span>
      </header>

      <main className="relative mx-auto max-w-5xl px-5 pb-20">
        <section className="pt-8 pb-10 text-center sm:pt-14">
          <h1 className="mx-auto max-w-2xl text-4xl font-semibold tracking-tight sm:text-5xl">
            Descubra quem <span className="text-accent">não segue você</span> de volta.
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-base text-muted sm:text-lg">
            Importe os arquivos oficiais exportados pelo Instagram e veja o resultado em segundos.
          </p>
          <ul className="mt-6 flex flex-wrap justify-center gap-2 text-xs text-muted sm:text-sm">
            {["Sem senha", "Sem login", "Processado no seu navegador", "Nada é armazenado"].map((t) => (
              <li key={t} className="flex items-center gap-1.5 rounded-full border border-line bg-panel px-3 py-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                {t}
              </li>
            ))}
          </ul>
        </section>

        <UnfollowApp />
      </main>

      <footer className="relative border-t border-line py-8 text-center text-xs text-muted">
        UNFOLLOW PRO não é afiliado ao Instagram ou à Meta. Seus arquivos nunca saem do seu dispositivo.
      </footer>
    </div>
  );
}

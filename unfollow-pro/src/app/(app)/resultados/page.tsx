import Link from "next/link";
import { ReviewBoard } from "@/components/ReviewBoard";
import { btn, dateTime, Empty, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { latestImport } from "@/lib/imports/service";
import { listCurrentReview } from "@/lib/review/service";

export const metadata = { title: "Não seguem de volta — UNFOLLOW PRO" };

export default async function Page() {
  const user = await requireUser();
  const [items, last] = await Promise.all([listCurrentReview(user.id), latestImport(user.id)]);
  return (
    <>
      <PageHeader
        title="Não seguem de volta"
        description={last ? `Com base na importação de ${dateTime.format(last.createdAt)}.` : undefined}
        actions={
          <Link href="/importar" className={btn.secondary}>
            Nova importação
          </Link>
        }
      />
      {!last ? (
        <Empty title="Nenhuma importação ainda">
          <Link href="/importar" className="text-accent hover:underline">
            Importe suas listas
          </Link>{" "}
          para identificar quem não segue você de volta.
        </Empty>
      ) : (
        <>
          <p className="mb-4 rounded-xl border border-line bg-panel px-4 py-3 text-sm text-muted">
            Para deixar de seguir, abra o perfil e use o próprio Instagram — não existe meio oficial de fazer isso por aqui.
            Depois, marque “Deixei de seguir”. A próxima importação confirma: se o perfil ainda estiver em “seguindo”, ele volta
            para pendentes. Perfis em “Manter” são preservados entre importações.
          </p>
          <ReviewBoard initial={items} />
        </>
      )}
    </>
  );
}

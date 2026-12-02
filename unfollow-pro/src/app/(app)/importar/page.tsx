import { HowToExport } from "@/components/HowToExport";
import { ImportFlow } from "@/components/ImportFlow";
import { Card, dateTime, nf, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { listImports } from "@/lib/imports/service";

export const metadata = { title: "Importar listas — UNFOLLOW PRO" };

export default async function Page() {
  const user = await requireUser();
  const history = await listImports(user.id);
  return (
    <>
      <PageHeader
        title="Importar listas"
        description="Use os arquivos oficiais de “Baixar suas informações” do Instagram. Os arquivos são lidos no seu navegador; apenas os usernames são salvos na sua conta."
      />
      <div className="space-y-4">
        <ImportFlow />
        <HowToExport />
        {history.length > 0 && (
          <Card>
            <h2 className="font-medium">Importações anteriores</h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-muted">
                  <tr>
                    <th className="py-2 pr-4 font-normal">Data</th>
                    <th className="py-2 pr-4 font-normal text-right">Seguidores</th>
                    <th className="py-2 pr-4 font-normal text-right">Seguindo</th>
                    <th className="py-2 font-normal text-right">Não seguem de volta</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {history.map((h) => (
                    <tr key={h.id}>
                      <td className="py-2 pr-4 whitespace-nowrap">{dateTime.format(h.createdAt)}</td>
                      <td className="py-2 pr-4 text-right tabular-nums">{nf.format(h.followersCount)}</td>
                      <td className="py-2 pr-4 text-right tabular-nums">{nf.format(h.followingCount)}</td>
                      <td className="py-2 text-right tabular-nums">{nf.format(h.notFollowingBack)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>
    </>
  );
}

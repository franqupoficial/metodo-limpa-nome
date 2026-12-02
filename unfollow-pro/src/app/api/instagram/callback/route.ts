import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { completeConnection } from "@/lib/connection/service";
import { logActivity } from "@/lib/activity";
import { errorMessage } from "@/lib/security/redact";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const back = (q: string) => NextResponse.redirect(new URL(`/conexao?${q}`, process.env.APP_URL || url.origin));
  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(new URL("/entrar", url));

  const jar = await cookies();
  const saved = jar.get("ig_oauth_state")?.value;
  jar.delete({ name: "ig_oauth_state", path: "/api/instagram" });
  const [state, ownerId] = saved?.split(".") ?? [];
  if (!state || state !== url.searchParams.get("state") || ownerId !== user.id) return back("erro=estado");
  if (url.searchParams.get("error")) return back("erro=negado");
  const code = url.searchParams.get("code")?.replace(/#_$/, "");
  if (!code) return back("erro=negado");

  try {
    await completeConnection(user.id, code);
    return back("ok=1");
  } catch (e) {
    await logActivity({ userId: user.id, type: "connection.error", level: "ERROR", message: `Falha ao conectar: ${errorMessage(e)}` });
    return back("erro=falha");
  }
}

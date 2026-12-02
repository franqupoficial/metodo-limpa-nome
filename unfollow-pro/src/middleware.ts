import { NextResponse, type NextRequest } from "next/server";

// Verificação rápida da presença do cookie; a validação real da sessão ocorre no servidor (requireUser).
const PROTECTED = ["/dashboard", "/importar", "/resultados", "/relacoes", "/acoes", "/conexao", "/segmentos", "/atividades", "/integracoes"];

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PROTECTED.some((p) => pathname === p || pathname.startsWith(`${p}/`)) && !req.cookies.get("up_session")) {
    return NextResponse.redirect(new URL("/entrar", req.url));
  }
  return NextResponse.next();
}

export const config = { matcher: ["/((?!_next|api/health|icon.svg|favicon.ico).*)"] };

import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { connectionConfigured } from "@/lib/connection/service";
import { appConfig, authorizeUrl } from "@/lib/instagram-api/client";

export const dynamic = "force-dynamic";

/** Inicia o Business Login for Instagram (OAuth oficial). A senha é digitada somente no Instagram. */
export async function GET(req: Request) {
  const base = new URL(req.url);
  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(new URL("/entrar", base));
  const cfg = appConfig();
  if (!cfg || !connectionConfigured().ok) return NextResponse.redirect(new URL("/conexao?erro=config", base));
  const state = randomBytes(24).toString("base64url");
  (await cookies()).set("ig_oauth_state", `${state}.${user.id}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: base.protocol === "https:",
    path: "/api/instagram",
    maxAge: 600,
  });
  return NextResponse.redirect(authorizeUrl(cfg, state));
}

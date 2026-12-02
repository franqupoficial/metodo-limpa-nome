import type { Metadata } from "next";
import { AuthForm } from "../AuthForm";
import { loginAction } from "../actions";

export const metadata: Metadata = { title: "Entrar — UNFOLLOW PRO" };

export default function Page() {
  return (
    <>
      <h1 className="mb-6 text-xl font-semibold">Entrar</h1>
      <AuthForm mode="login" action={loginAction} />
    </>
  );
}

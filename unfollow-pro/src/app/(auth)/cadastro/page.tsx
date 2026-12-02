import type { Metadata } from "next";
import { AuthForm } from "../AuthForm";
import { registerAction } from "../actions";

export const metadata: Metadata = { title: "Criar conta — UNFOLLOW PRO" };

export default function Page() {
  return (
    <>
      <h1 className="mb-6 text-xl font-semibold">Criar conta</h1>
      <AuthForm mode="register" action={registerAction} />
    </>
  );
}

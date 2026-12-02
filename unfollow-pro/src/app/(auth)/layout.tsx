import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/Logo";
import { getCurrentUser } from "@/lib/auth/session";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  if (await getCurrentUser()) redirect("/dashboard");
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-5 py-12">
      <Link href="/" className="mb-8">
        <Logo />
      </Link>
      <div className="w-full max-w-sm rounded-2xl border border-line bg-panel p-6 sm:p-8">{children}</div>
      <p className="mt-6 max-w-sm text-center text-xs text-muted">
        Esta é a sua conta no UNFOLLOW PRO. Nunca pedimos a senha do Instagram.
      </p>
    </div>
  );
}

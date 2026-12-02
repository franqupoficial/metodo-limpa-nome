import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "UNFOLLOW PRO — Quem não segue você de volta",
  description:
    "Descubra quem você segue no Instagram e não segue você de volta, usando os arquivos oficiais exportados pelo próprio Instagram. Sem senha, sem login, tudo processado no seu navegador.",
  applicationName: "UNFOLLOW PRO",
  robots: { index: true, follow: true },
};

export const viewport: Viewport = { themeColor: "#08090B", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className="min-h-screen">{children}</body>
    </html>
  );
}

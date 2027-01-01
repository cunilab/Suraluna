import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Suraluna",
  description: "Buat halaman undangan pernikahan dan bagikan tautannya.",
  icons: "/brand/favicon.svg",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id">
      <body className="bg-background font-sans text-foreground antialiased">
        {children}
      </body>
    </html>
  );
}

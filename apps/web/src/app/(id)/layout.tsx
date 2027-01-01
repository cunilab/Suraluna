import { Document } from "@/site/document";
import { siteMetadata } from "@/site/metadata";
import "../globals.css";

export const metadata = siteMetadata("id");

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return <Document language="id">{children}</Document>;
}

import { Document } from "@/site/document";
import { siteMetadata } from "@/site/metadata";
import "../globals.css";

export const metadata = siteMetadata("en");

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return <Document language="en">{children}</Document>;
}

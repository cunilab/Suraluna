import Link from "next/link";
import { siteMetadata } from "@/site/metadata";
import { siteMessages } from "@/site/messages";
import "./globals.css";

export const metadata = siteMetadata("id");

// One 404 page serves both languages, because its address has neither.
export default function NotFound() {
  const t = siteMessages.id.notFound;
  return (
    <html lang="id">
      <body className="bg-background font-sans text-foreground antialiased">
        <main className="grid min-h-svh place-items-center px-6 py-12 text-center">
          <div>
            <h1 className="font-heading text-3xl font-bold sm:text-5xl">
              {t.heading}
            </h1>
            <p className="mt-4 text-muted-foreground">{t.text}</p>
            <p lang="en" className="mt-1 text-muted-foreground">
              {`${siteMessages.en.notFound.heading}.`}
            </p>
            <Link
              href="/"
              prefetch={false}
              className="mt-6 inline-block text-primary underline"
            >
              {t.home}
            </Link>
          </div>
        </main>
      </body>
    </html>
  );
}

import Link from "next/link";

export default function NotFound() {
  return (
    <main className="grid min-h-svh place-items-center px-6 py-12 text-center">
      <div>
        <h1 className="font-heading text-3xl font-bold sm:text-5xl">
          Halaman tidak ditemukan
        </h1>
        <p className="mt-4 text-muted-foreground">
          Periksa tautan Anda atau kembali ke beranda.
        </p>
        <Link
          href="/"
          prefetch={false}
          className="mt-6 inline-block text-primary underline"
        >
          Kembali ke beranda
        </Link>
      </div>
    </main>
  );
}

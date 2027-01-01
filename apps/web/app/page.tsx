import { Button } from "@/components/ui/button";

export default function Home() {
  return (
    <div className="mx-auto flex min-h-svh w-full max-w-6xl flex-col px-5 sm:px-10">
      <header className="flex justify-center border-b border-border py-7 sm:justify-start sm:py-9">
        <picture>
          <source
            media="(prefers-color-scheme: dark)"
            srcSet="/brand/suraluna-wide-colour-for-dark.svg"
          />
          <img
            src="/brand/suraluna-wide-colour-for-light.svg"
            alt="Suraluna"
            width="152"
            height="35"
          />
        </picture>
      </header>
      <main className="flex flex-1 items-center py-10 sm:py-14">
        <section className="grid w-full items-center gap-8 rounded-[2rem] border border-border bg-card px-6 py-9 text-center sm:p-12 md:grid-cols-[1fr_0.85fr] md:gap-10 md:text-left lg:px-20 lg:py-16">
          <div className="md:order-2">
            <div className="mx-auto grid aspect-square w-full max-w-44 place-items-center rounded-full border border-border bg-background p-7 sm:max-w-60 lg:max-w-84 lg:p-12">
              <picture>
                <source
                  media="(prefers-color-scheme: dark)"
                  srcSet="/brand/mood-waiting-dark.svg"
                />
                <img
                  src="/brand/mood-waiting-light.svg"
                  alt=""
                  width="240"
                  height="240"
                />
              </picture>
            </div>
          </div>
          <div className="md:order-1">
            <h1 className="mx-auto max-w-[17ch] font-heading text-[2.125rem] leading-[1.12] font-bold sm:text-5xl md:mx-0 lg:text-6xl">
              Mau kirim apa hari ini?
            </h1>
            <p className="mx-auto mt-4 max-w-[33ch] text-base leading-relaxed text-muted-foreground sm:text-lg md:mx-0">
              Buat halaman undangan pernikahan, lalu bagikan tautannya kepada
              tamu Anda.
            </p>
            <div className="mt-7">
              <Button className="h-12 rounded-full px-7 text-base" disabled>
                Segera hadir
              </Button>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}

import Link from "next/link";

export function Header() {
  return (
    <header className="flex justify-center border-b border-border py-7 sm:justify-start sm:py-9">
      <Link href="/" prefetch={false}>
        <picture>
          <source
            media="(prefers-color-scheme: dark)"
            srcSet="/brand/suraluna-wide-colour-for-dark.svg"
          />
          <img
            src="/brand/suraluna-wide-colour-for-light.svg"
            alt="Suraluna, beranda"
            width="152"
            height="35"
          />
        </picture>
      </Link>
    </header>
  );
}

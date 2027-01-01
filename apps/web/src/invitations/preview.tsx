import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { readPreview, type PrivateLink } from "@/invitations/api";

/** The guest page as it was last saved, without any script of its own. */
export function Preview({
  link,
  revision,
}: {
  link: PrivateLink;
  revision: number;
}) {
  const [html, setHtml] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    readPreview(link).then(
      (page) => {
        if (!current) return;
        setHtml(page);
        setFailed(false);
      },
      () => current && setFailed(true),
    );
    return () => {
      current = false;
    };
  }, [link, revision, attempt]);

  return (
    <section aria-labelledby="judul-pratinjau" className="text-center">
      <h2 id="judul-pratinjau" className="font-heading text-2xl font-bold">
        Pratinjau
      </h2>
      <p className="mt-1 mb-4 text-muted-foreground">
        Begini tamu akan melihat halaman yang tersimpan.
      </p>
      {failed && (
        <div role="alert" className="mb-4">
          <p className="mb-2">Pratinjau tidak bisa dimuat.</p>
          <Button variant="secondary" onClick={() => setAttempt(attempt + 1)}>
            Muat lagi
          </Button>
        </div>
      )}
      {html && (
        <iframe
          title="Pratinjau halaman undangan"
          srcDoc={html}
          sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
          className="mx-auto block h-[75svh] w-full max-w-97.5 rounded-3xl border border-field-line"
        />
      )}
    </section>
  );
}

import { inputClass } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { useCopy } from "@/lib/use-copy";
import { cn } from "@/lib/utils";

export function CopyLink({
  label,
  link,
  button,
}: {
  label: string;
  link: string;
  button: string;
}) {
  const { result, copy } = useCopy();
  return (
    <div className="text-foreground">
      <input
        aria-label={label}
        readOnly
        value={link}
        onFocus={(event) => event.target.select()}
        className={cn(inputClass, "mb-2")}
      />
      <Button variant="secondary" onClick={() => copy(link)}>
        {result === "copied" ? "Tersalin" : button}
      </Button>
      {result === "failed" && (
        <p role="alert" className="mt-2 text-sm">
          Tidak bisa menyalin otomatis. Tekan lama tautan di atas, lalu salin.
        </p>
      )}
    </div>
  );
}

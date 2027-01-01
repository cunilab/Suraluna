import { inputClass } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { useCopy } from "@/lib/use-copy";
import { cn } from "@/lib/utils";

export function CopyLink({
  label,
  link,
  button,
  texts,
}: {
  label: string;
  link: string;
  button: string;
  texts: { copied: string; failed: string };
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
        {result === "copied" ? texts.copied : button}
      </Button>
      {result === "failed" && (
        <p role="alert" className="mt-2 text-sm">
          {texts.failed}
        </p>
      )}
    </div>
  );
}

import { cn } from "@/lib/utils";

/** One choice out of a few, each a large pill. */
export function RadioPills<T extends string>({
  legend,
  legendHidden,
  name,
  value,
  options,
  onValue,
}: {
  legend: string;
  legendHidden?: boolean;
  name: string;
  value: T;
  options: { value: T; label: string }[];
  onValue: (value: T) => void;
}) {
  return (
    <fieldset>
      <legend
        className={cn(
          "mb-1.5 font-heading font-bold",
          legendHidden && "sr-only",
        )}
      >
        {legend}
      </legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <label
            key={option.value}
            className="flex min-h-12 cursor-pointer items-center gap-2 rounded-full border border-field-line px-5 has-checked:border-2 has-checked:border-primary"
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onValue(option.value)}
              className="accent-primary"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

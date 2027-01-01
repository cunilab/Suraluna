import { Field } from "@/components/ui/field";
import { limits, type Errors, type Event } from "@/invitations/wedding/rules";

const suggestions = [
  "Akad Nikah",
  "Pemberkatan",
  "Resepsi",
  "Upacara Adat",
  "Ngunduh Mantu",
];

export function EventFields({
  prefix,
  event,
  errors,
  onEvent,
}: {
  prefix: "first" | "second";
  event: Event;
  errors: Errors;
  onEvent: (event: Event) => void;
}) {
  const field = (key: keyof Event, label: string) => ({
    name: `${prefix}.${key}`,
    label,
    value: event[key],
    error: errors[`${prefix}.${key}`],
    onValue: (value: string) => onEvent({ ...event, [key]: value }),
  });
  return (
    <>
      <Field {...field("name", "Nama acara")} list="nama-acara" />
      <datalist id="nama-acara">
        {suggestions.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      <Field {...field("date", "Tanggal")} type="date" />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field {...field("start", "Jam mulai")} type="time" />
        <Field
          {...field("end", "Jam selesai")}
          type="time"
          optional
          hint="Kosong berarti “selesai”."
        />
      </div>
      <Field
        {...field("place", "Nama tempat")}
        placeholder="Gedung, rumah, atau masjid"
      />
      <Field {...field("address", "Alamat tempat")} multiline />
      <Field
        {...field("map", "Tautan Google Maps")}
        type="url"
        inputMode="url"
        optional
        hint={`Salin dari tombol Bagikan di Google Maps. Tanpa tautan, tamu mendapat pencarian dari nama dan alamat tempat. Paling banyak ${limits.map} karakter.`}
      />
    </>
  );
}

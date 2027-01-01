"use client";

import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { EventFields } from "@/invitations/wedding/event-fields";
import { Field } from "@/components/ui/field";
import { Header } from "@/site/header";
import { Notice } from "@/components/ui/notice";
import { Preview } from "@/invitations/preview";
import { SavedPanel, useSite } from "@/invitations/saved-panel";
import { Section } from "@/components/ui/section";
import { Button, buttonClass } from "@/components/ui/button";
import {
  newAttempt,
  readPage,
  savePage,
  type Answer,
  type PrivateLink,
} from "@/invitations/api";
import {
  check,
  dayAfterClosing,
  emptyContent,
  emptyEvent,
  jakartaToday,
  longDate,
  offerEnd,
  slug,
  suggestAddress,
  type Content,
  type Errors,
  type Person,
} from "@/invitations/wedding/rules";

type Load = "loading" | "ready" | "no-link" | "unknown" | "closed" | "failed";

const unavailable: Record<Exclude<Load, "ready" | "loading">, string> = {
  "no-link":
    "Tautan ini tidak lengkap. Buka tautan pribadi yang Anda simpan, persis seperti aslinya.",
  unknown:
    "Tautan ini tidak dikenal. Periksa kembali tautan pribadi Anda. Halaman mungkin sudah dihapus.",
  closed: "Halaman ini sudah ditutup, jadi tidak bisa diubah lagi.",
  failed: "Halaman tidak bisa dimuat. Periksa koneksi, lalu coba lagi.",
};

const lost = "Koneksi gagal. Isian Anda tetap ada di sini. Coba simpan lagi.";
const broken = "Maaf, terjadi kesalahan. Silakan coba lagi.";

export function Editor({ mode }: { mode: "new" | "edit" }) {
  const [load, setLoad] = useState<Load>(mode === "new" ? "ready" : "loading");
  const [link, setLink] = useState<PrivateLink | null>(null);
  const [content, setContent] = useState<Content>(emptyContent);
  const [address, setAddress] = useState("");
  const [savedAddress, setSavedAddress] = useState("");
  const [addressTyped, setAddressTyped] = useState(false);
  const [revision, setRevision] = useState(0);
  const [endDate, setEndDate] = useState<string | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [problem, setProblem] = useState("");
  const [saved, setSaved] = useState("");
  const [suggestion, setSuggestion] = useState("");
  const [conflict, setConflict] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const attempt = useRef("");
  const site = useSite();

  async function open(from: PrivateLink) {
    try {
      const { status, page } = await readPage(from);
      if (status === 404) return setLoad("unknown");
      if (status === 410) return setLoad("closed");
      if (status !== 200) return setLoad("failed");
      setLink(from);
      setContent(page.content);
      setAddress(page.address);
      setSavedAddress(page.address);
      setAddressTyped(true);
      setRevision(page.revision);
      setEndDate(page.end_date);
      setErrors({});
      setProblem("");
      setConflict(false);
      setDirty(false);
      setLoad("ready");
    } catch {
      setLoad("failed");
    }
  }

  useEffect(() => {
    if (mode !== "edit") return;
    async function start() {
      const from = window.location.hash.slice(1);
      if (from) await open(from);
      else setLoad("no-link");
    }
    void start();
    // Another private link in the same tab is another page.
    const reload = () => window.location.reload();
    window.addEventListener("hashchange", reload);
    return () => window.removeEventListener("hashchange", reload);
  }, [mode]);

  // Warn before typed text is thrown away.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function change(next: Content) {
    setContent(next);
    setDirty(true);
    setSaved("");
  }

  function changePerson(key: "groom" | "bride", person: Person) {
    const next = { ...content, [key]: person };
    change(next);
    if (!addressTyped) {
      setAddress(suggestAddress(next.groom.call, next.bride.call));
    }
  }

  function changeAddress(next: string) {
    setAddress(next);
    setAddressTyped(next !== "");
    setSuggestion("");
    setDirty(true);
    setSaved("");
  }

  function showErrors(found: Errors) {
    flushSync(() => setErrors(found));
    document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }

  async function save(from = revision) {
    setProblem("");
    setSaved("");
    setSuggestion("");
    setConflict(false);
    const found = check(content, address);
    if (Object.keys(found).length > 0) {
      setProblem("Periksa bagian yang ditandai.");
      return showErrors(found);
    }
    setErrors({});
    setSaving(true);
    attempt.current ||= newAttempt();
    let answer: Answer;
    try {
      answer = await savePage(
        link
          ? { address, revision: from, content }
          : { address, attempt: attempt.current, content },
        link,
      );
    } catch {
      setSaving(false);
      return setProblem(lost);
    }
    setSaving(false);
    if (answer.status === 200 || answer.status === 201) {
      setRevision(answer.revision!);
      setSavedAddress(answer.address!);
      setDirty(false);
      if (answer.status === 201) {
        const created = `${answer.code}.${answer.key}`;
        setLink(created);
        // So a reload opens this page again instead of an empty form.
        window.history.replaceState(null, "", `/ubah#${created}`);
        window.scrollTo({ top: 0 });
        setSaved("Halaman tersimpan.");
      } else {
        setSaved("Perubahan tersimpan.");
      }
    } else if (answer.status === 422 && answer.fields) {
      setProblem("Periksa bagian yang ditandai.");
      showErrors(answer.fields);
    } else if (answer.error === "address_taken") {
      setProblem("Periksa bagian yang ditandai.");
      showErrors({ address: answer.message! });
      setSuggestion(answer.suggestion ?? "");
    } else if (answer.error === "conflict") {
      setConflict(true);
    } else if (answer.status === 410) {
      setProblem(unavailable.closed);
    } else if (answer.status === 404) {
      setProblem(unavailable.unknown);
    } else {
      setProblem(broken);
    }
  }

  async function overwrite() {
    try {
      const { status, page } = await readPage(link!);
      if (status !== 200) return setProblem(broken);
      setEndDate(page.end_date);
      await save(page.revision);
    } catch {
      setProblem(lost);
    }
  }

  const end = endDate ?? offerEnd(jakartaToday());
  const lateDay = dayAfterClosing(content, end);
  const closesEarly = lateDay && (
    <Notice tone="warning">
      <p>
        {endDate ? "Halaman ini" : "Jika diterbitkan hari ini, halaman"}{" "}
        <strong>ditutup setelah {longDate(end)}</strong>, sebelum hari
        pernikahan Anda ({longDate(lateDay)}).
      </p>
    </Notice>
  );

  return (
    <div className="mx-auto w-full max-w-2xl px-4 pb-16 sm:px-6">
      <Header />
      <main className="space-y-6 py-8">
        <h1 className="text-center font-heading text-3xl font-bold sm:text-4xl">
          {link
            ? "Undangan Anda"
            : mode === "new"
              ? "Buat undangan"
              : "Ubah undangan"}
        </h1>
        <noscript>
          <p className="text-center">
            Untuk mengisi halaman ini, nyalakan JavaScript di peramban Anda.
          </p>
        </noscript>

        {load === "loading" && (
          <p role="status" className="text-center">
            Memuat halaman…
          </p>
        )}
        {load !== "loading" && load !== "ready" && (
          <div className="space-y-4 text-center">
            <Notice tone="error">
              <p>{unavailable[load]}</p>
            </Notice>
            {load === "failed" ? (
              <Button onClick={() => window.location.reload()}>
                Coba lagi
              </Button>
            ) : (
              <a href="/buat" className={buttonClass}>
                Buat undangan
              </a>
            )}
          </div>
        )}

        {load === "ready" && (
          <>
            {link && (
              <>
                {saved && (
                  <Notice tone="success">
                    <p>{saved}</p>
                  </Notice>
                )}
                <SavedPanel
                  link={link}
                  address={savedAddress}
                  endDate={endDate}
                />
                {closesEarly}
                <Preview link={link} revision={revision} />
                <h2 className="pt-4 text-center font-heading text-2xl font-bold">
                  Ubah isi
                </h2>
              </>
            )}

            <form
              noValidate
              className="space-y-6"
              onSubmit={(event) => {
                event.preventDefault();
                void save();
              }}
            >
              {(["groom", "bride"] as const).map((key) => {
                const person = content[key];
                const field = (part: keyof Person, label: string) => ({
                  name: `${key}.${part}`,
                  label,
                  value: person[part],
                  error: errors[`${key}.${part}`],
                  onValue: (value: string) =>
                    changePerson(key, { ...person, [part]: value }),
                });
                return (
                  <Section
                    key={key}
                    title={
                      key === "groom" ? "Mempelai pria" : "Mempelai wanita"
                    }
                  >
                    <Field
                      {...field("call", "Nama panggilan")}
                      autoCapitalize="words"
                      autoComplete="off"
                    />
                    <Field
                      {...field("full", "Nama lengkap")}
                      autoCapitalize="words"
                      autoComplete="off"
                    />
                    <Field
                      {...field("parents", "Orang tua")}
                      optional
                      hint={
                        key === "groom"
                          ? "Misalnya: Putra pertama dari Bapak … & Ibu …"
                          : "Misalnya: Putri kedua dari Bapak … & Ibu …"
                      }
                    />
                  </Section>
                );
              })}

              <Section title="Acara pertama">
                <p className="text-muted-foreground">
                  Acara ini tampil di sampul dan hitung mundur.
                </p>
                <EventFields
                  prefix="first"
                  event={content.first}
                  errors={errors}
                  onEvent={(first) => change({ ...content, first })}
                />
                <fieldset>
                  <legend className="mb-1.5 font-heading font-bold">
                    Zona waktu
                  </legend>
                  <div className="flex flex-wrap gap-2">
                    {(["WIB", "WITA", "WIT"] as const).map((zone) => (
                      <label
                        key={zone}
                        className="flex min-h-12 cursor-pointer items-center gap-2 rounded-full border border-field-line px-5 has-checked:border-2 has-checked:border-primary"
                      >
                        <input
                          type="radio"
                          name="zone"
                          value={zone}
                          checked={content.zone === zone}
                          onChange={() => change({ ...content, zone })}
                          className="accent-primary"
                        />
                        {zone}
                      </label>
                    ))}
                  </div>
                </fieldset>
              </Section>

              {content.second ? (
                <Section title="Acara kedua">
                  <Button
                    variant="secondary"
                    onClick={() => {
                      const { place, address: location, map } = content.first;
                      change({
                        ...content,
                        second: {
                          ...content.second!,
                          place,
                          address: location,
                          map,
                        },
                      });
                    }}
                  >
                    Samakan tempat
                  </Button>
                  <EventFields
                    prefix="second"
                    event={content.second}
                    errors={errors}
                    onEvent={(second) => change({ ...content, second })}
                  />
                  <Button
                    variant="secondary"
                    onClick={() => change({ ...content, second: null })}
                  >
                    Hapus acara kedua
                  </Button>
                </Section>
              ) : (
                <div className="text-center">
                  <Button
                    variant="secondary"
                    onClick={() => change({ ...content, second: emptyEvent })}
                  >
                    Tambah acara kedua
                  </Button>
                </div>
              )}

              <Section title="Alamat halaman">
                <Field
                  name="address"
                  label="Nama di alamat"
                  value={address}
                  onValue={changeAddress}
                  onBlur={() => setAddress(slug(address))}
                  error={errors.address}
                  readOnly={endDate !== null}
                  autoCapitalize="none"
                  autoComplete="off"
                  spellCheck={false}
                  hint={
                    <span className="[overflow-wrap:anywhere]">
                      Tamu membuka {site.replace(/^https?:\/\//, "")}/
                      {address || "nama-kalian"}.{" "}
                      {endDate
                        ? "Tidak bisa diubah karena tamu sudah memegang tautannya."
                        : "Bisa diubah sampai halaman terbit."}
                    </span>
                  }
                />
                {suggestion && (
                  <Button
                    variant="secondary"
                    className="h-auto min-h-12 py-2 [overflow-wrap:anywhere]"
                    onClick={() => {
                      changeAddress(suggestion);
                      setErrors({});
                      setProblem("");
                    }}
                  >
                    Pakai {suggestion}
                  </Button>
                )}
              </Section>

              <Section title="Harga dan masa tayang">
                <p>
                  <strong className="font-heading">Rp149.000</strong>, halaman
                  online 3 bulan sejak diterbitkan. Setelah itu halaman ditutup,
                  lalu dihapus 30 hari kemudian.
                </p>
                {closesEarly}
              </Section>

              <div className="space-y-3 text-center">
                {conflict && (
                  <Notice tone="error">
                    <p>
                      Halaman ini sudah diubah di tab atau perangkat lain, jadi
                      isian di tab ini belum disimpan.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Button variant="secondary" onClick={() => open(link!)}>
                        Pakai versi terbaru
                      </Button>
                      <Button variant="secondary" onClick={overwrite}>
                        Timpa dengan ini
                      </Button>
                    </div>
                    <p className="text-sm text-foreground">
                      “Pakai versi terbaru” mengganti isian di tab ini.
                    </p>
                  </Notice>
                )}
                {problem && (
                  <Notice tone="error">
                    <p>{problem}</p>
                  </Notice>
                )}
                {saved && (
                  <Notice tone="success">
                    <p>{saved}</p>
                  </Notice>
                )}
                <Button
                  type="submit"
                  disabled={saving}
                  className="w-full sm:w-auto"
                >
                  {saving
                    ? "Menyimpan…"
                    : link
                      ? "Simpan perubahan"
                      : "Simpan halaman"}
                </Button>
              </div>
            </form>
          </>
        )}
      </main>
    </div>
  );
}

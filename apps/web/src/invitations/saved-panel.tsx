import { CopyLink } from "@/components/ui/copy-link";
import { Notice } from "@/components/ui/notice";
import { useSyncExternalStore } from "react";
import { longDate } from "@/invitations/wedding/rules";

const unchanging = () => () => {};

export function useSite() {
  return useSyncExternalStore(
    unchanging,
    () => window.location.origin,
    () => "",
  );
}

/** What the couple must keep, and where their page stands. */
export function SavedPanel({
  link,
  address,
  endDate,
}: {
  link: string;
  address: string;
  /** Set once the page is online. */
  endDate: string | null;
}) {
  const site = useSite();
  const code = link.split(".")[0];
  return (
    <div className="space-y-4">
      <Notice tone="warning">
        <p className="font-heading text-lg font-bold">Simpan tautan ini</p>
        <p className="text-foreground">
          Hanya dengan tautan ini halaman bisa diubah. Belum ada login, jadi
          tautan yang hilang tidak bisa diganti. Jangan bagikan kepada tamu.
        </p>
        <CopyLink
          label="Tautan pribadi untuk mengubah halaman"
          link={`${site}/ubah#${link}`}
          button="Salin tautan"
        />
      </Notice>
      <div className="space-y-2 rounded-3xl border border-border bg-card p-5 [overflow-wrap:anywhere]">
        {endDate ? (
          <>
            <p>
              <strong className="font-heading">
                Halaman sudah terbit sampai {longDate(endDate)}.
              </strong>{" "}
              Bagikan alamat ini kepada tamu.
            </p>
            <CopyLink
              label="Alamat untuk tamu"
              link={`${site}/${address}`}
              button="Salin alamat"
            />
          </>
        ) : (
          <>
            <p>
              <strong className="font-heading">Pembayaran belum dibuka.</strong>{" "}
              Halaman ini masih draf dan belum bisa dilihat tamu. Draf yang
              tidak diubah selama 30 hari akan dihapus.
            </p>
            <p>
              Alamat untuk tamu setelah terbit:{" "}
              <strong>
                {site.replace(/^https?:\/\//, "")}/{address}
              </strong>
            </p>
          </>
        )}
        <p className="text-sm text-muted-foreground">
          Kode halaman untuk pemilik Suraluna:{" "}
          <strong className="font-mono text-foreground">{code}</strong>
        </p>
      </div>
    </div>
  );
}

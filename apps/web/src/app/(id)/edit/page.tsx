import type { Metadata } from "next";
import { Editor } from "@/invitations/editor";

export const metadata: Metadata = { title: "Ubah undangan – Suraluna" };

export default function Edit() {
  return <Editor mode="edit" />;
}

import type { Metadata } from "next";
import { Editor } from "@/components/editor";

export const metadata: Metadata = { title: "Ubah undangan – Suraluna" };

export default function Edit() {
  return <Editor mode="edit" />;
}

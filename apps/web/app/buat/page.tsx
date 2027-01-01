import type { Metadata } from "next";
import { Editor } from "@/components/editor";

export const metadata: Metadata = { title: "Buat undangan – Suraluna" };

export default function Create() {
  return <Editor mode="new" />;
}

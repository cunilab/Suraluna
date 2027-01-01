import type { Metadata } from "next";
import { Editor } from "@/invitations/editor";

export const metadata: Metadata = { title: "Buat undangan – Suraluna" };

export default function Create() {
  return <Editor mode="new" />;
}

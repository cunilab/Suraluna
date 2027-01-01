// What the form holds, and how it is read and saved.
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { slug } from "@/invitations/address";
import {
  codeOf,
  newAttempt,
  readInvitation,
  saveInvitation,
  type Answer,
  type PrivateLink,
} from "@/invitations/api";
import { keepDraft, takeDraft, type Draft } from "@/invitations/draft";
import type { Errors } from "@/invitations/errors";
import { useInvitationMessages } from "@/invitations/messages";
import { check } from "@/invitations/wedding/check";
import {
  emptyContent,
  type WeddingContent,
} from "@/invitations/wedding/content";
import { LANGUAGE_SWITCH } from "@/site/language-switch";

export type Load =
  "loading" | "ready" | "noLink" | "unknown" | "closed" | "failed";

export function useInvitation(mode: "new" | "edit") {
  const t = useInvitationMessages();
  const [load, setLoad] = useState<Load>(mode === "new" ? "ready" : "loading");
  const [link, setLink] = useState<PrivateLink | null>(null);
  const [content, setContent] = useState<WeddingContent>(emptyContent);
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
  const carried = useRef<Draft | null>(null);

  function restore(draft: Draft) {
    setContent(draft.content);
    setAddress(draft.address);
    setAddressTyped(draft.addressTyped);
    setRevision(draft.revision);
    attempt.current = draft.attempt;
    setDirty(true);
  }

  /** Reads the saved invitation, with what was carried over on top of it. */
  async function open(from: PrivateLink, draft?: Draft | null) {
    try {
      const { status, invitation } = await readInvitation(from);
      if (status === 404) return setLoad("unknown");
      if (status === 410) return setLoad("closed");
      if (status !== 200) return setLoad("failed");
      setLink(from);
      setContent(invitation.content);
      setAddress(invitation.address);
      setSavedAddress(invitation.address);
      setAddressTyped(true);
      setRevision(invitation.revision);
      setEndDate(invitation.end_date);
      setErrors({});
      setProblem("");
      setConflict(false);
      setDirty(false);
      if (draft) restore(draft);
      setLoad("ready");
    } catch {
      setLoad("failed");
    }
  }

  useEffect(() => {
    async function start() {
      const from = mode === "edit" ? window.location.hash.slice(1) : "";
      carried.current ??= takeDraft(codeOf(from));
      if (mode === "new") {
        if (carried.current) restore(carried.current);
      } else if (from) await open(from, carried.current);
      else setLoad("noLink");
    }
    void start();
    if (mode === "new") return;
    // Another private link in the same tab is another invitation.
    const reload = () => window.location.reload();
    window.addEventListener("hashchange", reload);
    return () => window.removeEventListener("hashchange", reload);
    // Runs once: the link is only read when the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  // Warn before typed text is thrown away, unless it goes to the other language.
  useEffect(() => {
    if (!dirty) return;
    let kept = false;
    const keep = () => {
      kept = keepDraft({
        code: codeOf(link ?? ""),
        content,
        address,
        addressTyped,
        revision,
        attempt: attempt.current,
      });
    };
    const warn = (event: BeforeUnloadEvent) => {
      if (!kept) event.preventDefault();
    };
    window.addEventListener(LANGUAGE_SWITCH, keep);
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener(LANGUAGE_SWITCH, keep);
      window.removeEventListener("beforeunload", warn);
    };
  }, [dirty, link, content, address, addressTyped, revision]);

  function change(next: WeddingContent) {
    setContent(next);
    setDirty(true);
    setSaved("");
    // The address follows the names until somebody types one.
    if (!addressTyped) {
      setAddress(slug(`${next.groom.call} ${next.bride.call}`));
    }
  }

  function changeAddress(next: string) {
    setAddress(next);
    setAddressTyped(next !== "");
    setSuggestion("");
    setDirty(true);
    setSaved("");
  }

  function takeSuggestion() {
    changeAddress(suggestion);
    setErrors({});
    setProblem("");
  }

  function showErrors(found: Errors) {
    setProblem(t.checkMarked);
    flushSync(() => setErrors(found));
    document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }

  async function save(from = revision) {
    setProblem("");
    setSaved("");
    setSuggestion("");
    setConflict(false);
    const found = check(content, address);
    if (Object.keys(found).length > 0) return showErrors(found);
    setErrors({});
    setSaving(true);
    attempt.current ||= newAttempt();
    let answer: Answer;
    try {
      answer = await saveInvitation(
        link
          ? { address, revision: from, content }
          : { address, attempt: attempt.current, content },
        link,
      );
    } catch {
      setSaving(false);
      return setProblem(t.lost);
    }
    setSaving(false);
    if (answer.status === 200 || answer.status === 201) {
      setRevision(answer.revision!);
      setSavedAddress(answer.address!);
      setDirty(false);
      if (answer.status === 201) {
        const created = `${answer.code}.${answer.key}`;
        setLink(created);
        // So a reload opens this invitation again instead of an empty form.
        const path = window.location.pathname.replace(/create$/, "edit");
        window.history.replaceState(null, "", `${path}#${created}`);
        document.title = t.editTitle;
        window.scrollTo({ top: 0 });
        setSaved(t.created);
      } else {
        setSaved(t.updated);
      }
    } else if (answer.status === 422 && answer.fields) {
      showErrors(answer.fields);
    } else if (answer.error === "address_taken") {
      showErrors({ address: { code: "address_taken" } });
      setSuggestion(answer.suggestion ?? "");
    } else if (answer.error === "conflict") {
      setConflict(true);
    } else if (answer.status === 410) {
      setProblem(t.unavailable.closed);
    } else if (answer.status === 404) {
      setProblem(t.unavailable.unknown);
    } else {
      setProblem(t.broken);
    }
  }

  async function overwrite() {
    try {
      const { status, invitation } = await readInvitation(link!);
      if (status !== 200) return setProblem(t.broken);
      setEndDate(invitation.end_date);
      await save(invitation.revision);
    } catch {
      setProblem(t.lost);
    }
  }

  return {
    load,
    link,
    content,
    address,
    savedAddress,
    revision,
    endDate,
    errors,
    problem,
    saved,
    suggestion,
    conflict,
    saving,
    change,
    changeAddress,
    settleAddress: () => setAddress(slug(address)),
    takeSuggestion,
    save: () => save(),
    overwrite,
    loadLatest: () => open(link!),
  };
}

export type InvitationForm = ReturnType<typeof useInvitation>;

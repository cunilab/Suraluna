// What the form holds, and how it is read and saved.
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { shownErrors, slug, withoutAddressError } from "@/invitations/address";
import { apiProblem } from "@/invitations/api-problem";
import {
  codeOf,
  firstSave,
  newEditKey,
  readInvitation,
  saveInvitation,
  type Answer,
  type PrivateLink,
  type StoredInvitation,
} from "@/invitations/api";
import {
  clearDraft,
  keepDraft,
  readDraft,
  type Draft,
} from "@/invitations/draft";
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
  const pendingKey = useRef("");
  const edits = useRef(0);

  /** `published` is set once guests have the address, which then stays. */
  function restore(draft: Draft, published?: StoredInvitation) {
    setContent(draft.content);
    if (!published) {
      setAddress(draft.address);
      setAddressTyped(draft.addressTyped);
    } else if (draft.address !== published.address) {
      setErrors({ address: { code: "address_fixed" } });
    }
    setRevision(draft.revision);
    pendingKey.current = draft.pendingKey ?? "";
    setDirty(true);
    clearDraft(draft.code);
  }

  /** Reads the saved invitation, with what was carried over on top of it. */
  async function open(
    from: PrivateLink,
    draft?: Draft | null,
    startedAt?: number,
  ) {
    try {
      const { status, invitation } = await readInvitation(from);
      if (startedAt !== undefined && edits.current !== startedAt) return;
      if (startedAt !== undefined && status !== 200) {
        return setProblem(t.broken);
      }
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
      setSaved("");
      setDirty(false);
      if (draft) restore(draft, invitation.end_date ? invitation : undefined);
      setLoad("ready");
    } catch {
      if (startedAt === undefined) setLoad("failed");
      else setProblem(t.lost);
    }
  }

  useEffect(() => {
    async function start() {
      const from = mode === "edit" ? window.location.hash.slice(1) : "";
      const carried = readDraft(codeOf(from));
      if (mode === "new") {
        if (carried) restore(carried);
      } else if (from) await open(from, carried);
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
        pendingKey: link ? undefined : pendingKey.current,
      });
    };
    const warn = (event: BeforeUnloadEvent) => {
      if (!kept) event.preventDefault();
      kept = false;
    };
    window.addEventListener(LANGUAGE_SWITCH, keep);
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener(LANGUAGE_SWITCH, keep);
      window.removeEventListener("beforeunload", warn);
    };
  }, [dirty, link, content, address, addressTyped, revision]);

  function change(next: WeddingContent) {
    edits.current += 1;
    setContent(next);
    setDirty(true);
    setSaved("");
    // The address follows the names until somebody types one.
    if (!addressTyped) {
      moveAddress(slug(`${next.groom.call} ${next.bride.call}`));
    }
  }

  /** What the last save said about another address does not hold for this one. */
  function moveAddress(next: string) {
    if (next === address) return;
    setAddress(next);
    setErrors(withoutAddressError);
  }

  function changeAddress(next: string) {
    edits.current += 1;
    moveAddress(next);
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

  /** Published since the form was loaded: takes back the address guests have. */
  async function takePublishedAddress(from: PrivateLink) {
    try {
      const { status, invitation } = await readInvitation(from);
      if (status !== 200) return setProblem(t.broken);
      setAddress(invitation.address);
      setSavedAddress(invitation.address);
      // It no longer follows the names.
      setAddressTyped(true);
      setEndDate(invitation.end_date);
    } catch {
      setProblem(t.lost);
    }
  }

  async function save(overwrite = false) {
    if (saving) return;
    setProblem("");
    setSaved("");
    setSuggestion("");
    setConflict(false);
    const found = check(content, address, savedAddress);
    if (Object.keys(found).length > 0) return showErrors(found);
    setErrors({});
    setSaving(true);
    const startedAt = edits.current;
    const body = { address, content };
    let used = link;
    let answer: Answer;
    try {
      if (link) {
        let from = revision;
        if (overwrite) {
          const { status, invitation } = await readInvitation(link);
          if (status !== 200) return setProblem(t.broken);
          setEndDate(invitation.end_date);
          from = invitation.revision;
        }
        answer = await saveInvitation({ ...body, revision: from }, link);
      } else {
        pendingKey.current ||= newEditKey();
        answer = await firstSave(
          body,
          pendingKey.current,
          (created, result, from) => {
            used = created;
            pendingKey.current = "";
            setLink(created);
            setRevision(from);
            setSavedAddress(result.address!);
            setEndDate(result.end_date ?? null);
            // A reload opens the invitation instead of an empty form.
            const path = window.location.pathname.replace(/create$/, "edit");
            window.history.replaceState(null, "", `${path}#${created}`);
            document.title = t.editTitle;
            if (edits.current === startedAt) window.scrollTo({ top: 0 });
          },
        );
      }
    } catch {
      return setProblem(t.lost);
    } finally {
      setSaving(false);
    }
    if (answer.status === 200 || answer.status === 201) {
      setRevision(answer.revision!);
      setSavedAddress(answer.address!);
      if (edits.current === startedAt) {
        setDirty(false);
        setSaved(link ? t.updated : t.created);
      }
    } else if (answer.status === 422 && answer.fields) {
      showErrors(answer.fields);
      if (answer.fields.address?.code === "address_fixed") {
        await takePublishedAddress(used!);
      }
    } else if (answer.error === "address_taken") {
      showErrors({ address: { code: "address_taken" } });
      setSuggestion(answer.suggestion ?? "");
    } else if (answer.error === "conflict") {
      setConflict(true);
    } else {
      setProblem(apiProblem(answer.error, t));
    }
  }

  async function loadLatest() {
    if (saving || !link) return;
    setSaving(true);
    await open(link, null, edits.current);
    setSaving(false);
  }

  return {
    load,
    link,
    content,
    address,
    savedAddress,
    revision,
    endDate,
    errors: shownErrors(errors, address, savedAddress),
    problem,
    saved,
    suggestion,
    conflict,
    saving,
    change,
    changeAddress,
    settleAddress: () => {
      const settled = slug(address);
      if (settled !== address) changeAddress(settled);
    },
    takeSuggestion,
    save: () => save(),
    overwrite: () => save(true),
    loadLatest,
  };
}

export type InvitationForm = ReturnType<typeof useInvitation>;

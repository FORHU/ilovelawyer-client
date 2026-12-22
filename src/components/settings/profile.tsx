"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ErrorBox } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Field, TextInput } from "@/components/ui/input";
import { Avatar, initialsOf } from "@/components/ui/misc";
import { useT } from "@/components/site/language-provider";
import { NAME_MAX_LENGTH } from "@/lib/auth/api";
import { useUpdateNameMutation } from "@/lib/auth/mutations";
import { useSession } from "@/lib/auth/session";

function NameForm({ current, onDone }: { current: string; onDone: () => void }) {
  const [name, setName] = useState(current);
  const save = useUpdateNameMutation();
  const t = useT();
  const trimmed = name.trim();

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!trimmed || save.isPending) return;
    if (trimmed === current) return onDone();
    save.mutate(trimmed, { onSuccess: onDone });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <Field label={t("Name")} htmlFor="profile-name">
        <TextInput
          id="profile-name"
          name="name"
          autoComplete="name"
          autoFocus
          required
          maxLength={NAME_MAX_LENGTH}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </Field>
      {save.isError && <ErrorBox message={t("Couldn’t save your name. Try again.")} />}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="dark" size="sm" disabled={!trimmed || save.isPending}>
          {save.isPending ? t("Saving…") : t("Save")}
        </Button>
        <Button variant="soft" size="sm" disabled={save.isPending} onClick={onDone}>
          {t("Cancel")}
        </Button>
      </div>
    </form>
  );
}

/** Who is signed in. The name can be changed; the email is the sign-in and stays as it is. */
export function Profile() {
  const user = useSession((state) => state.user);
  const [editing, setEditing] = useState(false);
  const editButton = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(false);
  const t = useT();
  // The form closes under the keyboard's focus: hand it back to Edit.
  useEffect(() => {
    if (wasEditing.current && !editing) editButton.current?.focus();
    wasEditing.current = editing;
  }, [editing]);

  if (!user) return null;
  const name = user.name?.trim() || user.username;
  return (
    <div className="flex items-start gap-4 rounded-card border border-line bg-surface p-5">
      <Avatar size={44} initials={initialsOf(name)} />
      <div className="min-w-0 flex-1 space-y-3">
        {editing ? (
          <NameForm current={user.name?.trim() ?? ""} onDone={() => setEditing(false)} />
        ) : (
          <div className="flex items-start justify-between gap-3">
            <dl className="min-w-0">
              <dt className="text-sm text-ink-2">{t("Name")}</dt>
              <dd className="break-words font-semibold">{name}</dd>
            </dl>
            <Button ref={editButton} variant="soft" size="sm" className="shrink-0" aria-label={t("Edit name")} onClick={() => setEditing(true)}>
              {t("Edit")}
            </Button>
          </div>
        )}
        <dl>
          <dt className="text-sm text-ink-2">{t("Email Address")}</dt>
          <dd className="break-all">{user.email}</dd>
        </dl>
      </div>
    </div>
  );
}

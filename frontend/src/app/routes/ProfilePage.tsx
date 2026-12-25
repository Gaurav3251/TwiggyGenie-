import { useState, type FormEvent } from "react";
import { Icon } from "@/components/Icon";
import { saveProfile } from "@/features/profile/api/profile";
import { ProfileFields } from "@/features/profile/components/ProfileFields";
import { fromUser, toPayload, useProfileForm } from "@/features/profile/form";
import { session } from "@/lib/session";
import type { User } from "@/types";

interface Props {
  user: User;
  onSave: (u: User) => void;
  onLogoutEverywhere: () => void;
}

export function ProfilePage({ user, onSave, onLogoutEverywhere }: Props) {
  const [form, setForm] = useProfileForm(fromUser(user));
  const [note, setNote] = useState("");
  const [copied, setCopied] = useState(false);

  async function save(e: FormEvent) {
    e.preventDefault();
    try {
      onSave(await saveProfile(toPayload(form)));
      setNote("Saved. Genie follows this from now on.");
    } catch (err) {
      setNote((err as Error).message);
    }
  }

  return (
    <main className="mx-auto grid w-full max-w-5xl items-start gap-4 pb-6 md:grid-cols-[1.4fr_1fr]">
      <form onSubmit={save} className="card space-y-5">
        <h1 className="text-2xl font-semibold">Your profile</h1>
        <p className="text-sm text-mute">{user.email}</p>
        <ProfileFields form={form} onChange={setForm} />
        <div className="flex items-center gap-3"><button className="btn">Save</button><p role="status" className="text-sm">{note}</p></div>
      </form>
      <section className="card space-y-3 text-sm">
        <h2 className="flex items-center gap-2 text-lg font-semibold"><Icon name="plug" /> Order from your own assistant</h2>
        <p>Add Twiggy to any assistant that lets you add an MCP server with a token. Your diet and allergy rules apply there too.</p>
        <p>Server address<br /><code className="mt-1 block overflow-x-auto rounded-2xl bg-raised px-4 py-2.5">{location.origin}/mcp</code></p>
        <button className="btn-quiet" onClick={() => void navigator.clipboard.writeText(session.token!).then(() => setCopied(true))}>
          <Icon name={copied ? "check" : "copy"} className="size-4" /> {copied ? "Token copied" : "Copy my access token"}
        </button>
        <p className="text-mute">Keep it private: it can place orders as you. Logging out cancels it.</p>
        <button className="btn-quiet" onClick={onLogoutEverywhere}>Sign out on all devices</button>
      </section>
    </main>
  );
}

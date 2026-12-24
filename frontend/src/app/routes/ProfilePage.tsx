import { useState, type FormEvent } from "react";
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

  async function save(e: FormEvent) {
    e.preventDefault();
    try {
      onSave(await saveProfile(toPayload(form)));
      setNote("Saved.");
    } catch (err) {
      setNote((err as Error).message);
    }
  }

  return (
    <main className="mx-auto w-full max-w-md space-y-3 overflow-y-auto">
      <form onSubmit={save} className="card space-y-3">
        <h1 className="text-lg font-semibold">Profile</h1>
        <ProfileFields form={form} onChange={setForm} />
        <button className="btn">Save</button>
        <p role="status" className="text-sm">{note}</p>
      </form>
      <div className="card space-y-2 text-sm">
        <h2 className="font-semibold">Use Twiggy from your own assistant (MCP)</h2>
        <p>Server URL: <code>{location.origin}/mcp</code></p>
        <button className="btn-quiet" onClick={() => void navigator.clipboard.writeText(session.token!)}>Copy my access token</button>
        <p className="text-slate-500">Keep it private. It can place orders as you. Logging out cancels it.</p>
        <button className="btn-quiet" onClick={onLogoutEverywhere}>Sign out on all devices</button>
      </div>
    </main>
  );
}

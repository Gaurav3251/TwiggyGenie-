import { useEffect, useState } from "react";
import { Icon } from "@/components/Icon";
import { ApiError } from "@/lib/api";
import { closeGroup, collectGroup, fetchMyGroup, type Group } from "../api/groups";
import { GroupItems } from "./GroupItems";

const REFRESH_MS = 6000;

/** The host's open group order, if there is one. Friends' dishes appear as they are added. */
export function HostGroup({ onCollected }: { onCollected: () => void }) {
  const [group, setGroup] = useState<Group | null>(null);
  const [copied, setCopied] = useState(false);
  const [note, setNote] = useState("");
  const [mustReplace, setMustReplace] = useState(false);
  const live = Boolean(group);

  useEffect(() => {
    fetchMyGroup().then(setGroup, () => {});
  }, []);

  useEffect(() => {
    if (!live) return;
    const timer = setInterval(() => {
      if (!document.hidden) fetchMyGroup().then(setGroup, () => {});
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [live]);

  if (!group) return note ? <p className="card text-sm" role="status">{note}</p> : null;
  const link = `${location.origin}/g/${group.code}`;

  async function collect(replace: boolean) {
    try {
      const { skipped } = await collectGroup(group!.code, replace);
      setNote(skipped.length ? `Not added: ${skipped.join(" ")}` : "Everyone's dishes are in your cart.");
      setGroup(null);
      onCollected();
    } catch (e) {
      setMustReplace(e instanceof ApiError && e.code === "different_restaurant");
      setNote((e as Error).message);
    }
  }

  return (
    <section className="card" aria-label="Group order">
      <h2 className="flex items-center gap-2 text-lg font-semibold"><Icon name="friends" /> Group order</h2>
      <p className="text-sm text-mute">{group.restaurantName}. Friends need only this link, no account.</p>
      <div className="my-3 flex items-center gap-2 rounded-full bg-raised py-1 pr-1 pl-4">
        <span className="min-w-0 flex-1 truncate text-sm">{link}</span>
        <button className="btn-icon !bg-surface" aria-label="Copy the link" onClick={() => void navigator.clipboard.writeText(link).then(() => setCopied(true))}>
          <Icon name={copied ? "check" : "copy"} />
        </button>
      </div>
      <GroupItems items={group.items} empty="Waiting for the first dish…" />
      {note && <p role="alert" className="mt-2 text-sm text-caution">{note}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <button className="btn" disabled={!group.items.length} onClick={() => void collect(mustReplace)}>
          {mustReplace ? "Replace my cart" : `Move to my cart${group.total ? ` · ₹${group.total}` : ""}`}
        </button>
        <button className="btn-quiet" onClick={() => void closeGroup(group.code).then(() => setGroup(null), (e) => setNote(e.message))}>End</button>
      </div>
    </section>
  );
}

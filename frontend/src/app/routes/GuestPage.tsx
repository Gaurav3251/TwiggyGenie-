import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { DishArt } from "@/components/DishArt";
import { GenieLoader } from "@/components/GenieLoader";
import { DishRow } from "@/components/DishRow";
import { addGuestItem, fetchGuestGroup, removeGuestItem } from "@/features/groups/api/groups";
import { GroupItems } from "@/features/groups/components/GroupItems";
import { useLoad } from "@/lib/useLoad";

/** Opened by friends from the shared link. No account is needed. */
export function GuestPage() {
  const { code = "" } = useParams();
  const [version, setVersion] = useState(0);
  const { data: group, error } = useLoad(() => fetchGuestGroup(code), `${code}:${version}`);
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [mine, setMine] = useState<Record<number, string>>(() => JSON.parse(sessionStorage.getItem(`group:${code}`) ?? "{}"));

  useEffect(() => sessionStorage.setItem(`group:${code}`, JSON.stringify(mine)), [code, mine]);
  useEffect(() => {
    const timer = setInterval(() => !document.hidden && setVersion((v) => v + 1), 6000);
    return () => clearInterval(timer);
  }, []);

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setNote("");
    try {
      await work();
      setVersion((v) => v + 1);
    } catch (e) {
      setNote((e as Error).message);
    }
    setBusy(false);
  }

  if (!group && !error) return <main className="flex flex-1"><GenieLoader text="Joining the group order" /></main>;
  if (!group) return <main className="card mx-auto max-w-md"><p role="alert">{error}</p></main>;
  if (!group.open) return <main className="card mx-auto max-w-md"><h1 className="text-2xl font-semibold">This group order is closed</h1><p className="mt-2 text-mute">Ask your friend for a new link.</p></main>;

  return (
    <main className="mx-auto grid w-full max-w-5xl items-start gap-4 pb-6 md:grid-cols-[1.4fr_1fr]">
      <section className="card">
        <header className="flex items-center gap-4">
          <DishArt cuisine="Street Food" className="size-20" />
          <div><h1 className="text-2xl font-semibold">Add your food</h1><p className="text-mute">Your friend is ordering from {group.restaurantName}</p></div>
        </header>
        <label className="mt-4 block text-sm font-medium">Your name
          <input className="field" maxLength={30} autoComplete="given-name" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        {!name.trim() && <p className="mt-2 text-sm text-mute">Enter your name to add dishes.</p>}
        {note && <p role="alert" className="mt-2 text-sm text-danger">{note}</p>}
        <p className="mt-3 text-sm text-mute">The menu already leaves out what your friend can't have. It doesn't know your allergies, so check what each dish contains.</p>
        <ul className="mt-2 divide-y divide-line">
          {group.dishes.map((d) => (
            <DishRow key={d.dish_id} dish={d} busy={busy || !name.trim()} onAdd={(dish) => void run(async () => {
              const { id, key } = await addGuestItem(code, name.trim(), dish.dish_id);
              setMine((m) => ({ ...m, [id]: key }));
            })} />
          ))}
        </ul>
      </section>
      <section className="card md:sticky md:top-20" aria-live="polite">
        <h2 className="mb-3 text-lg font-semibold">So far</h2>
        <GroupItems items={group.items} empty="Nobody has added anything yet." mine={mine} onRemove={(id) => void run(async () => void (await removeGuestItem(code, id, mine[id])))} />
        {group.total > 0 && <p className="mt-3 border-t border-line pt-3 font-semibold">Total ₹{group.total}</p>}
        <p className="mt-3 text-sm text-mute">Your friend reviews and places the order.</p>
      </section>
    </main>
  );
}

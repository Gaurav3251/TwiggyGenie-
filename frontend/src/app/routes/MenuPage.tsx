import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { DishArt } from "@/components/DishArt";
import { DishRow } from "@/components/DishRow";
import { GenieLoader } from "@/components/GenieLoader";
import { Icon } from "@/components/Icon";
import { addDish } from "@/features/cart/api/cart";
import { CartPanel } from "@/features/cart/components/CartPanel";
import { fetchMenu } from "@/features/explore/api/explore";
import { startGroup } from "@/features/groups/api/groups";
import { ApiError } from "@/lib/api";
import { useLoad } from "@/lib/useLoad";
import type { Dish } from "@/types";

export function MenuPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const { data: menu, error } = useLoad(() => fetchMenu(id), id);
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  /** The dish that needs the current cart replaced first. */
  const [conflict, setConflict] = useState<Dish | null>(null);

  async function add(dish: Dish, replace = false) {
    setBusy(true);
    setNote("");
    setConflict(null);
    try {
      await addDish(dish.dish_id, 1, replace);
      setVersion((v) => v + 1);
    } catch (e) {
      if (e instanceof ApiError && e.code === "different_restaurant") setConflict(dish);
      else setNote((e as Error).message);
    }
    setBusy(false);
  }

  async function orderTogether() {
    try {
      await startGroup(id);
      navigate("/chat");
    } catch (e) {
      setNote((e as Error).message);
    }
  }

  if (error) return <main><p role="alert" className="text-danger">{error}</p><Link to="/explore" className="link">Back to Explore</Link></main>;
  if (!menu) return <main className="flex flex-1"><GenieLoader text="Opening the menu" /></main>;
  const available = menu.open && menu.delivers_to_you;

  return (
    <main className="flex flex-col gap-4 pb-6 md:flex-row md:items-start">
      <section className="card min-w-0 flex-1">
        <header className="flex flex-wrap items-center gap-4">
          <DishArt cuisine={menu.cuisine} className="size-24" />
          <div className="min-w-0 flex-1 basis-52">
            <h1 className="text-2xl font-semibold">{menu.name}</h1>
            <p className="text-mute">{menu.cuisine} · rated {menu.rating}{menu.open ? "" : " · closed now"}</p>
          </div>
          {available && <button className="btn-quiet" onClick={() => void orderTogether()}><Icon name="friends" className="size-4" /> Order with friends</button>}
        </header>
        {!menu.delivers_to_you && <p className="mt-3 text-caution">This restaurant does not deliver to your city.</p>}
        {menu.hidden_unsafe_dishes > 0 && (
          <p className="mt-4 flex items-center gap-2 rounded-2xl bg-raised px-4 py-3 text-sm"><Icon name="shield" className="size-5 shrink-0 text-accent" /> {menu.hidden_unsafe_dishes} dishes are hidden because they do not fit your diet or allergies.</p>
        )}
        {conflict && (
          <div role="alert" className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl bg-raised px-4 py-3 text-sm">
            <span className="min-w-0 flex-1 basis-60">Your cart has food from another restaurant. Replace it with {conflict.name}?</span>
            <button className="btn" onClick={() => void add(conflict, true)}>Replace cart</button>
            <button className="btn-quiet" onClick={() => setConflict(null)}>Keep it</button>
          </div>
        )}
        {note && <p role="alert" className="mt-3 text-sm text-danger">{note}</p>}
        <ul className="mt-2 divide-y divide-line">
          {menu.dishes.map((d) => <DishRow key={d.dish_id} dish={d} busy={busy || !available} onAdd={(dish) => void add(dish)} />)}
        </ul>
      </section>
      <aside className="md:sticky md:top-20 md:w-80">
        <CartPanel version={version} onPlaced={() => navigate("/orders")} />
      </aside>
    </main>
  );
}

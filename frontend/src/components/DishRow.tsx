import type { Dish } from "@/types";
import { Icon } from "./Icon";

const MARK = { veg: ["#2e8b3a", "Vegetarian"], egg: ["#d99a1c", "Contains egg"], nonveg: ["#b33a2b", "Non-vegetarian"] } as const;

export function VegMark({ type }: { type: Dish["veg_type"] }) {
  const [colour, label] = MARK[type];
  return (
    <span role="img" aria-label={label} title={label} className="inline-flex size-4 shrink-0 items-center justify-center rounded border-2" style={{ borderColor: colour }}>
      <span className="size-1.5 rounded-full" style={{ background: colour }} />
    </span>
  );
}

export function DishRow({ dish, onAdd, busy }: { dish: Dish; onAdd: (dish: Dish) => void; busy: boolean }) {
  return (
    <li className="flex items-center gap-3 py-3">
      <VegMark type={dish.veg_type} />
      <div className="min-w-0 flex-1">
        <p className="font-medium">{dish.name}</p>
        <p className="text-sm text-mute">
          ₹{dish.price} · {dish.spice_level >= 3 ? "spicy" : dish.spice_level === 2 ? "medium" : "mild"}
          {dish.allergens.length > 0 && ` · contains ${dish.allergens.join(", ").replaceAll("_", " ")}`}
        </p>
      </div>
      <button className="btn-quiet" disabled={busy} aria-label={`Add ${dish.name}`} onClick={() => onAdd(dish)}>
        <Icon name="plus" className="size-4" /> Add
      </button>
    </li>
  );
}

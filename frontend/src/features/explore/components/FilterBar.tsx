import { Icon } from "@/components/Icon";
import { CUISINES } from "@/config/options";
import type { Filters } from "../api/explore";

export function FilterBar({ filters, onChange }: { filters: Filters; onChange: (f: Filters) => void }) {
  const set = (patch: Partial<Filters>) => onChange({ ...filters, ...patch });
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex min-w-60 flex-1 items-center gap-2 rounded-full border border-line bg-surface px-4 py-2.5">
          <Icon name="search" className="size-5 text-mute" />
          <input className="w-full bg-transparent outline-none placeholder:text-mute" type="search" aria-label="Search dishes or restaurants" placeholder="Dish or restaurant" maxLength={80} value={filters.query} onChange={(e) => set({ query: e.target.value })} />
        </label>
        <select className="chip" aria-label="Highest price" value={filters.maxPrice} onChange={(e) => set({ maxPrice: e.target.value })}>
          <option value="">Any price</option>
          {[150, 300, 500].map((n) => <option key={n} value={n}>Under ₹{n}</option>)}
        </select>
        <select className="chip" aria-label="Delivery time" value={filters.maxEta} onChange={(e) => set({ maxEta: e.target.value })}>
          <option value="">Any time</option>
          {[30, 45, 60].map((n) => <option key={n} value={n}>Within {n} min</option>)}
        </select>
        <button className="chip" aria-pressed={filters.vegOnly} onClick={() => set({ vegOnly: !filters.vegOnly })}>Veg only</button>
        <button className="chip" aria-pressed={filters.spicy} onClick={() => set({ spicy: !filters.spicy })}>Spicy</button>
      </div>
      <div className="flex gap-2 overflow-x-auto [scrollbar-width:none]" role="group" aria-label="Cuisine">
        {["", ...CUISINES].map((c) => (
          <button key={c} className="chip" aria-pressed={filters.cuisine === c} onClick={() => set({ cuisine: c })}>{c || "Everything"}</button>
        ))}
      </div>
    </div>
  );
}

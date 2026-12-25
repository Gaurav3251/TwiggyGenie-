import { useEffect, useState } from "react";
import { ALLERGENS, CITIES, DIET_LABELS, DIETS } from "@/config/options";
import type { Allergen, City } from "@/types";
import { fetchAreas, type Areas } from "../api/profile";
import type { ProfileForm } from "../form";

export function ProfileFields({ form, onChange }: { form: ProfileForm; onChange: (f: ProfileForm) => void }) {
  const [areas, setAreas] = useState<Areas | null>(null);
  useEffect(() => {
    fetchAreas().then(setAreas, () => {});
  }, []);

  const set = (patch: Partial<ProfileForm>) => onChange({ ...form, ...patch });
  const toggle = (a: Allergen) =>
    set({ allergens: form.allergens.includes(a) ? form.allergens.filter((x) => x !== a) : [...form.allergens, a] });

  return (
    <div className="space-y-4 text-sm">
      <fieldset>
        <legend className="mb-2 font-medium">I eat</legend>
        <div className="flex flex-wrap gap-2">
          {DIETS.map((d) => (
            <button key={d} type="button" className="chip" aria-pressed={form.diet === d} onClick={() => set({ diet: d })}>{DIET_LABELS[d]}</button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-2 font-medium">I am allergic to</legend>
        <div className="flex flex-wrap gap-2">
          {ALLERGENS.map((a) => (
            <button key={a} type="button" className="chip" aria-pressed={form.allergens.includes(a)} onClick={() => toggle(a)}>{a.replace("_", " ")}</button>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="font-medium">City
          <select className="field" value={form.city} onChange={(e) => set({ city: e.target.value as City, area: areas?.[e.target.value as City][0].name ?? "" })}>
            {CITIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label className="font-medium">Delivery area
          <select className="field" value={form.area} onChange={(e) => set({ area: e.target.value })}>
            {(areas?.[form.city] ?? [{ name: form.area }]).map((a) => <option key={a.name}>{a.name}</option>)}
          </select>
        </label>
        <label className="font-medium">Flat and street (optional)
          <input className="field" maxLength={120} autoComplete="street-address" value={form.street} onChange={(e) => set({ street: e.target.value })} />
        </label>
        <label className="font-medium">Usual budget (₹)
          <input className="field" type="number" min="1" max="100000" value={form.budget} onChange={(e) => set({ budget: e.target.value })} />
        </label>
      </div>
    </div>
  );
}

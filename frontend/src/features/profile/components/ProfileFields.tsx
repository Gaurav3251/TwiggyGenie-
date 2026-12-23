import { useEffect, useState } from "react";
import { ALLERGENS, CITIES, DIETS } from "@/config/options";
import type { Allergen, City, Diet } from "@/types";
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
    <div className="grid grid-cols-2 gap-3 text-sm">
      <label>City
        <select className="field" value={form.city} onChange={(e) => set({ city: e.target.value as City, area: "" })}>
          {CITIES.map((c) => <option key={c}>{c}</option>)}
        </select>
      </label>
      <label>Delivery area
        <select className="field" value={form.area} onChange={(e) => set({ area: e.target.value })}>
          {areas?.[form.city].map((a) => <option key={a.name}>{a.name}</option>)}
        </select>
      </label>
      <label>Diet
        <select className="field" value={form.diet} onChange={(e) => set({ diet: e.target.value as Diet })}>
          {DIETS.map((d) => <option key={d}>{d}</option>)}
        </select>
      </label>
      <label>Usual budget (₹)
        <input className="field" type="number" min="1" value={form.budget} onChange={(e) => set({ budget: e.target.value })} />
      </label>
      <fieldset className="col-span-2">
        <legend>Allergies</legend>
        <div className="flex flex-wrap gap-3">
          {ALLERGENS.map((a) => (
            <label key={a} className="flex items-center gap-1">
              <input type="checkbox" checked={form.allergens.includes(a)} onChange={() => toggle(a)} />
              {a.replace("_", " ")}
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}

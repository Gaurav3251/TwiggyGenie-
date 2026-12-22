import { useEffect, useState } from "react";
import { AREAS } from "../../../shared/areas.js";
import { ALLERGENS, CITIES, DIETS, type Allergen, type City, type Diet } from "../../../shared/types.js";

export interface ProfileForm {
  diet: Diet;
  allergens: Allergen[];
  city: City;
  area: string;
  budget: string;
}

export const toPayload = (f: ProfileForm) => ({ ...f, budget: f.budget ? Number(f.budget) : null });

export function useProfileForm(initial?: Partial<ProfileForm>) {
  const [form, setForm] = useState<ProfileForm>({ diet: "veg", allergens: [], city: "Bengaluru", area: "MG Road", budget: "500", ...initial });
  useEffect(() => {
    if (!AREAS[form.city].some((a) => a.name === form.area)) setForm((f) => ({ ...f, area: AREAS[f.city][0].name }));
  }, [form.city, form.area]);
  return [form, setForm] as const;
}

export function ProfileFields({ form, onChange }: { form: ProfileForm; onChange: (f: ProfileForm) => void }) {
  const set = (patch: Partial<ProfileForm>) => onChange({ ...form, ...patch });
  const toggle = (a: Allergen) =>
    set({ allergens: form.allergens.includes(a) ? form.allergens.filter((x) => x !== a) : [...form.allergens, a] });

  return (
    <div className="grid grid-cols-2 gap-3 text-sm">
      <label>City
        <select className="field" value={form.city} onChange={(e) => set({ city: e.target.value as City })}>
          {CITIES.map((c) => <option key={c}>{c}</option>)}
        </select>
      </label>
      <label>Delivery area
        <select className="field" value={form.area} onChange={(e) => set({ area: e.target.value })}>
          {AREAS[form.city].map((a) => <option key={a.name}>{a.name}</option>)}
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

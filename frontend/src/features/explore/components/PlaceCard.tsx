import { Link } from "react-router-dom";
import { DishArt } from "@/components/DishArt";
import { VegMark } from "@/components/DishRow";
import { Icon } from "@/components/Icon";
import type { Place } from "../api/explore";

export function PlaceCard({ place, href }: { place: Place; href: string }) {
  return (
    <Link to={href} className="group flex h-full flex-col gap-4 rounded-3xl bg-surface p-4 transition duration-300 hover:-translate-y-1">
      <div className="flex items-center gap-4">
        <DishArt cuisine={place.cuisine} className="size-20 transition duration-300 group-hover:rotate-3" />
        <div className="min-w-0">
          <h2 className="text-lg leading-tight font-semibold">{place.name}</h2>
          <p className="text-sm text-mute">{place.cuisine}</p>
          <p className="mt-1 flex items-center gap-3 text-sm font-medium">
            <span className="inline-flex items-center gap-1"><Icon name="star" className="size-4 text-warm" />{place.rating}</span>
            <span className="inline-flex items-center gap-1"><Icon name="clock" className="size-4 text-mute" />{place.eta_minutes} min</span>
          </p>
        </div>
      </div>
      <ul className="space-y-1.5 text-sm">
        {place.dishes.map((d) => (
          <li key={d.dish_id} className="flex items-center gap-2"><VegMark type={d.veg_type} /><span className="min-w-0 flex-1 truncate">{d.name}</span><span className="text-mute">₹{d.price}</span></li>
        ))}
      </ul>
    </Link>
  );
}

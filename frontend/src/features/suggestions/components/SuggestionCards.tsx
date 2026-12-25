import { DishArt } from "@/components/DishArt";
import { Icon } from "@/components/Icon";
import type { Suggestions } from "../api/suggestions";

export function SuggestionCards({ suggestions, onPick }: { suggestions: Suggestions; onPick: (message: string) => void }) {
  return (
    <ul className="grid gap-2 sm:grid-cols-3">
      {suggestions.dishes.map((d, i) => (
        <li key={d.dishId} className="animate-rise" style={{ animationDelay: `${i * 70}ms` }}>
          <button
            className="flex h-full w-full items-center gap-3 rounded-3xl bg-raised p-3 text-left transition hover:-translate-y-0.5 sm:flex-col sm:items-start"
            onClick={() => onPick(`Order ${d.name} from ${d.restaurantName}`)}
          >
            <DishArt cuisine={d.cuisine} className="size-14 sm:size-20" />
            <span>
              <span className="block leading-snug font-semibold">{d.name}</span>
              <span className="text-sm text-mute">₹{d.price} · {d.etaMinutes} min · {d.restaurantName}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** The live weather in the delivery area, with the credit its licence asks for. */
export function WeatherNow({ weather }: { weather: NonNullable<Suggestions["weather"]> }) {
  return (
    <div className="flex w-fit max-w-full animate-rise items-center gap-3 rounded-3xl bg-raised px-4 py-2.5">
      <Icon name={weather.sky} className="size-7 shrink-0 text-warm" />
      <p className="text-sm">
        <span className="font-semibold">{weather.celsius}°, {weather.label}</span> in {weather.place}
        {weather.feelsLike !== weather.celsius && <span className="text-mute"> · feels like {weather.feelsLike}°</span>}
        <span className="block text-xs text-mute">
          Weather data by <a className="underline" href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo.com</a>
        </span>
      </p>
    </div>
  );
}

import { useEffect, useState } from "react";
import { GenieLoader } from "@/components/GenieLoader";
import { NO_FILTERS, searchPlaces } from "@/features/explore/api/explore";
import { FilterBar } from "@/features/explore/components/FilterBar";
import { PlaceCard } from "@/features/explore/components/PlaceCard";
import { useLoad } from "@/lib/useLoad";

export function ExplorePage() {
  const [filters, setFilters] = useState(NO_FILTERS);
  const [applied, setApplied] = useState(filters);
  useEffect(() => {
    const timer = setTimeout(() => setApplied(filters), 250); // not one request per keystroke
    return () => clearTimeout(timer);
  }, [filters]);
  const { data, error, loading } = useLoad(() => searchPlaces(applied), applied);

  return (
    <main className="space-y-5 pb-6">
      <h1 className="text-3xl font-semibold tracking-tight">Explore</h1>
      <FilterBar filters={filters} onChange={setFilters} />
      {error && <p role="alert" className="text-danger">{error}</p>}
      {!data && loading && <GenieLoader text="Finding open restaurants" />}
      {data && (
        <>
          <p className="text-sm text-mute" role="status">
            {data.results.length ? `${data.total_restaurants} open ${data.total_restaurants === 1 ? "restaurant has" : "restaurants have"} food that fits your diet and allergies` : data.note}
          </p>
          <ul className={`grid gap-3 transition-opacity sm:grid-cols-2 lg:grid-cols-3 ${loading ? "opacity-60" : ""}`}>
            {data.results.map((p) => <li key={p.restaurant_id} className="animate-rise"><PlaceCard place={p} href={`/explore/${p.restaurant_id}`} /></li>)}
          </ul>
        </>
      )}
    </main>
  );
}

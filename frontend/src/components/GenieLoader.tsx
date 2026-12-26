import { DishArt } from "./DishArt";
import { Genie } from "./Genie";

const DISHES = ["Biryani", "South Indian", "Desserts"];

/** Shown while a page loads: the genie floats while dishes circle it. Appears a moment late, so quick pages do not flash it. */
export function GenieLoader({ text, fullScreen = false }: { text: string; fullScreen?: boolean }) {
  return (
    <div role="status" className={`flex flex-1 animate-appear flex-col items-center justify-center overflow-hidden gap-7 p-6 text-center ${fullScreen ? "min-h-dvh" : "min-h-80"}`}>
      <div className="relative size-48" aria-hidden="true">
        <span className="absolute inset-6 animate-glow rounded-full bg-glow blur-xl" />
        <span className="absolute inset-4 rounded-full border-2 border-dashed border-line" />
        <span className="absolute inset-9 animate-hover overflow-hidden rounded-full bg-glow">
          <Genie view="face" className="size-full" />
        </span>
        <span className="absolute inset-0 animate-orbit">
          {DISHES.map((cuisine, i) => (
            <span key={cuisine} className="absolute inset-0" style={{ rotate: `${i * 120}deg` }}>
              <span className="absolute top-0 left-1/2 -ml-5 size-10" style={{ rotate: `${i * -120}deg` }}>
                <DishArt cuisine={cuisine} className="size-10 animate-orbit-back shadow-lg shadow-black/20" />
              </span>
            </span>
          ))}
        </span>
      </div>
      <p className="font-display text-lg font-semibold">
        {text}
        {[0, 1, 2].map((i) => <span key={i} className="animate-blink" style={{ animationDelay: `${i * 180}ms` }}>.</span>)}
      </p>
    </div>
  );
}

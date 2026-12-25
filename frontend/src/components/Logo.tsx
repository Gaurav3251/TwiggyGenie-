import { Genie } from "@/components/Genie";

export function Logo() {
  return (
    <span className="inline-flex items-center gap-2.5 font-display text-lg font-bold tracking-tight">
      <span className="overflow-hidden rounded-2xl bg-glow"><Genie view="face" className="size-11" /></span>
      Twiggy Genie
    </span>
  );
}

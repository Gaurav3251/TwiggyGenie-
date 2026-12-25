import genie from "@/assets/genie.avif";
import genieStill from "@/assets/genie-still.webp";
import logo from "@/assets/logo.avif";
import logoStill from "@/assets/logo-still.webp";

const VIEWS = {
  full: { moving: genie, still: genieStill, width: 520, height: 620 },
  face: { moving: logo, still: logoStill, width: 96, height: 96 },
};

/** The Twiggy genie. A still picture is used for visitors who prefer less motion and for older browsers. */
export function Genie({ view, alt = "", className = "" }: { view: keyof typeof VIEWS; alt?: string; className?: string }) {
  const { moving, still, width, height } = VIEWS[view];
  return (
    <picture>
      <source media="(prefers-reduced-motion: no-preference)" type="image/avif" srcSet={moving} />
      <img src={still} alt={alt} width={width} height={height} className={className} />
    </picture>
  );
}

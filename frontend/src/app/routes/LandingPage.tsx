import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { DishArt } from "@/components/DishArt";
import { Genie } from "@/components/Genie";
import { Icon, type IconName } from "@/components/Icon";
import { CUISINES } from "@/config/options";

export function LandingPage() {
  return (
    <main className="-mx-3 overflow-x-clip md:-mx-6">
      <Hero />
      <Marquee />
      <Safety />
      <Ways />
      <section className="px-4 pt-10 pb-20 md:px-8">
        <Reveal className="mx-auto max-w-6xl rounded-[2.5rem] bg-accent px-6 py-16 text-center text-on-accent md:py-24">
          <h2 className="font-display text-4xl font-bold tracking-tight md:text-6xl">Hungry? Just say so.</h2>
          <Link to="/login" className="btn mt-8 !bg-canvas !px-8 !py-3.5 !text-base !text-ink">Start ordering <Icon name="arrow" /></Link>
        </Reveal>
      </section>
    </main>
  );
}

function Hero() {
  return (
    <section className="relative mx-auto grid max-w-6xl items-center gap-x-8 px-4 pt-8 pb-16 md:px-8 lg:min-h-[44rem] lg:grid-cols-2">
      <div className="text-center lg:text-left">
        <h1 className="animate-rise text-6xl leading-[0.95] font-extrabold tracking-tighter text-accent md:text-8xl">Say it.<br />Eat it.</h1>
        <p className="mx-auto mt-6 max-w-md animate-rise text-lg text-mute lg:mx-0" style={{ animationDelay: "80ms" }}>
          Tell Genie what you feel like. It finds the dish, respects your diet and allergies, and asks before it orders.
        </p>
        <p className="mt-7 flex animate-rise flex-wrap justify-center gap-3 lg:justify-start" style={{ animationDelay: "160ms" }}>
          <Link to="/login" className="btn !px-7 !py-3.5 !text-base">Start ordering</Link>
          <a href="#assistants" className="btn-quiet !px-7 !py-3.5 !text-base">Use your own assistant</a>
        </p>
      </div>
      <div className="relative mx-auto mt-12 w-full max-w-md lg:mt-0">
        <div className="absolute inset-x-0 top-4 -z-10 mx-auto aspect-square w-full rounded-full bg-glow opacity-50 blur-3xl" aria-hidden="true" />
        <p className="absolute top-0 left-0 z-10 max-w-32 animate-float rounded-3xl rounded-br-lg bg-surface px-4 py-3 font-display leading-tight font-semibold shadow-xl shadow-black/10 sm:max-w-40 sm:text-lg">What are you craving?</p>
        <Genie view="full" alt="The Twiggy genie rising from a brass cooking pot, holding a plate of biryani" className="mx-auto h-auto w-4/5" />
        <Conversation />
      </div>
    </section>
  );
}

const SCRIPT: { who: "you" | "step" | "genie"; text: string }[] = [
  { who: "you", text: "Something spicy under ₹300. No peanuts." },
  { who: "step", text: "Searched nearby food, under ₹300, spicy, no peanut" },
  { who: "genie", text: "Mysore Masala Dosa, ₹272, in about 25 minutes. Shall I order it?" },
  { who: "you", text: "Make it two" },
  { who: "genie", text: "Two dosas, ₹544. Reply yes and I'll place it." },
  { who: "you", text: "Yes" },
];
const PACE_MS = 1500;

/** Plays an example order in a loop. Shown whole when the visitor prefers less motion. */
function Conversation() {
  const [shown, setShown] = useState(3);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return setShown(SCRIPT.length);
    const timer = setInterval(() => setShown((n) => (n >= SCRIPT.length + 2 ? 3 : n + 1)), PACE_MS);
    return () => clearInterval(timer);
  }, []);
  return (
    <div className="relative -mt-6 flex h-60 flex-col justify-end gap-2 overflow-hidden rounded-[2rem] bg-surface p-5 text-left shadow-xl shadow-black/10" role="img" aria-label="An example order: Genie finds a spicy dish without peanuts, changes the quantity, and waits for a yes.">
      {SCRIPT.slice(0, shown).map((line, i) =>
        line.who === "step" ? (
          <p key={i} className="flex animate-rise items-center gap-2 text-sm text-mute"><Icon name="check" className="size-4 text-accent" />{line.text}</p>
        ) : (
          <p key={i} className={`w-fit max-w-[85%] animate-rise rounded-3xl px-4 py-2.5 ${line.who === "you" ? "ml-auto rounded-br-lg bg-accent text-on-accent" : "rounded-bl-lg bg-raised"}`}>{line.text}</p>
        ),
      )}
    </div>
  );
}

function Marquee() {
  return (
    <div className="overflow-hidden border-y border-line py-5" aria-hidden="true">
      <div className="flex w-max animate-marquee">
        {[...CUISINES, ...CUISINES, ...CUISINES, ...CUISINES].map((c, i) => (
          <span key={i} className="mr-10 flex items-center gap-3 font-display text-2xl font-semibold whitespace-nowrap"><DishArt cuisine={c} className="size-12" />{c}</span>
        ))}
      </div>
    </div>
  );
}

function Safety() {
  return (
    <section className="px-4 py-20 md:px-8 md:py-28">
      <div className="mx-auto grid max-w-6xl items-center gap-10 md:grid-cols-2">
        <Reveal>
          <h2 className="text-4xl font-bold tracking-tight md:text-5xl">It can't add what you can't eat.</h2>
          <p className="mt-4 max-w-md text-lg text-mute">Your diet and allergies are checked by the kitchen side of Twiggy, not left to the assistant's judgement. Even if you ask, a dish with your allergen never reaches the cart.</p>
        </Reveal>
        <Reveal className="space-y-3 rounded-[2.5rem] bg-surface p-6">
          <Verdict cuisine="Seafood" name="Prawn curry" reason="Contains shellfish" />
          <Verdict cuisine="Chinese" name="Kung pao paneer" reason="Contains peanut" />
          <Verdict cuisine="North Indian" name="Dal tadka" />
          <p className="px-2 pt-2 text-sm text-mute">Example for someone allergic to shellfish and peanuts.</p>
        </Reveal>
      </div>
    </section>
  );
}

function Verdict({ cuisine, name, reason }: { cuisine: string; name: string; reason?: string }) {
  return (
    <div className={`flex items-center gap-4 rounded-3xl bg-raised p-3 ${reason ? "opacity-70" : ""}`}>
      <DishArt cuisine={cuisine} className={`size-14 ${reason ? "grayscale" : ""}`} />
      <p className="flex-1"><span className={`font-semibold ${reason ? "line-through" : ""}`}>{name}</span><br /><span className="text-sm text-mute">{reason ?? "Safe for you"}</span></p>
      <Icon name={reason ? "cross" : "check"} className={`size-6 ${reason ? "text-danger" : "text-accent"}`} />
    </div>
  );
}

const WAYS: { icon: IconName; title: string; text: string }[] = [
  { icon: "mic", title: "Speak", text: "English, Hindi or Hinglish. Genie can read its replies aloud." },
  { icon: "friends", title: "Order together", text: "Share a link. Friends add their dishes without an account." },
  { icon: "clock", title: "Watch it arrive", text: "Every step of the order shows up in the chat by itself." },
];

function Ways() {
  return (
    <section className="px-4 md:px-8">
      <div className="mx-auto grid max-w-6xl gap-4 md:grid-cols-3">
        {WAYS.map((w) => (
          <Reveal key={w.title} className="rounded-[2rem] bg-surface p-7">
            <Icon name={w.icon} className="size-9 text-warm" />
            <h3 className="mt-6 text-2xl font-semibold">{w.title}</h3>
            <p className="mt-2 text-mute">{w.text}</p>
          </Reveal>
        ))}
        <Reveal className="grid items-center gap-6 rounded-[2rem] bg-glow p-7 md:col-span-3 md:grid-cols-2 md:p-10">
          <div id="assistants" className="scroll-mt-24">
            <h3 className="text-3xl font-semibold">Already have an assistant?</h3>
            <p className="mt-3 max-w-md">Twiggy works inside any assistant that lets you add an MCP server with a token, with the same rules and the same confirmation before an order. Your profile page has your address and token.</p>
          </div>
          <code className="overflow-x-auto rounded-3xl bg-canvas p-5 text-sm whitespace-pre">{`"twiggy": {\n  "url": "${location.origin}/mcp",\n  "headers": {\n    "Authorization": "Bearer …"\n  }\n}`}</code>
        </Reveal>
      </div>
    </section>
  );
}

/** Slides in the first time it is scrolled into view. */
function Reveal({ className = "", children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const watcher = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        ref.current?.setAttribute("data-shown", "");
        watcher.disconnect();
      },
      { threshold: 0.15 },
    );
    watcher.observe(ref.current!);
    return () => watcher.disconnect();
  }, []);
  return <div ref={ref} className={`reveal ${className}`}>{children}</div>;
}

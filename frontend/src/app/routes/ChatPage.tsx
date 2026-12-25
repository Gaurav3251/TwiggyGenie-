import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { CartPanel } from "@/features/cart/components/CartPanel";
import { ChatPanel } from "@/features/chat/components/ChatPanel";
import { useChat } from "@/features/chat/useChat";
import { speak, stopSpeaking, type SpeechLanguage } from "@/features/chat/voice";
import { HostGroup } from "@/features/groups/components/HostGroup";
import { fetchUsual } from "@/features/orders/api/orders";
import { LiveOrder } from "@/features/orders/components/LiveOrder";
import { fetchSuggestions } from "@/features/suggestions/api/suggestions";
import { SuggestionCards, WeatherNow } from "@/features/suggestions/components/SuggestionCards";
import { useLoad } from "@/lib/useLoad";

export function ChatPage() {
  const [version, setVersion] = useState(0);
  const [cartOpen, setCartOpen] = useState(false);
  const [language, setLanguage] = useState<SpeechLanguage>("en-IN");
  const [readAloud, setReadAloud] = useState(false);
  // A reply can arrive long after the message was sent, so it reads the current setting.
  const voice = useRef({ readAloud, language });
  useEffect(() => {
    voice.current = { readAloud, language };
  }, [readAloud, language]);
  useEffect(() => stopSpeaking, []);

  const chat = useChat({
    onActivity: () => setVersion((v) => v + 1),
    onReply: (text) => voice.current.readAloud && speak(text, voice.current.language),
  });

  return (
    <main className="flex min-h-0 flex-1 flex-col gap-3 md:flex-row">
      <button className="btn-quiet md:hidden" aria-expanded={cartOpen} onClick={() => setCartOpen(!cartOpen)}>
        <Icon name={cartOpen ? "chat" : "bag"} className="size-4" /> {cartOpen ? "Back to chat" : "See cart"}
      </button>
      <div className={`min-h-0 min-w-0 flex-1 md:flex ${cartOpen ? "hidden" : "flex"}`}>
        <ChatPanel
          chat={chat}
          welcome={<Welcome onSend={(text) => void chat.send(text)} />}
          renderOrder={(id) => <LiveOrder orderId={id} />}
          language={language}
          onLanguage={setLanguage}
          readAloud={readAloud}
          onReadAloud={(on) => {
            if (!on) stopSpeaking();
            setReadAloud(on);
          }}
        />
      </div>
      <aside className={`flex-col gap-3 overflow-y-auto md:flex md:w-80 ${cartOpen ? "flex" : "hidden"}`}>
        <CartPanel
          version={version}
          onPlaced={(id) => {
            chat.followOrder(id);
            setCartOpen(false);
          }}
        />
        <HostGroup onCollected={() => setVersion((v) => v + 1)} />
      </aside>
    </main>
  );
}

function Welcome({ onSend }: { onSend: (text: string) => void }) {
  // Coming back to the tab refreshes the weather, the meal and the open restaurants.
  const [visit, setVisit] = useState(0);
  useEffect(() => {
    const refresh = () => document.visibilityState === "visible" && setVisit((v) => v + 1);
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, []);
  const suggestions = useLoad(fetchSuggestions, visit).data;
  const usual = useLoad(fetchUsual, "usual").data?.[0];
  return (
    <div className="space-y-6 py-2 md:py-6">
      <h2 className="max-w-xl text-3xl font-semibold tracking-tight md:text-4xl">{suggestions?.headline ?? "What are you hungry for"}?</h2>
      {suggestions?.weather && <WeatherNow weather={suggestions.weather} />}
      {usual && (
        <button className="flex w-full animate-rise items-center gap-4 rounded-3xl bg-glow p-4 text-left transition hover:-translate-y-0.5" onClick={() => onSend(`Order my usual from ${usual.restaurantName}`)}>
          <Icon name="star" className="size-8 shrink-0" />
          <span>
            <span className="block font-semibold">Your usual from {usual.restaurantName}?</span>
            <span className="text-sm">{usual.items.map((i) => `${i.quantity} × ${i.name}`).join(", ")}</span>
          </span>
        </button>
      )}
      {suggestions && <SuggestionCards suggestions={suggestions} onPick={onSend} />}
      <div className="flex flex-wrap gap-2">
        {suggestions?.examples.map((x) => <button key={x} className="btn-quiet" onClick={() => onSend(x)}>{x}</button>)}
      </div>
    </div>
  );
}

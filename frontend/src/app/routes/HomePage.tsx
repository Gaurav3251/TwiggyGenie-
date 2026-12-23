import { useState } from "react";
import { CartPanel } from "@/features/cart/components/CartPanel";
import { ChatPanel } from "@/features/chat/components/ChatPanel";
import { OrderTracker } from "@/features/orders/components/OrderTracker";

export function HomePage() {
  const [version, setVersion] = useState(0);
  return (
    <main className="flex min-h-0 flex-1 flex-col gap-3 md:flex-row">
      <ChatPanel onActivity={() => setVersion((v) => v + 1)} />
      <aside className="flex flex-col gap-3 overflow-y-auto md:w-72">
        <CartPanel version={version} />
        <OrderTracker version={version} />
      </aside>
    </main>
  );
}

import { useEffect, useState } from "react";
import { Icon } from "@/components/Icon";
import { cancelOrder, isFinished, STEPS, watchOrder, type OrderView } from "../api/orders";

const WORDS: Record<OrderView["status"], string> = {
  PLACED: "Order placed",
  ACCEPTED: "The restaurant accepted your order",
  PREPARING: "Your food is being prepared",
  OUT_FOR_DELIVERY: "Out for delivery",
  DELIVERED: "Delivered. Enjoy your meal!",
  CANCELLED: "Order cancelled",
};

/** Follows one order. The server pushes each status change. */
export function LiveOrder({ orderId }: { orderId: string }) {
  const [order, setOrder] = useState<OrderView | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const stop = new AbortController();
    void (async () => {
      let done = false;
      // The server ends the stream after a few minutes, so reconnect until the order is finished.
      for (let failures = 0; !done && !stop.signal.aborted && failures < 5; ) {
        await watchOrder(orderId, stop.signal, (o) => {
          setOrder(o);
          setError("");
          failures = 0;
          done = isFinished(o);
        }).catch((e: Error) => {
          if (stop.signal.aborted) return;
          failures++;
          setError(e.message);
          return new Promise((r) => setTimeout(r, 4000));
        });
      }
    })();
    return () => stop.abort();
  }, [orderId]);

  async function cancel() {
    setError("");
    try {
      setOrder(await cancelOrder(orderId));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (!order) return <p className="rounded-3xl bg-raised px-4 py-3 text-sm text-mute">{error || "Loading your order…"}</p>;
  return <OrderCard order={order} error={error} onCancel={() => void cancel()} />;
}

export function OrderCard({ order, error, onCancel }: { order: OrderView; error: string; onCancel: () => void }) {
  const step = STEPS.indexOf(order.status as (typeof STEPS)[number]);
  return (
    <section className="rounded-3xl border border-line bg-canvas p-4" aria-label={`Order from ${order.restaurantName}`}>
      <p className="font-semibold" role="status">{WORDS[order.status]}</p>
      <p className="text-sm text-mute">{order.restaurantName} · ₹{order.total} · about {order.etaMinutes} min · {order.orderId}</p>
      {step >= 0 && (
        <ol className="mt-3 flex gap-1.5">
          {STEPS.map((s, i) => (
            <li key={s} className={`h-2 flex-1 rounded-full transition-colors duration-700 ${i <= step ? "bg-accent" : "bg-raised"} ${i === step && step < 4 ? "animate-blink" : ""}`}>
              <span className="sr-only">{s.replaceAll("_", " ").toLowerCase()}{i <= step ? ", done" : ""}</span>
            </li>
          ))}
        </ol>
      )}
      {step >= 0 && step < 3 && (
        <button className="btn-quiet mt-3" onClick={onCancel}><Icon name="cross" className="size-4" /> Cancel order</button>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
    </section>
  );
}

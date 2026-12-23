import { useEffect, useState } from "react";
import { cancelOrder, fetchOrders, STEPS, watchOrder, type OrderView } from "../api/orders";

const finished = (o: OrderView) => o.status === "DELIVERED" || o.status === "CANCELLED";

/** The latest order with live status. `version` changes whenever an order may have changed. */
export function OrderTracker({ version }: { version: number }) {
  const [order, setOrder] = useState<OrderView | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetchOrders().then((all) => setOrder(all[0] ?? null), () => {});
  }, [version]);

  // The server ends the stream after a few minutes, so reconnect until the order is finished.
  const liveId = order && !finished(order) ? order.orderId : null;
  useEffect(() => {
    if (!liveId) return;
    const stop = new AbortController();
    void (async () => {
      let done = false;
      while (!done && !stop.signal.aborted) {
        await watchOrder(liveId, stop.signal, (o) => {
          setOrder(o);
          done = finished(o);
        }).catch(() => new Promise((r) => setTimeout(r, 5000)));
      }
    })();
    return () => stop.abort();
  }, [liveId]);

  if (!order) return null;
  const step = STEPS.indexOf(order.status as (typeof STEPS)[number]);

  async function cancel() {
    setError("");
    try {
      setOrder(await cancelOrder(order!.orderId));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <section className="card text-sm" aria-live="polite">
      <h2 className="font-semibold">Latest order</h2>
      <p>{order.restaurantName} · ₹{order.total}</p>
      <p className="text-slate-500">{order.orderId}</p>
      {order.status === "CANCELLED" ? (
        <p className="text-red-600">Cancelled</p>
      ) : (
        <ol className="mt-2">
          {STEPS.map((s, i) => (
            <li key={s} className={i <= step ? "font-medium text-green-700" : "text-slate-400"}>
              {s.replaceAll("_", " ").toLowerCase()}
            </li>
          ))}
        </ol>
      )}
      {step >= 0 && step < 3 && <button className="btn-quiet mt-2" onClick={() => void cancel()}>Cancel order</button>}
      {error && <p role="alert" className="text-red-600">{error}</p>}
    </section>
  );
}

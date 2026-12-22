import { useEffect, useState } from "react";
import type { CartView, OrderView } from "../../../shared/types.js";
import { api, watchOrder } from "../api.js";

const STEPS = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"] as const;
const finished = (o: OrderView) => o.status === "DELIVERED" || o.status === "CANCELLED";

/** `version` changes whenever the chat may have changed the cart or orders. */
export function CartPanel({ version }: { version: number }) {
  const [cart, setCart] = useState<CartView | null>(null);
  const [order, setOrder] = useState<OrderView | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<CartView>("/cart").then(setCart, (e) => setError(e.message));
    api<OrderView[]>("/orders").then((all) => setOrder(all[0] ?? null), () => {});
  }, [version]);

  // Live status: the server ends the stream after a few minutes, so reconnect until the order is finished.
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

  async function act(work: () => Promise<unknown>) {
    setError("");
    try {
      await work();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  const setQuantity = (dishId: string, quantity: number) =>
    act(async () => setCart(await api<CartView>("/cart/items", { dishId, quantity, mode: "set" })));

  return (
    <aside className="flex flex-col gap-3 overflow-y-auto md:w-72">
      <section className="card text-sm">
        <h2 className="font-semibold">Your cart</h2>
        {!cart?.items.length ? (
          <p className="text-slate-500">Empty</p>
        ) : (
          <>
            <p className="text-slate-500">{cart.restaurantName} · about {cart.etaMinutes} min</p>
            <ul className="my-2 space-y-2">
              {cart.items.map((i) => (
                <li key={i.dishId} className="flex items-center justify-between gap-2">
                  <span className="flex-1">{i.name}<br /><span className="text-slate-500">₹{i.lineTotal}</span></span>
                  <button className="btn-quiet" aria-label={`One less ${i.name}`} onClick={() => setQuantity(i.dishId, i.quantity - 1)}>−</button>
                  <span>{i.quantity}</span>
                  <button className="btn-quiet" aria-label={`One more ${i.name}`} onClick={() => setQuantity(i.dishId, i.quantity + 1)}>+</button>
                </li>
              ))}
            </ul>
            <p className="font-semibold">Total ₹{cart.total}</p>
            {cart.warnings.map((w) => <p key={w} className="text-amber-700">{w}</p>)}
          </>
        )}
        {error && <p role="alert" className="text-red-600">{error}</p>}
      </section>

      {order && (
        <section className="card text-sm" aria-live="polite">
          <h2 className="font-semibold">Latest order</h2>
          <p>{order.restaurantName} · ₹{order.total}</p>
          <p className="text-slate-500">{order.orderId}</p>
          {order.status === "CANCELLED" ? (
            <p className="text-red-600">Cancelled</p>
          ) : (
            <ol className="mt-2">
              {STEPS.map((s, i) => (
                <li key={s} className={i <= STEPS.indexOf(order.status as (typeof STEPS)[number]) ? "font-medium text-green-700" : "text-slate-400"}>
                  {s.replaceAll("_", " ").toLowerCase()}
                </li>
              ))}
            </ol>
          )}
          {STEPS.indexOf(order.status as (typeof STEPS)[number]) >= 0 && STEPS.indexOf(order.status as (typeof STEPS)[number]) < 3 && (
            <button className="btn-quiet mt-2" onClick={() => act(async () => setOrder(await api<OrderView>(`/orders/${order.orderId}/cancel`, undefined, "POST")))}>
              Cancel order
            </button>
          )}
        </section>
      )}
    </aside>
  );
}

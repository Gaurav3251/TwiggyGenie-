import { isFinished, type OrderView } from "../api/orders";
import { LiveOrder } from "./LiveOrder";

interface Props {
  orders: OrderView[];
  busy: boolean;
  onReorder: (order: OrderView) => void;
}

export function OrderHistory({ orders, busy, onReorder }: Props) {
  const active = orders.filter((o) => !isFinished(o));
  const past = orders.filter(isFinished);
  return (
    <div className="space-y-6">
      {active.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">On the way</h2>
          {active.map((o) => <LiveOrder key={o.orderId} orderId={o.orderId} />)}
        </section>
      )}
      {past.length > 0 && (
        <section>
          <h2 className="text-lg font-semibold">Past orders</h2>
          <ul className="divide-y divide-line">
            {past.map((o) => (
              <li key={o.orderId} className="flex flex-wrap items-center gap-3 py-4">
                <div className="min-w-0 flex-1 basis-60">
                  <p className="font-medium">{o.restaurantName}</p>
                  <p className="text-sm text-mute">{o.items.map((i) => `${i.quantity} × ${i.name}`).join(", ")}</p>
                  <p className="text-sm text-mute">
                    {new Date(o.placedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} · ₹{o.total} · {o.status.toLowerCase()}
                  </p>
                </div>
                <button className="btn-quiet" disabled={busy} onClick={() => onReorder(o)}>Order again</button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

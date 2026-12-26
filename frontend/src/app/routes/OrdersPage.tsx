import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { GenieLoader } from "@/components/GenieLoader";
import { addDish } from "@/features/cart/api/cart";
import { fetchOrders, type OrderView } from "@/features/orders/api/orders";
import { OrderHistory } from "@/features/orders/components/OrderHistory";
import { useLoad } from "@/lib/useLoad";

export function OrdersPage() {
  const { data: orders, error, loading } = useLoad(fetchOrders, "orders");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const navigate = useNavigate();

  /** Fills the cart again. The user still reviews it before anything is ordered. */
  async function reorder(order: OrderView) {
    if (!confirm(`Replace your cart with this order from ${order.restaurantName}?`)) return;
    setBusy(true);
    setNote("");
    try {
      for (const [i, item] of order.items.entries()) await addDish(item.dishId, item.quantity, i === 0);
      navigate("/chat");
    } catch (e) {
      setNote((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <main className="card mx-auto w-full max-w-3xl space-y-5">
      <h1 className="text-2xl font-semibold">Orders</h1>
      {(error || note) && <p role="alert" className="text-danger">{error || note}</p>}
      {!orders && loading && <GenieLoader text="Fetching your orders" />}
      {orders && !orders.length && <p className="text-mute">No orders yet. <Link to="/chat" className="link">Ask Genie for something</Link></p>}
      {orders && <OrderHistory orders={orders} busy={busy} onReorder={(o) => void reorder(o)} />}
    </main>
  );
}

import { useEffect, useState } from "react";
import { fetchCart, setQuantity, type CartView } from "../api/cart";

/** `version` changes whenever the chat may have changed the cart. */
export function CartPanel({ version }: { version: number }) {
  const [cart, setCart] = useState<CartView | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetchCart().then(setCart, (e) => setError(e.message));
  }, [version]);

  async function change(dishId: string, quantity: number) {
    setError("");
    try {
      setCart(await setQuantity(dishId, quantity));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return <CartSummary cart={cart} error={error} onChange={(dishId, quantity) => void change(dishId, quantity)} />;
}

interface SummaryProps {
  cart: CartView | null;
  error: string;
  onChange: (dishId: string, quantity: number) => void;
}

/** What the cart looks like, separate from how it is loaded. */
export function CartSummary({ cart, error, onChange }: SummaryProps) {
  return (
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
                <button className="btn-quiet" aria-label={`One less ${i.name}`} onClick={() => onChange(i.dishId, i.quantity - 1)}>−</button>
                <span>{i.quantity}</span>
                <button className="btn-quiet" aria-label={`One more ${i.name}`} onClick={() => onChange(i.dishId, i.quantity + 1)}>+</button>
              </li>
            ))}
          </ul>
          <p className="font-semibold">Total ₹{cart.total}</p>
          {cart.warnings.map((w) => <p key={w} className="text-amber-700">{w}</p>)}
        </>
      )}
      {error && <p role="alert" className="text-red-600">{error}</p>}
    </section>
  );
}

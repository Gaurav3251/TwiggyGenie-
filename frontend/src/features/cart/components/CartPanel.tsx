import { useEffect, useState } from "react";
import { Icon } from "@/components/Icon";
import { fetchCart, placeOrder, previewOrder, setQuantity, type CartView, type Preview } from "../api/cart";

interface Props {
  /** Changes whenever something else may have changed the cart. */
  version: number;
  onPlaced: (orderId: string) => void;
}

export function CartPanel({ version, onPlaced }: Props) {
  const [cart, setCart] = useState<CartView | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setPreview(null); // a changed cart makes the review out of date
    fetchCart().then(setCart, (e) => setError(e.message));
  }, [version]);

  async function run(work: () => Promise<void>) {
    setError("");
    setBusy(true);
    try {
      await work();
    } catch (e) {
      setPreview(null);
      setError((e as Error).message);
    }
    setBusy(false);
  }

  if (preview)
    return (
      <Checkout
        preview={preview}
        busy={busy}
        onBack={() => setPreview(null)}
        onPlace={(large) =>
          void run(async () => {
            const { orderId } = await placeOrder(preview.confirmation_id, large);
            setPreview(null);
            setCart(null);
            onPlaced(orderId);
          })
        }
      />
    );
  return (
    <CartSummary
      cart={cart}
      error={error}
      busy={busy}
      onChange={(dishId, quantity) => void run(async () => setCart(await setQuantity(dishId, quantity)))}
      onClear={() =>
        void run(async () => {
          for (const item of cart?.items ?? []) setCart(await setQuantity(item.dishId, 0));
        })
      }
      onCheckout={() => void run(async () => setPreview(await previewOrder()))}
    />
  );
}

interface SummaryProps {
  cart: CartView | null;
  error: string;
  busy?: boolean;
  onChange: (dishId: string, quantity: number) => void;
  onClear: () => void;
  onCheckout: () => void;
}

/** What the cart looks like, separate from how it is loaded. */
export function CartSummary({ cart, error, busy = false, onChange, onClear, onCheckout }: SummaryProps) {
  return (
    <section className="card" aria-label="Cart">
      <h2 className="text-lg font-semibold">Your cart</h2>
      {!cart?.items.length ? (
        <p className="mt-1 text-sm text-mute">Empty. Ask Genie for something, or pick from a menu.</p>
      ) : (
        <>
          <p className="text-sm text-mute">{cart.restaurantName}{cart.etaMinutes !== null && ` · about ${cart.etaMinutes} min`}</p>
          <ul className="my-3 space-y-3">
            {cart.items.map((i) => (
              <li key={i.dishId} className="flex items-center gap-2">
                <span className="min-w-0 flex-1 text-sm leading-snug">{i.name}<br /><span className="text-mute">₹{i.lineTotal}</span></span>
                <span className="flex items-center gap-1 rounded-full bg-raised p-1">
                  <button className="rounded-full p-1.5 hover:bg-surface" disabled={busy} aria-label={`One less ${i.name}`} onClick={() => onChange(i.dishId, i.quantity - 1)}><Icon name="minus" className="size-4" /></button>
                  <span className="min-w-5 text-center text-sm font-semibold tabular-nums">{i.quantity}</span>
                  <button className="rounded-full p-1.5 hover:bg-surface" disabled={busy} aria-label={`One more ${i.name}`} onClick={() => onChange(i.dishId, i.quantity + 1)}><Icon name="plus" className="size-4" /></button>
                </span>
              </li>
            ))}
          </ul>
          {cart.warnings.map((w) => <p key={w} className="mb-2 text-sm text-caution">{w}</p>)}
          {cart.problem && <p role="alert" className="mb-3 text-sm text-danger">{cart.problem}</p>}
          {cart.problem && <button className="btn-quiet mb-2 w-full" disabled={busy} onClick={onClear}>Clear cart</button>}
          <button className="btn w-full" disabled={busy || cart.problem !== null} onClick={onCheckout}>Review order · Total ₹{cart.total}</button>
        </>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
    </section>
  );
}

interface CheckoutProps {
  preview: Preview;
  busy: boolean;
  onBack: () => void;
  onPlace: (confirmLarge: boolean) => void;
}

/** The same preview and confirmation the assistants use. Large orders are asked twice here too. */
export function Checkout({ preview, busy, onBack, onPlace }: CheckoutProps) {
  const [sure, setSure] = useState(false);
  const large = preview.requires_large_order_confirmation;
  const { cart } = preview;
  return (
    <section className="card animate-rise" aria-label="Review order">
      <h2 className="text-lg font-semibold">Review your order</h2>
      <p className="text-sm text-mute">{cart.restaurantName}</p>
      <ul className="my-3 space-y-1 text-sm">
        {cart.items.map((i) => (
          <li key={i.dishId} className="flex justify-between gap-3"><span>{i.quantity} × {i.name}</span><span className="tabular-nums">₹{i.lineTotal}</span></li>
        ))}
      </ul>
      <p className="flex justify-between border-t border-line pt-3 font-semibold"><span>Total</span><span>₹{cart.total}</span></p>
      <p className="mt-1 text-sm text-mute">To {preview.delivery_address}, in about {cart.etaMinutes} minutes</p>
      {cart.warnings.map((w) => <p key={w} className="mt-2 text-sm text-caution">{w}</p>)}
      {large && sure && <p role="alert" className="mt-2 text-sm text-caution">This is above ₹2,000. Place it for ₹{cart.total}?</p>}
      <div className="mt-4 flex gap-2">
        <button className="btn flex-1" disabled={busy} onClick={() => (large && !sure ? setSure(true) : onPlace(large))}>
          {large && sure ? "Yes, I'm sure" : "Place order"}
        </button>
        <button className="btn-quiet" disabled={busy} onClick={onBack}>Back</button>
      </div>
    </section>
  );
}

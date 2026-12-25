import { Icon } from "@/components/Icon";
import type { Group } from "../api/groups";

interface Props {
  items: Group["items"];
  empty: string;
  /** Ids this browser added, which it may remove. */
  mine?: Record<number, string>;
  onRemove?: (id: number) => void;
}

export function GroupItems({ items, empty, mine = {}, onRemove }: Props) {
  if (!items.length) return <p className="text-sm text-mute">{empty}</p>;
  return (
    <ul className="space-y-2 text-sm">
      {items.map((i) => (
        <li key={i.id} className="flex animate-rise items-center gap-2">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-glow font-semibold" aria-hidden="true">{i.guest[0].toUpperCase()}</span>
          <span className="min-w-0 flex-1"><span className="font-medium">{i.guest}</span> · {i.quantity} × {i.name}</span>
          <span className="text-mute">₹{i.lineTotal}</span>
          {onRemove && mine[i.id] && <button className="btn-icon !size-8" aria-label={`Remove ${i.name}`} onClick={() => onRemove(i.id)}><Icon name="cross" className="size-4" /></button>}
        </li>
      ))}
    </ul>
  );
}

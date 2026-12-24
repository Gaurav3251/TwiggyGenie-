"""Fixed replies and intent checks done in code, to keep safety predictable and save LLM calls."""

import re

from app.core.types import LARGE_ORDER_LIMIT

YES = re.compile(
    r"^(yes|yep|yeah|y|ok|okay|sure|confirm|confirmed|haan|haan ji|ha|go ahead|do it"
    r"|place it|place order|place the order)"
    r"( (please|confirm|go ahead|place it|place order|place the order))?$"
)
NO = re.compile(r"^(no|nope|nahi|cancel|stop|not now|don'?t|no thanks|no thank you|don'?t order)$")


def _clean(text: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[.!,]+", " ", text.strip().lower())).strip()


def is_yes(text: str) -> bool:
    """Only a plain yes counts. "yes but make it two" is an edit, not a yes."""
    return bool(YES.match(_clean(text)))


def is_no(text: str) -> bool:
    return bool(NO.match(_clean(text)))


def is_track_request(text: str) -> bool:
    return bool(
        re.match(r"^(track( my)?( (order|food))?|where(s| is|'s) my (order|food)|(my )?order status)\??$", _clean(text))
    )


_NEGATED = r"\b(don'?t|do not|never|not|no need to|mat|nahi)\b.*\b{verb}|\b{verb}\w*\s+(mat|nahi|na)\b"
_REPLACE = (
    r"\b(replace|clear|empty|remove|delete)\b.{0,20}\b(cart|order|it|everything|all)\b"
    r"|\bstart (over|fresh|again)\b|\bnew (cart|order)\b|^(please )?(replace|clear)( please| karo| kar do)?$"
)


def _clauses(text: str) -> list[str]:
    return re.split(r"[.,;!?]|\bbut\b", text.lower().replace("\u2019", "'"))


def wants_cancel_order(text: str) -> bool:
    """The user's own message must ask for it. "Do not cancel my order" does not."""
    return any(
        re.search(r"\bcancel\b.*\border\b|\border\b.*\bcancel\b", clause)
        and not re.search(_NEGATED.format(verb="cancel"), clause)
        for clause in _clauses(text)
    )


def allows_cart_replace(message: str, previous_reply: str) -> bool:
    """Emptying the cart needs the user's word, not only the model's."""
    for clause in _clauses(message):
        clause = clause.strip()
        if re.search(_REPLACE, clause) and not re.search(_NEGATED.format(verb="(replace|clear|empty|remove)"), clause):
            return True
    # A bare "yes" counts only when replacing was the one thing asked.
    asked = previous_reply.lower()
    return is_yes(message) and "replace" in asked and "first" not in asked


def is_make_it_n(text: str) -> bool:
    return bool(re.match(r"^make (it|that) (\d+|one|two|three|four|five)( please)?$", _clean(text)))


def preview_reply(preview: dict) -> str:
    cart = preview["cart"]
    lines = [f"Here is your order from {cart['restaurantName']}:"]
    lines += [f"• {i['quantity']} × {i['name']} — ₹{i['lineTotal']}" for i in cart["items"]]
    lines.append(f"Total: ₹{cart['total']} · about {cart['etaMinutes']} minutes to {preview['delivery_address']}")
    lines += cart["warnings"]
    if preview["requires_large_order_confirmation"]:
        lines.append(f"This is above ₹{LARGE_ORDER_LIMIT}, so I will ask you twice.")
    lines.append('Reply "yes" to place it, "no" to hold, or tell me what to change.')
    return "\n".join(lines)


def large_order_reply(total: int) -> str:
    return f'Just to be sure: this order is ₹{total}, above ₹{LARGE_ORDER_LIMIT}. Reply "yes" once more to place it.'


def order_reply(order: dict) -> str:
    return (
        f"Order {order['orderId']} placed with {order['restaurantName']}: ₹{order['total']}, "
        f"arriving in about {order['etaMinutes']} minutes."
    )


def status_reply(order: dict) -> str:
    status = order["status"].replace("_", " ").lower()
    return f"Order {order['orderId']} from {order['restaurantName']} is {status} (₹{order['total']})."

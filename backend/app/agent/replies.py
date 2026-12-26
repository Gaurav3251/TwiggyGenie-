"""Fixed replies and intent checks done in code, to keep safety predictable and save LLM calls."""

import re

from app.agent.hindi import romanise
from app.core.types import LARGE_ORDER_LIMIT

# Common Hindi words that are not also English words.
_HINDI = re.compile(
    r"\b(hai|hain|mujhe|mera|meri|mere|chahiye|karo|kar ?do|karna|kya|kuch|aur|bhi|nahi|haan|wala|wali|khana|accha"
    r"|achha|teekha|sasta|jaldi|dikhao|batao|lao|dedo|de do|mangwa\w*|kahan|yaar|bhai|thoda|zyada|iske|sath|theek)\b"
    r"|[\u0900-\u097f]"
)

# A yes is made only of words that agree. Any other word, such as "but", "two" or "less", makes it an edit.
_AGREE = (
    r"yes|yep|yeah|yup|ya|y|ok|okay|sure|of course|absolutely|definitely|confirm|confirmed|go ahead|go for it|do it"
    r"|place (?:it|order|the order|my order|this order)|order (?:it|now|this)|haan|haa|ha|ji haan|bilkul"
    r"|theek hai|thik hai|kar ?do|kar dijiye|order kar ?do|order kar dijiye|mangwa do|\u0939\u093e\u0901"
)
_POLITE = (
    r"please|thanks|thank you|now|ji|bhai|yaar|i|i do|i'm sure|i am sure|i want it|sounds good|looks good|perfect"
    r"|(?:for )?(?:the|this|my) (?:large )?order"
)
YES = re.compile(
    r"^(?!ha ha\b|(?:ok|okay|theek hai|thik hai) (?:thanks|thank you)$)"  # laughter, or only polite
    rf"(?:(?:{_POLITE}) )*(?:{_AGREE})(?: (?:{_AGREE}|{_POLITE}))*$"
)
_THUMBS_UP = re.compile("[\U0001f44d\u2705\U0001f44c][\U0001f3fb-\U0001f3ff]?\ufe0f?")
NO = re.compile(
    r"^(no|nope|nahi|cancel|stop|not now|don'?t|no thanks|no thank you|don'?t order"
    r"|nahi ji|mat karo|rehne do|abhi nahi|\u0928\u0939\u0940\u0902)$"
)


def _clean(text: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[.!,]+", " ", romanise(text).strip().lower())).strip()


def is_hinglish(text: str) -> bool | None:
    """None when the message is too short to tell, such as "ok" or "2"."""
    cleaned = _clean(text)
    if _HINDI.search(cleaned) or _HINDI.search(text):
        return True
    return False if len(cleaned.split()) >= 3 else None


def is_yes(text: str) -> bool:
    """Only a plain yes counts. "yes but make it two" is an edit, not a yes."""
    return bool(YES.match(_clean(_THUMBS_UP.sub(" yes ", text).replace("\u2019", "'"))))


def is_no(text: str) -> bool:
    return bool(NO.match(_clean(text)))


def is_track_request(text: str) -> bool:
    return bool(
        re.match(
            r"^(track( my)?( (order|food))?|where(s| is|'s) my (order|food)|(my )?order status"
            r"|(mera |mere )?(order|khana) (kahan|kidhar|kaha) (hai|h|pahucha|tak pahucha))\??$",
            _clean(text),
        )
    )


_NEGATED = r"\b(don'?t|do not|never|not|no need to|mat|nahi)\b.*\b{verb}|\b{verb}\w*\s+(mat|nahi|na)\b"
_REPLACE = (
    r"\b(replace|clear|empty|remove|delete)\b.{0,20}\b(cart|order|it|everything|all)\b"
    r"|\bstart (over|fresh|again)\b|\bnew (cart|order)\b|^(please )?(replace|clear)( please| karo| kar do)?$"
)


def _clauses(text: str) -> list[str]:
    return re.split(r"[.,;!?]|\bbut\b", romanise(text).lower().replace("\u2019", "'"))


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


def preview_reply(preview: dict, hinglish: bool = False, max_minutes: int | None = None) -> str:
    cart = preview["cart"]
    late = max_minutes is not None and cart["etaMinutes"] > max_minutes
    items = [f"• {i['quantity']} × {i['name']} — ₹{i['lineTotal']}" for i in cart["items"]]
    large = preview["requires_large_order_confirmation"]
    if hinglish:
        lines = [f"{cart['restaurantName']} se aapka order:", *items]
        lines.append(f"Total: ₹{cart['total']} · lagbhag {cart['etaMinutes']} minute, {preview['delivery_address']}")
        if late:
            lines.append(f"Dhyan dein: yeh aapke {max_minutes} minute se zyada lega.")
        lines += cart["warnings"]
        if large:
            lines.append(f"Yeh ₹{LARGE_ORDER_LIMIT} se zyada hai, isliye main do baar poochunga.")
        lines.append('Order karne ke liye "haan" likhiye, rokne ke liye "nahi", ya bataiye kya badalna hai.')
        return "\n".join(lines)
    lines = [f"Here is your order from {cart['restaurantName']}:", *items]
    lines.append(f"Total: ₹{cart['total']} · about {cart['etaMinutes']} minutes to {preview['delivery_address']}")
    if late:
        lines.append(f"Please note: that is longer than the {max_minutes} minutes you asked for.")
    lines += cart["warnings"]
    if large:
        lines.append(f"This is above ₹{LARGE_ORDER_LIMIT}, so I will ask you twice.")
    lines.append('Reply "yes" to place it, "no" to hold, or tell me what to change.')
    return "\n".join(lines)


def declined_reply(hinglish: bool = False) -> str:
    if hinglish:
        return "Theek hai, maine kuch order nahi kiya. Aapka cart saved hai."
    return "Okay, I have not ordered anything. Your cart is saved."


def large_order_reply(total: int, hinglish: bool = False) -> str:
    if hinglish:
        return f'Ek baar aur pakka kar dijiye: yeh order ₹{total} ka hai. Place karne ke liye phir se "haan" likhiye.'
    return f'Just to be sure: this order is ₹{total}, above ₹{LARGE_ORDER_LIMIT}. Reply "yes" once more to place it.'


def order_reply(order: dict, hinglish: bool = False) -> str:
    name, total, eta = order["restaurantName"], order["total"], order["etaMinutes"]
    if hinglish:
        return f"Order {order['orderId']} ho gaya! {name}, ₹{total}, lagbhag {eta} minute mein pahunchega."
    return f"Order {order['orderId']} placed with {name}: ₹{total}, arriving in about {eta} minutes."


def status_reply(order: dict, hinglish: bool = False) -> str:
    status = order["status"].replace("_", " ").lower()
    if hinglish:
        return f"{order['restaurantName']} ka order {order['orderId']} abhi: {status} (₹{order['total']})."
    return f"Order {order['orderId']} from {order['restaurantName']} is {status} (₹{order['total']})."

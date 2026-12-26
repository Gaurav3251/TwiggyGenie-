"""Hindi script to the Roman spelling that the code checks already know. Speech often arrives in Hindi script."""

import re

_WORDS = {
    "haan": "हाँ हां हा",
    "ji": "जी",
    "nahi": "नहीं नही नहि",
    "mat": "मत",
    "theek": "ठीक",
    "hai": "है",
    "hoon": "हूँ हूं",
    "kar": "कर",
    "karo": "करो",
    "do": "दो",
    "rehne": "रहने",
    "abhi": "अभी",
    "yes": "यस येस",
    "no": "नो",
    "ok": "ओके",
    "mera": "मेरा",
    "mere": "मेरे",
    "khana": "खाना",
    "kahan": "कहाँ कहां",
    "order": "ऑर्डर आर्डर ऑडर",
    "cancel": "कैंसिल कैंसल कैन्सल",
    "cart": "कार्ट",
    "replace": "रिप्लेस",
    "se": "से",
    "ke": "के",
    "bina": "बिना बगैर",
    "allergy": "एलर्जी ऐलर्जी अलर्जी एलर्जिक",
    "mungfali": "मूंगफली मूँगफली मुंगफली पीनट पीनट्स",
    "kaju": "काजू",
    "badam": "बादाम",
    "walnut": "अखरोट",
    "nuts": "नट्स",
    "doodh": "दूध",
    "dairy": "डेयरी डेरी",
    "wheat": "गेहूं गेहूँ",
    "gluten": "ग्लूटेन",
    "soya": "सोया सोयाबीन",
    "egg": "अंडा अंडे अण्डा एग",
    "prawn": "झींगा झींगे प्रॉन",
    "jain": "जैन",
    "vegetarian": "शाकाहारी वेजिटेरियन",
    "veg": "वेज",
    "non": "नॉन",
    "pure": "प्योर शुद्ध",
    "min": "मिनट मिनिट",
    "aadhe": "आधे",
    "ghante": "घंटे घण्टे",
}
_ROMAN = {hindi: roman for roman, spellings in _WORDS.items() for hindi in spellings.split()}


def romanise(text: str) -> str:
    """Known words only. Everything else is left as it was."""
    return re.sub(r"[\u0900-\u0963\u0966-\u097f]+", lambda m: _ROMAN.get(m[0], m[0]), text.replace("।", "."))

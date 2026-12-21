"""Input validation and passive rule-based security indicator utilities."""

from __future__ import annotations

import re
from typing import Any, Dict, List

RULES: List[Dict[str, Any]] = [
    {
        "category": "Urgent Payment Requests",
        "severity": "High",
        "pattern": re.compile(
            r"\b(?:pay(?:ment)?\s+(?:immediately|now|urgently|overdue)|wire\s+transfer|gift\s+card|send\s+money|bitcoin|crypto\s+transfer|final\s+notice)\b",
            re.IGNORECASE,
        ),
        "guidance": "Verify payment demands through an independent, known phone number or portal.",
    },
    {
        "category": "Prize & Lottery Scams",
        "severity": "High",
        "pattern": re.compile(
            r"\b(?:congratulations|you\s+(?:have\s+)?won|free\s+prize|claim\s+your\s+(?:prize|reward|bonus)|lottery|jackpot|cash\s+draw)\b",
            re.IGNORECASE,
        ),
        "guidance": "Unsolicited prize or cash-draw claims are common lures for advance-fee fraud.",
    },
    {
        "category": "Password & Credential Requests",
        "severity": "High",
        "pattern": re.compile(
            r"\b(?:enter\s+your\s+password|confirm\s+your\s+password|reset\s+password\s+immediately|one[- ]time\s+(?:code|otp|passcode)|share\s+your\s+(?:pin|cvv|ssn))\b",
            re.IGNORECASE,
        ),
        "guidance": "Legitimate organizations never ask for passwords, OTPs, or PINs by email or SMS.",
    },
    {
        "category": "Account Verification Requests",
        "severity": "Medium",
        "pattern": re.compile(
            r"\b(?:verify\s+your\s+account|account\s+(?:suspended|locked|compromised|limited)|urgent\s+reply\s+required|keep\s+your\s+(?:account|service)\s+active)\b",
            re.IGNORECASE,
        ),
        "guidance": "Visit the official website directly instead of clicking links inside messages.",
    },
    {
        "category": "Financial Fraud Phrases",
        "severity": "High",
        "pattern": re.compile(
            r"\b(?:bank\s+account\s+details|tax\s+refund|inheritance|beneficiary|unclaimed\s+funds|double\s+your\s+money|processing\s+fee)\b",
            re.IGNORECASE,
        ),
        "guidance": "Never disclose bank details or pay upfront fees to unlock promised funds.",
    },
]

URL_RE = re.compile(r"(?:https?://|www\.)[^\s<>\"')]+", re.IGNORECASE)
SHORTENER_RE = re.compile(r"\b(?:bit\.ly|tinyurl\.com|t\.co|goo\.gl|ow\.ly|is\.gd|rb\.gy)\b", re.IGNORECASE)
IP_URL_RE = re.compile(r"^https?://\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?(?:/|$)", re.IGNORECASE)
RISKY_TLD_RE = re.compile(r"\.(?:xyz|top|click|zip|mov|tk|ml|ga|cf|gq)(?:/|$|\?)", re.IGNORECASE)
EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]{2,}$")


def validate_email_input(subject: str, body: str) -> tuple[bool, str]:
    if not (subject or "").strip() and not (body or "").strip():
        return False, "Please provide an email subject or message body."
    if len(subject or "") > 500 or len(body or "") > 20000:
        return False, "Input exceeds allowed length (500 subject / 20,000 body chars)."
    return True, ""


def analyze_security_indicators(subject: str, body: str, sender: str = "") -> Dict[str, Any]:
    """Passive heuristic inspection — strictly separate from ML predictions."""
    combined = f"{subject}\n{body}"
    indicators: List[Dict[str, Any]] = []
    score = 0

    for rule in RULES:
        hits = sorted({m.group(0).strip().lower() for m in rule["pattern"].finditer(combined)})[:5]
        if hits:
            indicators.append(
                {
                    "category": rule["category"],
                    "severity": rule["severity"],
                    "matched_phrases": hits,
                    "guidance": rule["guidance"],
                }
            )
            score += 3 if rule["severity"] == "High" else 2

    urls = sorted(set(URL_RE.findall(combined)))[:10]
    url_flags: List[str] = []
    for url in urls:
        if IP_URL_RE.search(url):
            url_flags.append(f"IP-based link ({url[:48]})")
        elif SHORTENER_RE.search(url):
            url_flags.append(f"Shortened URL ({url[:48]})")
        elif RISKY_TLD_RE.search(url):
            url_flags.append(f"High-risk TLD ({url[:48]})")
        elif url.lower().startswith("http://"):
            url_flags.append(f"Unencrypted HTTP ({url[:48]})")

    if url_flags:
        indicators.append(
            {
                "category": "Suspicious URL Patterns",
                "severity": "High",
                "matched_phrases": url_flags[:4],
                "guidance": "Do not open shortened, IP-hosted, or unencrypted links automatically.",
            }
        )
        score += 3

    sender_warning: str | None = None
    sender_clean = (sender or "").strip()
    if sender_clean:
        if not EMAIL_RE.match(sender_clean):
            sender_warning = "Sender address format appears invalid."
            score += 1
        elif re.search(
            r"(?:support|security|admin|verify|billing|paypal|amazon|bank)[^@]*@(?:gmail|yahoo|hotmail|outlook)\.",
            sender_clean,
            re.IGNORECASE,
        ):
            sender_warning = "Official-sounding sender uses a free webmail domain — verify independently."
            score += 2

    return {
        "rule_risk_score": score,
        "indicator_count": len(indicators),
        "has_suspicious_url": bool(url_flags),
        "sender_warning": sender_warning,
        "indicators": indicators,
        "urls_detected": urls,
    }

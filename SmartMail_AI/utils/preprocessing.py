"""NLP text cleaning and preprocessing utilities for SmartMail AI."""

from __future__ import annotations

import re
from typing import Dict, List

DEFAULT_STOPWORDS = {
    "a", "an", "and", "are", "as", "at", "be", "been", "being", "but", "by", "can",
    "could", "did", "do", "does", "doing", "down", "during", "each", "few", "for",
    "from", "further", "had", "has", "have", "having", "he", "her", "here", "hers",
    "herself", "him", "himself", "his", "how", "i", "if", "in", "into", "is", "it",
    "its", "itself", "just", "me", "might", "more", "most", "my", "myself", "no",
    "nor", "not", "of", "off", "on", "once", "only", "or", "other", "our", "ours",
    "ourselves", "out", "over", "own", "same", "she", "should", "so", "some", "such",
    "than", "that", "the", "their", "theirs", "them", "themselves", "then", "there",
    "these", "they", "this", "those", "through", "to", "too", "under", "until", "up",
    "very", "was", "we", "were", "what", "when", "where", "which", "while", "who",
    "whom", "why", "will", "with", "would", "you", "your", "yours", "yourself",
}


def load_stopwords() -> set[str]:
    """Use NLTK stopwords when downloaded locally, otherwise fall back safely."""
    try:
        from nltk.corpus import stopwords

        words = set(stopwords.words("english"))
        # Retain strong action words important for spam discrimination
        keep = {"free", "call", "win", "now", "claim", "urgent", "click", "cash", "no", "not"}
        return words - keep
    except (ImportError, LookupError):
        return DEFAULT_STOPWORDS


STOPWORDS = load_stopwords()

URL_PATTERN = re.compile(r"https?://\S+|www\.\S+", re.IGNORECASE)
EMAIL_PATTERN = re.compile(r"[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}", re.IGNORECASE)
MONEY_PATTERN = re.compile(
    r"(?:[$£€¥₹]\s*\d[\d,]*(?:\.\d+)?|\b\d[\d,]*(?:\.\d+)?\s*(?:usd|gbp|eur|inr|dollars?|pounds?)\b)",
    re.IGNORECASE,
)
PHONE_PATTERN = re.compile(r"\b\d{5,}\b")
SHORT_NUM_PATTERN = re.compile(r"\b\d{1,4}\b")
NON_ALPHA_PATTERN = re.compile(r"[^a-z\s]")
WHITESPACE_PATTERN = re.compile(r"\s+")


def preprocess_stages(text: str) -> Dict[str, object]:
    """Return every preprocessing stage so the UI can preview transformations honestly."""
    original = text or ""
    lowercased = original.lower()
    normalized = URL_PATTERN.sub(" urltoken ", lowercased)
    normalized = EMAIL_PATTERN.sub(" emailtoken ", normalized)
    normalized = MONEY_PATTERN.sub(" moneytoken ", normalized)
    normalized = PHONE_PATTERN.sub(" phonetoken ", normalized)
    normalized = SHORT_NUM_PATTERN.sub(" numtoken ", normalized)
    normalized = NON_ALPHA_PATTERN.sub(" ", normalized)
    normalized = WHITESPACE_PATTERN.sub(" ", normalized).strip()

    tokens: List[str] = [tok for tok in normalized.split() if len(tok) >= 2]
    filtered_tokens: List[str] = [tok for tok in tokens if tok not in STOPWORDS]
    cleaned_text = " ".join(filtered_tokens)

    return {
        "original": original,
        "lowercased": lowercased,
        "normalized": normalized,
        "tokens": tokens,
        "filtered_tokens": filtered_tokens,
        "cleaned_text": cleaned_text,
    }


def clean_text(text: str) -> str:
    """Return normalized, stopword-filtered string ready for TF-IDF vectorization."""
    return str(preprocess_stages(text)["cleaned_text"])

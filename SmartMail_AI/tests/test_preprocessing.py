"""Unit tests for SmartMail AI preprocessing."""

from __future__ import annotations

import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from utils.preprocessing import clean_text, preprocess_stages


class TestPreprocessing(unittest.TestCase):
    def test_lowercase_and_entity_normalization(self) -> None:
        stages = preprocess_stages("Win $10,000 NOW at https://spam.example.com!")
        self.assertIn("moneytoken", stages["normalized"])
        self.assertIn("urltoken", stages["normalized"])
        self.assertIn("win", stages["filtered_tokens"])

    def test_empty_input(self) -> None:
        self.assertEqual(clean_text(""), "")
        self.assertEqual(preprocess_stages("")["tokens"], [])


if __name__ == "__main__":
    unittest.main()

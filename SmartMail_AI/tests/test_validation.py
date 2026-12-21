"""Unit tests for SmartMail AI input validation and rule-based security scanner."""

from __future__ import annotations

import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from utils.validation import analyze_security_indicators, validate_email_input


class TestValidation(unittest.TestCase):
    def test_empty_email_rejected(self) -> None:
        ok, _ = validate_email_input("", "   ")
        self.assertFalse(ok)

    def test_valid_email_accepted(self) -> None:
        ok, msg = validate_email_input("Hello", "Meeting at 3pm tomorrow")
        self.assertTrue(ok)
        self.assertEqual(msg, "")

    def test_detects_prize_and_short_url(self) -> None:
        report = analyze_security_indicators(
            "Congratulations! You have won $10,000",
            "Claim your free prize at http://bit.ly/claim-now",
            "security-support@gmail.com",
        )
        categories = {ind["category"] for ind in report["indicators"]}
        self.assertIn("Prize & Lottery Scams", categories)
        self.assertIn("Suspicious URL Patterns", categories)
        self.assertIsNotNone(report["sender_warning"])

    def test_benign_message_has_zero_flags(self) -> None:
        report = analyze_security_indicators(
            "Project Sync",
            "Let us meet in conference room B at 2pm.",
            "colleague@company.org",
        )
        self.assertEqual(report["indicator_count"], 0)
        self.assertIsNone(report["sender_warning"])


if __name__ == "__main__":
    unittest.main()

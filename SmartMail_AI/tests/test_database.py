"""Unit tests for SmartMail AI SQLite persistence, settings, and exports."""

import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from utils import database


class TestDatabase(unittest.TestCase):
    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        self._orig_db_path = database.DB_PATH
        database.DB_PATH = Path(self._tmp.name) / "test_history.db"
        database.init_db()

    def tearDown(self) -> None:
        database.DB_PATH = self._orig_db_path
        self._tmp.cleanup()

    def test_insert_query_delete_clear(self) -> None:
        row_id = database.save_record(
            sender="promo@claims.xyz",
            subject="Claim prize",
            body="You won a free prize!",
            cleaned_text="won free prize",
            prediction="SPAM",
            confidence=0.95,
            spam_probability=0.95,
            risk_level="High",
            model_used="Logistic Regression",
            top_indicators=[{"token": "free", "contribution": 0.8, "direction": "spam"}],
            security_categories=["Prize & Lottery Scams"],
            source="single",
        )
        self.assertGreater(row_id, 0)

        database.save_record(
            sender="alex@company.org",
            subject="Team sync",
            body="See you at 3pm for the project review.",
            cleaned_text="see 3pm project review",
            prediction="HAM",
            confidence=0.98,
            spam_probability=0.02,
            risk_level="Low",
            model_used="Logistic Regression",
            top_indicators=[],
            source="single",
        )

        # Search + filter + sort
        spam_rows = database.fetch_history(search="prize", prediction_filter="SPAM")
        self.assertEqual(len(spam_rows), 1)
        self.assertEqual(spam_rows[0]["sender"], "promo@claims.xyz")

        newest_rows = database.fetch_history(sort_order="newest")
        oldest_rows = database.fetch_history(sort_order="oldest")
        self.assertGreater(newest_rows[0]["id"], oldest_rows[0]["id"])

        # Today count & top spam tokens
        today_info = database.get_today_count()
        self.assertEqual(today_info["today"], 2)
        self.assertIsNone(today_info["trend_pct"])

        top_tokens = database.get_top_spam_indicators()
        self.assertEqual(top_tokens[0]["word"], "free")

        # CSV export
        csv_text = database.export_history_csv()
        self.assertIn("promo@claims.xyz", csv_text)
        self.assertIn("Prize & Lottery Scams", csv_text)

        # Delete & clear
        self.assertTrue(database.delete_record(row_id))
        self.assertEqual(len(database.fetch_history()), 1)
        cleared = database.clear_history()
        self.assertEqual(cleared, 1)

    def test_persistent_settings_and_reset(self) -> None:
        self.assertEqual(database.get_setting("spam_threshold", "0.5"), "0.5")
        database.set_setting("spam_threshold", "0.70")
        database.set_setting("theme", "Light")
        self.assertEqual(database.get_setting("spam_threshold"), "0.70")
        self.assertEqual(database.get_setting("theme"), "Light")

        database.reset_settings()
        self.assertEqual(database.get_setting("spam_threshold", "0.5"), "0.5")
        self.assertEqual(database.get_setting("theme", "Dark"), "Dark")


if __name__ == "__main__":
    unittest.main()

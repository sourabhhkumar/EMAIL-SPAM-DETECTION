"""Unit tests for missing model artifact handling."""

from __future__ import annotations

import sys
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import utils.prediction as pred_mod


class TestPrediction(unittest.TestCase):
    def test_missing_model_raises_clear_error(self) -> None:
        with mock.patch.object(pred_mod, "MODEL_PATH", Path("/tmp/nonexistent_smartmail_model.pkl")):
            with self.assertRaises(FileNotFoundError):
                pred_mod.load_artifacts()


if __name__ == "__main__":
    unittest.main()

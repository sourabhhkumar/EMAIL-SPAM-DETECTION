"""Central configuration for SmartMail AI (Python / Streamlit)."""

from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
MODELS_DIR = BASE_DIR / "models"
DB_DIR = BASE_DIR / "database"
ASSETS_DIR = BASE_DIR / "assets"

DATASET_PATH = DATA_DIR / "spam_dataset.csv"
MODEL_PATH = MODELS_DIR / "spam_model.pkl"
VECTORIZER_PATH = MODELS_DIR / "tfidf_vectorizer.pkl"
METRICS_PATH = MODELS_DIR / "metrics.json"
DB_PATH = DB_DIR / "history.db"
CSS_PATH = ASSETS_DIR / "style.css"

RANDOM_STATE = 42
TEST_SIZE = 0.20

LABEL_CANDIDATES = ("label", "category", "class", "target", "v1")
TEXT_CANDIDATES = ("text", "message", "email", "body", "content", "sms", "v2")
SUBJECT_CANDIDATES = ("subject", "title", "header")

for directory in (DATA_DIR, MODELS_DIR, DB_DIR, ASSETS_DIR):
    directory.mkdir(parents=True, exist_ok=True)

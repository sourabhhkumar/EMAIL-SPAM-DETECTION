# SmartMail AI — Intelligent Email Spam Detection & Security Platform

Production-ready email and SMS spam detection system combining a leak-free TF-IDF machine learning pipeline (**Multinomial Naive Bayes**, **Logistic Regression**, and **Linear SVM**), SQLite persistence (`database/history.db`), bulk CSV scoring, passive rule-based security indicators, and a modern navy/blue/purple cybersecurity dashboard.

## Features

- **AI Email Security Dashboard:** Live clock, model status, 6 KPIs (Total Scanned, Spam Detected, Safe Emails, Spam Detection Rate, Model Accuracy on held-out test split, and Emails Scanned Today with honest trend deltas), and 4 grouped/comparison bar graphs (Daily Email Activity, Spam vs Safe Comparison, Weekly Performance, Monthly Analytics) with CSV/PNG chart exports.
- **Single Email Detection:** Sender, subject, and body analysis with sample email button, configurable spam threshold (saved persistently in SQLite), probability scores, exact TF-IDF feature attributions, detection timestamp, and independent rule-based phishing/URL checks.
- **Bulk CSV Detection:** Validates columns and enforces a 5 MB upload size limit, handles missing/empty rows gracefully, summarizes spam vs safe counts, optionally saves to SQLite, and exports enriched results CSV.
- **Detection History Management:** Search sender/subject/body/model, filter by SPAM/HAM and date range, sort newest/oldest, inspect individual record details, delete selected rows, clear history with confirmation, and export full history CSV.
- **Model Performance Analytics:** Honest held-out test metrics (Accuracy, Precision, Recall, F1), confusion matrix, classification report, training date, and dataset summary across all 3 classifiers.
- **Security Insights:** Most common spam-weighted tokens from SQLite, rule-based indicator frequencies, standalone passive inspector (never fetches/opens URLs), recent flagged activity, and security recommendations.
- **Settings & System Monitoring:** Persistent Dark/Light theme, persistent classification threshold slider, verified backend component health checks, database CSV export, and Reset Settings / Reset History with confirmation.

## Screenshots

_Add screenshots of the Dashboard, Email Detection, Bulk Detection, and Model Performance views inside `docs/screenshots/` before publishing to GitHub._

## Included Deliverables

1. **Interactive Web Application (Root Directory)** — React + Vite + Tailwind CSS v4 + Express + Node SQLite (`database/history.db`), pre-trained on the public **UCI SMS Spam Collection** (`data/spam_dataset.csv`).
2. **Python + Streamlit Project (`SmartMail_AI/`)** — Modular standalone Python app ready for local VS Code execution.

## Setup Instructions (Windows CMD — Python / Streamlit)

```cmd
cd SmartMail_AI
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
python train_model.py
streamlit run app.py
```

## Setup Instructions (macOS / Linux)

```bash
cd SmartMail_AI
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
python train_model.py
streamlit run app.py
```

## Project Structure (`SmartMail_AI/`)

```text
SmartMail_AI/
├── app.py
├── train_model.py
├── config.py
├── requirements.txt
├── README.md
├── .gitignore
├── assets/
│   └── style.css
├── components/
│   ├── __init__.py
│   └── metric_cards.py
├── data/
│   └── spam_dataset.csv
├── database/
│   └── history.db            (created automatically on first run)
├── models/                   (populated by train_model.py)
├── pages/
│   ├── dashboard.py
│   ├── email_detection.py
│   ├── bulk_detection.py
│   ├── history.py
│   ├── model_performance.py
│   ├── security_insights.py
│   ├── settings.py
│   └── about.py
├── utils/
│   ├── preprocessing.py
│   ├── prediction.py
│   ├── database.py
│   ├── validation.py
│   └── analytics.py
└── tests/
    ├── test_database.py
    ├── test_preprocessing.py
    ├── test_validation.py
    └── test_prediction.py
```

## Dataset Format, Limitation & Verified Metrics

- **Bundled Dataset:** Public **UCI SMS Spam Collection** (`data/spam_dataset.csv` — 5,574 raw rows; 5,159 unique after deduplication).
- **Important Limitation:** The dataset consists of short SMS-style messages rather than full enterprise email headers, MIME attachments, or DKIM/SPF signatures. Retrain on representative email corpora (e.g. Enron-Spam) for production email gateways.
- **Public Sources:**
  - UCI SMS Spam Collection: https://archive.ics.uci.edu/dataset/228/sms+spam+collection
  - Enron-Spam Corpus: https://www.cs.cmu.edu/~enron/

### Verified Held-Out Test Split Metrics (Web Backend — 4,126 Train / 1,033 Test)

| Model | Accuracy | Precision | Recall | F1-Score |
| :--- | ---: | ---: | ---: | ---: |
| Logistic Regression (best) | 98.64% | 98.32% | 90.70% | 94.35% |
| Multinomial Naive Bayes | 98.45% | 99.13% | 88.37% | 93.44% |
| Linear SVM (Platt-calibrated) | 98.35% | 97.46% | 89.15% | 93.12% |

## Automated Tests

```cmd
python -m unittest discover -s tests -v
```

`test_preprocessing.py`, `test_validation.py`, and `test_database.py` use only Python standard library modules. `test_prediction.py` requires installing `requirements.txt` and running `python train_model.py`.

## Security Safeguards & Future Improvements

- Parameterized SQLite queries across all read/write/filter/delete operations.
- Safe text escaping in UI tables and passive URL inspection (links are never fetched or opened).
- Explicit 5 MB CSV upload size limit and graceful handling of invalid/missing rows.
- Future improvements: Gmail/IMAP OAuth connector, full email header (SPF/DKIM/DMARC) parsing, multilingual spam datasets, and scheduled model retraining pipelines.

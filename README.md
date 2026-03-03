# ♻️ EcoSort — AI Waste Scanner

EcoSort is an AI-powered waste classification web app that helps users identify and sort waste correctly. Snap or upload a photo of any item, and EcoSort uses **Google Gemini 2.5 Flash** to classify it, tell you which bin it belongs in, and reward you with eco-points.

---

## ✨ Features

- 🔍 **AI Waste Classification** — Powered by Gemini 2.5 Flash; identifies plastic, glass, metal, paper, organic, electronic, hazardous, textile, and general waste
- 🌱 **Biodegradable Detection** — Flags compostable items with a 1.5× points bonus
- 🏆 **Points & Leaderboard** — Earn points per scan; compete on a live global leaderboard
- 🎖️ **Badges & Achievements** — Unlock 14 badges for milestones like streaks, categories, and total scans
- 🔥 **Daily Streaks** — Bonus points for scanning multiple days in a row
- 📜 **Scan History** — Per-user history of the last 20 scans
- 👤 **Multi-User Auth** — Username + password login (no email required); data stored in a local JSON file

---

## 🚀 Quick Start

### 1. Clone the repository

```bash
git clone https://github.com/your-username/ecosort.git
cd ecosort
```

### 2. Create a virtual environment

```bash
python -m venv venv
source venv/bin/activate   # Windows: venv\Scripts\activate
```

### 3. Install dependencies

```bash
pip install -r requirements.txt
```

### 4. Set up environment variables

```bash
cp .env.example .env
```

Open `.env` and fill in:

| Variable | Description |
|---|---|
| `GEMINI_API_KEY` | Your Google Gemini API key — get one free at [aistudio.google.com](https://aistudio.google.com/app/apikey) |
| `FLASK_SECRET_KEY` | A long random string for session security — run `python -c "import secrets; print(secrets.token_hex(32))"` |

### 5. Run the app

```bash
python app.py
```

Open **http://localhost:5000** in your browser.

---

## 🗂️ Project Structure

```
ecosort/
├── app.py                 # Flask backend — routes, AI classification, points logic
├── requirements.txt       # Python dependencies
├── .env.example           # Environment variable template
├── .gitignore
├── templates/
│   └── index.html         # Single-page frontend
└── static/
    ├── css/
    │   ├── style.css
    │   ├── style1.css
    │   └── style3.css
    ├── js/
    │   └── script.js
    ├── bg-forest.webp
    └── uploads/           # Auto-created; stores scanned images (git-ignored)
```

User data is saved locally to `data/users.json` (git-ignored).

---

## 🔑 Environment Variables

| Variable | Required | Default | Description |
|---|---|---|---|
| `GEMINI_API_KEY` | ✅ Yes | — | Google Gemini API key |
| `FLASK_SECRET_KEY` | Recommended | `change-me-in-production` | Flask session secret |

---

## 🛠️ Tech Stack

- **Backend**: Python, Flask
- **AI**: Google Gemini 2.5 Flash (`google-genai`)
- **Image Processing**: Pillow
- **Storage**: JSON file (no database needed)
- **Frontend**: Vanilla HTML/CSS/JS

---

## 📄 License

© 2025 Ashutosh Kumar. All rights reserved.  
Unauthorized use, copying, or distribution of this project is strictly prohibited.

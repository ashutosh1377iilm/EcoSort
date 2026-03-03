"""
♻️  AI Waste Scanner — Multi-User Global Points System
Features:
  - Gemini 2.5 Flash waste classification
  - Biodegradable / Non-Biodegradable detection
  - Points per scan based on waste type & rarity
  - Multi-user with username login
  - Global leaderboard
  - Badges & achievements
  - Scan history per user

Run:
    pip install flask google-genai pillow
    python app.py
Open: http://localhost:5000
"""

import os, json, io, datetime, hashlib, uuid

# Load .env file if present (for local development)
try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass
from flask import Flask, request, jsonify, render_template, session
from PIL import Image
from pathlib import Path

app = Flask(__name__)
app.secret_key = os.environ.get("FLASK_SECRET_KEY", "change-me-in-production")
UPLOAD_DIR = Path("static/uploads")
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

# ── Data Storage (JSON file — no DB needed) ───────────────────────────────────
DATA_DIR  = Path("data")
DATA_DIR.mkdir(exist_ok=True)
USERS_FILE = DATA_DIR / "users.json"

def load_users():
    if USERS_FILE.exists():
        return json.loads(USERS_FILE.read_text())
    return {}

def save_users(users):
    USERS_FILE.write_text(json.dumps(users, indent=2))

# ── Points System ─────────────────────────────────────────────────────────────
# Points awarded per waste category scan
CATEGORY_POINTS = {
    "hazardous":  50,   # hardest to dispose — most points
    "electronic": 45,
    "glass":      30,
    "metal":      25,
    "plastic":    20,
    "textile":    20,
    "paper":      15,
    "organic":    15,
    "general":    10,
}

# Bonus multiplier if biodegradable (correctly composted)
BIO_BONUS = 1.5   # 50% bonus for biodegradable items
STREAK_BONUS = 5  # extra points per day streak

# ── Badges ────────────────────────────────────────────────────────────────────
BADGES = [
    {"id": "first_scan",    "name": "First Scan",       "emoji": "🌱", "desc": "Complete your first scan",              "req": lambda u: u["total_scans"] >= 1},
    {"id": "eco_5",         "name": "Eco Starter",      "emoji": "🌿", "desc": "Scan 5 waste items",                    "req": lambda u: u["total_scans"] >= 5},
    {"id": "eco_25",        "name": "Eco Warrior",      "emoji": "⚔️", "desc": "Scan 25 waste items",                   "req": lambda u: u["total_scans"] >= 25},
    {"id": "eco_100",       "name": "Eco Legend",       "emoji": "🏆", "desc": "Scan 100 waste items",                  "req": lambda u: u["total_scans"] >= 100},
    {"id": "points_100",    "name": "Century Club",     "emoji": "💯", "desc": "Earn 100 points",                       "req": lambda u: u["points"] >= 100},
    {"id": "points_500",    "name": "Green Machine",    "emoji": "🤖", "desc": "Earn 500 points",                       "req": lambda u: u["points"] >= 500},
    {"id": "points_1000",   "name": "Planet Saver",     "emoji": "🌍", "desc": "Earn 1000 points",                      "req": lambda u: u["points"] >= 1000},
    {"id": "hazardous",     "name": "Danger Handler",   "emoji": "☣️", "desc": "Scan a hazardous waste item",           "req": lambda u: "hazardous" in u.get("categories_scanned", [])},
    {"id": "ewaste",        "name": "Tech Recycler",    "emoji": "💻", "desc": "Scan an electronic waste item",         "req": lambda u: "electronic" in u.get("categories_scanned", [])},
    {"id": "all_cats",      "name": "Waste Master",     "emoji": "🎯", "desc": "Scan all 9 waste categories",           "req": lambda u: len(set(u.get("categories_scanned", []))) >= 9},
    {"id": "streak_3",      "name": "3-Day Streak",     "emoji": "🔥", "desc": "Scan waste 3 days in a row",            "req": lambda u: u.get("streak", 0) >= 3},
    {"id": "streak_7",      "name": "Week Warrior",     "emoji": "🗓️", "desc": "Scan waste 7 days in a row",            "req": lambda u: u.get("streak", 0) >= 7},
    {"id": "bio_10",        "name": "Composter",        "emoji": "🍂", "desc": "Scan 10 biodegradable items",           "req": lambda u: u.get("bio_count", 0) >= 10},
    {"id": "nonbio_10",     "name": "Recycler",         "emoji": "♻️", "desc": "Scan 10 non-biodegradable items",       "req": lambda u: u.get("nonbio_count", 0) >= 10},
]

def check_badges(user):
    """Return list of newly unlocked badge IDs."""
    earned   = set(user.get("badges", []))
    new_ones = []
    for badge in BADGES:
        if badge["id"] not in earned:
            try:
                if badge["req"](user):
                    earned.add(badge["id"])
                    new_ones.append(badge["id"])
            except:
                pass
    user["badges"] = list(earned)
    return new_ones

def update_streak(user):
    today = datetime.date.today().isoformat()
    last  = user.get("last_scan_date", "")
    if last == today:
        return  # already scanned today
    yesterday = (datetime.date.today() - datetime.timedelta(days=1)).isoformat()
    if last == yesterday:
        user["streak"] = user.get("streak", 0) + 1
    else:
        user["streak"] = 1
    user["last_scan_date"] = today

def calculate_points(category, biodegradable, user):
    base   = CATEGORY_POINTS.get(category, 10)
    points = base
    if biodegradable:
        points = int(points * BIO_BONUS)
    streak = user.get("streak", 0)
    if streak >= 3:
        points += STREAK_BONUS
    return points

# ── Gemini Client ─────────────────────────────────────────────────────────────
_client = None

def get_client():
    global _client
    if _client is None:
        from google import genai
        api_key = os.environ.get("GEMINI_API_KEY")
        if not api_key:
            raise ValueError("GEMINI_API_KEY environment variable is not set. See .env.example.")
        _client = genai.Client(api_key=api_key)
    return _client

PROMPT = """
You are an expert AI waste classification system. Analyze this image carefully.

Return ONLY a valid JSON object (no markdown, no code fences):
{
  "object_name": "<specific name, e.g. 'PET Plastic Water Bottle'>",
  "waste_category": "<one of: plastic|glass|metal|paper|organic|electronic|hazardous|textile|general>",
  "biodegradable": <true or false>,
  "confidence": <integer 0-100>,
  "decomposition_time": "<e.g. '450+ years' or '2-5 weeks'>",
  "disposal_method": "<specific 2-sentence disposal advice>",
  "recycling_tip": "<one actionable recycling or composting tip>",
  "eco_impact": "<one environmental impact fact>",
  "correct_bin": "<e.g. 'Blue Recycling Bin'>",
  "tips": ["<tip 1>", "<tip 2>", "<tip 3>"],
  "top3": [
    {"key": "<category>", "label": "<label>", "pct": <integer>},
    {"key": "<category>", "label": "<label>", "pct": <integer>},
    {"key": "<category>", "label": "<label>", "pct": <integer>}
  ]
}
"""

# ── Routes ────────────────────────────────────────────────────────────────────

@app.route("/")
def index():
    return render_template("index.html")

# ── Auth ──────────────────────────────────────────────────────────────────────

def hash_password(password):
    """Hash a password with SHA-256 + a simple salt."""
    salt = "ecosort_waste_ai_2025"
    return hashlib.sha256((salt + password).encode()).hexdigest()

@app.route("/api/login", methods=["POST"])
def login():
    data     = request.get_json()
    username = data.get("username", "").strip().lower()
    password = data.get("password", "").strip()

    if not username or len(username) < 2:
        return jsonify({"error": "Username must be at least 2 characters"}), 400
    if len(username) > 20:
        return jsonify({"error": "Username too long (max 20 chars)"}), 400
    if not password or len(password) < 4:
        return jsonify({"error": "Password must be at least 4 characters"}), 400

    users = load_users()
    hashed = hash_password(password)

    if username not in users:
        # New user — register
        users[username] = {
            "username":          username,
            "display_name":      data.get("username", username),
            "password_hash":     hashed,
            "points":            0,
            "total_scans":       0,
            "bio_count":         0,
            "nonbio_count":      0,
            "streak":            0,
            "last_scan_date":    "",
            "badges":            [],
            "categories_scanned":[],
            "history":           [],
            "joined":            datetime.datetime.now().isoformat(),
        }
        save_users(users)
    else:
        # Existing user — check password
        stored_hash = users[username].get("password_hash")
        if stored_hash is None:
            # Legacy account with no password — set it now
            users[username]["password_hash"] = hashed
            save_users(users)
        elif stored_hash != hashed:
            return jsonify({"error": "Incorrect password"}), 401

    session["username"] = username
    user = users[username]
    return jsonify({
        "ok":          True,
        "user":        safe_user(user),
        "is_new_user": user["total_scans"] == 0,
    })

@app.route("/api/logout", methods=["POST"])
def logout():
    session.pop("username", None)
    return jsonify({"ok": True})

@app.route("/api/me")
def me():
    username = session.get("username")
    if not username:
        return jsonify({"logged_in": False})
    users = load_users()
    user  = users.get(username)
    if not user:
        return jsonify({"logged_in": False})
    return jsonify({"logged_in": True, "user": safe_user(user)})

def safe_user(u):
    """Return user data safe to send to frontend."""
    return {
        "username":           u["username"],
        "display_name":       u.get("display_name", u["username"]),
        "points":             u["points"],
        "total_scans":        u["total_scans"],
        "bio_count":          u.get("bio_count", 0),
        "nonbio_count":       u.get("nonbio_count", 0),
        "streak":             u.get("streak", 0),
        "badges":             u.get("badges", []),
        "categories_scanned": list(set(u.get("categories_scanned", []))),
        "joined":             u.get("joined", ""),
        "rank":               get_rank(u["points"]),
    }

def get_rank(points):
    if points >= 2000: return {"title": "Planet Guardian", "emoji": "🌏", "color": "#00ff88"}
    if points >= 1000: return {"title": "Eco Legend",      "emoji": "🏆", "color": "#ffd700"}
    if points >= 500:  return {"title": "Green Machine",   "emoji": "🤖", "color": "#a855f7"}
    if points >= 200:  return {"title": "Eco Warrior",     "emoji": "⚔️", "color": "#3b82f6"}
    if points >= 50:   return {"title": "Eco Starter",     "emoji": "🌿", "color": "#10b981"}
    return                     {"title": "Newcomer",        "emoji": "🌱", "color": "#6b7280"}

# ── Classify ──────────────────────────────────────────────────────────────────

@app.route("/classify", methods=["POST"])
def classify():
    username = session.get("username")
    if not username:
        return jsonify({"error": "Please login first"}), 401

    if "file" not in request.files:
        return jsonify({"error": "No file uploaded"}), 400
    
    try:
        file = request.files["file"]
        # Create a unique filename for storage
        ext = Path(file.filename).suffix or ".jpg"
        unique_name = f"{uuid.uuid4()}{ext}"
        save_path = UPLOAD_DIR / unique_name
        
        img = Image.open(file.stream).convert("RGB")
        img.thumbnail((1024, 1024), Image.LANCZOS)
        
        # Save the physical file to disk so we can see it later
        img.save(save_path, format="JPEG", quality=85)

        # Prepare for Gemini
        buf = io.BytesIO()
        img.save(buf, format="JPEG")

        client = get_client()
        from google.genai import types

        response = client.models.generate_content(
            model="gemini-2.5-flash",
            contents=[
                types.Part.from_bytes(data=buf.getvalue(), mime_type="image/jpeg"),
                PROMPT,
            ],
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                temperature=0.1,
            ),
        )

        data = json.loads(response.text.strip())

        # Update User Data
        users = load_users()
        user = users[username]
        category = data.get("waste_category", "general")
        bio = data.get("biodegradable", False)

        update_streak(user)
        pts_earned = calculate_points(category, bio, user)

        user["points"]      += pts_earned
        user["total_scans"] += 1

        # Track bio / non-bio counts
        if bio:
            user["bio_count"] = user.get("bio_count", 0) + 1
        else:
            user["nonbio_count"] = user.get("nonbio_count", 0) + 1

        # Track categories scanned (keep as list to allow duplicates for counts)
        cats = user.get("categories_scanned", [])
        cats.append(category)
        user["categories_scanned"] = cats

        # Check for newly unlocked badges
        new_badge_ids = check_badges(user)

        # Build badge objects for the response (so frontend can show toasts)
        badge_map = {b["id"]: b for b in BADGES}
        new_badges_data = [
            {"id": bid, "name": badge_map[bid]["name"], "emoji": badge_map[bid]["emoji"], "desc": badge_map[bid]["desc"]}
            for bid in new_badge_ids if bid in badge_map
        ]

        # Store image URL in history
        history = user.get("history", [])
        history.insert(0, {
            "object_name":      data.get("object_name", "Unknown"),
            "waste_category":   category,
            "biodegradable":    bio,
            "decomposition_time": data.get("decomposition_time", "?"),
            "points_earned":    pts_earned,
            "image_url":        f"/static/uploads/{unique_name}",
            "time":             datetime.datetime.now().strftime("%H:%M · %d %b"),
        })
        user["history"] = history[:20]
        save_users(users)

        # Return response
        data.update({
            "points_earned":  pts_earned,
            "total_points":   user["points"],
            "streak":         user.get("streak", 0),
            "image_url":      f"/static/uploads/{unique_name}",
            "new_badges":     new_badges_data,
        })
        return jsonify(data)

    except Exception as e:
        return jsonify({"error": str(e)}), 500
# ── Leaderboard ───────────────────────────────────────────────────────────────

@app.route("/api/leaderboard")
def leaderboard():
    users  = load_users()
    board  = []
    for uname, u in users.items():
        board.append({
            "username":     u["username"],
            "display_name": u.get("display_name", uname),
            "points":       u["points"],
            "total_scans":  u["total_scans"],
            "streak":       u.get("streak", 0),
            "badges_count": len(u.get("badges", [])),
            "rank":         get_rank(u["points"]),
        })
    board.sort(key=lambda x: x["points"], reverse=True)
    # Add position
    for i, entry in enumerate(board):
        entry["position"] = i + 1
    return jsonify(board[:50])  # top 50

# ── User History ──────────────────────────────────────────────────────────────

@app.route("/api/history")
def history():
    username = session.get("username")
    if not username:
        return jsonify([])
    users = load_users()
    user  = users.get(username, {})
    return jsonify(user.get("history", []))

# ── Badges Info ───────────────────────────────────────────────────────────────

@app.route("/api/badges")
def badges():
    username = session.get("username")
    users    = load_users()
    user     = users.get(username, {}) if username else {}
    earned   = set(user.get("badges", []))
    result   = []
    for b in BADGES:
        result.append({
            "id":      b["id"],
            "name":    b["name"],
            "emoji":   b["emoji"],
            "desc":    b["desc"],
            "earned":  b["id"] in earned,
        })
    return jsonify(result)

if __name__ == "__main__":
    print("\n♻️  AI Waste Scanner (Multi-User + Points)")
    print("   Open → http://localhost:5000\n")
    app.run(debug=True, port=5000)
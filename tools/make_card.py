#!/usr/bin/env python3
"""Rebuild the link-preview card from data.json and point index.html at it.

Run after every game:   python3 tools/make_card.py
It reads the scores from scoring.js (same math as the site), redraws img/og-card.png,
and bumps the ?v= number on og:image so messaging apps fetch the new picture.
"""
import json, os, re, subprocess
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
os.chdir(ROOT)
data = json.load(open("data.json"))
lb = json.loads(subprocess.check_output(["node", "-e",
    "const S=require('./scoring.js');const d=require('./data.json');"
    "console.log(JSON.stringify({lb:S.leaderboard(d),rec:S.record(d.games)}))"]))
rows = sorted(lb["lb"]["rows"], key=lambda r: -r["total"])
rec = lb["rec"]["text"]
played = lb["lb"]["gamesPlayed"]

NAVY = (19, 41, 75); NAVY2 = (11, 25, 50); ORANGE = (255, 95, 5); CREAM = (255, 247, 239)
DARK = (60, 25, 5); BLACK = (8, 8, 10); MUTED = (170, 185, 210); GOLD = (255, 190, 60)
BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
REG = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
f = lambda p, s: ImageFont.truetype(p, s)

def ball(r):
    S = int(2 * r) + 8; c = S / 2
    base = Image.new("RGBA", (S, S), (0, 0, 0, 0)); bd = ImageDraw.Draw(base)
    bd.ellipse([4, 4, S - 4, S - 4], fill=ORANGE + (255,))
    seams = Image.new("RGBA", (S, S), (0, 0, 0, 0)); sd = ImageDraw.Draw(seams)
    w = max(3, int(r * 0.07))
    sd.line([(c, 4), (c, S - 4)], fill=DARK + (255,), width=w)
    sd.line([(4, c), (S - 4, c)], fill=DARK + (255,), width=w)
    for side in (-1, 1):
        pts = []
        for i in range(101):
            t = -1 + 2 * i / 100
            pts.append((c + side * r * (1.0 - 0.55 * (1 - t * t)), c + t * r * 0.98))
        sd.line(pts, fill=DARK + (255,), width=w, joint="curve")
    mask = Image.new("L", (S, S), 0); ImageDraw.Draw(mask).ellipse([4, 4, S - 4, S - 4], fill=255)
    seams.putalpha(Image.composite(seams.getchannel("A"), Image.new("L", (S, S), 0), mask))
    base.alpha_composite(seams)
    ImageDraw.Draw(base).ellipse([4, 4, S - 4, S - 4], outline=DARK + (255,), width=max(3, int(r * 0.05)))
    return base


W, H = 1200, 630
SERIF_B = next((p for p in ("/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf",
                            "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf") if os.path.exists(p)), BOLD)
SERIF_I = next((p for p in ("/usr/share/fonts/truetype/liberation/LiberationSerif-Italic.ttf",
                            "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf") if os.path.exists(p)), REG)

# ---------- hype card (data.json -> hype). Used only while hype.active and before hype.until ----------
def hype_state():
    """(on, info). CARD_NOW=<ISO time> overrides 'now' for testing."""
    from datetime import datetime, timezone
    h = data.get("hype")
    if not h or not h.get("active"):
        return False, None
    iso = lambda t: datetime.fromisoformat(t.replace("Z", "+00:00"))
    now = iso(os.environ["CARD_NOW"]) if os.environ.get("CARD_NOW") else datetime.now(timezone.utc)
    if h.get("until") and now >= iso(h["until"]):
        return False, None
    game = next((g for g in data["games"] + data.get("postseason", []) if g["id"] == h.get("gameId")), None)
    if not game:
        return False, None
    pl = next((p for p in data["roster"] if p["name"] == h.get("player")), {"display": h.get("player", ""), "number": ""})
    tip = iso(h["tipoff"]) if h.get("tipoff") else None
    return True, {"h": h, "game": game, "player": pl, "tip": tip}

def fit(text, path, size, maxw, d):
    while size > 10 and d.textlength(text, font=f(path, size)) > maxw:
        size -= 2
    return f(path, size)

def center(d, y, text, font, fill, x0=0, x1=W):
    d.text((x0 + (x1 - x0 - d.textlength(text, font=font)) / 2, y), text, font=font, fill=fill)

def jersey(d, x, y, s, name, num):
    """Simple jersey graphic, top-left at (x, y), width ~s."""
    k = s / 200.0
    P = lambda pts: [(x + a * k, y + b * k) for a, b in pts]
    d.polygon(P([(68, 22), (100, 40), (132, 22), (162, 34), (172, 74), (150, 82), (150, 164), (50, 164), (50, 82), (28, 74), (38, 34)]),
              fill=ORANGE, outline=NAVY, width=max(3, int(4 * k)))
    d.arc([x + 68 * k, y - 4 * k, x + 132 * k, y + 44 * k], 20, 160, fill=NAVY, width=int(9 * k))
    center(d, y + 50 * k, name, fit(name, BOLD, int(17 * k), 90 * k, d), NAVY, x, x + s)
    nf = f(BOLD, int(70 * k))
    tw = d.textlength(num, font=nf)
    d.text((x + (s - tw) / 2, y + 72 * k), num, font=nf, fill=(255, 255, 255), stroke_width=max(2, int(3 * k)), stroke_fill=NAVY)

def hype_card(x):
    h, g, pl = x["h"], x["game"], x["player"]
    PAPER = (251, 243, 227); INK = (20, 20, 22); RULE = NAVY; BROWN = (90, 74, 53)
    im = Image.new("RGB", (W, H), NAVY); d = ImageDraw.Draw(im)
    d.rectangle([0, H - 14, W, H], fill=ORANGE)
    px0, py0, px1, py1 = 34, 26, W - 34, H - 40
    d.rectangle([px0 + 8, py0 + 10, px1 + 8, py1 + 10], fill=(8, 18, 36))      # drop shadow
    d.rectangle([px0, py0, px1, py1], fill=PAPER)
    for yy in range(py0, py1, 3):                                               # faint paper grain
        d.line([px0, yy, px1, yy], fill=(246, 237, 219))
    L, R = px0 + 30, px1 - 30
    # top strip
    top_f = f(BOLD, 17)
    d.text((L, py0 + 16), (h.get("edition") or "").upper(), font=top_f, fill=BROWN)
    mid = f"{data['season']} · NO. {g['id']}"
    center(d, py0 + 16, mid, top_f, BROWN, L, R)
    pr = (h.get("price") or "").upper()
    d.text((R - d.textlength(pr, font=top_f), py0 + 16), pr, font=top_f, fill=BROWN)
    d.line([L, py0 + 44, R, py0 + 44], fill=RULE, width=2)
    # masthead
    center(d, py0 + 50, h.get("masthead") or "", f(SERIF_B, 68), NAVY, L, R)
    for dy in (134, 140):
        d.line([L, py0 + dy, R, py0 + dy], fill=RULE, width=2)
    line = " — ".join(t for t in [h.get("dateline") or "", f"Illinois {rec}"] if t)
    center(d, py0 + 146, line, f(SERIF_I, 22), (61, 50, 38), L, R)
    for dy in (178, 184):
        d.line([L, py0 + dy, R, py0 + dy], fill=RULE, width=2)
    # headline with orange offset shadow
    head = h.get("headline") or ""
    hf = fit(head, SERIF_B, 150, R - L - 20, d)
    hw = d.textlength(head, font=hf)
    hx, hy = L + (R - L - hw) / 2, py0 + 192
    d.text((hx + 6, hy + 6), head, font=hf, fill=ORANGE)
    d.text((hx, hy), head, font=hf, fill=INK)
    # bottom: jersey photo panel | game line
    by = py0 + 372
    d.line([L, by - 8, R, by - 8], fill=RULE, width=2)
    phw = 190
    d.rectangle([L, by, L + phw, py1 - 16], fill=(239, 227, 204), outline=INK, width=2)
    for yy in range(by + 6, py1 - 16, 9):
        for xx in range(L + 6, L + phw, 9):
            d.ellipse([xx - 1.5, yy - 1.5, xx + 1.5, yy + 1.5], fill=(214, 204, 186))
    jersey(d, L + 15, by + 8, 160, str(pl["display"]).upper(), str(pl.get("number", "")))
    cx = L + phw + 30
    d.line([cx - 15, by, cx - 15, py1 - 16], fill=RULE, width=2)
    opp = re.sub(r"^(at|neutral) ", "", g["opponent"], flags=re.I)
    res = g.get("result")
    if res:
        raw = (res.get("grades") or {}).get(h.get("player"))
        m = re.match(r"^\s*(S\++|[SABCDF][+\-]?)", raw or "")
        big = f"{pl['display']}'s return: {m.group(1) if m else (raw or 'grade pending')}"
        o = "W" if res["illinois"] > res["opponent"] else "L"
        small = f"vs {opp} · {o} {res['illinois']}-{res['opponent']}" + (f" · {g['tv']}" if g.get("tv") else "")
    else:
        when = []
        if x["tip"]:
            when.append(x["tip"].strftime("%a"))
        if g.get("time"):
            when.append(g["time"].replace(":00", ""))
        big = f"Returns vs {opp} · " + " ".join(when) + (f" · {g['tv']}" if g.get("tv") else "")
        small = h.get("venue") or ""
    d.text((cx, by + 4), big, font=fit(big, BOLD, 38, R - cx, d), fill=NAVY)
    d.text((cx, by + 56), small, font=fit(small, SERIF_I, 28, R - cx, d), fill=(61, 50, 38))
    # friends' points
    fy = by + 108
    ff = f(BOLD, 24)
    cw = (R - cx) / max(1, len(rows[:4]))
    d.rectangle([cx, fy, R, fy + 54], fill=NAVY)
    for i, r in enumerate(rows[:4]):
        t = f"{r['friend'].upper()} {r['total']}"
        center(d, fy + 13, t, ff, GOLD, cx + i * cw, cx + (i + 1) * cw)
    return im

def normal_card():
    W, H = 1200, 630
    im = Image.new("RGB", (W, H), (22, 40, 80)); d = ImageDraw.Draw(im)
    for y in range(H):
        t = y / H
        d.line([0, y, W, y], fill=tuple(int((22, 40, 80)[i] * (1 - t) + NAVY2[i] * t) for i in range(3)))
    bx, by, bs = 60, 120, 270
    d.rounded_rectangle([bx, by, bx + bs, by + bs], radius=34, fill=NAVY)
    b = ball(70)
    im.paste(b, (int(bx + bs / 2 - b.width / 2), int(by + bs / 2 - 18 - b.height / 2)), b)
    d.rounded_rectangle([bx, by + bs - 62, bx + bs, by + bs + 10], radius=22, fill=ORANGE)
    d.rectangle([bx, by + bs - 62, bx + bs, by + bs - 30], fill=ORANGE)
    bf = f(BOLD, 30); tw = d.textlength("ILLINI GRADES", font=bf)
    d.text((bx + (bs - tw) / 2, by + bs - 52), "ILLINI GRADES", font=bf, fill=NAVY)
    tx = 380
    d.text((tx, 92), "ILLINI GRADES 2026-27", font=f(BOLD, 52), fill=(255, 255, 255))
    wins = lb["rec"]["w"] if "w" in lb["rec"] else int(rec.split("-")[0])
    pct = round(100 * wins / len(data["games"])) if data["games"] else 0
    d.text((tx, 160), f"Illinois {rec} · {pct}% of the watermelon eaten", font=f(REG, 26), fill=CREAM)

    # friends: one row
    px, py, pw, ph = tx, 205, 740, 62
    d.rounded_rectangle([px, py, px + pw, py + ph], radius=14, fill=BLACK, outline=(60, 60, 70), width=2)
    cw = pw / len(rows[:4])
    for i, r in enumerate(rows[:4]):
        x0 = px + i * cw
        txt = f"{r['friend'].upper()} {r['total']}"
        tw2 = d.textlength(txt, font=f(BOLD, 26))
        d.text((x0 + (cw - tw2) / 2, py + 17), txt, font=f(BOLD, 26), fill=GOLD)

    # last game grades
    last = max((g for g in data["games"] if g.get("result")), key=lambda g: g["id"], default=None)
    gy = 285
    d.rounded_rectangle([px, gy, px + pw, 596], radius=14, fill=BLACK, outline=(60, 60, 70), width=2)
    if last:
        res = last["result"]
        head = f"{last['opponent'].upper()} {res['illinois']}-{res['opponent']} · PLAYER GRADES"
        d.text((px + 16, gy + 12), head, font=f(BOLD, 20), fill=MUTED)
        def short_grade(g):
            if g is None or g == "": return "—"
            if "DNP" in g.upper(): return "DNP"
            m = re.match(r"^\s*([SABCDF][+\-]*)", g)
            return m.group(1) if m else "—"
        players = data["roster"]
        cols, rowsN = 5, 3
        cell_w = (pw - 32) / cols
        for idx, pl in enumerate(players[:cols * rowsN]):
            c_i, r_i = idx % cols, idx // cols
            x0 = px + 16 + c_i * cell_w
            y0 = gy + 46 + r_i * 58
            g = short_grade((res.get("grades") or {}).get(pl["name"]))
            nm = pl["display"][:12]
            d.text((x0, y0), nm, font=f(REG, 18), fill=CREAM)
            d.text((x0, y0 + 20), g, font=f(BOLD, 24), fill=MUTED if g in ("DNP", "—") else GOLD)
    d.rectangle([0, H - 14, W, H], fill=GOLD)
    return im

HYPE_ON, HYPE_X = hype_state()
im = hype_card(HYPE_X) if HYPE_ON else normal_card()
im.save("img/og-card.png", optimize=True)
# while hype is on, use 100+played so the hype card (and its post-game version) get their own ?v=
ver = 100 + played if HYPE_ON else played

# bump ?v= so messaging apps fetch the new picture
html = open("index.html").read()
html = re.sub(r'(og:image" content="https://kshime3\.github\.io/Illini-Grades/img/og-card\.png)(\?v=\d+)?"',
              lambda m: m.group(1) + "?v=%d\"" % ver, html)
open("index.html", "w").write(html)
print("card rebuilt%s: record %s, played %d, v=%d, top: %s" % (" (HYPE: " + HYPE_X["h"]["headline"] + ")" if HYPE_ON else "", rec, played, ver, ", ".join(f"{r['friend']} {r['total']}" for r in rows)))

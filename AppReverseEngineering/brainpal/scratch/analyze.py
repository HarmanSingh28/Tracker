import re, os, sys

BASE = r"C:\AppReverseEngineering\brainpal"
LOG = os.path.join(BASE, "logs")
OUT = os.path.join(BASE, "scratch")
os.makedirs(OUT, exist_ok=True)

def recover(s):
    # source file: original UTF-8 bytes -> decoded cp437 -> saved as UTF-16.
    # Reverse: encode cp437 -> decode utf-8.
    try:
        return s.encode("cp437").decode("utf-8")
    except Exception:
        try:
            return s.encode("cp437").decode("utf-8", errors="replace")
        except Exception:
            return s

def load_res():
    d = {}
    order = []
    with open(os.path.join(LOG, "res_strings.txt"), encoding="utf-16", errors="replace") as f:
        for line in f:
            m = re.match(r"String #(\d+) : (.*)$", line.rstrip("\n").rstrip("\r"))
            if m:
                idx = int(m.group(1)); s = recover(m.group(2))
                d[idx] = s; order.append(idx)
    return d, order

def load_dex():
    with open(os.path.join(LOG, "dex_strings.txt"), encoding="utf-8", errors="replace") as f:
        return [l.rstrip("\n") for l in f]

res, res_order = load_res()
dex = load_dex()

def dump(name, lines):
    p = os.path.join(OUT, name)
    with open(p, "w", encoding="utf-8") as f:
        for i, s in lines:
            f.write(f"[{i}] {s}\n")
    return p

# 1. LOCALES: find values-* folder names / locale markers in res
locales = []
for i in res_order:
    s = res[i]
    for m in re.finditer(r"values-([a-zA-Z0-9\-_]+)", s):
        locales.append(m.group(1))
locales_sorted = sorted(set(locales))
with open(os.path.join(OUT, "locales.txt"), "w", encoding="utf-8") as f:
    for l in locales_sorted:
        f.write(l + "\n")

# also detect non-ascii script sequences to guess languages present
def script_of(s):
    ranges = []
    for ch in s:
        o = ord(ch)
        if o < 128: continue
        if 0x0E00 <= o <= 0x0E7F: ranges.append('Thai')
        elif 0x0900 <= o <= 0x097F: ranges.append('Devanagari')
        elif 0x0B80 <= o <= 0x0BFF: ranges.append('Tamil')
        elif 0x0B00 <= o <= 0x0B7F: ranges.append('Oriya')
        elif 0x0A80 <= o <= 0x0AFF: ranges.append('Gujarati')
        elif 0x0980 <= o <= 0x09FF: ranges.append('Bengali')
        elif 0x0C00 <= o <= 0x0C7F: ranges.append('Telugu')
        elif 0x0C80 <= o <= 0x0CFF: ranges.append('Kannada')
        elif 0x0D00 <= o <= 0x0D7F: ranges.append('Malayalam')
        elif 0x0400 <= o <= 0x04FF: ranges.append('Cyrillic')
        elif 0x0600 <= o <= 0x06FF: ranges.append('Arabic')
        elif 0x4E00 <= o <= 0x9FFF: ranges.append('CJK')
        elif 0xAC00 <= o <= 0xD7AF: ranges.append('Hangul')
        elif 0x3040 <= o <= 0x30FF: ranges.append('Kana')
    return set(ranges)
scripts = {}
for i in res_order:
    for sc in script_of(res[i]):
        scripts.setdefault(sc, []).append((i, res[i]))
with open(os.path.join(OUT, "scripts.txt"), "w", encoding="utf-8") as f:
    for sc, items in scripts.items():
        f.write(f"=== {sc}: {len(items)} strings ===\n")
        for i, s in items[:8]:
            f.write(f"[{i}] {s}\n")
        f.write("\n")

# 2. KEYWORD SEARCHES over res strings (the UI copy). Build pattern groups.
GROUPS = {
 "guilt_shame_regret": r"regret|guilt|shame|embarrass|disappoint|ashamed|sorry|sin|wrong|bad (move|idea|choice)|waste|drain|damage|hurt|harm",
 "rot_brain": r"\brot\b|rotting|brain|neuron|cell|melt|mush|fog|fuzzy|smoothie|liquidat|meltdown|dead|puddle|oblivi|smoothie|junk",
 "scroll_addict_habit": r"scroll|doom|reel|addict|habit|loop|trap|spiral|boredom|crav|compuls|scroll spiral|slip",
 "streak_focus_discipline": r"streak|focus|disciplin|motivat|control|willpower|mindful|present|determination|commit|consisten",
 "reward_gamification": r"achievement|unlock|reward|level|coin|point|badge|trophy|xp|challenge|game over|congrat|complete|rank|score|streak",
 "loss_aversion": r"lose|loss|losing|lost|waste|miss|give up|throw away|behind|fall behind",
 "fail_quota_limit": r"fail|limit|quota|time.?s up|over|exceed|block|restrict|daily|goal|break the|broke",
}

for name, pat in GROUPS.items():
    rx = re.compile(pat, re.I)
    hits = [(i, res[i]) for i in res_order if rx.search(res[i]) and not res[i].startswith("res/")]
    dump("grp_" + name + ".txt", hits)

# 3. PRODUCT COPY / onboarding / goals / study / categories / claims
PROD = {
 "onboarding_questions": r"^(do you|are you|is this|what|how|why|which|when|would you|can you|have you|who|where)\b|\?$",
 "goals_study": r"goal|study|exam|homework|revision|learn|productive|productivity|school|college|student|work| homework|NEET|JEE|UPSC",
 "app_labels_categories": r"social media|short.video|reels| entertainment|productivity|games|news|shopping|messaging|category|categories|app timer|focus mode|stats|insights|dashboard",
 "claims": r"take control|regain|get your|better version|improve|transform|break free|digital wellbeing|screen time|wellbeing|well-being|mental health|peace|calm|mindful|happier|change your|rebuild|reset",
}

for name, pat in PROD.items():
    rx = re.compile(pat, re.I)
    hits = [(i, res[i]) for i in res_order if rx.search(res[i]) and not res[i].startswith("res/")]
    dump("prod_" + name + ".txt", hits)

# 4. MONETIZATION
MON = {
 "pro_premium": r"\bpro\b|premium|upgrade|unlock (full|all|the)|paid|subscription|subscribe|membership",
 "prices_currency": r"[₹$€£]\s?\d|\d+\s?(rs\.?|rupee|inr|usd|dollars?|₹)|\b\d+[.,]\d{2}\b|\b\d+\s*/\s*(month|year|week)|\bper (month|year|week)",
 "discount_trial": r"% off|discount|offer|deal|trial|free trial|save \d|limited time|\d+ days? free|introductory|coupon|promo",
 "billing": r"billing|payment|paywall|checkout|google play|purchase|renew|cancel|refund|invoice|price",
 "ads": r"\bad\b|ads|advert|rewarded|interstitial|banner ad",
}
for name, pat in MON.items():
    rx = re.compile(pat, re.I)
    hits = [(i, res[i]) for i in res_order if rx.search(res[i]) and not res[i].startswith("res/")]
    dump("mon_" + name + ".txt", hits)

# 5. NOTIFICATIONS
NOTIF = {
 "notif": r"notification|remind|alert|don.t forget|time to|it.s time|take a break|you.ve been|daily|streak|warning|heads up|ping|nudge",
}
for name, pat in NOTIF.items():
    rx = re.compile(pat, re.I)
    hits = [(i, res[i]) for i in res_order if rx.search(res[i]) and not res[i].startswith("res/")]
    dump("notif_" + name + ".txt", hits)

# 6. BLOCKING / LIMIT copy
BLOCK = {
 "blocking": r"block|limit|time.?s up|time is up|quota|over|exceed|restrict|break|enough|stop|not allowed|can.t open|locked|pause|cooldown",
}
for name, pat in BLOCK.items():
    rx = re.compile(pat, re.I)
    hits = [(i, res[i]) for i in res_order if rx.search(res[i]) and not res[i].startswith("res/")]
    dump("block_" + name + ".txt", hits)

# DEX searches (technical feature/endpoints)
DEXP = {
 "feature_classes": r"BrainPal|brainrot|FocusMode|AppTimer|ScreenTime|Challenge|Leaderboard|Subscription|Paywall|Premium|Streak|Notification|UsageStats|Block|Limit|Goal|Onboarding|Dashboard|Insights|Stats",
 "endpoints_urls": r"https?://|/api/|\.php|supabase|firebase|revenuecat|play.google|api_key|storekit",
 "billing_libs": r"BillingClient|SKU|productId|subscription|IAP|purchase|RevenueCat|Purchases|offerToken|pricingPhase",
 "admob": r"AdMob|RewardedAd|InterstitialAd|AdRequest|adUnitId|ca-app-pub|MobileAds",
}
for name, pat in DEXP.items():
    rx = re.compile(pat)
    hits = [(j, s.strip()) for j, s in enumerate(dex) if rx.search(s)]
    with open(os.path.join(OUT, "dex_" + name + ".txt"), "w", encoding="utf-8") as f:
        for j, s in hits:
            f.write(f"{s}\n")

print("res strings:", len(res_order), "dex lines:", len(dex))
print("locales(values-*):", locales_sorted)
print("scripts:", {k: len(v) for k, v in scripts.items()})
print("done")

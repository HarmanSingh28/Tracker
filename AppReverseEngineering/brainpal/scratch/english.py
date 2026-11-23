import re, os
BASE = r"C:\AppReverseEngineering\brainpal"
LOG = os.path.join(BASE, "logs")
OUT = os.path.join(BASE, "scratch")

def recover(s):
    try:
        return s.encode("cp437").decode("utf-8")
    except Exception:
        try:
            return s.encode("cp437").decode("utf-8", errors="replace")
        except Exception:
            return s

res = {}
order = []
with open(os.path.join(LOG, "res_strings.txt"), encoding="utf-16", errors="replace") as f:
    for line in f:
        m = re.match(r"String #(\d+) : (.*)$", line.rstrip("\n").rstrip("\r"))
        if m:
            i = int(m.group(1)); s = recover(m.group(2))
            res[i] = s; order.append(i)

def is_english(s):
    if not s.strip():
        return False
    # all latin letters must be ascii; allow digits/punct/₹/…/emoji-replacement
    for ch in s:
        o = ord(ch)
        if ch.isalpha() and o > 127:
            return False
    return True

with open(os.path.join(OUT, "english_all.txt"), "w", encoding="utf-8") as f:
    for i in order:
        s = res[i]
        if is_english(s) and not s.startswith("res/"):
            f.write(f"[{i}] {s}\n")

# Bigram / locale code detection: search all strings for explicit locale tokens
loc_pat = re.compile(r"\b(en|hi|ta|te|mr|bn|gu|kn|ml|pa|ur|th|ko|ja|zh|de|fr|es|it|pt|pl|tr|ru|ar|id|ms|vi|nl|sv|no|da|fi)\b[-_](IN|US|GB|TH|KR|JP|CN|DE|FR|ES|IT|BR|PT|PL|TR|RU|SA|ID|MY|VN|NL|SE|NO|DK|FI)?", re.I)
with open(os.path.join(OUT, "locale_tokens.txt"), "w", encoding="utf-8") as f:
    for i in order:
        s = res[i]
        for m in loc_pat.finditer(s):
            f.write(f"[{i}] {s}\n")
            break

# manifests / resource paths referencing values-
with open(os.path.join(OUT, "values_paths.txt"), "w", encoding="utf-8") as f:
    for i in order:
        s = res[i]
        if "values" in s.lower() or "locale" in s.lower() or "language" in s.lower():
            if s.startswith("res/") or "locale" in s.lower():
                f.write(f"[{i}] {s}\n")

print("english lines written")

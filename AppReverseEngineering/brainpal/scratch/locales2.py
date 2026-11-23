import re, os
BASE = r"C:\AppReverseEngineering\brainpal"
LOG = os.path.join(BASE, "logs")
OUT = os.path.join(BASE, "scratch")

def recover(s):
    try:
        return s.encode("cp437").decode("utf-8")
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

# language autonyms / names that likely appear in a language picker or are locale identifiers
names = [
 "English","हिन्दी","Hindi","तमिल","தமிழ்","Tamil","ไทย","Thai","한국어","Korean",
 "العربية","Arabic","বাংলা","Bengali","ગુજરાતી","Gujarati","Telugu","తెలుగు",
 "ಕನ್ನಡ","Kannada","മലയാളം","Malayalam","ਪੰਜਾਬੀ","Punjabi","اردو","Urdu",
 "Deutsch","German","Français","French","Español","Spanish","Italiano","Italian",
 "Português","Portuguese","Polski","Polish","Türkçe","Turkish","Tiếng Việt","Vietnamese",
 "Bahasa","Indonesian","Malay","Русский","Japanese","中文","Simplified", "Marathi","मराठी",
]
found = {}
for i in order:
    s = res[i]
    for n in names:
        if n.lower() in s.lower():
            found.setdefault(n, []).append((i, s))

with open(os.path.join(OUT, "language_names.txt"), "w", encoding="utf-8") as f:
    for n, items in found.items():
        f.write(f"=== {n} ({len(items)}) ===\n")
        for i, s in items[:6]:
            f.write(f"[{i}] {s}\n")
        f.write("\n")

# Detect script per string precisely and report distinct scripts with sample + count
def scripts_in(s):
    out = set()
    for ch in s:
        o = ord(ch)
        if 0x0900<=o<=0x097F: out.add('Devanagari/Hindi-Marathi')
        elif 0x0980<=o<=0x09FF: out.add('Bengali')
        elif 0x0A80<=o<=0x0AFF: out.add('Gujarati')
        elif 0x0B00<=o<=0x0B7F: out.add('Oriya')
        elif 0x0B80<=o<=0x0BFF: out.add('Tamil')
        elif 0x0C00<=o<=0x0C7F: out.add('Telugu')
        elif 0x0C80<=o<=0x0CFF: out.add('Kannada')
        elif 0x0D00<=o<=0x0D7F: out.add('Malayalam')
        elif 0x0D80<=o<=0x0DFF: out.add('Sinhala')
        elif 0x0E00<=o<=0x0E7F: out.add('Thai')
        elif 0x0E80<=o<=0x0EFF: out.add('Lao')
        elif 0x0400<=o<=0x04FF: out.add('Cyrillic/Russian')
        elif 0x0600<=o<=0x06FF: out.add('Arabic/Urdu')
        elif 0x4E00<=o<=0x9FFF: out.add('CJK/Chinese')
        elif 0xAC00<=o<=0xD7AF: out.add('Hangul/Korean')
        elif 0x3040<=o<=0x30FF: out.add('Kana/Japanese')
    return out

sc = {}
for i in order:
    for s2 in scripts_in(res[i]):
        sc.setdefault(s2, []).append(i)
with open(os.path.join(OUT, "script_summary.txt"), "w", encoding="utf-8") as f:
    for k, v in sorted(sc.items()):
        f.write(f"{k}: {len(v)} strings, idx range {min(v)}-{max(v)}\n")
        for i in v[:3]:
            f.write(f"   [{i}] {res[i][:80]}\n")

print("done")

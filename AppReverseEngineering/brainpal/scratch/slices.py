import re, os
BASE = r"C:\AppReverseEngineering\brainpal"
def recover(s):
    try: return s.encode("cp437").decode("utf-8")
    except Exception: return s
res = {}
with open(os.path.join(BASE, r"logs\res_strings.txt"), encoding="utf-16", errors="replace") as f:
    for line in f:
        m = re.match(r"String #(\d+) : (.*)$", line.rstrip("\n").rstrip("\r"))
        if m: res[int(m.group(1))] = recover(m.group(2))
def eng(s):
    return all((not c.isalpha()) or ord(c)<128 for c in s)
def dump(name, pred):
    lines=[f"[{i}] {s}" for i,s in sorted(res.items()) if eng(s) and not s.startswith("res/") and pred(i,s)]
    with open(os.path.join(BASE, "scratch", name),"w",encoding="utf-8") as f: f.write("\n".join(lines))
    print(name, len(lines))
dump("eng_questions.txt", lambda i,s: s.strip().endswith("?") or s.strip().lower().startswith(("do you","are you","is this","what ","how ","why ","which ","would you","can you","have you","who ","where ","when ")))
dump("eng_ui_2440_2700.txt", lambda i,s: 2440<=i<=2700)
dump("eng_ui_4650_6409.txt", lambda i,s: 4650<=i<=6409)
dump("eng_roast_33_163.txt", lambda i,s: 33<=i<=163)
dump("eng_features_misc.txt", lambda i,s: ("mode" in s.lower() or "timer" in s.lower() or "challenge" in s.lower() or "leaderboard" in s.lower() or "widget" in s.lower() or "group" in s.lower() or "battle" in s.lower() or "duel" in s.lower() or "stats" in s.lower() or "insight" in s.lower()) and 1<=i<=6410)

import re, os, sys
BASE = r"C:\AppReverseEngineering\brainpal"
def recover(s):
    try: return s.encode("cp437").decode("utf-8")
    except Exception: return s
res = {}
with open(os.path.join(BASE, r"logs\res_strings.txt"), encoding="utf-16", errors="replace") as f:
    for line in f:
        m = re.match(r"String #(\d+) : (.*)$", line.rstrip("\n").rstrip("\r"))
        if m: res[int(m.group(1))] = recover(m.group(2))
ranges = [(4700,4725),(5495,5515),(5605,5625),(6350,6420)]
lines=[]
for a,b in ranges:
    lines.append(f"===== {a}-{b} =====")
    for i in range(a,b+1):
        if i in res: lines.append(f"[{i}] {res[i]}")
with open(os.path.join(BASE, r"scratch\ranges.txt"),"w",encoding="utf-8") as f:
    f.write("\n".join(lines))
print("ok")

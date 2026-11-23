import re, os
BASE = r"C:\AppReverseEngineering\brainpal"
def recover(s):
    try: return s.encode("cp437").decode("utf-8")
    except Exception: return s
res = set()
with open(os.path.join(BASE, r"logs\res_strings.txt"), encoding="utf-16", errors="replace") as f:
    for line in f:
        m = re.match(r"String #(\d+) : (.*)$", line.rstrip("\n").rstrip("\r"))
        if m: res.add(recover(m.group(2)).strip())
dex = set()
with open(os.path.join(BASE, r"logs\dex_strings.txt"), encoding="utf-8", errors="replace") as f:
    for line in f: dex.add(line.strip())
allset = res | dex

txt = open(os.path.join(BASE, r"reports\Copy_And_Psychology_Static.md"), encoding="utf-8").read()
# collect inline-code quoted strings
quotes = re.findall(r"`([^`\n]+)`", txt)
# skip search patterns / paths / identifiers / markup
skip = re.compile(r"^(goal\||guilt\||pro\||notification\||block\||[a-zA-Z]:\\|C:\\|logs\\|res/|com\.|https?://|/stats|Paywall|com\.revenuecat|@|\$|\[INFERENCE\]|String #|s\.encode|Select-String|re\.|Language$|₹%1\$|%1\$|#|===|\*\*)")
bad=[]
for q in quotes:
    q2 = q.strip()
    if len(q2) < 3 or skip.search(q2): continue
    # normalize curly quotes/dashes
    norm = q2.replace("’","'").replace("‘","'").replace("“",'"').replace("”",'"').replace("…","…")
    found = q2 in allset
    if not found:
        # try with curly->straight in sources
        found = any(norm.replace("'","’")==s or norm==s.replace("’","'") for s in allset if len(s)<300)
    if not found:
        bad.append(q2)
with open(os.path.join(BASE, r"scratch\unverified_quotes.txt"),"w",encoding="utf-8") as f:
    f.write("\n".join(bad))
print("total quotes:",len(quotes),"unverified:",len(bad))

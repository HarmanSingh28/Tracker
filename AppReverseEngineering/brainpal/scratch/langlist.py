import re, os
BASE = r"C:\AppReverseEngineering\brainpal"
def recover(s):
    try: return s.encode("cp437").decode("utf-8")
    except Exception: return s
res = {}
order = []
with open(os.path.join(BASE, r"logs\res_strings.txt"), encoding="utf-16", errors="replace") as f:
    for line in f:
        m = re.match(r"String #(\d+) : (.*)$", line.rstrip("\n").rstrip("\r"))
        if m:
            i = int(m.group(1)); s = recover(m.group(2)); res[i]=s; order.append(i)
exact = ["English","Hindi","हिन्दी","Tamil","தமிழ்","Thai","ไทย","Korean","한국어","Vietnamese","Tiếng Việt",
 "Turkish","Türkçe","Indonesian","Bahasa Indonesia","German","Deutsch","French","Français","Spanish","Español",
 "Italian","Italiano","Portuguese","Português","Polish","Polski","Arabic","العربية","Urdu","اردو","Bengali","বাংলা"]
out=[]
for i in order:
    s=res[i].strip()
    if s in exact:
        out.append(f"[{i}] {s}")
with open(os.path.join(BASE, r"scratch\lang_exact.txt"),"w",encoding="utf-8") as f:
    f.write("\n".join(out))
print("\n".join(out))

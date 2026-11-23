import re
rx = re.compile(r"String #(\d+) : (.*)$")
d = {}
for line in open(r"logs\res_strings.txt", encoding="utf-16", errors="replace"):
    m = rx.match(line.rstrip("\n").rstrip("\r"))
    if m:
        d[int(m.group(1))] = m.group(2)
with open(r"scratch\dbg.txt", "w", encoding="utf-8") as f:
    for i in [33, 43, 164, 171, 179, 210]:
        s = d.get(i, "MISSING")
        f.write(f"[{i}] {s!r}\n")
        f.write("   " + " ".join("U+%04X" % ord(c) for c in s[:24]) + "\n")

import re, os
BASE = r"C:\AppReverseEngineering\brainpal"
def recover(s):
    try: return s.encode("cp437").decode("utf-8")
    except Exception: return s
res = {}
order=[]
with open(os.path.join(BASE, r"logs\res_strings.txt"), encoding="utf-16", errors="replace") as f:
    for line in f:
        m = re.match(r"String #(\d+) : (.*)$", line.rstrip("\n").rstrip("\r"))
        if m:
            i=int(m.group(1)); s=recover(m.group(2)); res[i]=s; order.append(i)

markers = {
 'German': [" und "," nicht "," der "," die "," das "," für "," ist "," dich "," dein ",", "],
 'French': [" le "," la "," les "," une "," est "," pour "," ton "," ta "," limite","reels","hier","aujourd'hui","d'"],
 'Spanish': [" el "," los "," las "," una "," es "," para "," tu "," tus ","límite","reels","ayer","hoy","¿"],
 'Italian': [" il "," gli "," una "," è "," per "," tuo "," tua ","limite","reels","ieri","oggi"],
 'Portuguese': [" você"," uma "," é "," para "," seu "," sua ","limite","reels","ontem","hoje","não","não "],
 'Polish': [" się "," nie "," jest "," twój ","limit","rolk","wczoraj","dziś"," albo "," i "],
 'Turkish': [" için "," değil "," bir "," gün "," kadar ","limitin","dün","yarın","kilit","açık","kapalı","ı"],
 'Indonesian': [" kamu "," dan "," yang "," untuk "," dengan "," tidak "," hari ","batasan","mati","nyala","reels","streak"],
 'Vietnamese': [" bạn "," và "," của "," không "," để "," một ","ngày","cuộn","reel ","dừng","tôi","đã"],
 'Korean': [],
 'Arabic': [],
 'Thai': [],
 'Tamil': [],
 'Bengali': [],
 'English': [" the "," and "," you "," your "," for "," with "," this "," to "," of "," is ","are "],
}
def script(s):
    o=[ord(c) for c in s]
    if any(0xAC00<=x<=0xD7AF for x in o): return 'Korean'
    if any(0x600<=x<=0x6FF for x in o): return 'Arabic'
    if any(0xE00<=x<=0xE7F for x in o): return 'Thai'
    if any(0xB80<=x<=0xBFF for x in o): return 'Tamil'
    if any(0x980<=x<=0x9FF for x in o): return 'Bengali'
    return None
def lang(s):
    sc = script(s)
    if sc: return sc
    sl = " "+s.lower()+" "
    best=None;bs=0
    for L,ms in markers.items():
        if L in ('Korean','Arabic','Thai','Tamil','Bengali'): continue
        sc2=sum(sl.count(m) for m in ms)
        if sc2>bs: bs=sc2;best=L
    return best if bs>0 else None

counts={}
langs_of={}
for i in order:
    L=lang(res[i]); langs_of[i]=L
    if L: counts[L]=counts.get(L,0)+1
print("Marker counts per language:")
for L,c in sorted(counts.items(),key=lambda x:-x[1]): print(f"  {L}: {c}")

# contiguous runs of same non-English language, length>=15
print("\nContiguous blocks (>=15) by dominant language:")
runs=[]
cur=None;start=None;prev=None
for i in order:
    L=langs_of.get(i)
    if L!=cur:
        if cur and prev is not None and (prev-start+1)>=15 and cur not in (None,'English'):
            runs.append((cur,start,prev))
        cur=L;start=i
    prev=i
if cur and prev is not None and (prev-start+1)>=15 and cur not in (None,'English'):
    runs.append((cur,start,prev))
for L,a,b in runs:
    print(f"  {L}: {a}-{b} ({b-a+1}) sample={res[a][:50]!r}")

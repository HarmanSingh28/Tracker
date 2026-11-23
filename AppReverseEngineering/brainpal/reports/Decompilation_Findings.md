# BrainPal — JADX Decompilation Findings

## 1. Setup that worked

```powershell
$java = "C:\Users\harma\.jdks\jbr-17.0.14\bin\java.exe"
Start-Process -FilePath $java -ArgumentList @(
  "-jar","C:\AppReverseEngineering\tools\jadx-headless-mcp-0.7.1-all.jar",
  "--transport","http","--port","8091",
  "--apk","C:\AppReverseEngineering\brainpal\apk\base.apk",
  "--include-packages","com.brainrot.android,wi,vi,kc,l2,zw,r7,e9,bg,an,gd,sk,qv,tc,tu,su,la,lc,lk,lr,nq,ou,q4,p0,m2,a9,b0,bd,ch.qos.logback,fc,ft,ct",
  "--resources","lite","--decompile-timeout-ms","25000"
) -RedirectStandardOutput logs\jadx_brainpal3.log -RedirectStandardError logs\jadx_brainpal3.err.log
```

JAR: `C:\AppReverseEngineering\tools\jadx-headless-mcp-0.7.1-all.jar`, SHA-256 `6e5eacf500b64292bfb73c49797c1958f6ee44646e43e868039ae7feb573ff75`.

MCP endpoint: `http://127.0.0.1:8091/mcp` (Streamable HTTP). Call `initialize` once, then reuse the returned `Mcp-Session-Id` header on every `tools/call`.

**Performance lesson (repeat of the Regain lesson):** with `--include-packages com.brainrot.android`, obfuscated helper classes such as `wi.f` and `kc.a` are *not loaded*. Calling `load_apk` with an **empty** include filter loads all 14,935 classes and causes JADX to churn (hundreds of seconds CPU, `Code restructure failed` warnings) — avoid it. Instead restart the scoped server with the explicit package-prefix list above. Keep `resources lite` and avoid `search_in: code` across the whole APK.

Useful tool names: `get_app_info`, `get_android_manifest`, `list_classes`, `get_class_summary`, `get_method_body`, `get_class_source`, `get_xrefs_to_class`, `search_classes_by_keyword`.

## 2. `kc.a` — tracked apps, remote-config keys (verbatim decompiled extract)

```java
public abstract class a {
    public static final Set f20256a = ou.l.A0(new String[]{
        "com.zhiliaoapp.musically", "com.ss.android.ugc.trill"});

    public static final List f20257b = la.s.P(
        "com.zhiliaoapp.musically", "com.ss.android.ugc.trill",
        "com.google.android.youtube", "com.instagram.android",
        "com.snapchat.android", "com.facebook.katana");

    public static long a(boolean z10) { /* BACK_OFFER_V2_COOLDOWN_MINUTES_V1, default 1440 min */ }
    public static long b(boolean z10) { /* BACK_PRESS_YEARLY_OFFER_BUFFER_MINUTES, default 60 min */ }
    public static int  c()           { /* BLOCK_REELS_MIN_COOLDOWN_MINS, default 30 */ }
    public static int  d()           { /* BLOCK_REELS_MIN_WINDOW_MINS, default 5 */ }
    public static long e()           { /* CHECKOUT_OPTIMIZATION_TTL_IN_MILLIS */ }
    public static long f()           { /* OFFER_WINDOW_MINUTES_V1, default 180 min */ }
    public static long g()           { /* PLUS_SUBSCRIPTION_WELCOME_EXPIRY_MINUTES, default 180 */ }
    public static String h()         { /* RC_ENTITLEMENT_ID, default "plus" */ }
    public static String i()         { /* RC_YEARLY_OFFER_PRODUCT_ID, default "yearly_offer" */ }
    public static boolean j()        { /* TRIAL_ONLY_OFFERS_ENABLED_V1 */ }
    public static boolean k()        { /* CRASH_TELEMETRY_ENABLED_V1 */ }
    public static boolean l()        { /* MEME_LANG_DETECT_ENABLED_V1 */ }
}
```

**Implication:** the six-app tracked set is hard-coded in the app (not server-driven), while thresholds/offer timings are remote-config driven through `xs.b.e()`.

## 3. `ReelsAccessibilityService.onAccessibilityEvent(AccessibilityEvent)` (verbatim, abridged)

```java
m2 m2Var = m2.f40523e;
if (accessibilityEvent == null || !f8675n0
    || !((Boolean) this.S.getValue()).booleanValue()
    || (packageName = accessibilityEvent.getPackageName()) == null
    || (string = packageName.toString()) == null) return;

f8676o0 = string;                              // last package
f8677p0 = System.currentTimeMillis();          // last event time

CharSequence className = accessibilityEvent.getClassName();
String string2 = className != null ? className.toString() : null;
l2 l2Var = (l2) this.f0.getValue();

if (f8668g0 > 0) {                             // active session TTL
    if (zw.g.p()) { zw.g.m("ttl expired"); }
    else {
        String str = f8669h0;
        if (str != null) {
            if (!string.equals(str) && !string.equals("com.android.systemui")
                    && !string.equals("android")) {
                if (!string.equals(l2Var.f40502a)) {
                    m2Var = string.equals(l2Var.f40504c) ? m2.f40525s : m2.f40526t;
                } else if (kotlin.jvm.internal.n.b(string2, l2Var.f40503b)) {
                    m2Var = m2.f40524n;
                }
            }
            int i10 = f8671j0 - f8668g0;
            // ... foreground-move handling, logging "foreground moved to <pkg>" ...
        }
    }
}
if (accessibilityEvent.getEventType() == 32) {   // TYPE_WINDOW_CONTENT_CHANGED
    this.R.n(y.f27346a);
}
if (kc.a.f20257b.contains(string)) {            // tracked app
    this.Q.n(string);                            // counting sink
}
```

**Implication:** reel counting is package-based plus content-change events with a foreground/TTL state machine; exact per-reel heuristics live in `Q.n(String)` / `R.n(...)` (helper classes `vi.*`), not fully traced.

Service summary (JADX): 22 methods, 52 fields; lifecycle methods `onCreate`, `onServiceConnected`, `onUnbind`, `onDestroy`, `onAccessibilityEvent`, plus Hilt component helpers and coroutine lambdas `a..m`.

## 4. `PermissionHealthWorker` and `wi.f` (permission-health engine)

`PermissionHealthWorker.doWork(d)` reads the `trigger` input (enum `vi.j`), defaults to `PERIODIC`, then calls `this.f8543a.a(jVar, continuation)` where `f8543a` is `wi.f`.

`wi.f.a(vi.j, tu.c)` starts with:

```java
if (this.f38743a.a(tc.f.PERMISSION_HEALTH)) { ... return obj3; }
...
q qVarD = q.d(context);
Iterator it = s.P("permission_health_periodic", "permission_health_pre_lock",
                  "permission_health_boot").iterator();
while (it.hasNext()) qVarD.a((String) it.next());
new w(this.f38748f.f40185a).a(9061);            // notification id 9061
return k.f37747e;
```

**Implication:** three trigger sources (periodic / pre-lock / boot), a remote kill-switch `PERMISSION_HEALTH`, work cancellation, and a notification with id 9061 — matching the observed red "stopped counting / Fix in 1 tap" banner after reboot.

## 5. `PermissionStepsOverlayActivity.onCreate` (verbatim, abridged)

```java
IntentFilter intentFilter = new IntentFilter();
intentFilter.addAction("com.brainrot.android.FINISH_ACTIVITY");
intentFilter.addAction("com.brainrot.android.FINISH_ACTIVITY_IN_PIP");
b.a(this).b(this.f8429u0, intentFilter);

String stringExtra = getIntent().getStringExtra("extra_permission_type");
if (stringExtra == null) { finish(); return; }
f fVarValueOf = f.valueOf(stringExtra);
this.f8428t0 = fVarValueOf;
// extra_oem_guide resolved to enum uu.b.a; defaults to NONE
y.d.a(this, new c(new r0(fVarValueOf, aVar, this, 0), true, -197332045));

if (Build.VERSION.SDK_INT >= 31 && getPackageManager()
        .hasSystemFeature("android.software.picture_in_picture")) {
    gd.a.n();
    setPictureInPictureParams(gd.a.e().setAspectRatio(new Rational(9,16))
        .setAutoEnterEnabled(true).build());
}
```

Window is forced portrait (except API 26), translucent, nav bar `#0D0D0D`. **Implication:** permission guidance can float in PiP while the user changes settings; OEM-specific guides exist via `extra_oem_guide`.

## 6. `BlockReelsOverlayActivity.onCreate` (verbatim, abridged)

```java
this.f8384r0 = new c(this, new s(1, this, BlockReelsOverlayActivity.class,
    "emitNfcReaderEvent",
    "emitNfcReaderEvent(Lcom/brainrot/android/feature_block_reels/nfc/BlockReelsNfcReaderEvent;)V",
    0, 20));
setRequestedOrientation(1);           // portrait
// translucent window helpers g2/f2/e2/d2 by API level
getWindow().setNavigationBarColor(Color.parseColor("#0D0D0D"));
y.d.a(this, new j2.c(new b(this, 0), true, -699192369));
```

Class declaration shows `extends com.brainrot.android.core.BrainRotBaseActivity` whose ancestry includes `ai.regainapp.payments.ui.CheckoutActivity` — direct evidence of shared Regain payment code.

## 7. Useful next decompilation targets

- `vi.f.n(String)` — the actual reel increment sink.
- `BlockReelsOverlayActivity.t()`, `feature_d1_lock.presentation.overlay.D1LockOverlayActivity.z(boolean)` — block/strict-lock behaviour.
- `com.brainrot.android.MainActivity` + `r7.j` / `kc.h0` / `sk.h0` — navigation and permission guard that produced the transient profile gate.
- `feature_subscription.domain.receiver.*`, `wi.f` remainder — back-press offers, checkout-abandon reminders.
- `feature_fallback_counter.FallbackReelsCounterService` — watch-time fallback algorithm.

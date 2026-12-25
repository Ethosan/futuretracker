# Renders realistic Arctic backdrops for the FutureTracker landing page with numpy.
# Everything is procedural: fractal noise for terrain, clouds and waves, simple lighting,
# atmospheric haze and mirrored water. Usage: render.py OUTDIR WIDTH [scene ...]
import sys, os, math, time
import numpy as np
from PIL import Image

OUT, WP = sys.argv[1], int(sys.argv[2])
ONLY = sys.argv[3:]
DW, DH = 1600, 1000             # design units; everything is placed in these
S = WP / DW
HP = int(round(DH * S))
F = np.float32

# ---------- noise ----------
class Noise:
    def __init__(self, seed):
        r = np.random.default_rng(seed)
        p = r.permutation(256)
        self.p = np.concatenate([p, p]).astype(np.int32)
        self.v = r.random(256).astype(F)
    def __call__(self, x, y):
        xi = np.floor(x).astype(np.int32); yi = np.floor(y).astype(np.int32)
        xf = (x - xi).astype(F); yf = (y - yi).astype(F)
        u = xf * xf * xf * (xf * (xf * 6 - 15) + 10); w = yf * yf * yf * (yf * (yf * 6 - 15) + 10)
        xi &= 255; yi &= 255
        p, v = self.p, self.v
        a = p[xi] + yi; b = p[xi + 1] + yi
        n00 = v[p[a] & 255]; n01 = v[p[a + 1] & 255]; n10 = v[p[b] & 255]; n11 = v[p[b + 1] & 255]
        nx0 = n00 + (n10 - n00) * u; nx1 = n01 + (n11 - n01) * u
        return nx0 + (nx1 - nx0) * w

def fbm(nz, x, y, oct, lac=2.0, gain=.5, ridged=False):
    tot = np.zeros(np.broadcast(x, y).shape, F); amp = 1.0; norm = 0.0
    c, s_ = math.cos(.6), math.sin(.6)
    for i in range(oct):
        n = nz(x + i * 17.3, y - i * 9.1)
        if ridged:
            n = 1 - np.abs(2 * n - 1); n = n * n
        tot += n * amp; norm += amp
        x, y = x * c - y * s_, x * s_ + y * c
        x = x * lac; y = y * lac; amp *= gain
    return tot / norm

def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def hexc(h):
    return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)], F)

def grad(stops, t):
    t = np.clip(t, 0, 1)
    out = np.zeros(t.shape + (3,), F)
    os_ = [o for o, _ in stops]; cs = [hexc(c) for _, c in stops]
    for i in range(3):
        out[..., i] = np.interp(t, os_, [c[i] for c in cs])
    return out

def mixc(a, b, t):
    return a + (b - a) * t[..., None] if isinstance(t, np.ndarray) else a + (b - a) * t

OCT_EXTRA = max(0, int(round(math.log2(max(S, 1)))))

# ---------- scene ----------
def render(name, P):
    t0 = time.time()
    seed = P["seed"]
    hz = P["horizon"] * S
    ys, xs = np.mgrid[0:HP, 0:WP].astype(F)
    xd, yd = xs / S, ys / S                                  # design coordinates
    sunx, suny = P["sun"][0], P["sun"][1]
    sunc = hexc(P["sunc"])
    # --- sky
    img = grad(P["sky"], yd / P["horizon"])
    dsun = np.sqrt(((xd - sunx) / 1.0) ** 2 + ((yd - suny) * 1.6) ** 2)
    glow = np.exp(-dsun / P.get("glowr", 260)) * P.get("glow", .55) + np.exp(-dsun / 40) * P.get("core", .5)
    img = img + (sunc - img) * np.clip(glow, 0, 1)[..., None]
    # horizon brightening
    hb = np.exp(-np.clip(P["horizon"] - yd, 0, None) / 90) * .35
    img = img + (hexc(P["haze"]) - img) * hb[..., None]
    # --- aurora curtains
    if "aurora" in P:
        nz = Noise(seed + 5)
        for k, (yb, hgt, col, op) in enumerate(P["aurora"]):
            line = yb + (fbm(nz, xd / 420 + k * 3, np.full_like(xd, k * 7.0), 3) - .5) * 160
            rel = (line - yd) / hgt                         # 0 at the curtain's base, 1 at its top
            body = np.clip(1 - rel, 0, 1) ** 2.2 * sstep(-.02, .05, rel)
            rays = .45 + .55 * sstep(.3, .8, fbm(nz, xd / 11 + yd / 300, yd / 900 + k, 4 + OCT_EXTRA))
            wav = .6 + .4 * fbm(nz, xd / 160, np.full_like(xd, 3.0 + k), 3)
            a = np.clip(body * rays * wav * op, 0, 1)
            c = hexc(col)
            img = img + (c - img) * a[..., None] * .9
    # --- clouds (thin, high, lit from the sun's side)
    nz = Noise(seed + 1)
    cy0, cy1 = P["horizon"] * .08, P["horizon"] * .78
    win = sstep(cy0, cy0 + 120, yd) * (1 - sstep(cy1 - 160, cy1, yd))
    cf = fbm(nz, xd / 260, yd / 55, 6 + OCT_EXTRA)
    cm = sstep(P.get("cloudth", .56), P.get("cloudth", .56) + .22, cf) * win * P.get("cloudop", .6)
    lit = fbm(nz, (xd - (sunx - xd) * .02) / 260, (yd - 6) / 55, 6 + OCT_EXTRA)
    shade = np.clip((cf - lit) * 6 + .5, 0, 1)
    ccol = mixc(hexc("#ffffff") * .5 + sunc * .5, hexc(P.get("cloudsh", "#c9d3e2")), shade)
    img = img + (ccol - img) * cm[..., None]
    # --- mountains, far to near
    for li, M in enumerate(P["ranges"]):
        img = mountain(img, xd, yd, M, li, P, seed + 10 + li)
    # front framing (fjord walls)
    for li, M in enumerate(P.get("walls", [])):
        img = mountain(img, xd, yd, M, 10 + li, P, seed + 40 + li)
    # haze over the horizon
    hzz = np.exp(-np.abs(yd - P["horizon"]) / 26) * P.get("hazeband", .55)
    img = img + (hexc(P["haze"]) - img) * (hzz * (yd <= P["horizon"]))[..., None]
    above = img.copy()
    # --- icebergs (drawn to an RGBA layer so the water can mirror them)
    bergs = [berg_layer(xd, yd, B, P, seed + 70 + i) for i, B in enumerate(P["bergs"])]
    # --- water
    img = water(img, above, bergs, xd, yd, P, seed + 90)
    # bergs on top
    for (col, a, wl, bbox) in bergs:
        y0, y1, x0, x1 = bbox
        sl = (slice(y0, y1), slice(x0, x1))
        img[sl] = img[sl] + (col - img[sl]) * a[..., None]
    # dither to stop 8-bit banding in the long gradients
    rng = np.random.default_rng(seed)
    img = img + (rng.random(img.shape[:2], dtype=F) - .5)[..., None] / 255
    im = Image.fromarray((np.clip(img, 0, 1) * 255 + .5).astype(np.uint8))
    path = os.path.join(OUT, f"{name}-{WP}.webp")
    im.save(path, "WEBP", quality=P.get("q", 88), method=6)
    print(name, WP, f"{time.time()-t0:.1f}s", os.path.getsize(path) // 1024, "KB", flush=True)

def mountain(img, xd, yd, M, li, P, seed):
    nz = Noise(seed)
    base = P["horizon"] + M.get("drop", 0)
    amp = M["amp"]
    x1 = xd[0]
    # skyline: ridged fractal noise along x, optionally shaped by an envelope
    sk = fbm(nz, x1 / M.get("fx", 340), np.full_like(x1, 3.3), 5 + OCT_EXTRA, gain=.42, ridged=True)
    sk = sk * .7 + .3 * fbm(nz, x1 / 900, np.full_like(x1, 8.1), 3)
    sk = (sk - sk.min()) / (sk.max() - sk.min() + 1e-6)
    sk = sk ** M.get("peak", 1.5)
    if "env" in M:
        e = M["env"](x1)
        top = base - (amp * (.1 + .9 * sk) + M.get("lift", 0)) * e
    else:
        top = base - amp * (.1 + .9 * sk)
    r0 = max(0, int(np.floor(top.min() * S)) - 2); r1 = min(img.shape[0], int(np.ceil(base * S)) + 2)
    X, Y = xd[r0:r1], yd[r0:r1]
    T = top[None, :]
    a = np.clip((Y - T) * S + .5, 0, 1) * (Y <= base + .5)
    if a.max() == 0: return img
    depth = np.clip((Y - T) / np.maximum(base - T, 1), 0, 1)     # 0 at the skyline, 1 at the base
    # Faces: each peak has a side toward the sun and a side away from it. Take the skyline's slope,
    # carry it down the slope with a little wander, and add ridged detail for gullies and rock bands.
    side = 1 if P["sun"][0] > 800 else -1
    elev = base - top
    k = max(1, int(6 * S))
    ker = np.ones(k, F) / k
    slope = np.convolve(np.gradient(elev), ker, mode="same") * S          # design units per design unit
    wander = (fbm(nz, X / 60, Y / 30, 4) - .5) * 40 + (Y - T) * .25 * side
    colx = np.clip(((X + wander) * S).astype(np.int32) - int(X[0, 0] * S), 0, len(slope) - 1)
    face = np.tanh(slope[colx] * side * 2.2)                                # +1 facing the sun
    hf = fbm(nz, X / M.get("gx", 16), Y / M.get("gy", 30), 6 + OCT_EXTRA, ridged=True)
    gy, gx = np.gradient(hf * 10 * S, axis=(0, 1))
    det = np.clip(.5 + (gx * side) * .9 - gy * .3, 0, 1)
    lam = np.clip(.52 + .38 * face + (det - .5) * .55, 0, 1) * (1 - depth * .25)
    steep = np.abs(face)
    snowy = sstep(.47, .54, (1 - depth) * .55 + hf * .55 - steep * .18 + M.get("snow", 0) - depth * .2)
    sunc = hexc(P["sunc"])
    snowL = hexc("#ffffff") * .7 + sunc * .3
    snowS = hexc(M.get("snowshade", "#aebfd6"))
    rockL = hexc(M.get("rock", "#6d7684")); rockS = hexc(M.get("rockshade", "#3b4657"))
    lit = lam[..., None]
    col = (rockS + (rockL - rockS) * lit) * (1 - snowy[..., None]) + (snowS + (snowL - snowS) * lit) * snowy[..., None]
    # atmosphere: distant ranges fade into the haze; mist gathers at the base
    haze = hexc(M.get("hazec", P["haze"]))
    hz_amt = np.clip(M.get("far", .5) + (1 - M.get("far", .5)) * depth ** 1.5 * M.get("mist", 1.0), 0, 1)
    col = col + (haze - col) * hz_amt[..., None]
    sl = img[r0:r1]
    img[r0:r1] = sl + (col - sl) * a[..., None]
    return img

def berg_layer(xd, yd, B, P, seed):
    nz = Noise(seed)
    cx, wl, w, h = B["cx"], B["wl"], B["w"], B["h"]
    kind = B.get("kind", "peak")
    x0, x1 = cx - w / 2, cx + w / 2
    c0 = max(0, int((x0 - 8) * S)); c1 = min(xd.shape[1], int((x1 + 8) * S) + 1)
    r0 = max(0, int((wl - h * 1.25) * S)); r1 = min(xd.shape[0], int(wl * S) + 2)
    X, Y = xd[r0:r1, c0:c1], yd[r0:r1, c0:c1]
    xr = X[0]
    t = np.clip((xr - x0) / w, 0, 1)
    pk = B.get("pk", .5)
    if kind == "tabular":
        e = sstep(0, .14, t) * (1 - sstep(.86, 1, t)) * (.92 + .08 * fbm(nz, xr / 60, np.full_like(xr, 1.0), 3))
    elif kind == "profit":
        e = np.where(t < .84, .12 + .88 * (t / .84) ** 1.35, 1 - sstep(.84, 1, t) * .95)
        e = e * sstep(0, .05, t)
    else:
        d = np.where(t < pk, t / pk, (1 - t) / (1 - pk))
        e = np.clip(d, 0, 1) ** B.get("sharp", .85)
    rough = (fbm(nz, xr / 14, np.full_like(xr, 2.0), 5 + OCT_EXTRA, ridged=True) - .5) * h * .08
    top = wl - h * e - rough * (e > .02)
    pkx = x0 + w * (pk if kind == "peak" else (.84 if kind == "profit" else .45))
    a = np.clip((Y - top[None, :]) * S + .5, 0, 1) * np.clip((wl - Y) * S + .5, 0, 1)
    # light: the face toward the sun is bright, the other side cool blue; a jagged split between them
    side = 1 if P["sun"][0] < cx else -1
    split = pkx + (fbm(nz, np.full_like(Y, 4.0), Y / 22, 4) - .5) * w * .12
    face = sstep(-w * .03, w * .03, (split - X) * side)          # 1 on the sunny face
    hf = fbm(nz, X / 14, Y / 46, 5 + OCT_EXTRA, ridged=True) * .45 + fbm(nz, X / 70, Y / 50, 4) * .55
    gy, gx = np.gradient(hf * 12 * S, axis=(0, 1))
    L = np.array([-side * .6, -.55, .6], F); L /= np.linalg.norm(L)
    lam = np.clip((-gx * L[0] - gy * L[1] + L[2]) / np.sqrt(gx * gx + gy * gy + 1), 0, 1)
    sunc = hexc(P["sunc"])
    litc = hexc("#ffffff") * .78 + sunc * .22
    shc = hexc(B.get("shade", "#93b9dd"))
    deep = hexc(B.get("deep", "#5f9fd0"))
    k = (.42 + .58 * face) * (.7 + .4 * lam)
    col = shc + (litc - shc) * np.clip(k, 0, 1)[..., None]
    crev = sstep(.16, .04, hf) * .35
    col = col + (deep - col) * crev[..., None]
    # meltwater band at the waterline, and a bright rim along the top edge
    hfrac = np.clip((wl - Y) / h, 0, 1)
    col = col + (hexc("#bfe3ef") - col) * ((1 - hfrac) ** 2 * .35)[..., None]
    band = sstep(h * .07, 0, wl - Y)
    col = col + (hexc("#7fc8d8") - col) * (band * .55)[..., None]
    rim = sstep(2.2 / S, 0, Y - top[None, :]) * .35
    col = col + (1 - col) * rim[..., None]
    return (col, a, wl, (r0, r1, c0, c1))

def water(img, above, bergs, xd, yd, P, seed):
    nz = Noise(seed)
    hzd = P["horizon"]
    r0 = int(math.floor(hzd * S))
    X, Y = xd[r0:], yd[r0:]
    dd = np.maximum(Y - hzd, 0) + 2.5
    u = (X - 800) / dd * 9
    v = 2600 / dd * 3.2
    wave = fbm(nz, u * .55, v * .55, 5 + OCT_EXTRA)
    wave2 = fbm(nz, u * .55 + 31, v * .55 - 7, 5 + OCT_EXTRA)
    strength = P.get("waves", 1.0)
    dx = (wave - .5) * dd * .10 * strength * S
    dy = (wave2 - .5) * dd * .05 * strength * S
    H, W = img.shape[:2]
    rows = np.arange(r0, H, dtype=F)[:, None]
    cols = np.arange(W, dtype=F)[None, :]
    # mirror the land and sky about the horizon
    sy = 2 * hzd * S - rows + dy
    sx = cols + dx
    syi = np.clip(sy, 0, r0 - 1).astype(np.int32); sxi = np.clip(sx, 0, W - 1).astype(np.int32)
    refl = above[syi, sxi]
    depth = np.clip((Y - hzd) / (1000 - hzd), 0, 1)
    base = grad(P["sea"], depth)
    R = .9 - .62 * depth ** .6
    out = refl * R[..., None] + base * (1 - R[..., None])
    out = out * (1 + (wave2 - .5) * .10 * (.4 + depth))[..., None]
    # mirrored icebergs, each about its own waterline
    for (col, a, wl, (b0, b1, c0, c1)) in bergs:
        wlp = wl * S
        h_ = b1 - b0
        q0 = int(wlp); q1 = min(H, int(wlp + h_ * .8))
        if q1 <= q0: continue
        rr = slice(q0 - r0, q1 - r0)
        sy2 = 2 * wlp - rows[rr] + dy[rr]
        sx2 = cols + dx[rr]
        iy = np.clip(sy2 - b0, 0, h_ - 1).astype(np.int32)
        ix = np.clip(sx2 - c0, 0, c1 - c0 - 1).astype(np.int32)
        inside = (sx2 >= c0) & (sx2 < c1) & (sy2 >= b0) & (sy2 < b1)
        ra = a[iy, ix] * inside
        fade = np.clip(1 - (rows[rr] - wlp) / (h_ * .8), 0, 1)
        amt = ra * R[rr] * .85 * fade
        rc = col[iy, ix] * .92
        out[rr] = out[rr] + (rc - out[rr]) * amt[..., None]
        # the bulk of the berg below the surface, seen faintly through the water
        cx = (c0 + c1) / 2; rx = (c1 - c0) * .55; ry = h_ * .5
        ell = np.clip(1 - (((cols - cx) / rx) ** 2 + ((rows[rr] - wlp - ry * .5) / ry) ** 2), 0, 1) ** 1.5
        out[rr] = out[rr] + (hexc("#7fc4d6") - out[rr]) * (ell * .22)[..., None]
    # sun glitter in a column under the sun
    sunx = P["sun"][0]
    colw = 40 + dd * P.get("glintw", .5)
    gauss = np.exp(-((X - sunx) / colw) ** 2)
    sparkle = sstep(.66, .8, wave2) * gauss * P.get("glint", .5) * (1 - depth * .6)
    out = out + (hexc(P["sunc"]) * .5 + .5 - out) * np.clip(sparkle, 0, 1)[..., None]
    # thin bright line where water meets the far shore
    line = np.exp(-(Y - hzd) * S / (1.2 * S)) * .5
    out = out + (1 - out) * line[..., None]
    img[r0:] = out
    return img

# ---------- the five scenes ----------
def side_env(x0, x1, left, power=1.2):
    def f(x):
        t = np.clip((x - x0) / (x1 - x0), 0, 1)
        e = (1 - t) if left else t
        return e ** power
    return f

SCENES = {
 "dawn": dict(seed=11, horizon=640, sun=(1130, 600), sunc="#ffe0c2",
    sky=[(0, "#e9f1fb"), (.45, "#f3efee"), (.8, "#fde2cf"), (1, "#ffd6bd")],
    sea=[(0, "#dbe7f1"), (.3, "#a7c6e2"), (1, "#4f86c2")], haze="#f9e6db", glow=.6, glowr=280,
    cloudop=.45, cloudsh="#d7d6dc",
    ranges=[dict(amp=190, far=.55, fx=420, hazec="#eadcd9", snow=.1),
            dict(amp=130, far=.26, fx=300, snow=0),
            dict(amp=70, far=.08, fx=220, mist=.7, snow=-.05)],
    bergs=[dict(cx=1150, wl=646, w=470, h=250, kind="profit"),
           dict(cx=300, wl=652, w=180, h=70, kind="tabular"),
           dict(cx=545, wl=648, w=90, h=36, pk=.4)],
    glint=.7, glintw=.55),
 "noon": dict(seed=23, horizon=600, sun=(300, 140), sunc="#ffffff",
    sky=[(0, "#bcdaf7"), (.6, "#e2effb"), (1, "#f5f9ff")],
    sea=[(0, "#a8cdee"), (.3, "#4d98dc"), (1, "#0f56aa")], haze="#eef5fd", glow=.45, glowr=320, core=.3,
    cloudop=.7, cloudth=.53,
    ranges=[dict(amp=110, far=.62, fx=380, snow=.3), dict(amp=140, far=.28, fx=260, snow=.15)],
    bergs=[dict(cx=1240, wl=606, w=360, h=150, kind="tabular"),
           dict(cx=430, wl=608, w=230, h=95, pk=.55),
           dict(cx=770, wl=604, w=80, h=28, pk=.45)],
    glint=.25, glintw=.8),
 "aurora": dict(seed=37, horizon=660, sun=(820, 720), sunc="#fff2df",
    sky=[(0, "#9fc6cf"), (.45, "#cfe5e4"), (1, "#f3eee6")],
    sea=[(0, "#cfe2e6"), (.35, "#93c1cd"), (1, "#3f7f9f")], haze="#eaf2ee", glow=.35, glowr=300, core=0,
    cloudop=.2,
    aurora=[(330, 260, "#64e0b8", .75), (250, 200, "#8fe3d6", .5), (420, 160, "#a9f0cf", .45)],
    ranges=[dict(amp=120, far=.6, fx=360, snow=.25), dict(amp=100, far=.3, fx=250, snow=.1)],
    bergs=[dict(cx=260, wl=666, w=300, h=120, kind="tabular"),
           dict(cx=1360, wl=664, w=200, h=85, pk=.6)],
    glint=.25),
 "fjord": dict(seed=67, horizon=690, sun=(800, 520), sunc="#fff5ea",
    sky=[(0, "#d4e7f8"), (.7, "#ecf4fc"), (1, "#faf1ea")],
    sea=[(0, "#c6def0"), (.35, "#78b2da"), (1, "#22689f")], haze="#eff3f8", glow=.5, glowr=260,
    cloudop=.5,
    ranges=[dict(amp=60, far=.7, fx=300, snow=.3)],
    walls=[dict(amp=330, lift=120, far=.45, fx=260, env=side_env(-60, 760, True), snow=.15),
           dict(amp=340, lift=130, far=.45, fx=260, env=side_env(860, 1660, False), snow=.15),
           dict(amp=220, lift=80, far=.12, fx=200, env=side_env(-60, 470, True, 1.4), mist=.6),
           dict(amp=230, lift=80, far=.12, fx=200, env=side_env(1140, 1660, False, 1.4), mist=.6)],
    bergs=[dict(cx=800, wl=696, w=200, h=66, pk=.48), dict(cx=565, wl=700, w=70, h=22, kind="tabular"),
           dict(cx=1075, wl=698, w=110, h=32, pk=.6)],
    glint=.5),
 "bluehour": dict(seed=51, horizon=620, sun=(800, 640), sunc="#ffeee6",
    sky=[(0, "#b9cdea"), (.55, "#d9e3f4"), (1, "#f2e4e6")],
    sea=[(0, "#b2c8e3"), (.35, "#6690c6"), (1, "#1d4686")], haze="#ece6ee", glow=.45, glowr=320, core=.15,
    cloudop=.45, cloudsh="#b9c3d8",
    ranges=[dict(amp=100, far=.66, fx=380, snow=.25, rock="#5d6a80", rockshade="#36425a"),
            dict(amp=120, far=.32, fx=270, snow=.1, rock="#5d6a80", rockshade="#36425a")],
    bergs=[dict(cx=1230, wl=626, w=360, h=190, kind="profit", shade="#a7bfe2", deep="#5a86c4"),
           dict(cx=260, wl=630, w=160, h=60, kind="tabular", shade="#a7bfe2"),
           dict(cx=560, wl=628, w=90, h=32, pk=.45, shade="#a7bfe2")],
    glint=.4),
}

for name, P in SCENES.items():
    if ONLY and name not in ONLY: continue
    render(name, P)

"""Detailed, realistic-looking background scenes for FutureTracker, painted with numpy.

Detail comes from structure (fractal terrain lit by the sun, ice striations, cloud
volume, perspective waves), never from pixel noise. A sub-level dither at the end
only stops banding. Usage:
  python3 -I scenes2.py OUT_DIR WIDTH HEIGHT [SUFFIX] [scene ...]
"""
import sys, math
import numpy as np
from PIL import Image

OUT = sys.argv[1]
W, H = int(sys.argv[2]), int(sys.argv[3])
SUFFIX = sys.argv[4] if len(sys.argv) > 4 else ""
NAMES = sys.argv[5:] or ["glacier", "dawn", "sea", "night"]
U = min(W, H) / 1440          # scale for anything measured in pixels
f32 = np.float32
yy = np.linspace(0, 1, H, dtype=f32)[:, None]
xx = np.linspace(0, 1, W, dtype=f32)[None, :]
AR = W / H
PORTRAIT = H > W


# ---------- basics ----------
def hexc(s):
    s = s.lstrip("#")
    return np.array([int(s[i:i + 2], 16) / 255 for i in (0, 2, 4)], f32)


def lin(c):  # sRGB -> linear, so blends look like light, not paint
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4).astype(f32)


def srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055).astype(f32)


def C(s):
    return lin(hexc(s))


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return (t * t * (3 - 2 * t)).astype(f32)


def vgrad(stops):
    pos = np.array([p for p, _ in stops], f32)
    col = np.stack([C(c) for _, c in stops])
    out = np.stack([np.interp(yy[:, 0], pos, col[:, k]) for k in range(3)], -1).astype(f32)
    return np.broadcast_to(out[:, None, :], (H, W, 3)).copy()


def mix(a, b, m):
    m = m[..., None] if np.ndim(m) == 2 else m
    return (a * (1 - m) + b * m).astype(f32)


def blur_axis(a, sigma, axis):
    if sigma <= 0:
        return a
    a = np.moveaxis(a, axis, -1)
    n = a.shape[-1]
    p = np.concatenate([a[..., ::-1], a, a[..., ::-1]], -1)
    f = np.fft.rfftfreq(3 * n).astype(f32)
    k = np.exp(-2 * (math.pi * f * sigma) ** 2).astype(f32)
    o = np.fft.irfft(np.fft.rfft(p, axis=-1) * k, 3 * n, axis=-1)[..., n:2 * n]
    return np.moveaxis(o.astype(f32), -1, axis)


def blur(a, sx, sy=None):
    sy = sx if sy is None else sy
    return blur_axis(blur_axis(a, sx, 1), sy, 0)


def fbm(shape, beta, seed, stretch=(1, 1), lo=2):
    """Spectral fractal noise: amplitude 1/f^beta, optional anisotropy. Returns ~N(0,1)."""
    r = np.random.default_rng(seed)
    hh, ww = shape
    fy = np.fft.fftfreq(hh).astype(f32)[:, None] * stretch[1]
    fx = np.fft.rfftfreq(ww).astype(f32)[None, :] * stretch[0]
    f = np.sqrt(fx * fx + fy * fy)
    f[0, 0] = 1
    amp = f ** (-beta)
    amp[f < lo / max(hh, ww)] = 0
    spec = (r.standard_normal(f.shape) + 1j * r.standard_normal(f.shape)).astype(np.complex64) * amp
    n = np.fft.irfft2(spec, s=shape).astype(f32)
    return (n - n.mean()) / (n.std() + 1e-8)


def fbm1(n, beta, seed):
    r = np.random.default_rng(seed)
    f = np.fft.rfftfreq(n).astype(f32)
    f[0] = 1
    amp = f ** (-beta)
    amp[0] = 0
    s = (r.standard_normal(len(f)) + 1j * r.standard_normal(len(f))) * amp
    v = np.fft.irfft(s, n).astype(f32)
    return (v - v.mean()) / (v.std() + 1e-8)


def below(line, soft=1.0):
    """Anti-aliased mask under a ridgeline given in 0..1 of height."""
    return np.clip((yy * H - line[None, :] * H) / soft + 0.5, 0, 1).astype(f32)


def glow(cx, cy, r, p=2.0):
    d = np.sqrt(((xx - cx) * AR) ** 2 + (yy - cy) ** 2) / r
    return (np.clip(1 - d, 0, 1) ** p).astype(f32)


def disc(cx, cy, r):
    d = np.sqrt(((xx - cx) * AR) ** 2 + (yy - cy) ** 2) * H
    return np.clip(r * H - d + 0.5, 0, 1).astype(f32)


# ---------- pieces ----------
def range_line(seed, base, amp, beta=1.75, peaks=0.35):
    v = fbm1(W, beta, seed)
    v = v / np.abs(v).max()
    v = np.sign(v) * np.abs(v) ** (1 - peaks)
    return (base - amp * v).astype(f32)


def mountains(img, seed, line, rock, snow, haze, haze_amt, light=(-0.6, -0.5), snowline=0.5, detail=1.0):
    """A lit mountain layer: ridged fractal terrain under a silhouette, with snow on gentle, high ground."""
    m = below(line, 1.0)
    top = line.min()
    # terrain height: silhouette-relative depth plus ridged fractal (gullies run downhill)
    t = fbm((H, W), 2.05, seed, stretch=(0.7, 1.8))
    ridged = 1 - np.abs(t)
    g = fbm((H, W), 2.5, seed + 1, stretch=(0.8, 1.4)) * 0.5
    foot_y = line.max() + 0.06
    rel = np.clip((yy - line[None, :]) / (foot_y - line[None, :] + 1e-4), 0, 1)   # 0 at ridge, 1 at the foot
    fadeout = (1 - rel) ** 1.4                                # texture fades into the mist at the foot
    hgt = (ridged * 0.55 + g * 0.35) * detail * fadeout - rel * 2.0
    hgt = blur(hgt, 0.9 * U)
    gy, gx = np.gradient(hgt)
    k = 0.75 / (np.sqrt(gx * gx + gy * gy).std() + 1e-6)
    n = np.stack([-gx * k, -gy * k, np.ones_like(gx)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    L = np.array([light[0], light[1], 0.62], f32)
    L /= np.linalg.norm(L)
    diff = np.clip((n * L).sum(-1), 0, 1)
    slope = 1 - n[..., 2]
    snowy = smoothstep(0.45, 0.2, slope) * smoothstep(snowline + 0.12, snowline - 0.08, rel - g * 0.12)
    base = mix(np.broadcast_to(rock, img.shape), np.broadcast_to(snow, img.shape), snowy)
    lit = base * (0.32 + 0.95 * diff)[..., None]
    # aerial perspective: distance fades to the haze colour, more toward the foot of the layer (mist)
    foot = smoothstep(top, foot_y + 0.02, yy)
    lit = mix(lit, np.broadcast_to(haze, img.shape), np.clip(haze_amt + foot * 0.2, 0, 1))
    return mix(img, lit, m)


def clouds(img, seed, y0, y1, cover, color, shade, sun=(0.7, 0.2), stretch=(3.2, 1), alpha=0.9):
    """Volumetric-looking clouds: fbm density, lit by sampling toward the sun."""
    d = fbm((H, W), 1.6, seed, stretch=stretch) * 0.8 + fbm((H, W), 2.4, seed + 5, stretch=stretch) * 0.35
    band = smoothstep(y0, y0 + 0.06, yy) * smoothstep(y1, y1 - 0.08, yy)
    dens = np.clip((d - (1 - cover) * 1.6) * 0.9, 0, 1) * band
    sx, sy = int((sun[0] - 0.5) * 18 * U), int((sun[1] - 0.5) * 18 * U)
    toward = np.roll(np.roll(dens, -sy, 0), -sx, 1)
    lightness = np.clip(1 - (toward - dens) * 3.0, 0, 1)
    col = mix(np.broadcast_to(shade, img.shape), np.broadcast_to(color, img.shape), lightness)
    a = np.clip(dens * 1.6, 0, 1) * alpha
    return mix(img, col, a)


def water(img, horizon, deep, near, sky_refl, seed, sun_x=None, sun_col=None, chop=1.0):
    """Perspective water: waves get finer and flatter toward the horizon; reflection wobbles with them."""
    rows = np.arange(H, dtype=f32)
    yb = (rows / H - horizon)
    below_h = yb > 0
    zz = np.where(below_h, 0.02 / np.maximum(yb, 1e-4), 0).astype(f32)   # distance per row
    tex = fbm((2048, 2048), 2.4, seed, stretch=(2.4, 1))                 # long, wide swells
    tex2 = fbm((1024, 1024), 2.1, seed + 9, stretch=(2.0, 1))
    cols = np.arange(W, dtype=f32)
    wave = np.zeros((H, W), f32)
    for t, sc, a in ((tex, 9000, 1.0), (tex2, 26000, 0.4)):
        ty = ((zz * sc) % t.shape[0]).astype(np.int64)
        X = (cols[None, :] / W - 0.5) * AR * zz[:, None] * sc
        tx = (X % t.shape[1]).astype(np.int64)
        step = (AR * zz * sc / W)[:, None]                   # texels per screen pixel
        fade = np.clip(1.5 / (step + 1e-6), 0, 1)
        wave += t[ty[:, None] * np.ones_like(tx), tx] * a * fade
    wave = blur(wave, 1.2 * U, 0.8 * U) * below_h[:, None] * chop
    gy = np.gradient(wave, axis=0)
    # reflection: mirror of everything above, displaced by wave slope, softened with distance
    lo = int(horizon * H)
    src = img[max(0, 2 * lo - H):lo][::-1]
    refl = np.zeros_like(img)
    n = min(H - lo, src.shape[0])
    refl[lo:lo + n] = src[:n]
    shift = (gy * 30 * U).astype(np.int64)
    ridx = np.clip(np.arange(H)[:, None] + shift, 0, H - 1)
    refl = refl[ridx, np.arange(W)[None, :]]
    refl = np.stack([blur(refl[..., k], 1.5 * U, 5 * U) for k in range(3)], -1)
    body = vgrad([(0, near), (horizon, near), (min(0.99, horizon + 0.18), deep), (1, deep)])
    fres = smoothstep(horizon + 0.35, horizon, yy) * 0.75 + 0.15            # more mirror near the horizon
    out = mix(body, refl, fres * (refl.sum(-1) > 0))
    out = out * (1 + wave[..., None] * 0.06)
    out = mix(out, np.broadcast_to(sky_refl, img.shape), np.clip(-gy * 5, 0, 0.22))  # wave faces catch the sky
    if sun_x is not None:
        width = 0.02 + 0.3 * smoothstep(horizon, 1.0, yy)
        path = np.exp(-(((xx - sun_x) * AR / width) ** 2))
        glint = np.clip(wave * 0.9 + gy * 25, 0, None) ** 1.6
        out = out + sun_col * np.clip(path * (0.12 + glint * 0.45) * (1 - smoothstep(horizon, 1.0, yy) * 0.75), 0, 0.9)[..., None]
    return mix(img, out, np.clip((yy - horizon) * H + 0.5, 0, 1) * np.ones_like(xx))


def finish(img, name):
    s = srgb(img)
    arr = s * 255
    r = np.random.default_rng(1)
    arr = arr + (r.random(arr.shape, dtype=f32) - r.random(arr.shape, dtype=f32)) * 0.7
    out = Image.fromarray(np.clip(arr + 0.5, 0, 255).astype(np.uint8), "RGB")
    out.save(f"{OUT}/{name}{SUFFIX}.webp", "WEBP", quality=90, method=6)
    print(name, W, H, "done", flush=True)


# ---------- scenes ----------
def glacier():
    hz = 0.60 if PORTRAIT else 0.62
    img = vgrad([(0, "#7fb2e3"), (0.3, "#b9d6f2"), (hz - 0.05, "#e9f1f9"), (1, "#eef4fa")])
    img = mix(img, C("#ffffff"), glow(0.78, 0.16, 0.6, 2.4) * 0.75)
    img = clouds(img, 11, 0.04, 0.42, 0.42, C("#ffffff"), C("#c3d4e8"), sun=(0.8, 0.1), stretch=(4, 1), alpha=0.75)
    img = mountains(img, 3, range_line(3, hz - 0.075, 0.06, peaks=0.45), C("#5a7aa0"), C("#f4f8fc"), C("#cddcee"), 0.35, snowline=0.6)
    img = mountains(img, 7, range_line(7, hz - 0.03, 0.035, peaks=0.4), C("#4a6d94"), C("#ffffff"), C("#d7e4f2"), 0.18, snowline=0.7)
    # tabular iceberg: sheer face with vertical striations and blue crevasses, snow cap on top
    x0, x1 = (0.06, 0.84) if PORTRAIT else (0.12, 0.68)
    u = (xx[0] - x0) / (x1 - x0)
    inside = (u > 0) & (u < 1)
    cap = (hz - 0.13) + 0.006 * fbm1(W, 2.2, 21)
    sh = smoothstep(0, 0.07, u) * smoothstep(1, 0.9, u)
    topline = np.where(inside, hz - (hz - cap) * sh, hz + 1).astype(f32)
    m = below(topline, 1.0) * (yy < hz)
    stri = fbm((H, W), 1.7, 31, stretch=(1, 18))           # long vertical streaks
    crev = np.clip(fbm((H, W), 1.5, 33, stretch=(1, 7)) - 1.1, 0, None)
    face = vgrad([(0, "#f7fbff"), (hz - 0.12, "#e8f2fc"), (hz, "#9cc6ea"), (1, "#9cc6ea")])
    lightx = 0.75 + 0.3 * smoothstep(0.1, 0.9, u)[None, :]
    strata = fbm((H, W), 1.9, 35, stretch=(25, 1))           # thin horizontal layers in the ice
    face = face * (lightx * (1 + stri * 0.05 + strata * 0.035))[..., None]
    undercap = smoothstep(topline[None, :] + 0.012, topline[None, :] + 0.03, yy) * smoothstep(topline[None, :] + 0.07, topline[None, :] + 0.03, yy)
    face = mix(face, C("#a9cdee"), undercap * 0.35)
    face = mix(face, C("#5b9bd0"), np.clip(crev * 0.5, 0, 0.3))
    capm = smoothstep(topline[None, :] + 0.016, topline[None, :] + 0.004, yy)
    face = mix(face, C("#ffffff"), capm * 0.9)
    img = mix(img, face, m)
    img = water(img, hz, "#0f4f80", "#7fb9df", C("#cfe4f6"), 5, chop=0.9)
    finish(img, "glacier")


def dawn():
    img = vgrad([(0, "#7ea6d6"), (0.3, "#c7d3e6"), (0.44, "#f2d3bf"), (0.56, "#fbe2cf"), (1, "#efe2d8")])
    sx, sy = (0.32, 0.47) if PORTRAIT else (0.3, 0.42)
    img = mix(img, C("#fff0dc"), glow(sx, sy, 0.55, 1.5) * 0.95)
    img = img + C("#fffaf0") * disc(sx, sy, 0.035)[..., None] * 2
    img = clouds(img, 15, 0.08, 0.36, 0.35, C("#fff1e4"), C("#c9b6b8"), sun=(sx, sy), stretch=(5, 1), alpha=0.7)
    layers = [("#9c8fa6", "#f7e9e0", 0.5), ("#7d879a", "#f2e6df", 0.38), ("#5f7189", "#ece4e0", 0.28),
              ("#455c74", "#e6e3e2", 0.18), ("#2f475e", "#e3e4e6", 0.1), ("#1d3346", "#e6e9ec", 0.04), ("#142636", "#dfe3e6", 0.0)]
    hazec = C("#f4dccd")
    for i, (rock, snow, hz) in enumerate(layers):
        base = (0.5 if PORTRAIT else 0.46) + i * 0.07
        line = range_line(30 + i, base, 0.05 - i * 0.004, peaks=0.4)
        img = mountains(img, 40 + i, line, C(rock), C(snow), hazec, hz, light=(-0.7, -0.35), snowline=0.55 - i * 0.05)
        mist = smoothstep(base + 0.02, base + 0.09, yy) * smoothstep(base + 0.2, base + 0.09, yy)
        img = mix(img, hazec, mist * (0.28 - i * 0.035))
    finish(img, "dawn")


def sea():
    hz = 0.58 if PORTRAIT else 0.55
    sx = 0.6
    img = vgrad([(0, "#5d93cf"), (0.3, "#a9c9ea"), (hz - 0.06, "#eaf0f4"), (hz, "#fbf0e2"), (1, "#fbf0e2")])
    img = mix(img, C("#fff3e0"), glow(sx, hz - 0.03, 0.45, 1.7) * 0.9)
    img = img + C("#fffaf0") * disc(sx, hz - 0.045, 0.028)[..., None] * 1.6
    img = clouds(img, 12, 0.05, hz - 0.1, 0.5, C("#ffffff"), C("#9fb3c9"), sun=(sx, hz), stretch=(2.2, 1), alpha=0.92)
    img = water(img, hz, "#0d4775", "#8ebfe0", C("#cfe1f1"), 9, sun_x=sx, sun_col=C("#fff1da"), chop=1.1)
    finish(img, "sea")


def night():
    hz = 0.66 if PORTRAIT else 0.64
    img = vgrad([(0, "#040d1c"), (0.4, "#0a2140"), (hz, "#123a5c"), (1, "#0a2238")])
    # faint band of the galaxy
    band = np.exp(-(((yy - 0.2 - (xx - 0.5) * 0.25) / 0.09) ** 2)) * (0.6 + 0.4 * fbm((H, W), 1.8, 60))
    img = img + C("#2a4a72") * np.clip(band, 0, 1)[..., None] * 0.25
    # aurora curtains: bright, sharp lower hem, vertical rays fading upward
    rays = fbm((H, W), 1.6, 70, stretch=(1, 30))
    rays = np.clip(0.55 + rays * 0.35, 0, 1)
    for seed, base, amp, col, k in ((41, 0.36, 0.07, "#34e0b0", 1.0), (44, 0.27, 0.06, "#4fd9e8", 0.6)):
        line = range_line(seed, base, amp, beta=2.4, peaks=0)
        d = line[None, :] - yy
        curtain = np.where(d > 0, np.exp(-d / 0.16), np.exp(d / 0.006)).astype(f32)
        img = img + C(col) * (curtain * rays * k * 0.5)[..., None]
    # stars, crisp and varied
    r = np.random.default_rng(3)
    stars = np.zeros((H, W), f32)
    for _ in range(int(520 * W * H / (1440 * 2560))):
        x, y = r.integers(0, W), int(r.random() ** 1.4 * H * hz * 0.85)
        rad = r.uniform(0.6, 1.8) * U * (2.2 if r.random() < 0.04 else 1)
        R = int(rad * 3) + 2
        y0, y1, x0, x1 = max(0, y - R), min(H, y + R), max(0, x - R), min(W, x + R)
        gy, gx = np.mgrid[y0:y1, x0:x1]
        dd = np.sqrt((gy - y) ** 2 + (gx - x) ** 2)
        v = np.clip(rad - dd + 0.5, 0, 1) + np.exp(-(dd / (rad * 1.6)) ** 2) * 0.25
        stars[y0:y1, x0:x1] = np.maximum(stars[y0:y1, x0:x1], v * r.uniform(0.3, 1.0))
    img = img + C("#eef6ff") * stars[..., None]
    img = mountains(img, 50, range_line(50, hz - 0.05, 0.06, peaks=0.5), C("#0c2338"), C("#7fb0d4"), C("#0f2f4c"), 0.12,
                    light=(0.5, -0.6), snowline=0.65)
    img = water(img, hz, "#030d1a", "#0e2c48", C("#174566"), 6, chop=0.7)
    finish(img, "night")


for n in NAMES:
    globals()[n]()

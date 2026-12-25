# Builds the 1200x630 share image for the Floe landing page, drawn at 2x and scaled down.
import sys
from PIL import Image, ImageDraw, ImageFilter, ImageFont
root = sys.argv[1]
S = 2; W, H = 1200 * S, 630 * S
bg = Image.open(f"{root}/public/landing/dawn-3840.webp").convert("RGB")
bw, bh = bg.size
scale = W / bw
bg = bg.resize((W, int(bh * scale)), Image.LANCZOS)
top = min(int(bg.height * 0.22), bg.height - H)
img = bg.crop((0, top, W, top + H)).convert("RGBA")
# Soft light wash on the left so the words read clearly.
wash = Image.new("L", (W, H), 0); d = ImageDraw.Draw(wash)
for x in range(W):
    a = max(0.0, 1 - x / (W * 0.62)) ** 1.6
    d.line([(x, 0), (x, H)], fill=int(205 * a))
img = Image.composite(Image.new("RGBA", (W, H), (246, 250, 255, 255)), img, wash)
# Glass card behind the text.
card = (96 * S, 118 * S, 760 * S, 512 * S)
shadow = Image.new("RGBA", (W, H), 0); ds = ImageDraw.Draw(shadow)
ds.rounded_rectangle((card[0], card[1] + 18 * S, card[2], card[3] + 18 * S), 40 * S, fill=(20, 50, 90, 60))
img = Image.alpha_composite(img, shadow.filter(ImageFilter.GaussianBlur(30 * S)))
blur = img.crop(card).filter(ImageFilter.GaussianBlur(18 * S))
mask = Image.new("L", blur.size, 0); ImageDraw.Draw(mask).rounded_rectangle((0, 0, *blur.size), 40 * S, fill=255)
img.paste(blur, card[:2], mask)
glass = Image.new("RGBA", (W, H), 0); dg = ImageDraw.Draw(glass)
dg.rounded_rectangle(card, 40 * S, fill=(255, 255, 255, 150), outline=(255, 255, 255, 220), width=2 * S)
img = Image.alpha_composite(img, glass)
icon = Image.open(f"{root}/public/icon-512.png").convert("RGBA").resize((104 * S, 104 * S), Image.LANCZOS)
img.alpha_composite(icon, (140 * S, 160 * S))
F = "/usr/share/fonts/opentype/inter/"
d = ImageDraw.Draw(img)
d.text((268 * S, 172 * S), "Floe", font=ImageFont.truetype(F + "InterDisplay-SemiBold.otf", 76 * S), fill=(12, 30, 52))
d.text((140 * S, 300 * S), "The prop firm trading journal", font=ImageFont.truetype(F + "InterDisplay-SemiBold.otf", 38 * S), fill=(12, 30, 52))
d.text((140 * S, 350 * S), "that watches your rules.", font=ImageFont.truetype(F + "InterDisplay-SemiBold.otf", 38 * S), fill=(12, 30, 52))
d.text((140 * S, 428 * S), "Every account, drawdown and payout in one calm place.", font=ImageFont.truetype(F + "Inter-Medium.otf", 21 * S), fill=(62, 86, 112))
out = img.convert("RGB").resize((1200, 630), Image.LANCZOS)
out.save(f"{root}/public/landing/og.jpg", quality=92, optimize=True, progressive=True)
print("ok", out.size)

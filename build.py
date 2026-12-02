"""copies the kit (../brand ../memes ../stickers ../reactions ../templates) into site/assets/ and writes
site/assets/manifest.js (window.BERD). renders whatever exists right now; missing folders or a missing/partial
manifest.json = whatever image files are there (or an empty list). re-run any time new memes land:

    python build.py

the site gets light copies, the kit keeps the originals: webp thumbs for the grids, webp views for the big
picture, the original file for download. brand art (wallpaper, og image, favicons) is made here too.
outputs are cached by mtime, so re-runs only redo what changed.

set the links once the coin is live (rewrites the CONFIG block at the top of app.js, then rebuilds):

    python build.py --ca <mint address>          # also fills pump + dex links from the mint
    python build.py --x https://x.com/BerdSoll --telegram https://t.me/...
"""
import argparse
import hashlib
import json
import re
import shutil
import zipfile
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

SITE = Path(__file__).resolve().parent
KIT = SITE.parent
ASSETS = SITE / "assets"
BRAND = KIT / "brand"
IMG = (".png", ".jpg", ".jpeg", ".gif", ".webp")
SKIP = re.compile(r"(contact[-_]?sheet|^sheet|preview|strip|^_)", re.I)
SECTIONS = ("memes", "reactions", "templates", "stickers")
FONTS = Path("C:/Windows/Fonts")
LOGO_FONT = FONTS / "framdit.ttf"  # franklin gothic medium italic
TAG_FONT = FONTS / "tahomabd.ttf"
ORIGIN = "https://berd.lol"


def title_from(name):
    """'03_have_u_heard.png' -> 'have u heard'"""
    stem = re.sub(r"^\d+[_-]*", "", Path(name).stem)
    return stem.replace("_", " ").replace("-", " ").strip() or Path(name).stem


def rel(p):
    return p.relative_to(SITE).as_posix()


def stale(dest, *srcs):
    """dest is missing or older than any of its sources (or this script)"""
    if not dest.exists():
        return True
    t = dest.stat().st_mtime
    return any(s.stat().st_mtime > t for s in srcs + (Path(__file__),))


def prune(folder, keep):
    if folder.is_dir():
        for d in folder.iterdir():
            if d.is_file() and d.name not in keep:
                d.unlink()


def copy(src, dest):
    if not dest.exists() or dest.stat().st_size != src.stat().st_size or dest.stat().st_mtime < src.stat().st_mtime:
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src, dest)


def webp(src, dest, max_side, quality):
    """webp copy at most max_side on the long side (never upscaled). keeps alpha."""
    if not stale(dest, src):
        return
    with Image.open(src) as im:
        im.seek(0)
        im = im.convert("RGBA")
        im.thumbnail((max_side, max_side), Image.LANCZOS)
        if im.getchannel("A").getextrema()[0] == 255:
            im = im.convert("RGB")
        dest.parent.mkdir(parents=True, exist_ok=True)
        im.save(dest, "WEBP", quality=quality, method=6)


def font(path, size):
    try:
        return ImageFont.truetype(str(path), size)
    except OSError:  # not on this box: pillow's own font, still renders something
        return ImageFont.load_default(size)


# ------------------------------------------------------------------ kit galleries

def load_manifest(folder):
    mf = folder / "manifest.json"
    if not mf.exists():
        return []
    try:
        data = json.loads(mf.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, UnicodeDecodeError) as e:
        print(f"  ! {mf} unreadable ({e}); scanning folder instead")
        return []
    if isinstance(data, dict):
        data = next((v for v in data.values() if isinstance(v, list)), [])
    return [d if isinstance(d, dict) else {"file": d} for d in data if isinstance(d, (dict, str))]


def pick(d, *keys):
    for k in keys:
        v = d.get(k)
        if isinstance(v, str) and v.strip():
            return v.strip()
    return ""


def gallery(section):
    """[{src, file, title, alt, caption, w, h, thumb, view}] in manifest order, then any other image files in the
    folder. src = the original (download), view = light webp for the big picture, thumb = small webp for the grid."""
    folder = KIT / section
    dest = ASSETS / section
    if not folder.is_dir():
        shutil.rmtree(dest, ignore_errors=True)
        return [], ""
    entries, seen = [], set()
    for d in load_manifest(folder):
        name = Path(pick(d, "file", "src", "png", "image", "path")).name
        if name and (folder / name).is_file() and name not in seen:
            seen.add(name)
            entries.append((folder / name, d))
    listed = bool(seen)  # next to a manifest only numbered extras count (pack icons etc. stay out)
    for f in sorted(folder.iterdir()):
        if f.is_file() and f.suffix.lower() in IMG and f.name not in seen and not SKIP.search(f.stem) and (not listed or f.name[0].isdigit()):
            seen.add(f.name)
            entries.append((f, {}))
    out, keep, keep_t, keep_v = [], set(), set(), set()
    for f, d in entries:
        try:  # full decode: a meme still being written by another process gets skipped, not half-copied
            with Image.open(f) as im:
                w, h = im.size
                im.load()
        except Exception as e:
            print(f"  ! skipping {f.name} for now: {e}")
            continue
        copy(f, dest / f.name)
        keep.add(f.name)
        item = {"src": rel(dest / f.name), "file": f.name, "w": w, "h": h,
                "title": pick(d, "title", "name") or title_from(f.name),
                "alt": pick(d, "alt", "description"),
                "caption": pick(d, "caption", "text")}
        if f.suffix.lower() != ".gif":
            t = dest / "t" / (f.stem + ".webp")
            webp(f, t, 420, 78)
            keep_t.add(t.name)
            item["thumb"] = rel(t)
            if max(w, h) > 1300 or f.stat().st_size > 400_000:
                v = dest / "v" / (f.stem + ".webp")
                webp(f, v, 1400, 86)
                keep_v.add(v.name)
                item["view"] = rel(v)
        out.append(item)
    prune(dest, keep | {"berd-stickers.zip"} | {z.name for z in folder.glob("*.zip")})
    prune(dest / "t", keep_t)
    prune(dest / "v", keep_v)
    zip_rel = ""
    if section == "stickers" and out:
        kit_zip = next(iter(sorted(folder.glob("*.zip"))), None)
        if kit_zip:
            copy(kit_zip, dest / kit_zip.name)
            zip_rel = rel(dest / kit_zip.name)
            if kit_zip.name != "berd-stickers.zip":  # drop a zip an earlier build made itself
                (dest / "berd-stickers.zip").unlink(missing_ok=True)
        else:  # no pack in the kit: zip the sticker files themselves
            z = dest / "berd-stickers.zip"
            srcs = [folder / i["file"] for i in out]
            if stale(z, *srcs) or len(zipfile.ZipFile(z).namelist()) != len(srcs):
                with zipfile.ZipFile(z, "w", zipfile.ZIP_STORED) as zf:
                    for s in srcs:
                        zf.write(s, s.name)
            zip_rel = rel(z)
    return out, zip_rel


# ------------------------------------------------------------------ brand art

def clean_wall(src):
    """bliss-empty still shows faint leg shadows where berd stood; clone the clean grass from the left over them."""
    a = np.asarray(Image.open(src).convert("RGB")).astype(np.float32)
    h, w = a.shape[:2]
    sx = lambda v: int(v * w / 1024)
    sy = lambda v: int(v * h / 1024)
    shifted = np.roll(a, sx(430), axis=1)  # shifted[x] = a[x - 430]
    mask = np.zeros((h, w), np.float32)
    mask[sy(560):sy(960), sx(585):sx(1000)] = 1
    mask = cv2.GaussianBlur(mask, (0, 0), 35 * w / 1024)[..., None]
    out = a * (1 - mask) + shifted * mask
    return Image.fromarray(out.clip(0, 255).astype(np.uint8))


def head_crop(cut):
    """the face: eyes + beak, square"""
    w, h = cut.size
    return cut.crop((0, int(30 * h / 834), int(520 * w / 789), int(550 * h / 834)))


def shadow_text(img, xy, text, fnt, fill=(255, 255, 255), blur=6, offset=(3, 4), alpha=150):
    sh = Image.new("RGBA", img.size, (0, 0, 0, 0))
    ImageDraw.Draw(sh).text((xy[0] + offset[0], xy[1] + offset[1]), text, font=fnt, fill=(0, 30, 80, alpha))
    img.alpha_composite(sh.filter(ImageFilter.GaussianBlur(blur)))
    ImageDraw.Draw(img).text(xy, text, font=fnt, fill=fill)


def og_image(wall, cut, dest):
    W, H = 1200, 630
    bg = wall.resize((W, W), Image.LANCZOS).crop((0, 300, W, 300 + H)).convert("RGBA")
    b = cut.copy()
    bh = 560
    b = b.resize((round(b.width * bh / b.height), bh), Image.LANCZOS)
    # soft contact shadow under the feet
    sh = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    fx, fy = 1150 - b.width, H - 30
    ImageDraw.Draw(sh).ellipse((fx + 150, fy - 22, fx + b.width - 40, fy + 14), fill=(10, 50, 0, 110))
    bg.alpha_composite(sh.filter(ImageFilter.GaussianBlur(14)))
    bg.alpha_composite(b, (fx, fy - bh))
    shadow_text(bg, (70, 70), "berd", font(LOGO_FONT, 210), blur=8, offset=(4, 6))
    shadow_text(bg, (80, 330), "have u heard?", font(TAG_FONT, 46), blur=5)
    shadow_text(bg, (80, 392), "berd is the word.", font(TAG_FONT, 46), blur=5)
    shadow_text(bg, (80, 520), "$BERD", font(TAG_FONT, 34), blur=4)
    bg.convert("RGB").save(dest, quality=90, optimize=True, progressive=True)


def wordmark(dest):
    """white 'berd' in franklin gothic italic with a soft shadow, for the boot screen + start menu"""
    fnt = font(LOGO_FONT, 240)
    l, t, r, b = fnt.getbbox("berd")
    img = Image.new("RGBA", (r - l + 60, b - t + 60), (0, 0, 0, 0))
    shadow_text(img, (30 - l, 26 - t), "berd", fnt, blur=7, offset=(4, 6), alpha=170)
    img.save(dest, optimize=True)


def brand():
    out = {}
    dest = ASSETS / "brand"
    dest.mkdir(parents=True, exist_ok=True)
    keep = set()
    # downloads (originals)
    for n in ("pfp.png", "pfp-400.png", "banner-1500x500.png", "berd-cut.png"):
        if (BRAND / n).is_file():
            copy(BRAND / n, dest / n)
            keep.add(n)
            out[Path(n).stem] = rel(dest / n)
    cut_src = BRAND / "berd-cut.png"
    wall_src = BRAND / "bliss-empty.png" if (BRAND / "bliss-empty.png").is_file() else BRAND / "pfp.png"
    made = {"wall-1600.jpg", "wall-800.jpg", "bliss.jpg", "berd.webp", "berd-word.png", "og-1200x630.jpg", "head.png", "tile.jpg"}
    keep |= made
    if any(stale(dest / n, cut_src, wall_src) for n in made):
        cut = Image.open(cut_src).convert("RGBA")
        wall = clean_wall(wall_src) if wall_src.name == "bliss-empty.png" else Image.open(wall_src).convert("RGB")
        wall.save(dest / "bliss.jpg", quality=90, optimize=True)  # meme maker background
        wall.resize((1600, 1600), Image.LANCZOS).save(dest / "wall-1600.jpg", quality=80, optimize=True, progressive=True)
        wall.resize((800, 800), Image.LANCZOS).save(dest / "wall-800.jpg", quality=80, optimize=True, progressive=True)
        d = cut.copy()  # full size: he's big on 2x screens
        d.save(dest / "berd.webp", "WEBP", quality=90, method=6)
        wordmark(dest / "berd-word.png")
        og_image(wall, cut, dest / "og-1200x630.jpg")
        head = head_crop(cut)
        head.resize((96, 96), Image.LANCZOS).save(dest / "head.png", optimize=True)
        with Image.open(BRAND / "pfp.png" if (BRAND / "pfp.png").is_file() else wall_src) as p:  # start menu user tile
            p.convert("RGB").resize((96, 96), Image.LANCZOS).save(dest / "tile.jpg", quality=88)
        # favicons: face on transparent; app icons on bliss sky (ios fills transparency with black)
        for size, name in ((32, "favicon-32.png"), (64, "favicon-64.png")):
            head.resize((size, size), Image.LANCZOS).save(ASSETS / name, optimize=True)
        head.resize((48, 48), Image.LANCZOS).save(ASSETS / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
        sky = wall.resize((512, 512), Image.LANCZOS).crop((40, 60, 40 + 300, 60 + 300)).resize((512, 512), Image.LANCZOS).convert("RGBA")
        whole = cut.copy()
        whole.thumbnail((430, 430), Image.LANCZOS)
        sky.alpha_composite(whole, ((512 - whole.width) // 2, 512 - whole.height - 30))
        for size, name in ((180, "apple-touch-icon.png"), (192, "icon-192.png"), (512, "icon-512.png")):
            sky.resize((size, size), Image.LANCZOS).convert("RGB").save(ASSETS / name, optimize=True)
    # grid thumbs for the "berd pics" folder
    for n, t in (("pfp.png", "t-pfp.webp"), ("banner-1500x500.png", "t-banner.webp"), ("bliss.jpg", "t-hill.webp")):
        src = BRAND / n if (BRAND / n).is_file() else dest / n
        if src.is_file():
            webp(src, dest / t, 420, 80)
            keep.add(t)
            out[Path(t).stem] = rel(dest / t)
    prune(dest, keep)
    for n in made:
        out[Path(n).stem] = rel(dest / n)
    return out


# ------------------------------------------------------------------ config

CONFIG_RE = re.compile(r"(const CONFIG = \{)(.*?)(\};)", re.S)


def set_config(updates):
    app = SITE / "app.js"
    src = app.read_text(encoding="utf-8")
    m = CONFIG_RE.search(src)
    if not m:
        raise SystemExit("app.js: CONFIG block not found")
    body = m.group(2)
    for k, v in updates.items():
        body, n = re.subn(rf'(\b{k}:\s*)"[^"]*"', lambda mm: mm.group(1) + json.dumps(v), body, count=1)
        if not n:
            raise SystemExit(f"app.js: CONFIG.{k} not found")
        print(f"CONFIG.{k} = {v!r}")
    app.write_text(src[:m.start(2)] + body + src[m.end(2):], encoding="utf-8")


def args():
    p = argparse.ArgumentParser(description="build berd.lol assets; optionally set CONFIG links in app.js")
    p.add_argument("--ca", help="token mint address (also sets pump + dex links unless given)")
    p.add_argument("--x", help="full https url of the x account")
    p.add_argument("--pump", help="full https url")
    p.add_argument("--dex", help="full https url")
    p.add_argument("--telegram", help="full https url")
    a = p.parse_args()
    up = {}
    if a.ca is not None:
        ca = a.ca.strip()
        if ca and not re.fullmatch(r"[1-9A-HJ-NP-Za-km-z]{32,44}", ca):
            raise SystemExit(f"--ca {ca!r} doesn't look like a solana address")
        up["ca"] = ca
        up["pump"] = f"https://pump.fun/coin/{ca}" if ca else ""
        up["dex"] = f"https://dexscreener.com/solana/{ca}" if ca else ""
    for k in ("x", "pump", "dex", "telegram"):
        v = getattr(a, k)
        if v is not None:
            v = v.strip()
            if v and not v.startswith("https://"):
                raise SystemExit(f"--{k} must be a full https:// url")
            up[k] = v
    if up:
        set_config(up)


def stamp():
    """?v=<content hash> on the css/js links in index.html so a push shows up right away, not after pages' cache."""
    page = SITE / "index.html"
    html = page.read_text(encoding="utf-8")
    for name in ("style.css", "app.js", "assets/manifest.js"):
        v = hashlib.md5((SITE / name).read_bytes()).hexdigest()[:8]
        html = re.sub(rf'(["\']){re.escape(name)}(\?v=[0-9a-f]*)?(["\'])', rf"\g<1>{name}?v={v}\g<3>", html)
    page.write_text(html, encoding="utf-8")

def main():
    args()
    ASSETS.mkdir(exist_ok=True)
    data = {"brand": brand()}
    for s in SECTIONS:
        data[s], z = gallery(s)
        if z:
            data["stickerZip"] = z
    data.setdefault("stickerZip", "")
    js = "// generated by build.py. do not edit by hand; re-run python build.py\nwindow.BERD = " + \
        json.dumps(data, indent=1, ensure_ascii=False) + ";\n"
    (ASSETS / "manifest.js").write_text(js, encoding="utf-8")
    print("built assets/manifest.js:", ", ".join(f"{k} {len(v) if isinstance(v, (list, dict)) else repr(v)}" for k, v in data.items()))
    stamp()


if __name__ == "__main__":
    main()

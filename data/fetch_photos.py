"""Finds accurate, openly licensed photos for every ATLAS destination on Wikipedia / Wikimedia Commons.

Stage "candidates": resolve each destination's Wikipedia article, list the JPEG photos used in it
(in article order), keep only CC BY / CC BY-SA / CC0 / public-domain files of at least 1200 px, and
write data/photo_candidates.json with author, licence and source page for every file.
Stage "download": download the chosen files (data/photo_choice.json) as 1600 px and 640 px JPEGs into
client/public/photos and write data/photos.json, which the server seeds from.

Usage:  python -I fetch_photos.py candidates
        python -I fetch_photos.py download
"""
import html
import io
import json
import pathlib
import re
import sys
import time

import requests
from PIL import Image

sys.stdout.reconfigure(encoding="utf-8")

ROOT = pathlib.Path(__file__).resolve().parent
OUT_DIR = ROOT.parent / "client" / "public" / "photos"
API = "https://en.wikipedia.org/w/api.php"
UA = {"User-Agent": "ATLAS-university-project/1.0 (educational; non-commercial)"}
S = requests.Session()
S.headers.update(UA)

TITLES = {
    "Glacier Bay": "Glacier Bay National Park and Preserve",
    "Torres del Paine": "Torres del Paine National Park",
    "Machu Picchu Sanctuary": "Historic Sanctuary of Machu Picchu",
    "Amazon Rainforest": "Amazon rainforest",
    "Galapagos Islands": "Galápagos Islands",
    "Plitvice Lakes": "Plitvice Lakes National Park",
    "Lofoten Islands": "Lofoten",
    "Geiranger Fjord": "Geirangerfjord",
    "Jungfrau-Aletsch": "Swiss Alps Jungfrau-Aletsch",
    "Santorini Caldera": "Santorini caldera",
    "Serengeti": "Serengeti National Park",
    "Ha Long Bay": "Hạ Long Bay",
    "Zhangjiajie": "Zhangjiajie National Forest Park",
    "Guilin Karst": "Li River",
    "Jiuzhaigou Valley": "Jiuzhaigou",
    "Raja Ampat": "Raja Ampat Islands",
    "Puerto Princesa Underground River": "Puerto Princesa Subterranean River National Park",
    "Maldives Atolls": "Atolls of the Maldives",
    "Tongariro Crossing": "Tongariro Alpine Crossing",
    "Doubtful Sound": "Doubtful Sound / Patea",
    "Zion Canyon": "Zion National Park",
    "Yellowstone Grand Prismatic": "Grand Prismatic Spring",
    "Lake Louise": "Lake Louise (Alberta)",
    "Lencois Maranhenses": "Lençóis Maranhenses National Park",
    "Atacama Valley of the Moon": "Valle de la Luna (Chile)",
    "Isle of Skye Fairy Pools": "Fairy Pools",
    "Plateau of Lake Como": "Lake Como",
    "Calanques": "Calanques National Park",
    "Vatnajokull Ice Cave": "Vatnajökull",
    "Bialowieza Forest": "Białowieża Forest",
    "Etosha Pan": "Etosha pan",
    "Bwindi Impenetrable Forest": "Bwindi Impenetrable National Park",
    "Ngorongoro Crater": "Ngorongoro Conservation Area",
    "Drakensberg Amphitheatre": "Amphitheatre (Drakensberg)",
    "Socotra Dragon Blood Trees": "Dracaena cinnabari",
    "Fairy Meadows": "Fairy Meadows National Park",
    "Valley of Flowers": "Valley of Flowers National Park",
    "Bagan Plains": "Bagan",
    "Phong Nha Caves": "Phong Nha-Kẻ Bàng National Park",
    "Hokkaido Shiretoko": "Shiretoko National Park",
    "Seven Lakes of Marguzor": "Haft Kul",
    "Aydarkul Lake": "Aydar Lake",
    "Ustyurt Plateau": "Ustyurt Plateau",
    "Svaneti Towers": "Svaneti",
    "Everest Base Camp": "Everest base camps",
    "Komodo National Park": "Komodo National Park",
    "Mount Bromo": "Mount Bromo",
    "Cocora Valley": "Cocora Valley",
    "Annapurna Sanctuary": "Annapurna Sanctuary",
    "Avenue of the Baobabs": "Avenue of the Baobabs",
    "Fuji Five Lakes": "Fuji Five Lakes",
    "Chimgan Mountains": "Chimgan",
    "Nuratau Mountains": "Nuratau Mountains",
}

BAD = re.compile(r"(map|locator|logo|flag|coat[_ ]of|seal|icon|diagram|chart|location|relief|topograph|satellite|landsat|sentinel|"
                 r"nasa|\biss\b|stamp|banknote|coin|portrait|signature|poster|book|cover|plan[_ .]|sketch|drawing|painting|"
                 r"engraving|lithograph|svg|graph|census|museum|statue|bust|grave|award|ticket|commons-logo|wiki)", re.I)
OK_LICENSE = re.compile(r"^(cc[- ]by(-sa)?( \d\.\d)?|cc0|public domain|pd\b|pd-)", re.I)


def get(params, url=API):
    """GET with Wikimedia etiquette: sequential, honours Retry-After on 429."""
    params = {"format": "json", "formatversion": "2", **params}
    for attempt in range(8):
        r = S.get(url, params=params, timeout=60)
        if r.status_code == 200:
            time.sleep(1.0)
            return r.json()
        wait = int(r.headers.get("retry-after", "30")) + 5
        print(f"  {r.status_code}, waiting {wait}s", flush=True)
        time.sleep(wait)
    r.raise_for_status()


def resolve(name, country):
    title = TITLES.get(name, name)
    d = get({"action": "query", "titles": title, "redirects": 1})
    page = d["query"]["pages"][0]
    if not page.get("missing"):
        return page["title"]
    s = get({"action": "query", "list": "search", "srsearch": f"{name} {country}", "srlimit": 1})
    hits = s["query"]["search"]
    return hits[0]["title"] if hits else None


def article_images(title):
    d = get({"action": "parse", "page": title, "prop": "images", "redirects": 1})
    imgs = d.get("parse", {}).get("images", [])
    pi = get({"action": "query", "titles": title, "redirects": 1, "prop": "pageimages", "piprop": "name"})
    lead = pi["query"]["pages"][0].get("pageimage")
    order = ([lead] if lead else []) + [i for i in imgs if i != lead]
    return [i for i in order if i.lower().endswith((".jpg", ".jpeg")) and not BAD.search(i)]


def clean(s):
    s = re.sub(r"<[^>]+>", "", s or "")
    return html.unescape(s).strip().replace("\n", " ")[:200]


def info(files):
    out = {}
    for k in range(0, len(files), 50):
        chunk = files[k:k + 50]
        d = get({"action": "query", "titles": "|".join("File:" + f for f in chunk), "prop": "imageinfo",
                 "iiprop": "url|size|mime|extmetadata", "iiurlwidth": 1920})
        for p in d["query"]["pages"]:
            ii = (p.get("imageinfo") or [None])[0]
            if not ii:
                continue
            md = ii.get("extmetadata", {})
            lic = clean(md.get("LicenseShortName", {}).get("value", ""))
            out[p["title"][5:]] = {
                "file": p["title"][5:], "w": ii.get("width"), "h": ii.get("height"), "mime": ii.get("mime"),
                "thumb": ii.get("thumburl"), "page": ii.get("descriptionurl"),
                "license": lic, "artist": clean(md.get("Artist", {}).get("value", "")) or "Unknown author",
                "desc": clean(md.get("ImageDescription", {}).get("value", ""))[:160],
            }
    return out


COMMONS = "https://commons.wikimedia.org/w/api.php"


def commons_search(name, country):
    """Fallback: photos on Wikimedia Commons whose title/description match the place name."""
    d = get({"action": "query", "generator": "search", "gsrsearch": f'"{name}" filetype:bitmap', "gsrnamespace": 6,
             "gsrlimit": 15, "prop": "imageinfo", "iiprop": "url|size|mime|extmetadata", "iiurlwidth": 1920}, url=COMMONS)
    out = []
    for p in sorted(d.get("query", {}).get("pages", []), key=lambda x: x.get("index", 99)):
        ii = (p.get("imageinfo") or [None])[0]
        f = p["title"][5:]
        if not ii or BAD.search(f) or ii.get("mime") != "image/jpeg":
            continue
        md = ii.get("extmetadata", {})
        lic = clean(md.get("LicenseShortName", {}).get("value", ""))
        w, h = ii.get("width") or 0, ii.get("height") or 1
        if w < 1200 or not (0.62 <= w / h <= 2.4) or not OK_LICENSE.search(lic):
            continue
        out.append({"file": f, "w": w, "h": h, "mime": ii["mime"], "thumb": ii.get("thumburl"), "page": ii.get("descriptionurl"),
                    "license": lic, "artist": clean(md.get("Artist", {}).get("value", "")) or "Unknown author",
                    "desc": clean(md.get("ImageDescription", {}).get("value", ""))[:160], "via": "commons-search"})
    return out[:6]


def candidates():
    """Batched: titles resolved 50 at a time, lead image + all article images per batch, metadata 50 files at a time."""
    dests = json.loads((ROOT / "destinations.json").read_text(encoding="utf-8"))
    out_path = ROOT / "photo_candidates.json"
    result = json.loads(out_path.read_text(encoding="utf-8")) if out_path.exists() else {}
    todo = [d for d in dests if d["name"] not in result]
    for k in range(0, len(todo), 40):
        batch = todo[k:k + 40]
        want = {d["name"]: TITLES.get(d["name"], d["name"]) for d in batch}
        params = {"action": "query", "titles": "|".join(want.values()), "redirects": 1,
                  "prop": "pageimages|images", "piprop": "name", "imlimit": "max"}
        pages, norm, redir = {}, {}, {}
        cont = {}
        while True:  # follow "continue" so every page gets its full image list
            q = get({**params, **cont})
            norm.update({x["from"]: x["to"] for x in q["query"].get("normalized", [])})
            redir.update({x["from"]: x["to"] for x in q["query"].get("redirects", [])})
            for p in q["query"]["pages"]:
                cur = pages.setdefault(p["title"], {**p, "images": []})
                if p.get("pageimage"): cur["pageimage"] = p["pageimage"]
                cur["images"] = cur.get("images", []) + [i for i in p.get("images", []) if i not in cur.get("images", [])]
            if "continue" not in q:
                break
            cont = q["continue"]
        files_needed = set()
        plan = {}
        for d in batch:
            t = want[d["name"]]
            t = norm.get(t, t); t = redir.get(t, t)
            page = pages.get(t)
            if not page or page.get("missing"):
                plan[d["name"]] = (None, [])
                continue
            lead = page.get("pageimage")
            imgs = [i["title"][5:] for i in page.get("images", [])]
            order = ([lead.replace("_", " ")] if lead else []) + [i for i in imgs if i != (lead or "").replace("_", " ")]
            order = [i for i in order if i.lower().endswith((".jpg", ".jpeg")) and not BAD.search(i)][:24]
            plan[d["name"]] = (t, order)
            files_needed.update(order)
        meta = info(sorted(files_needed)) if files_needed else {}
        for d in batch:
            title, files = plan[d["name"]]
            good = []
            for f in files:
                m = meta.get(f)
                if not m or m["mime"] != "image/jpeg" or not m["thumb"]:
                    continue
                if (m["w"] or 0) < 1200 or not (0.62 <= m["w"] / m["h"] <= 2.4):
                    continue
                if not OK_LICENSE.search(m["license"]):
                    continue
                good.append(m)
            if len(good) < 3:
                good += [m for m in commons_search(d["name"], d["country"]) if m["file"] not in {g["file"] for g in good}]
            result[d["name"]] = {"id": d["id"], "title": title, "photos": good[:10]}
            print(f"{d['id']:4} {d['name'][:32]:32} -> {str(title)[:40]:40} {len(good)}", flush=True)
        out_path.write_text(json.dumps(result, indent=1, ensure_ascii=False), encoding="utf-8")


def download():
    cand = json.loads((ROOT / "photo_candidates.json").read_text(encoding="utf-8"))
    choice = json.loads((ROOT / "photo_choice.json").read_text(encoding="utf-8"))  # name -> [file, ...]
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    final = {}
    for name, files in choice.items():
        by_file = {p["file"]: p for p in cand[name]["photos"]}
        did = cand[name]["id"]
        rows = []
        for k, f in enumerate(files[:5]):
            p = by_file[f]
            target = OUT_DIR / f"{did}-{k}.jpg"
            small = OUT_DIR / f"{did}-{k}-640.jpg"
            if not (target.exists() and small.exists()):
                r = fetch(thumb_url(p["thumb"], 1920 if p["w"] >= 1920 else 1280))
                im = Image.open(io.BytesIO(r.content)).convert("RGB")
                im.thumbnail((1600, 1600))
                im.save(target, "JPEG", quality=82, optimize=True, progressive=True)
                im.thumbnail((640, 640))
                im.save(small, "JPEG", quality=80, optimize=True, progressive=True)
                time.sleep(0.2)
            rows.append({"url": f"/photos/{did}-{k}.jpg", "credit": p["artist"], "license": p["license"], "source": p["page"]})
        final[name] = rows
        print(name, len(rows), flush=True)
    (ROOT / "photos.json").write_text(json.dumps(final, indent=1, ensure_ascii=False), encoding="utf-8")


def fetch(url, tries=8):
    """GET a file from upload.wikimedia.org, waiting as long as Retry-After asks on HTTP 429."""
    for _ in range(tries):
        r = S.get(url, timeout=90)
        if r.status_code == 200:
            return r
        wait = min(int(r.headers.get("retry-after", "30")), 120) + 2
        print(f"  {r.status_code}, waiting {wait}s", flush=True)
        time.sleep(wait)
    r.raise_for_status()


def thumb_url(url, width):
    """A scaled thumbnail URL for any Commons file URL (original or already scaled)."""
    url = url.split("?")[0].replace("://upload.wikimedia.org/", "://thumb.wikimedia.org/")
    if "/thumb/" in url:
        return re.sub(r"/\d+px-", f"/{width}px-", url)
    m = re.match(r"(https://thumb\.wikimedia\.org/wikipedia/commons)/(\w)/(\w\w)/(.+)$", url)
    return f"{m[1]}/thumb/{m[2]}/{m[3]}/{m[4]}/{width}px-{m[4]}" if m else url


def review():
    """Downloads 330 px previews of the first candidates and writes contact sheets (data/review/sheet-N.jpg)."""
    from PIL import ImageDraw
    cand = json.loads((ROOT / "photo_candidates.json").read_text(encoding="utf-8"))
    rdir = ROOT / "review"; rdir.mkdir(exist_ok=True)
    names = sorted(cand, key=lambda n: cand[n]["id"])
    tile, per_row, rows_per_sheet = 200, 7, 10
    for sheet_i in range(0, len(names), rows_per_sheet):
        chunk = names[sheet_i:sheet_i + rows_per_sheet]
        sheet = Image.new("RGB", (220 + tile * per_row, rows_per_sheet * (tile * 2 // 3 + 8)), "black")
        dr = ImageDraw.Draw(sheet)
        for r, name in enumerate(chunk):
            y = r * (tile * 2 // 3 + 8)
            dr.text((6, y + 6), f"{cand[name]['id']} {name[:26]}", fill="white")
            for c, ph in enumerate(cand[name]["photos"][:per_row]):
                small = rdir / f"{cand[name]['id']}-{c}.jpg"
                if not small.exists():
                    url = thumb_url(ph["thumb"], 330)
                    try:
                        small.write_bytes(fetch(url).content)
                    except Exception as e:
                        print("  skip", name, c, e, flush=True)
                    time.sleep(0.5)
                try:
                    im = Image.open(small).convert("RGB")
                    im.thumbnail((tile - 4, tile * 2 // 3 - 4))
                    sheet.paste(im, (220 + c * tile, y + 2))
                    dr.text((222 + c * tile, y + 2), str(c), fill="yellow")
                except Exception:
                    dr.text((222 + c * tile, y + 20), "x", fill="red")
        sheet.save(rdir / f"sheet-{sheet_i // rows_per_sheet + 1}.jpg", quality=85)
        print("sheet", sheet_i // rows_per_sheet + 1, flush=True)


if __name__ == "__main__":
    {"candidates": candidates, "download": download, "review": review}[sys.argv[1]]()

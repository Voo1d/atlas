"""Builds data/geo.json: elevation (Open-Meteo elevation API, a digital elevation model sampled at each
destination's coordinates) and best months to visit (authored from widely published travel guidance;
months are calendar months, so southern-hemisphere summers appear as Dec-Feb).

Usage: python -I build_geo.py
"""
import json
import pathlib

import requests

ROOT = pathlib.Path(__file__).resolve().parent

BEST = {
    "Yosemite Valley": [5, 6, 7, 8, 9], "Grand Canyon": [3, 4, 5, 9, 10, 11], "Banff National Park": [6, 7, 8, 9],
    "Niagara Falls": [6, 7, 8, 9], "Glacier Bay": [5, 6, 7, 8, 9], "Antelope Canyon": [4, 5, 6, 7, 8, 9],
    "Moraine Lake": [6, 7, 8, 9], "Iguazu Falls": [3, 4, 5, 8, 9, 10, 11], "Torres del Paine": [11, 12, 1, 2, 3],
    "Salar de Uyuni": [1, 2, 3, 4], "Machu Picchu Sanctuary": [5, 6, 7, 8, 9], "Amazon Rainforest": [6, 7, 8, 9, 10, 11],
    "Perito Moreno Glacier": [11, 12, 1, 2, 3], "Galapagos Islands": [12, 1, 2, 3, 4, 5],
    "Plitvice Lakes": [4, 5, 6, 9, 10], "Lofoten Islands": [2, 3, 6, 7, 8], "Geiranger Fjord": [5, 6, 7, 8, 9],
    "Cliffs of Moher": [4, 5, 6, 7, 8, 9], "Giant's Causeway": [4, 5, 6, 7, 8, 9], "Dolomites": [6, 7, 8, 9],
    "Matterhorn": [6, 7, 8, 9], "Jungfrau-Aletsch": [6, 7, 8, 9], "Lake Bled": [5, 6, 7, 8, 9],
    "Skaftafell": [6, 7, 8], "Landmannalaugar": [7, 8], "Gullfoss": [6, 7, 8], "Santorini Caldera": [5, 6, 9, 10],
    "Meteora": [4, 5, 6, 9, 10], "Pamukkale": [4, 5, 9, 10], "Cappadocia": [4, 5, 6, 9, 10],
    "Serengeti": [1, 2, 6, 7, 8, 9, 10], "Mount Kilimanjaro": [1, 2, 6, 7, 8, 9], "Victoria Falls": [3, 4, 5, 6, 7],
    "Sossusvlei": [5, 6, 7, 8, 9], "Okavango Delta": [6, 7, 8, 9, 10], "Table Mountain": [11, 12, 1, 2, 3],
    "Avenue of the Baobabs": [5, 6, 7, 8, 9, 10], "Everest Base Camp": [3, 4, 5, 10, 11],
    "Annapurna Sanctuary": [3, 4, 5, 10, 11], "Ha Long Bay": [3, 4, 5, 9, 10, 11], "Zhangjiajie": [4, 5, 9, 10],
    "Guilin Karst": [4, 5, 9, 10], "Jiuzhaigou Valley": [9, 10, 11], "Mount Fuji": [7, 8, 11, 12, 1],
    "Yakushima": [3, 4, 5, 10, 11], "Hallasan": [4, 5, 10, 11], "Komodo National Park": [4, 5, 6, 7, 8, 9],
    "Mount Bromo": [4, 5, 6, 7, 8, 9, 10], "Raja Ampat": [10, 11, 12, 1, 2, 3, 4],
    "Puerto Princesa Underground River": [12, 1, 2, 3, 4, 5], "Maldives Atolls": [12, 1, 2, 3, 4],
    "Great Barrier Reef": [6, 7, 8, 9, 10, 11], "Uluru": [5, 6, 7, 8, 9], "Milford Sound": [11, 12, 1, 2, 3],
    "Tongariro Crossing": [12, 1, 2, 3, 4], "Doubtful Sound": [11, 12, 1, 2, 3], "Zion Canyon": [3, 4, 5, 9, 10, 11],
    "Yellowstone Grand Prismatic": [6, 7, 8, 9], "Denali": [6, 7, 8], "Havasu Falls": [4, 5, 6, 9, 10],
    "Lake Louise": [6, 7, 8, 9], "Cabot Trail": [7, 8, 9, 10], "Pantanal": [6, 7, 8, 9, 10],
    "Lencois Maranhenses": [6, 7, 8, 9], "Atacama Valley of the Moon": [3, 4, 5, 9, 10, 11],
    "Cocora Valley": [12, 1, 2, 6, 7, 8], "Angel Falls": [6, 7, 8, 9, 10, 11], "Tikal": [11, 12, 1, 2, 3, 4],
    "Fingal's Cave": [5, 6, 7, 8, 9], "Isle of Skye Fairy Pools": [5, 6, 7, 8, 9], "Hallstatt": [5, 6, 9, 10, 12],
    "Plateau of Lake Como": [4, 5, 6, 9, 10], "Calanques": [4, 5, 6, 9, 10], "Vatnajokull Ice Cave": [11, 12, 1, 2, 3],
    "Preikestolen": [5, 6, 7, 8, 9], "Triglav National Park": [6, 7, 8, 9], "Bialowieza Forest": [5, 6, 9, 10],
    "Danube Delta": [4, 5, 6, 9, 10], "Etosha Pan": [5, 6, 7, 8, 9, 10], "Bwindi Impenetrable Forest": [6, 7, 8, 12, 1, 2],
    "Ngorongoro Crater": [1, 2, 6, 7, 8, 9, 10], "Drakensberg Amphitheatre": [3, 4, 5, 9, 10, 11],
    "Dead Sea": [3, 4, 5, 10, 11], "Wadi Rum": [3, 4, 5, 9, 10, 11], "Socotra Dragon Blood Trees": [10, 11, 12, 1, 2, 3, 4],
    "Hunza Valley": [4, 5, 9, 10, 11], "Fairy Meadows": [6, 7, 8, 9], "Spiti Valley": [6, 7, 8, 9],
    "Valley of Flowers": [7, 8, 9], "Sundarbans": [11, 12, 1, 2, 3], "Sigiriya": [1, 2, 3, 4, 6, 7, 8, 9],
    "Bagan Plains": [11, 12, 1, 2, 3], "Phong Nha Caves": [3, 4, 5, 6, 7, 8], "Mount Kinabalu": [3, 4, 5, 6, 7, 8, 9],
    "Hokkaido Shiretoko": [2, 7, 8, 9], "Altai Mountains": [6, 7, 8, 9], "Seven Lakes of Marguzor": [5, 6, 7, 8, 9],
    "Charyn Canyon": [4, 5, 6, 9, 10], "Issyk-Kul": [6, 7, 8, 9], "Aydarkul Lake": [4, 5, 9, 10],
    "Chimgan Mountains": [5, 6, 7, 8, 9, 12, 1, 2], "Nuratau Mountains": [4, 5, 6, 9, 10],
    "Fuji Five Lakes": [4, 5, 10, 11], "Ustyurt Plateau": [4, 5, 9, 10], "Svaneti Towers": [6, 7, 8, 9],
}


def main():
    dests = json.loads((ROOT / "destinations.json").read_text(encoding="utf-8"))
    elev = {}
    for k in range(0, len(dests), 90):
        chunk = dests[k:k + 90]
        r = requests.get("https://api.open-meteo.com/v1/elevation", timeout=60, params={
            "latitude": ",".join(str(d["lat"]) for d in chunk),
            "longitude": ",".join(str(d["lon"]) for d in chunk)})
        r.raise_for_status()
        for d, e in zip(chunk, r.json()["elevation"]):
            elev[d["name"]] = round(e)
    out = {d["name"]: {"elevation_m": elev.get(d["name"]), "best_months": BEST.get(d["name"], [])} for d in dests}
    missing = [n for n, v in out.items() if not v["best_months"]]
    (ROOT / "geo.json").write_text(json.dumps(out, indent=1, ensure_ascii=False), encoding="utf-8")
    print("written", len(out), "no best months:", missing)


if __name__ == "__main__":
    main()

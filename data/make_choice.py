"""Turns photo_choice_idx.json (destination id -> candidate positions picked on the contact sheets)
into photo_choice.json (name -> Commons file names) for the download stage."""
import json, pathlib
ROOT = pathlib.Path(__file__).parent
cand = json.loads((ROOT / "photo_candidates.json").read_text(encoding="utf-8"))
idx = json.loads((ROOT / "photo_choice_idx.json").read_text(encoding="utf-8"))
by_id = {str(v["id"]): name for name, v in cand.items()}
choice = {by_id[i]: [cand[by_id[i]]["photos"][k]["file"] for k in ks] for i, ks in idx.items()}
(ROOT / "photo_choice.json").write_text(json.dumps(choice, indent=1, ensure_ascii=False), encoding="utf-8")
print(len(choice), "places,", sum(map(len, choice.values())), "photos")

"""Fills the CAU 'Final Project Presentation Template, Both Modules (Fall 2026)' with ATLAS content.

One talk for Data Structures and Database Systems: 15 minutes + 5 minutes of questions.
Usage: python build_presentation_both.py <template.pptx> <output.pptx>
Solo project (Toxirov Ibroxim, 250108): the team slide is removed and its 1 min goes to the demonstration,
as the template instructs. Text is written in the template's black (1F1F1F), never in the grey examples.
"""
import copy
import sys

from lxml import etree
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_CONNECTOR, MSO_SHAPE
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.oxml.ns import qn
from pptx.util import Inches, Pt

BLACK = "1F1F1F"
NAVY = RGBColor(0x00, 0x14, 0x50)
WHITE = RGBColor(0xFF, 0xFF, 0xFF)

TEMPLATE, OUT = sys.argv[1], sys.argv[2]
prs = Presentation(TEMPLATE)

# ---------------------------------------------------------------- structure
# template slides (1-based): 1 title, 2-3 guidance, 4 motivation, 5 objectives, 6 overview, 7 team,
# 8 data structures, 9 algorithms, 10 comparison, 11 tech, 12 architecture, 13 ERD, 14 tables,
# 15 queries and indexes, 16 transactions/security/data, 17 rate limiting, 18 DS in code, 19 demo,
# 20 testing, 21 conclusion, 22 five skills, 23 Q&A
slides = list(prs.slides)
sld_ids = prs.slides._sldIdLst
for idx in (2, 3, 7):  # guidance slides and the team slide (working alone)
    sld = slides[idx - 1]
    for sid in list(sld_ids):
        if prs.part.related_part(sid.rId) is sld.part:
            prs.part.drop_rel(sid.rId)
            sld_ids.remove(sid)
S = {n: slides[n - 1] for n in range(1, 24) if n not in (2, 3, 7)}


# ---------------------------------------------------------------- helpers
def shape(slide, name=None, sid=None):
    for sh in slide.shapes:
        if (sid is not None and sh.shape_id == sid) or (name is not None and sh.name == name):
            return sh
    raise KeyError(name or sid)


def delete(sh):
    sh._element.getparent().remove(sh._element)


def _color(r, hexcolor):
    rpr = r._r.get_or_add_rPr()
    for old in rpr.findall(qn("a:solidFill")):
        rpr.remove(old)
    fill = etree.SubElement(rpr, qn("a:solidFill"))
    clr = etree.SubElement(fill, qn("a:srgbClr"))
    clr.set("val", hexcolor)
    # solidFill must come before latin/ea/cs fonts in rPr
    for tag in ("a:latin", "a:ea", "a:cs", "a:sym", "a:hlinkClick"):
        for el in rpr.findall(qn(tag)):
            rpr.remove(el)
            rpr.append(el)


def fill_paragraph(p, runs, color=BLACK, size=None):
    """runs: str or list of (text, bold). Keeps the paragraph's first run formatting."""
    if isinstance(runs, str):
        runs = [(runs, None)]
    runs = [(r, None) if isinstance(r, str) else r for r in runs]
    proto = copy.deepcopy(p.runs[0]._r) if p.runs else None
    for r in list(p.runs):
        p._p.remove(r._r)
    for fld in p._p.findall(qn("a:fld")):
        p._p.remove(fld)
    end = p._p.find(qn("a:endParaRPr"))
    for text, bold in runs:
        if proto is not None:
            r_el = copy.deepcopy(proto)
            if end is not None:
                end.addprevious(r_el)
            else:
                p._p.append(r_el)
            run = [r for r in p.runs if r._r is r_el][0]
        else:
            run = p.add_run()
        run.text = text
        if bold is not None:
            run.font.bold = bold
        if size:
            run.font.size = Pt(size)
        if color:
            _color(run, color)


def fill(tf_owner, paras, color=BLACK, size=None):
    """paras: list of runs-lists (see fill_paragraph). Reuses the first paragraph as the model."""
    tf = tf_owner.text_frame
    ps = list(tf.paragraphs)
    model = copy.deepcopy(ps[0]._p)
    for p in ps[1:]:
        tf._txBody.remove(p._p)
    first = tf.paragraphs[0]
    fill_paragraph(first, paras[0], color, size)
    last = first._p
    for runs in paras[1:]:
        new_p = copy.deepcopy(model)
        last.addnext(new_p)
        last = new_p
        from pptx.text.text import _Paragraph
        fill_paragraph(_Paragraph(new_p, tf), runs, color, size)


def timer(slide, duration, ends):
    """The template's time box is only for rehearsal: removed from the final slides.
    The planned duration and end time stay in the calls below as notes for practising."""
    delete(shape(slide, "Time"))


def table_rows(tbl, n_data):
    """Make the table have exactly n_data rows under the header (copies the last row)."""
    trs = tbl._tbl.findall(qn("a:tr"))
    while len(trs) - 1 < n_data:
        new = copy.deepcopy(trs[-1])
        trs[-1].addnext(new)
        trs = tbl._tbl.findall(qn("a:tr"))
    while len(trs) - 1 > n_data:
        tbl._tbl.remove(trs[-1])
        trs = tbl._tbl.findall(qn("a:tr"))


def fill_table(sh, rows, header=None, size=None, row_h=None, col_w=None):
    tbl = sh.table
    if header:
        for c, text in enumerate(header):
            fill(tbl.cell(0, c), [[(text, True)]], color=None)
    table_rows(tbl, len(rows))
    for r, row in enumerate(rows, start=1):
        for c, val in enumerate(row):
            paras = val if isinstance(val, list) else [[(val, None)]]
            fill(tbl.cell(r, c), paras, size=size)
        if row_h:
            tbl.rows[r].height = Inches(row_h)
    if col_w:
        for c, w in enumerate(col_w):
            tbl.columns[c].width = Inches(w)


def renumber():
    for i, sl in enumerate(prs.slides, start=1):
        for sh in sl.shapes:
            if sh.name in ("Slide number",) and sh.has_text_frame:
                fill_paragraph(sh.text_frame.paragraphs[0], str(i), color=None)


def drop_guidance(slide):
    for sh in list(slide.shapes):
        if sh.name == "Guidance":
            delete(sh)


# ---------------------------------------------------------------- 1. title
s = S[1]
delete(shape(s, "TextBox 9"))  # "Where dreams become opportunities" slogan
title = shape(s, "TextBox 5")
fill(title, [[("ATLAS", None)], [("Discover the extraordinary", None)]], color=None)
title.text_frame.paragraphs[1].runs[0].font.size = Pt(24)
fill(shape(s, "TextBox 8"), [[("Toxirov Ibroxim · ID 250108 · CS1-25", None)]], color=None)
fill(shape(s, "TextBox 7"), [[("Data Structures + Database Systems defence, Fall 2026", None)]], color=None)

# ---------------------------------------------------------------- 4. motivation and problem
s = S[4]
drop_guidance(s)
timer(s, "45 s", "1:15")
fill_table(shape(s, "Table 6"), [
    ["Why does it matter?", "I see a nice place on Instagram, but later I cannot find it again. The info is on many different pages, and sometimes the location is wrong."],
    ["Who has the problem?", "People who travel and love nature. Plus one admin who checks new places."],
    ["What is difficult today?", "There is no one good list. And when the list gets big (thousands of places), search and Top 10 can get slow."],
    ["Input and output", "In: what the user types, likes, reviews, new places. Out: search hints, place pages, Top 10, a checked list of places."],
], size=14)

# ---------------------------------------------------------------- 5. objectives
s = S[5]
drop_guidance(s)
timer(s, "30 s", "1:45")
fill(shape(s, "TextBox 7"), [[("Fast search: ", True), ("show hints while the user types, under 1 ms even with 100,000 names (Trie), and open a place by its id in O(1) (hash table).", False)]])
fill(shape(s, "TextBox 9"), [[("Top 10: ", True), ("find the 10 most liked places without sorting all of them (min-heap), and compare my methods with simple ones on big data.", False)]])
fill(shape(s, "TextBox 11"), [[("Good database: ", True), ("12 tables in 3NF, no repeated data, and the database itself does not accept wrong data.", False)]])
fill(shape(s, "TextBox 13"), [[("Safe: ", True), ("user and admin roles, hashed passwords, safe queries, a limit on login tries, transactions and backup.", False)]])

# ---------------------------------------------------------------- 6. system overview
s = S[6]
drop_guidance(s)
timer(s, "30 s", "2:15")
fill(shape(s, "Rectangle 6"), [[("User interface", None)]], color=None)
fill(shape(s, "Rectangle 7"), [["Website (React)"], ["search, map, 3D globe,"], ["place pages, Top 10,"], ["Lab, Admin"]])
fill(shape(s, "Rectangle 9"), [[("Server (Node.js, TypeScript)", None)]], color=None)
fill(shape(s, "Rectangle 10"), [["Express API, login (JWT)"], ["my Trie, hash table,"], ["min-heap in memory"], ["login limit"]])
fill(shape(s, "Rectangle 12"), [[("Database (PostgreSQL)", None)]], color=None)
fill(shape(s, "Rectangle 13"), [["12 tables: users,"], ["places, likes,"], ["reviews, tags …"], ["1 view, 8 indexes"]])
fill(shape(s, "Rectangle 14"), [[("What you can do: ", True), ("search with hints, filters and map, like, save and review places, suggest a new place, admin approves it, Top 10, Lab page with SQL and speed tests.", False)]])

# ---------------------------------------------------------------- 8. data structures: what, where, why
s = S[8]
drop_guidance(s)
timer(s, "1 min 15 s", "3:30")
fill_table(shape(s, "Table 6"), [
    ["Trie (my code)", "Search hints while typing. Filled in atlasIndex.ts rebuild(), used in /api/search/suggest",
     "Goes only by the typed letters, does not check every name: O(p + m)", "Check every name (linear scan): O(n · p) on every key press"],
    ["Hash table (my code, chaining + resize)", "Open a place by id when you click a card or map marker: /api/quick/:id",
     "Finds by id in O(1) on average", "Array: O(n). Tree: O(log n) and more code"],
    ["Min-heap (my code)", "Top 10 most liked places: heapTopK() in MinHeap.ts, used by /api/top and the home page",
     "Keeps only 10 places, not all: O(n log k)", "Sort all places: O(n log n), too much work for 10 results"],
], header=["Data structure", "Where I use it", "Why this one", "Other option, why not"], size=13)

# ---------------------------------------------------------------- 9. algorithms and complexity
s = S[9]
drop_guidance(s)
timer(s, "45 s", "4:15")
fill_table(shape(s, "Table 6"), [
    ["Search hints", "Trie search (DFS)", "O(p + m)", "O(p + m)", "O(m)"],
    ["Simple way", "Check every name", "Θ(n · p)", "Θ(n · p)", "O(z)"],
    ["Place by id", "Hash table with chains", "Θ(1)", "Θ(n)", "Θ(n) for the table"],
    ["Top 10 by likes", "Heap Top-k selection", "O(n log k)", "O(n log k)", "O(k)"],
    ["Simple way", "Sort all, take first 10", "Θ(n log n)", "Θ(n log n)", "Θ(n)"],
], header=["Task", "Algorithm", "Average time", "Worst time", "Extra space"], size=13, row_h=0.55)
note = s.shapes.add_textbox(Inches(0.6), Inches(5.3), Inches(12.15), Inches(0.5))
fill_paragraph(note.text_frame.paragraphs[0], [("n ", True), ("= number of places, ", False), ("p ", True), ("= typed letters, ", False), ("m ", True), ("= Trie nodes under them, ", False), ("z ", True), ("= results, ", False), ("k ", True), ("= 10.", False)], size=13)

# ---------------------------------------------------------------- 10. comparison of two approaches
s = S[10]
drop_guidance(s)
timer(s, "30 s", "4:45")
fill_table(shape(s, "Table 6"), [
    ["1,000", "0.006 → 0.003 ms", "0.25 → 0.12 ms"],
    ["10,000", "0.062 → 0.011 ms", "2.7 → 0.23 ms"],
    ["50,000", "0.31 → 0.11 ms", "14.8 → 0.28 ms"],
    ["100,000", "0.65 → 0.20 ms", "31.5 → 0.54 ms"],
], header=["Places (n)", "Search: simple → Trie", "Top 10: sort → heap"], size=13)
fill(shape(s, "Rectangle 7"), [[("Result: ", True), ("my methods give the same answers as the simple ones, but faster. With more data the heap wins more (58× at 100,000). Trie is 3× faster but needs more memory (94 MB). Hash table: always ≈ 0.0001 ms. Each time is the median of 7 runs.", False)]], size=12)

# ---------------------------------------------------------------- 11. technologies
s = S[11]
drop_guidance(s)
timer(s, "1 min", "5:45")
t = shape(s, "Table 6")
t.height = Inches(5.1)
fill_table(t, [
    ["Front end", "React 19 + TypeScript, Tailwind CSS, Leaflet with OpenStreetMap, a 3D globe (react-globe.gl)",
     "Fast pages, fewer bugs with types, free map", "Plain HTML/JS: hard with many pages. Angular: too heavy"],
    ["Back end", "Node.js 24 + Express 5 in TypeScript",
     "Same language as the website, simple to make an API", "Django or Spring: another language, more setup"],
    ["API", [[("REST + JSON, ", True), ("for example GET /api/destinations, POST /api/destinations/:id/like", False)]],
     "The website sends requests with fetch() and the login token (JWT)", "GraphQL: not needed for my simple pages"],
    ["Database", "PostgreSQL through node-postgres (pg)",
     "My data is connected (users, places, likes), I need FK, CHECK, JOIN, transactions", "MongoDB: no FK and JOIN. SQLite: no real server"],
], header=["Part", "What I used", "Why", "Other options, why not"], size=12)

# ---------------------------------------------------------------- 12. architecture
s = S[12]
drop_guidance(s)
timer(s, "30 s", "6:15")
fill_table(shape(s, "Table 6"), [
    ["How it is delivered", "One server does everything", "Many small servers (login, places, reviews)"],
    ["Data", "One PostgreSQL database", "Each service has its own database"],
    ["Suits", "Small project, one developer, ~100 places", "Big teams and big systems"],
], size=13)
fill(shape(s, "Rectangle 7"), [[("Why monolithic: ", True), ("I work alone and the data is small. Microservices would only add more servers, more network calls and copies of data, with no benefit for me.", False)]])

# ---------------------------------------------------------------- 13. ERD (drawn natively)
s = S[13]
drop_guidance(s)
timer(s, "30 s", "6:45")
for sh in list(s.shapes):
    if sh.name not in ("Title 1", "Slide number", "CAU logo", "Time"):
        delete(sh)

HEAD_H, LINE_H, W = 0.28, 0.17, 2.1


def entity(name, attrs, x, y):
    hdr = s.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(x), Inches(y), Inches(W), Inches(HEAD_H))
    hdr.fill.solid(); hdr.fill.fore_color.rgb = NAVY; hdr.line.color.rgb = NAVY
    tf = hdr.text_frame; tf.margin_top = tf.margin_bottom = 0; tf.margin_left = tf.margin_right = Inches(0.03)
    tf.vertical_anchor = MSO_ANCHOR.MIDDLE
    r = tf.paragraphs[0].add_run(); r.text = name; r.font.size = Pt(10 if len(name) <= 18 else 8.5); r.font.bold = True; r.font.color.rgb = WHITE
    tf.paragraphs[0].alignment = PP_ALIGN.CENTER
    body_h = LINE_H * len(attrs) + 0.08
    body = s.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(x), Inches(y + HEAD_H), Inches(W), Inches(body_h))
    body.fill.solid(); body.fill.fore_color.rgb = WHITE; body.line.color.rgb = NAVY; body.line.width = Pt(1)
    tf = body.text_frame
    tf.margin_left = Inches(0.08); tf.margin_top = Inches(0.03); tf.margin_bottom = 0; tf.vertical_anchor = MSO_ANCHOR.TOP
    for i, (key, col) in enumerate(attrs):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.space_after = Pt(0); p.space_before = Pt(0); p.line_spacing = 1.0; p.alignment = PP_ALIGN.LEFT
        if key:
            k = p.add_run(); k.text = key + "  "; k.font.size = Pt(9.5); k.font.bold = True; k.font.color.rgb = NAVY
        c = p.add_run(); c.text = col; c.font.size = Pt(9.5); c.font.color.rgb = RGBColor(0x1F, 0x1F, 0x1F)
    for sh in (hdr, body):
        sh.shadow.inherit = False
    return (x, y, W, HEAD_H + body_h)


def line(x1, y1, x2, y2):
    c = s.shapes.add_connector(MSO_CONNECTOR.STRAIGHT, Inches(x1), Inches(y1), Inches(x2), Inches(y2))
    c.line.color.rgb = NAVY; c.line.width = Pt(1.25)


def label(text, x, y, w=0.3, size=10, bold=True, color=NAVY, align=PP_ALIGN.CENTER):
    tb = s.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(0.25))
    tf = tb.text_frame; tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0
    tf.word_wrap = True
    p = tf.paragraphs[0]; p.alignment = align
    r = p.add_run(); r.text = text; r.font.size = Pt(size); r.font.bold = bold; r.font.color.rgb = color
    return tb


def mid(e):
    return e[1] + e[3] / 2


def bottom(e):
    return e[1] + e[3]


# five columns: users side | user-place junctions | destinations | place details | tags
XA, XB, XC, XD, XE = 0.55, 3.05, 5.55, 8.05, 10.55
Y0 = 1.6
J = [("PK,FK", "user_id"), ("PK,FK", "destination_id")]
users = entity("USERS", [("PK", "user_id"), ("", "full_name"), ("UQ", "email"), ("", "password_hash"), ("", "role"), ("", "created_at")], XA, Y0)
dest = entity("DESTINATIONS", [("PK", "destination_id"), ("FK", "created_by"), ("", "name"), ("", "country"), ("", "region"), ("", "description"), ("", "latitude"), ("", "longitude"), ("", "status"), ("", "elevation_m"), ("", "created_at")], XC, Y0)
likes = entity("LIKES", J + [("", "created_at")], XB, Y0)
favs = entity("FAVORITES", J + [("", "created_at")], XB, bottom(likes) + 0.1)
visits = entity("VISITS", J + [("", "visited_at")], XB, bottom(favs) + 0.1)
revs = entity("REVIEWS", [("PK", "review_id"), ("FK", "user_id"), ("FK", "destination_id"), ("", "rating"), ("", "comment"), ("", "created_at")], XB, bottom(visits) + 0.1)
imgs = entity("DESTINATION_IMAGES", [("PK", "image_id"), ("FK", "destination_id"), ("", "image_url"), ("", "display_order"), ("", "credit"), ("", "license"), ("", "source_url")], XD, Y0)
dtags = entity("DESTINATION_TAGS", [("PK,FK", "destination_id"), ("PK,FK", "tag_id"), ("", "is_primary")], XD, bottom(imgs) + 0.2)
months = entity("DESTINATION_BEST_MONTHS", [("PK,FK", "destination_id"), ("PK", "month")], XD, bottom(dtags) + 0.2)
tags = entity("TAGS", [("PK", "tag_id"), ("UQ", "name")], XE, dtags[1])
# the collections pair runs along the bottom, under the junction column
items = entity("COLLECTION_ITEMS", [("PK,FK", "collection_id"), ("PK,FK", "destination_id"), ("", "added_at")], XC, bottom(revs) - 0.25)
yi = mid(items)
colls = entity("COLLECTIONS", [("PK", "collection_id"), ("FK", "user_id"), ("", "name"), ("", "created_at")], XA, yi - (HEAD_H + LINE_H * 4 + 0.08) / 2)

# created_by: USERS 1 — N DESTINATIONS, above the junction column
ycb = 1.42
line(XA + W - 0.5, users[1], XA + W - 0.5, ycb)
line(XA + W - 0.5, ycb, XC + 0.5, ycb)
line(XC + 0.5, ycb, XC + 0.5, dest[1])
label("1", XA + W - 0.45, ycb + 0.01, 0.2)
label("N", XC + 0.27, ycb + 0.01, 0.2)
label("created_by", 3.55, ycb - 0.22, 1.1, size=9, bold=False)

# USERS 1 — N likes / favorites / visits / reviews (trunk between the first two columns)
xt = XA + W + 0.2
y_from = users[1] + 0.9
line(XA + W, y_from, xt, y_from)
line(xt, mid(likes), xt, mid(revs))
for e in (likes, favs, visits, revs):
    line(xt, mid(e), XB, mid(e))
    label("N", XB - 0.2, mid(e) - 0.24, 0.2)
label("1", XA + W + 0.01, y_from - 0.24, 0.2)

# USERS 1 — N COLLECTIONS (down the first column)
xu = XA + 0.45
line(xu, bottom(users), xu, colls[1])
label("1", xu + 0.04, bottom(users) + 0.02, 0.2)
label("N", xu + 0.04, colls[1] - 0.24, 0.2)

# COLLECTIONS 1 — N COLLECTION_ITEMS (passes under the junction column)
line(XA + W, yi, XC, yi)
label("1", XA + W + 0.01, yi - 0.24, 0.2)
label("N", XC - 0.2, yi - 0.24, 0.2)

# DESTINATIONS 1 — N likes / favorites / visits / reviews (trunk between the second and third columns)
xt2 = XC - 0.2
y_to = dest[1] + 1.1
line(xt2, y_to, XC, y_to)
line(xt2, mid(likes), xt2, mid(revs))
for e in (likes, favs, visits, revs):
    line(XB + W, mid(e), xt2, mid(e))
    label("N", XB + W + 0.01, mid(e) - 0.24, 0.2)
label("1", XC - 0.2, y_to - 0.24, 0.2)

# DESTINATIONS 1 — N COLLECTION_ITEMS (straight down the third column)
xd = XC + W / 2
line(xd, bottom(dest), xd, items[1])
label("1", xd + 0.04, bottom(dest) + 0.02, 0.2)
label("N", xd + 0.04, items[1] - 0.24, 0.2)

# DESTINATIONS 1 — N images / destination_tags / best months (trunk between the third and fourth columns)
xt3 = XD - 0.2
y_d = dest[1] + 1.1
line(XC + W, y_d, xt3, y_d)
line(xt3, mid(imgs), xt3, mid(months))
for e in (imgs, dtags, months):
    line(xt3, mid(e), XD, mid(e))
    label("N", XD - 0.2, mid(e) - 0.24, 0.2)
label("1", XC + W + 0.01, y_d - 0.24, 0.2)

# TAGS 1 — N DESTINATION_TAGS
line(XD + W, mid(dtags), XE, mid(dtags))
label("N", XD + W + 0.01, mid(dtags) - 0.24, 0.2)
label("1", XE - 0.2, mid(dtags) - 0.24, 0.2)

legend = label("PK primary key · FK foreign key · UQ unique · 1 — N one-to-many. LIKES, FAVORITES, VISITS, REVIEWS, DESTINATION_TAGS and COLLECTION_ITEMS resolve many-to-many relationships.",
               XD, bottom(months) + 0.35, 12.8 - XD, size=11, bold=False, color=RGBColor(0x1F, 0x1F, 0x1F), align=PP_ALIGN.LEFT)
legend.height = Inches(1.0)

# ---------------------------------------------------------------- 14. tables and normalisation
s = S[14]
drop_guidance(s)
timer(s, "30 s", "7:15")
t = shape(s, "Table 6")
t.top = Inches(1.4)
fill_table(t, [
    ["users", "user_id, full_name, email, password_hash, role, created_at", "PK user_id; email UNIQUE NOT NULL; role CHECK (user, admin)"],
    ["destinations", "destination_id, created_by, name, country, region, description, latitude, longitude, status, elevation_m", "PK; FK created_by → users; CHECK latitude, longitude, elevation ranges; status CHECK (pending, approved, rejected)"],
    ["destination_images", "image_id, destination_id, image_url, display_order, credit, license, source_url", "PK; FK → destinations ON DELETE CASCADE; CHECK display_order ≥ 0"],
    ["tags", "tag_id, name", "PK tag_id; name UNIQUE NOT NULL"],
    ["destination_tags", "destination_id, tag_id, is_primary", "PK (destination_id, tag_id); two FKs; partial UNIQUE: one primary tag per place"],
    ["destination_best_months", "destination_id, month", "PK (destination_id, month); CHECK month 1–12"],
    ["likes / favorites / visits", "user_id, destination_id, created_at (visits: visited_at)", "PK (user_id, destination_id); two FKs"],
    ["reviews", "review_id, user_id, destination_id, rating, comment", "PK; UNIQUE (user_id, destination_id); CHECK rating 1–5"],
    ["collections", "collection_id, user_id, name, created_at", "PK; FK → users; UNIQUE (user_id, name); CHECK name not blank"],
    ["collection_items", "collection_id, destination_id, added_at", "PK (collection_id, destination_id); two FKs"],
], size=10, row_h=0.36, col_w=[2.55, 4.9, 4.7])
nf = shape(s, "Rectangle 7")
nf.top = Inches(5.55); nf.height = Inches(1.05)
fill(nf, [[("3NF. ", True), ("1NF: one value per cell, photos and tags are separate rows, not a list. 2NF: in tables with two-column keys every column depends on both. 3NF: each fact is saved only once (user name only in users); continent and like counts are calculated, not saved.", False)]], size=12)

# ---------------------------------------------------------------- 15. queries and indexes
s = S[15]
drop_guidance(s)
timer(s, "30 s", "7:45")
codes = [sh for sh in s.shapes if sh.name == "Code"]
fill(shape(s, "TextBox 6"), [[("Best rated places (JOIN, GROUP BY, HAVING)", True)]])
fill(codes[0], [[l] for l in [
    "SELECT d.name, ROUND(AVG(r.rating),2) AS avg_rating",
    "FROM destinations d",
    "JOIN reviews r ON r.destination_id = d.destination_id",
    "WHERE d.status = 'approved'",
    "GROUP BY d.destination_id, d.name",
    "HAVING COUNT(*) >= 3",
    "ORDER BY avg_rating DESC LIMIT 10;"]])
fill(shape(s, "TextBox 8"), [[("Like and approve (DELETE, INSERT, UPDATE)", True)]])
fill(codes[1], [[l] for l in [
    "DELETE FROM likes",
    "WHERE user_id = $1 AND destination_id = $2;",
    "-- if nothing deleted: INSERT INTO likes",
    "--   (user_id, destination_id) VALUES ($1, $2);",
    "UPDATE destinations SET status = 'approved'",
    "WHERE destination_id = $1;"]])
for c in codes[:2]:
    c.height = Inches(2.05)
    for para in c.text_frame.paragraphs:
        for r in para.runs:
            r.font.size = Pt(12)
for para in codes[2].text_frame.paragraphs:
    for r in para.runs:
        r.font.size = Pt(12)
fill(shape(s, "TextBox 10"), [[("Indexes (8 in schema.sql), for example:", True)]])
shape(s, "TextBox 10").top = Inches(4.15)
codes[2].top = Inches(4.6); codes[2].height = Inches(0.8)
fill(codes[2], [["CREATE INDEX idx_likes_dest ON likes(destination_id);"],
                ["CREATE INDEX idx_dest_status_country ON destinations(status, country);"]])
note = shape(s, "TextBox 12")
note.top = Inches(5.5); note.height = Inches(1.0)
fill(note, [[("Does it help? ", True), ("I tested on 200,000 rows (npm run bench:index): without the index 13.9 ms (reads all rows), with the index 0.18 ms. About 78× faster. I put indexes on FK columns because JOINs and counts use them.", False)]])

# ---------------------------------------------------------------- 16. transactions, security and data
s = S[16]
drop_guidance(s)
timer(s, "30 s", "8:15")
t = shape(s, "Table 6")
t.height = Inches(5.0)
fill_table(t, [
    ["Transactions", "New place + its photos + tags are saved in one transaction (BEGIN … COMMIT). If something fails: ROLLBACK, nothing is saved. Two same likes at the same time: the PRIMARY KEY stops the second one."],
    ["Users and security", "Two roles: user and admin. Only admin can approve places (others get 403). Passwords are saved as bcrypt hash, never as text. After login the user gets a JWT token."],
    ["SQL injection", "User input never goes into SQL text: I use parameters $1, $2. So SQL injection does not work."],
    ["Connection and data", "The server connects with node-postgres (pg). Sample data: 105 places, 438 photos, 22 tags, 12 users, 522 likes, 335 reviews."],
    ["Backup and errors", "npm run backup saves all tables to a file, npm run restore loads them back (in one transaction). Wrong input gets a clear error message, not a crash."],
], header=["Topic", "In this project"], size=12)

# ---------------------------------------------------------------- 17. rate limiting
s = S[17]
drop_guidance(s)
timer(s, "30 s", "8:45")
t = shape(s, "Table 6")
fill_table(t, [
    ["What is limited", "Login: 5 tries per minute. Register: 3 per minute. Suggest a place: 5 per minute. Counted for each IP address."],
    ["Method", "Token bucket: every IP has 5 tokens. Each try uses 1 token, and 1 token comes back every 12 s. Buckets are kept in my own hash table."],
    ["Where in the code", "server/src/rateLimit.ts. It runs before the login code in index.ts. Tests in tests/rateLimit.test.ts."],
    ["Over the limit", "Error 429 and the message \"Too many attempts. Please wait 12 s and try again.\" The password is not even checked."],
    ["Other option", "Fixed window (5 per clock minute) is simpler, but you can do 10 tries at the end of one minute and start of the next."],
], header=["Question", "In this project"], size=12)

# ---------------------------------------------------------------- 18. data structures in the source code
s = S[18]
drop_guidance(s)
timer(s, "45 s", "9:30")
code = shape(s, "Code")
fill(code, [[l] for l in [
    "// atlasIndex.ts, rebuild(): create and fill (lines 43-49)",
    "const byId = new HashTable<number, Dest>();",
    "const trie = new Trie();",
    "for (const d of rows) {",
    "  byId.set(d.id, d);",
    "  trie.insert(d.name, d.id);",
    "}",
    "// index.ts: read (lines 576, 586, 597)",
    "const ids = index.trie.startsWith(q, 8);",
    "const d = index.byId.get(Number(req.params.id));",
    "heapTopK(index.list, k, byLikes);",
    "// MinHeap.ts, heapTopK(): keep the k best (lines 52-55)",
    "for (const it of items) {",
    "  if (heap.size < k) heap.push(it);",
    "  else if (rank(it, heap.peek()!) < 0) { heap.pop(); heap.push(it); }",
    "}"]])
for para in code.text_frame.paragraphs:
    for r in para.runs:
        r.font.size = Pt(13)
fill(shape(s, "Rectangle 7"), [[("Where", True)], [("Filled in atlasIndex.ts rebuild(). Used in index.ts (search, open place, Top 10).", False)]], size=12)
fill(shape(s, "Rectangle 8"), [[("How", True)], [("Made from the database at start and after every change. The heap root is the worst of the 10 kept.", False)]], size=12)
fill(shape(s, "Rectangle 9"), [[("Why", True)], [("Very fast answers without asking the database. The database still keeps the real data.", False)]], size=12)

# ---------------------------------------------------------------- 19. live demonstration (gets the team slide's 1 min)
s = S[19]
drop_guidance(s)
timer(s, "4 min", "13:30")
fill_table(shape(s, "Table 6"), [
    ["1", "Open the site, type \"fu\" in search (Trie hints and time), open a place (hash table)", "50 s", "10:20"],
    ["2", "Rankings: Top 10 with heap vs sort. Lab: speed tests on big data", "1 min", "11:20"],
    ["3", "Log in as a member: like, save and write a review (INSERT)", "50 s", "12:10"],
    ["4", "Suggest a new place (transaction), log in as admin, approve it (UPDATE)", "1 min 20 s", "13:30"],
], header=["Step", "What I show", "Time", "Ends at"], size=14, row_h=0.72)
bk = shape(s, "Backup")
bk.top = Inches(5.1); bk.height = Inches(0.8)
fill(bk, [[("If the demo breaks: ", True), ("I try for 20 seconds max, then play my screen recording of the same steps and explain it.", False)]], size=13)

# ---------------------------------------------------------------- 20. testing and limitations
s = S[20]
drop_guidance(s)
timer(s, "30 s", "14:00")
fill_table(shape(s, "Table 6"), [
    ["Normal", "Prefix \"mou\"; Top 10 of random likes", "Same answer as the simple method", "Pass"],
    ["Empty and unknown", "Empty prefix, \"zzz\", id 99999", "Empty list; error 404, no crash", "Pass"],
    ["Extreme", "Equal likes, fewer than 10 places, 100,000 names", "Same likes → smaller id first; all places; under 1 ms", "Pass"],
    ["Wrong data", "Rating 7, second like, 6 wrong logins", "Rejected by CHECK / PK; 429", "Pass"],
], header=["Test", "Input", "Expected", "Result"], size=12, row_h=0.55)
lim = shape(s, "Rectangle 7")
lim.top = Inches(4.95); lim.height = Inches(1.0)
fill(lim, [[("All 18 tests pass (npm test). What is not done yet: ", True), ("the site runs only on my laptop, not online. After every like the whole index is rebuilt (OK for 100 places, for 100,000 I would update only one place). Next: put it online with HTTPS.", False)]], size=12)

# ---------------------------------------------------------------- 21. conclusion
s = S[21]
drop_guidance(s)
timer(s, "30 s", "14:30")
fill_table(shape(s, "Table 6"), [
    ["1. Fast search and open by id", "Yes", "Trie: 0.20 ms with 100,000 names. Hash: ≈ 0.0001 ms"],
    ["2. Top 10 without sorting everything", "Yes", "Heap 0.54 ms, sort 31.5 ms (100,000 places)"],
    ["3. Good database (3NF), bad data rejected", "Yes", "ERD, schema.sql, constraint tests in Lab"],
    ["4. Safe accounts and data", "Yes", "bcrypt, JWT, admin only 403, login limit 429, backup"],
], header=["Objective", "Met?", "Evidence"], size=13)

# ---------------------------------------------------------------- 22. five skills
s = S[22]
drop_guidance(s)
timer(s, "30 s", "15:00")
fill(shape(s, "Title 1"), [[("Five skills I learned", None)]], color=None)
fill_table(shape(s, "Table 6"), [
    ["1", "Pick the right data structure for the job", "Trie for prefixes, hash table for ids, heap for Top 10"],
    ["2", "Find Big-O and check it with real tests", "Benchmarks on 1,000 to 100,000 places (npm run bench)"],
    ["3", "Make an ERD and tables in 3NF", "12 tables in server/db/schema.sql"],
    ["4", "Safe SQL, transactions and indexes", "$1 parameters, new place save, index 78× faster"],
    ["5", "Protect a website", "Roles, bcrypt, JWT, login limit (token bucket)"],
], header=["No.", "Skill I learned", "Where I used it"], size=13)

# ---------------------------------------------------------------- 23. questions
s = S[23]
fill(shape(s, "TextBox 4"), [[("I can show: the site, the code, the database with data and the ERD.", None)]], color=None)

renumber()
prs.save(OUT)
print("saved", OUT, "slides:", len(prs.slides))

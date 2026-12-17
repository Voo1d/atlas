"""Fills the CAU 'Final Project Presentation Template, Databases (Fall 2026)' with ATLAS content.

Usage: python build_presentation.py <template.pptx> <output.pptx>
Solo project (Toxirov Ibroxim, 250108): the team slide is removed and its 45 s go to the demonstration,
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
# template slides (1-based, December 2026 version): 1 title, 2-3 guidance, 4 problem and objectives,
# 5 team, 6 tech, 7 arch, 8 ERD, 9 tables, 10 queries and indexes, 11 transactions/security/data,
# 12 rate limiting, 13 demo, 14 skills, 15 Q&A
slides = list(prs.slides)
sld_ids = prs.slides._sldIdLst
for idx in (2, 3, 5):  # guidance slides and the team slide (working alone)
    sld = slides[idx - 1]
    for sid in list(sld_ids):
        if prs.part.related_part(sid.rId) is sld.part:
            prs.part.drop_rel(sid.rId)
            sld_ids.remove(sid)
S = {n: slides[n - 1] for n in (1, 4, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15)}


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

# ---------------------------------------------------------------- 4. problem and objectives
s = S[4]
drop_guidance(s)
timer(s, "30 s", "0:45")
fill(shape(s, "Rectangle 6"), [[("Problem: ", True), ("beautiful natural places seen in posts are scattered and hard to find again, compare or trust. ", False), ("ATLAS: ", True), ("one web catalogue on one PostgreSQL database. Visitors browse, filter and map places; members like, save, review and suggest them; an administrator approves every new place.", False)]])
fill(shape(s, "TextBox 8"), [[("Store ", True), ("users, places, photos, tags, likes, saves, visits, reviews and collections in 12 tables without repeated data (3NF).", False)]])
fill(shape(s, "TextBox 10"), [[("Reject ", True), ("wrong data in the database itself (a second like, rating 7, latitude 123) and answer the main queries in milliseconds with indexes.", False)]])
fill(shape(s, "TextBox 12"), [[("Protect ", True), ("accounts and data: two roles, bcrypt password hashes, parameterised queries, rate limiting, backup and restore.", False)]])

# ---------------------------------------------------------------- 6. technologies
s = S[6]
drop_guidance(s)
timer(s, "1 min", "1:45")
t = shape(s, "Table 6")
t.height = Inches(5.1)
fill_table(t, [
    ["Front end", "React 19 + TypeScript, Tailwind CSS, Leaflet with OpenStreetMap, a 3D globe (react-globe.gl)",
     "Interactive pages, type checking, a free map", "Plain HTML and JS: hard to keep 8 pages in sync; Angular: heavier"],
    ["Back end", "Node.js 24 + Express 5 in TypeScript",
     "Same language as the front end, small and quick for a REST API", "Django or Spring Boot: a second language and more setup"],
    ["API", [[("REST + JSON: ", True), ("GET /api/destinations, POST /api/destinations/:id/like, POST /api/destinations, POST /api/admin/destinations/:id/approve", False)]],
     "The React app calls it with fetch() and a JWT in the Authorization header (client/src/api.ts)", "GraphQL: an extra layer the fixed screens do not need"],
    ["Database", "PostgreSQL through node-postgres (pg)",
     "Relational data with CHECK, FOREIGN KEY, views and transactions", "MongoDB: no joins or foreign keys for likes and reviews; SQLite: single-file, no server"],
], header=["Part", "Chosen", "Selection criteria", "Other options, why not"], size=12)

# ---------------------------------------------------------------- 7. architecture
s = S[7]
drop_guidance(s)
timer(s, "30 s", "2:15")
fill_table(shape(s, "Table 6"), [
    ["How it is delivered", "One Express server for the whole REST API, plus the React app", "Separate services (auth, places, reviews), each deployed on its own"],
    ["Data", "One PostgreSQL database; one in-memory index rebuilt from it", "Each service owns its own database"],
    ["Suits", "One developer, one demo, about 100 places", "Large teams and parts that must scale separately"],
], size=13)
fill(shape(s, "Rectangle 7"), [[("Why monolithic: ", True), ("one developer and a small data set. Microservices would add network calls, more deployments and copies of the same data, with no benefit at this size.", False)]])

# ---------------------------------------------------------------- 8. ERD (drawn natively)
s = S[8]
drop_guidance(s)
timer(s, "45 s", "3:00")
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

# ---------------------------------------------------------------- 9. tables and normalisation
s = S[9]
drop_guidance(s)
timer(s, "45 s", "3:45")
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
fill(nf, [[("Normal form: 3NF. ", True), ("1NF: photos, tags and best months are separate rows, never lists in one column. 2NF: in every junction table each column depends on the whole composite key. 3NF: a user's name is stored once, in users; continent is derived from country, not stored, so there are no transitive dependencies.", False)]], size=12)

# ---------------------------------------------------------------- 10. queries and indexes
s = S[10]
drop_guidance(s)
timer(s, "45 s", "4:30")
codes = [sh for sh in s.shapes if sh.name == "Code"]
fill(shape(s, "TextBox 6"), [[("Highest average rating (join, grouping, HAVING)", True)]])
fill(codes[0], [[l] for l in [
    "SELECT d.name, ROUND(AVG(r.rating),2) AS avg_rating",
    "FROM destinations d",
    "JOIN reviews r ON r.destination_id = d.destination_id",
    "WHERE d.status = 'approved'",
    "GROUP BY d.destination_id, d.name",
    "HAVING COUNT(*) >= 3",
    "ORDER BY avg_rating DESC LIMIT 10;"]])
fill(shape(s, "TextBox 8"), [[("Like toggle and approval (delete, insert, update)", True)]])
fill(codes[1], [[l] for l in [
    "DELETE FROM likes",
    "WHERE user_id = $1 AND destination_id = $2;",
    "-- nothing deleted: INSERT INTO likes",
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
fill(shape(s, "TextBox 10"), [[("Indexes (8 in schema.sql), for example", True)]])
shape(s, "TextBox 10").top = Inches(4.15)
codes[2].top = Inches(4.6); codes[2].height = Inches(0.8)
fill(codes[2], [["CREATE INDEX idx_likes_dest ON likes(destination_id);"],
                ["CREATE INDEX idx_dest_status_country ON destinations(status, country);"]])
note = shape(s, "TextBox 12")
note.top = Inches(5.5); note.height = Inches(1.0)
fill(note, [[("Effect (npm run bench:index): ", True), ("likes of one place on 200,000 test rows, median of 15 runs: 13.9 ms with a Seq Scan without the index, 0.18 ms with an Index Only Scan with it, about 78× faster. The FK columns are indexed because joins and per-place counts filter on them.", False)]])

# ---------------------------------------------------------------- 11. transactions, security and data
s = S[11]
drop_guidance(s)
timer(s, "45 s", "5:15")
t = shape(s, "Table 6")
t.height = Inches(5.0)
fill_table(t, [
    ["Transactions", "Suggesting a place writes the place, its photos and tags in one transaction: BEGIN … COMMIT, or ROLLBACK on any error. Concurrency: two identical likes at once cannot both be stored, the composite PRIMARY KEY rejects the second; PostgreSQL (MVCC, READ COMMITTED) lets reads and writes run without blocking."],
    ["Users and security", "Roles user and admin (CHECK). Only an admin may approve or reject (requireAdmin → 403). Passwords are bcrypt hashes; login returns a JWT."],
    ["SQL injection", "Every query with user input is parameterised ($1, $2) through node-postgres; the Lab page runs only predefined queries."],
    ["Connection and data", "node-postgres Pool with DATABASE_URL. The seed script loads 105 places, 438 photos, 22 tags, 12 users, 522 likes and over 330 reviews."],
    ["Backup and errors", "npm run backup writes all 12 tables to a JSON file; npm run restore puts them back in one transaction (a broken file → ROLLBACK, nothing changes). Wrong input: 400 from the server, then the constraints; duplicate → 409."],
], header=["Topic", "In this project"], size=12)

# ---------------------------------------------------------------- 12. rate limiting
s = S[12]
drop_guidance(s)
timer(s, "30 s", "5:45")
t = shape(s, "Table 6")
fill_table(t, [
    ["What is limited", "Login attempts (5 per minute), new accounts (3 per minute) and suggesting a place (5 per minute), for each IP address."],
    ["Method", "Token bucket: a full bucket of 5 tokens, one taken per request, refilled at 1 token every 12 s. Buckets are kept in our own hash table, key \"login:IP\"."],
    ["Where in the code", "server/src/rateLimit.ts, rateLimit(); used as middleware before the handlers in server/src/index.ts (loginLimit, registerLimit, submitLimit). Tested in tests/rateLimit.test.ts."],
    ["Over the limit", "HTTP 429 with a Retry-After header; the page shows \"Too many attempts. Please wait 12 s and try again.\" The password is not even checked."],
    ["Other option", "A fixed window counter is simpler but allows a double burst at the edge of two windows; the token bucket spreads requests evenly."],
], header=["Question", "In this project"], size=12)

# ---------------------------------------------------------------- 13. live demonstration (gets the team slide's 45 s)
s = S[13]
drop_guidance(s)
timer(s, "3 min 30 s", "9:15")
t = shape(s, "Table 6")
fill_table(t, [
    ["1", "Open the site with sample data; filter by tag, open the 3D globe", "25 s", "6:10"],
    ["2", "Log in as a member: like, save and write a review (INSERT)", "35 s", "6:45"],
    ["3", "Suggest a place on the map: saved as pending, hidden from search (transaction)", "30 s", "7:15"],
    ["4", "Log in as admin and approve it (UPDATE): the place appears", "30 s", "7:45"],
    ["5", "Lab: the HAVING query and the view; npm run bench:index", "35 s", "8:20"],
    ["6", "Wrong input: rating 7, a second like, latitude 123; 6 wrong logins → 429", "55 s", "9:15"],
], header=["Step", "What I show", "Time", "Ends at"], size=13)
bk = shape(s, "Backup")
bk.top = Inches(5.3); bk.height = Inches(1.0)
fill(bk, [[("Backup if the demonstration fails: ", True), ("try for no more than 20 seconds, then play the screen recording of the same steps (laptop and USB stick) and explain it while it runs.", False)]])

# ---------------------------------------------------------------- 14. skills and conclusion
s = S[14]
drop_guidance(s)
timer(s, "45 s", "10:00")
fill(shape(s, "Title 1"), [[("Five skills I learned, and conclusion", None)]], color=None)
fill_table(shape(s, "Table 6"), [
    ["1", "Designing an ERD and normalising tables to 3NF", "12 tables in server/db/schema.sql"],
    ["2", "Writing constraints that reject bad data", "CHECK, UNIQUE, composite keys; Lab constraint tests"],
    ["3", "Joins, grouping, views and indexes", "Lab page; npm run bench:index (about 78× faster)"],
    ["4", "Transactions and parameterised queries", "Suggesting a place; every endpoint in server/src/index.ts"],
    ["5", "Securing a web app: roles, bcrypt, JWT, rate limiting", "Login (429 after 5 tries), requireAdmin, the Admin page"],
], header=["No.", "Skill I learned", "Where I used it"], size=13)
shape(s, "Rectangle 7").top = Inches(5.3)
fill(shape(s, "Rectangle 7"), [[("Conclusion: ", True), ("all three objectives met — 12 tables in 3NF, wrong data rejected by PostgreSQL, roles and hashed passwords shown in the demo. Next: deploy to the cloud with HTTPS and daily backups.", False)]])

# ---------------------------------------------------------------- 15. questions
s = S[15]
fill(shape(s, "TextBox 4"), [[("Ready to show: the running site, the source code, the database with sample data and the ERD.", None)]], color=None)

renumber()
prs.save(OUT)
print("saved", OUT, "slides:", len(prs.slides))

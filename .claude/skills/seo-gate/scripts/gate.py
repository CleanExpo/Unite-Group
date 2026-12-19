#!/usr/bin/env python3
"""seo-gate: six deterministic checks on one page. Python 3 standard library only.

    gate.py --page FILE --site DIR --client DIR [--json OUT] [--strip OUTFILE]

Exit 0 = every check passed, 1 = at least one check failed, 2 = usage error.
A missing or unreadable input, or a check that examined nothing, is a FAIL with
the reason. It is never a pass.

Source tags are authoring marks kept in the draft:
    [exp:<job-id>]   resolves to a `status: verified` record in client/experience.md
    [site:<key>]     resolves to a sourced, dated row in client/site.md
    [web:<url> verified DD/MM/YYYY]   a dated web source
--strip OUTFILE writes a copy of the page with the marks removed, and only
after all six checks pass. The published page carries no marks.
OUT and OUTFILE must be new files: the gate never replaces a file.
"""
import argparse
import json
import os
import re
import sys
from datetime import datetime, timedelta, timezone
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urljoin, urlparse

SHINGLE = 5            # words per shingle
MAX_OVERLAP_PCT = 60   # check 1: pass at this overlap or less
EXP_WINDOW = 150       # check 2: the proof must sit in the first 150 words
TITLE_LEN = (15, 60)
DESC_LEN = (70, 160)

VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta",
        "param", "source", "track", "wbr"}
CHROME = {"nav", "header", "footer"}                       # not main body text
INVISIBLE = {"script", "style", "noscript", "template", "head"}
BLOCK = {"p", "div", "section", "article", "main", "li", "ul", "ol", "h1", "h2", "h3",
         "h4", "h5", "h6", "tr", "td", "th", "table", "blockquote", "figure",
         "figcaption", "dd", "dt", "dl", "pre", "form", "address", "aside", "details",
         "summary", "br", "title"}

TAG_RE = re.compile(r"\[(exp|site|web):([^\]]*)\]")
EXP_ID_RE = re.compile(r"^[A-Za-z0-9_.\-]+$")
WEB_RE = re.compile(r"^(https?://\S+)\s+verified\s+(\d{2}/\d{2}/\d{4})$")
LOOSE_TAG_RE = re.compile(r"\[\s*(?:exp|site|web)\s*:", re.I)      # the start of a source tag, even a broken one
STRIP_RE = re.compile(r"[ \t]?\[(?:exp|site|web):[^\]]*\]")
CLAIM_RE = re.compile(
    r"\d|%|[$£€]|\b(?:best|cheapest|fastest|largest|biggest|greatest|finest|leading|"
    r"premier|top-rated|safest|cleanest|strongest|quickest|smartest|friendliest|highest|"
    r"lowest|longest|oldest|number one|no\.? ?1)\b|#1|"
    r"\bmost\s+(?:trusted|experienced|reliable|popular|affordable|advanced|respected|"
    r"awarded|recommended)\b", re.I)

ALLOWED_TYPES = {
    "LocalBusiness", "Service", "Article", "BlogPosting", "NewsArticle", "Person",
    "Organization", "BreadcrumbList", "ListItem", "ImageObject", "Product", "Offer",
    "WebPage", "WebSite", "PostalAddress", "GeoCoordinates", "OpeningHoursSpecification",
    "ContactPoint", "Place", "AdministrativeArea", "City", "State", "Country",
    "HomeAndConstructionBusiness", "ProfessionalService", "EmergencyService", "Plumber",
    "Electrician", "HVACBusiness", "GeneralContractor", "RoofingContractor",
    "HousePainter", "Locksmith", "MovingCompany", "AutoRepair", "Store", "Dentist",
    "ServiceChannel", "PriceSpecification", "QuantitativeValue", "VideoObject",
    "CollectionPage", "AboutPage", "ContactPage", "ProfilePage",
}
SCHEMA_ORG_RE = re.compile(r"^https?://(www\.)?schema\.org/?$")
ARTICLE_TYPES = {"Article", "BlogPosting", "NewsArticle"}
BANNED_TYPES = {
    "FAQPage": "FAQPage: Google stopped FAQ rich results on 7 May 2026",
    "HowTo": "HowTo: Google dropped HowTo rich results in 2023",
    "Organisation": "'Organisation' is a misspelling; schema.org uses 'Organization'",
}


# ---------------------------------------------------------------- html parsing

class Page(HTMLParser):
    """Collects title, description, h1, JSON-LD, links, body text and visible text."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack = []                      # (tag, invisible, chrome)
        self.title = None
        self.desc = None
        self.h1 = []
        self.links = []                      # [href, visible, has text or an image]
        self.problems = []                   # markup a browser may read differently from this parser
        self.jsonld = []
        self._body, self._visible = [], []
        self._title_buf = self._ld_buf = self._h1_buf = None

    def _state(self):
        return (any(s[1] for s in self.stack), any(s[2] for s in self.stack))

    def _never_closed(self, left_open):
        self.problems += [f"<{s[0]}> is never closed" for s in left_open
                          if s[0] in ("script", "style", "template", "title", "a")]

    def _break(self):
        self._body.append("\n")
        self._visible.append("\n")

    def handle_starttag(self, tag, attrs):
        a = {k.lower(): (v or "") for k, v in attrs}
        if len(a) < len(attrs):
            self.problems.append(f"<{tag}> repeats an attribute")
        if tag == "base":
            self.problems.append("<base> changes where links point")
        if tag == "img" and self.stack and any(s[0] == "a" for s in self.stack):
            self.links[-1][2] = True
        if tag == "meta":
            if a.get("name", "").lower() == "description" and self.desc is None:
                self.desc = a.get("content", "")
            return
        if tag in VOID:
            if tag == "br":
                self._break()
            return
        style = a.get("style", "").replace(" ", "").lower()
        hidden = "hidden" in a or "display:none" in style or "visibility:hidden" in style
        inv_now = self._state()[0]
        invisible = hidden or tag in INVISIBLE
        if tag == "a" and "href" in a:
            self.links.append([a["href"], not inv_now and not invisible, False])
        self.stack.append((tag, invisible, tag in CHROME))
        if tag in BLOCK:
            self._break()
        if tag == "title" and self.title is None and self._title_buf is None:
            self._title_buf = []
        if tag == "script" and "ld+json" in a.get("type", "").lower():
            self._ld_buf = []
        if tag == "h1" and not inv_now and not invisible:
            self._h1_buf = []

    def handle_startendtag(self, tag, attrs):
        if tag in VOID:
            self.handle_starttag(tag, attrs)
        elif not any(s[0] in ("svg", "math") for s in self.stack):
            self.problems.append(f"<{tag} /> is not closed by the slash in a browser")

    def handle_endtag(self, tag):
        if tag in VOID:
            return
        idx = None
        for i in range(len(self.stack) - 1, -1, -1):
            if self.stack[i][0] == tag:
                idx = i
                break
        if idx is None:
            return
        self._never_closed(self.stack[idx + 1:])
        del self.stack[idx:]
        if tag == "title" and self._title_buf is not None:
            self.title = " ".join("".join(self._title_buf).split())
            self._title_buf = None
        if tag == "script" and self._ld_buf is not None:
            self.jsonld.append("".join(self._ld_buf))
            self._ld_buf = None
        if tag == "h1" and self._h1_buf is not None:
            self.h1.append(" ".join("".join(self._h1_buf).split()))
            self._h1_buf = None
        if tag in BLOCK:
            self._break()

    def handle_data(self, d):
        if self._title_buf is not None:
            self._title_buf.append(d)
        if self._ld_buf is not None:
            self._ld_buf.append(d)
            return
        inv, chrome = self._state()
        if inv:
            return
        self._visible.append(d)
        if d.strip() and any(s[0] == "a" for s in self.stack) and self.links:
            self.links[-1][2] = True
        if not chrome:
            self._body.append(d)
        if self._h1_buf is not None:
            self._h1_buf.append(d)

    # Comments reach handle_comment and are dropped: a tag hidden in a comment is not text.

    @staticmethod
    def _lines(parts):
        out = []
        for line in "".join(parts).split("\n"):
            line = " ".join(line.split())
            if line:
                out.append(line)
        return out

    @property
    def body_lines(self):
        return self._lines(self._body)

    @property
    def body_text(self):
        return " ".join(self.body_lines)

    @property
    def visible_text(self):
        return " ".join(self._lines(self._visible))


def parse_text(html):
    p = Page()
    p.feed(html)
    p.close()
    p._never_closed(p.stack)
    return p


def parse_html(path):
    return parse_text(read_text(path))


# ---------------------------------------------------------------- client files

def read_text(path):
    return Path(path).read_text(encoding="utf-8")


def parse_experience(text):
    """The one reader of experience.md; the other skills' scripts import it. A repeated id is an error."""
    recs, cur = {}, None
    for line in text.splitlines():
        if re.match(r"^#{1,3}\s", line):
            m = re.match(r"^#{2,3}\s+(\S+)\s*$", line)
            cur = m.group(1) if m else None
            if cur is not None and not EXP_ID_RE.match(cur):
                raise ValueError(f"{cur!r} is not a job id: use letters, digits, '.', '_' and '-'")
            if cur in recs:
                raise ValueError(f"job id {cur} appears twice")
            if cur is not None:
                recs[cur] = {}
            continue
        if cur is not None:
            m = re.match(r"^\s*(?:[-*]\s*)?([A-Za-z_]+)\s*:\s*(.*?)\s*$", line)
            if m:
                key = m.group(1).lower()
                if key in recs[cur] and key in ("status", "source", "date", "area"):
                    raise ValueError(f"job {cur} gives {key} twice")
                recs[cur].setdefault(key, m.group(2))
    return recs


def job_problem(rec):
    """None when a record is a complete verified job, else the reason."""
    if rec is None:
        return "has no record in experience.md"
    if rec.get("status", "").lower() != "verified":
        return "record is not status: verified"
    missing = [k for k in ("source", "area") if not rec.get(k)]
    if missing:
        return f"record is marked verified but has no {' or '.join(missing)}"
    if not valid_date(rec.get("date", "")):
        return "record is marked verified but has no real date, today or earlier"
    return None


def parse_site_facts(text):
    """Rows of the intake table: | key | fact | source | seen DD/MM/YYYY |.
    A row with no fact, no source or no real date is not a fact."""
    facts = {}
    for line in text.splitlines():
        line = line.strip()
        if not line.startswith("|"):
            continue
        cells = [c.strip() for c in line.strip("|").split("|")]
        if len(cells) < 4 or not re.match(r"^[A-Za-z][A-Za-z0-9_-]*$", cells[0]):
            continue
        seen = re.search(r"\d{2}/\d{2}/\d{4}", cells[3])
        if cells[1] and cells[2] and seen and valid_date(seen.group(0)):
            if cells[0].lower() in facts:
                raise ValueError(f"key {cells[0]} appears twice")
            facts[cells[0].lower()] = cells[1]
    return facts


def norm_path(p):
    p = unquote(p).split("#")[0].split("?")[0]
    if not p.startswith("/"):
        p = "/" + p
    if len(p) > 1:
        p = p.rstrip("/")
    return p or "/"


def parse_keyword_map(text):
    """(host, path) entries: the first cell of a table row, or the start of a list item. None at all is an error."""
    paths = set()
    for line in text.splitlines():
        m = re.match(r"\s*(?:\||[-*]\s|\d+\.\s)\s*[`<]?(https?://[^\s|`)>\]]+|/[A-Za-z0-9_\-./]*)", line)
        if m:
            entry = m.group(1)
            u = urlparse(entry)
            paths.add((host_of(u.netloc), norm_path(u.path or "/")) if u.netloc else ("", norm_path(entry)))
    if not paths:
        raise ValueError("no URL is listed in a table or list")
    return paths


def host_of(domain):
    d = domain.strip()
    d = (urlparse(d if "//" in d else "//" + d).hostname or "").rstrip(".")      # lower case, no port or user name
    return d[4:] if d.startswith("www.") else d


# ---------------------------------------------------------------- context

class Ctx:
    def __init__(self, page_path, site_dir, client_dir):
        self.page_path, self.site_dir, self.client_dir = Path(page_path), Path(site_dir), Path(client_dir)
        self.page = self.page_err = None
        self.others, self.others_err = [], []
        self.site_err = None
        self.exp = self.exp_err = None
        self.facts = self.facts_err = None
        self.kw = self.kw_err = None
        self._load()

    def _load(self):
        try:
            page = parse_html(self.page_path)
            if page.problems:
                self.page_err = "page markup is ambiguous: " + "; ".join(dict.fromkeys(page.problems))
            else:
                self.page = page
        except (OSError, UnicodeError) as e:
            self.page_err = f"page unreadable: {e}"
        if not self.site_dir.is_dir():
            self.site_err = f"site directory missing or not a directory: {self.site_dir}"
        else:
            me = self._ident(self.page_path)
            for f in sorted(self.site_dir.rglob("*")):
                if f.is_file() and f.suffix.lower() in (".html", ".htm") and self._ident(f) != me:
                    try:
                        self.others.append((f, parse_html(f)))
                    except (OSError, UnicodeError) as e:
                        self.others_err.append(f"{f.name}: {e}")
        for attr, name, fn in (("exp", "experience.md", parse_experience),
                               ("facts", "site.md", parse_site_facts),
                               ("kw", "keyword-map.md", parse_keyword_map)):
            try:
                setattr(self, attr, fn(read_text(self.client_dir / name)))
            except (OSError, ValueError) as e:             # ValueError covers bad encoding too
                setattr(self, attr + "_err", f"client/{name} missing or unreadable: {e}")

    @staticmethod
    def _ident(p):
        try:
            return str(Path(p).resolve())
        except OSError:
            return str(p)


# ---------------------------------------------------------------- text helpers

def strip_tags(text):
    return TAG_RE.sub(" ", text)


def words_of(text):
    return re.findall(r"[a-z0-9']+", strip_tags(text).lower())


def shingles(words):
    return {tuple(words[i:i + SHINGLE]) for i in range(len(words) - SHINGLE + 1)}


def squash(s):
    return " ".join(s.split()).lower()


def valid_date(s):
    """A real DD/MM/YYYY date that has arrived somewhere in Australia (UTC+11 is the latest clock)."""
    try:
        return bool(re.fullmatch(r"\d{2}/\d{2}/\d{4}", s)) and datetime.strptime(s, "%d/%m/%Y").date() <= datetime.now(timezone(timedelta(hours=11))).date()
    except ValueError:
        return False


def shows(name, text):
    """The name appears as whole words, not inside a longer word. Both are squashed first."""
    return bool(name.strip()) and bool(re.search(r"(?<!\w)" + re.escape(squash(name)) + r"(?!\w)", text))


def tag_problem(kind, body, ctx):
    """None when the tag resolves, else the reason."""
    body = body.strip()
    if kind == "exp":
        if not EXP_ID_RE.match(body):
            return f"[exp:{body}] is not a job id"
        why = job_problem(ctx.exp.get(body))
        return f"[exp:{body}] {why}" if why else None
    if kind == "site":
        if body.lower() not in ctx.facts:
            return f"[site:{body}] has no sourced, dated row in site.md"
        return None
    m = WEB_RE.match(body)
    if not m:
        return f"[web:{body}] needs a URL and 'verified DD/MM/YYYY'"
    if not valid_date(m.group(2)):
        return f"[web:...] date {m.group(2)} is not a real date, today or earlier"
    return None


# ---------------------------------------------------------------- the six checks

def no_page(ctx):
    return False, ctx.page_err or "page not loaded"


def check1(ctx):
    """Differentiation: shingle containment against every other page."""
    if ctx.page is None:
        return no_page(ctx)
    if ctx.site_err:
        return False, ctx.site_err
    if ctx.others_err:
        return False, "other pages unreadable: " + "; ".join(ctx.others_err[:3])
    mine = shingles(words_of(ctx.page.body_text))
    if not mine:
        return False, f"page body has under {SHINGLE} words after removing nav, header, footer, script and style"
    best, compared = None, 0
    for f, o in ctx.others:
        theirs = shingles(words_of(o.body_text))
        if not theirs:
            continue
        compared += 1
        inter = len(mine & theirs)
        if best is None or inter > best[0]:
            best = (inter, f.name)
    if not compared:
        return False, "no other HTML page with comparable text in the site directory, nothing to compare against"
    pct = best[0] * 100 / len(mine)
    ok = best[0] * 100 <= MAX_OVERLAP_PCT * len(mine)
    return ok, f"highest overlap {pct:.1f}% with {best[1]} ({compared} pages compared, limit {MAX_OVERLAP_PCT}%)"


def json_nodes(page):
    """Typed JSON-LD nodes from every parsable block, plus parse problems."""
    nodes, problems = [], []

    def walk(x, context=None):
        if isinstance(x, list):
            for i in x:
                walk(i, context)
        elif isinstance(x, dict):
            context = x.get("@context", context)
            if "@type" in x:
                nodes.append(x)
                if not type_names(x):
                    problems.append("a schema node has an empty @type")
                if not (isinstance(context, str) and SCHEMA_ORG_RE.match(context)):
                    problems.append(f"@context {context!r} is not https://schema.org")
            for k, v in x.items():
                if k != "@context":
                    walk(v, context)

    def refuse(constant):
        raise ValueError(f"{constant} is not valid JSON")

    for i, raw in enumerate(page.jsonld, 1):
        try:
            walk(json.loads(raw, parse_constant=refuse))
        except ValueError as e:
            problems.append(f"block {i} does not parse ({e})")
    return nodes, problems


def type_names(node):
    t = node.get("@type")
    ts = t if isinstance(t, list) else [t]
    return [re.sub(r"^(https?://schema\.org/|schema:)", "", x) if isinstance(x, str) else None for x in ts]


def opening_proof_tags(page):
    """The [exp:] ids in the first EXP_WINDOW words. Check 2 judges every one of them."""
    head = " ".join(page.body_text.split()[:EXP_WINDOW])
    return [m.group(2).strip() for m in TAG_RE.finditer(head) if m.group(1) == "exp"]


def check2(ctx):
    """First-hand proof near the top, plus a visible named author."""
    if ctx.page is None:
        return no_page(ctx)
    if ctx.exp_err:
        return False, ctx.exp_err
    tags = opening_proof_tags(ctx.page)
    good = [t for t in tags if EXP_ID_RE.match(t) and job_problem(ctx.exp.get(t)) is None]
    reasons = []
    bad = [t for t in tags if t not in good]
    if not tags:
        reasons.append(f"no [exp:<id>] tag in the first {EXP_WINDOW} words")
    if bad:
        reasons.append("exp tags in the first %d words do not resolve to a verified record: %s"
                       % (EXP_WINDOW, ", ".join(bad)))
    nodes, _ = json_nodes(ctx.page)
    vis = squash(ctx.page.visible_text)
    names = [n.get("name") for n in nodes if "Person" in type_names(n)]
    names = [x for x in names if isinstance(x, str) and x.strip()]
    if not names:
        reasons.append("no JSON-LD Person with a name")
    elif not any(shows(x, vis) for x in names):
        reasons.append("no Person name from the JSON-LD is visible on the page")
    if reasons:
        return False, "; ".join(reasons)
    return True, f"verified proof [exp:{good[0]}] in the first {EXP_WINDOW} words; author {names[0]!r} visible"


def check3(ctx):
    """Title and description present, unique across the site, within length limits."""
    if ctx.page is None:
        return no_page(ctx)
    if ctx.site_err:
        return False, ctx.site_err
    if ctx.others_err:
        return False, "other pages unreadable: " + "; ".join(ctx.others_err[:3])
    pg, problems = ctx.page, []
    title, desc = (pg.title or "").strip(), (pg.desc or "").strip()
    if not title:
        problems.append("title missing")
    elif not TITLE_LEN[0] <= len(title) <= TITLE_LEN[1]:
        problems.append(f"title is {len(title)} chars, needs {TITLE_LEN[0]}-{TITLE_LEN[1]}")
    if not desc:
        problems.append("meta description missing")
    elif not DESC_LEN[0] <= len(desc) <= DESC_LEN[1]:
        problems.append(f"description is {len(desc)} chars, needs {DESC_LEN[0]}-{DESC_LEN[1]}")
    for f, o in ctx.others:
        if title and o.title and squash(o.title) == squash(title):
            problems.append(f"title duplicated in {f.name}")
        if desc and o.desc and squash(o.desc) == squash(desc):
            problems.append(f"description duplicated in {f.name}")
    if problems:
        return False, "; ".join(problems)
    return True, f"title {len(title)} chars, description {len(desc)} chars, both unique across {len(ctx.others)} other pages"


def check4(ctx):
    """JSON-LD parses, schema.org context and types, Article headline and Person match the page."""
    if ctx.page is None:
        return no_page(ctx)
    pg = ctx.page
    if not pg.jsonld:
        return False, "no JSON-LD block found"
    nodes, problems = json_nodes(pg)
    if not nodes and not problems:
        problems.append("no typed entity in any JSON-LD block")
    seen = []
    for n in nodes:
        for t in type_names(n):
            if t is None:
                problems.append("a JSON-LD @type is not a string")
            elif t in BANNED_TYPES:
                problems.append(BANNED_TYPES[t])
            elif t not in ALLOWED_TYPES:
                problems.append(f"type {t} is not on the allow-list of real schema.org types")
            else:
                seen.append(t)
    vis = squash(pg.visible_text)
    for n in nodes:
        names = type_names(n)
        if ARTICLE_TYPES & set(names):
            h = n.get("headline")
            h1 = pg.h1[0] if pg.h1 else None
            if h1 is None:
                problems.append("Article schema but the page has no visible H1")
            elif not isinstance(h, str) or squash(h) != squash(h1):
                problems.append(f"Article headline {h!r} does not equal the H1 {h1!r}")
        if "Person" in names:
            nm = n.get("name")
            if not isinstance(nm, str) or not nm.strip():
                problems.append("Person has no name")
            elif not shows(nm, vis):
                problems.append(f"Person {nm!r} is not visible on the page")
    if problems:
        return False, "; ".join(dict.fromkeys(problems))
    return True, f"{len(pg.jsonld)} block(s) parse; types {', '.join(sorted(set(seen)))}"


def resolves(url_path, ctx):
    path = norm_path(url_path)
    host = host_of(ctx.facts["domain"])
    known = {p for h, p in ctx.kw if h in ("", host)}       # a page on another domain is not one of ours
    if path in known or (path.endswith(".html") and path[:-5] in known) or (path + ".html") in known:
        return True
    rel = posix_clean(path)
    if rel is None:
        return False
    cands = [rel] if rel else []
    if rel:
        cands += [rel + ".html", rel + "/index.html"]
    else:
        cands = ["index.html"]
    return any((ctx.site_dir / c).is_file() for c in cands)


def posix_clean(path):
    parts = []
    for seg in path.split("/"):
        if seg in ("", "."):
            continue
        if seg == "..":
            return None
        parts.append(seg)
    return "/".join(parts)


def check5(ctx):
    """Every internal href resolves to a file or a keyword-map URL."""
    if ctx.page is None:
        return no_page(ctx)
    for err in (ctx.site_err, ctx.kw_err, ctx.facts_err):
        if err:
            return False, err
    host = host_of(ctx.facts.get("domain", ""))
    if not host:
        return False, "client/site.md has no sourced, dated 'domain' row, so absolute links cannot be judged"
    try:
        rel = ctx.page_path.resolve().relative_to(ctx.site_dir.resolve()).as_posix()
    except (ValueError, OSError):
        rel = None                                     # a draft kept outside the site copy
    base = "https://site.invalid/" + (rel or "")
    internal, visible_internal, broken = 0, 0, []
    for href, vis, content in ctx.page.links:
        href = href.strip()
        if re.search(r"[\\\t\r\n]", href):
            broken.append(repr(href))
            continue
        if not href or href.startswith("#"):
            continue
        u = urlparse(href)
        if u.scheme and u.scheme.lower() not in ("http", "https"):
            continue                                   # mailto:, tel:, javascript:
        if u.netloc and (not host or host_of(u.netloc) != host):
            continue                                   # another site
        internal += 1
        visible_internal += 1 if vis and content else 0
        if rel is None and not u.netloc and not href.startswith("/"):
            broken.append(f"{href} (the draft is outside the site copy, so start this link with /)")
            continue
        target = urlparse(urljoin(base, href)).path if not u.netloc else (u.path or "/")
        if not resolves(target, ctx):
            broken.append(href)
    if broken:
        return False, "internal link(s) that resolve to nothing: " + ", ".join(dict.fromkeys(broken))
    if visible_internal == 0:
        return False, "no visible internal link on the page"
    return True, f"{internal} internal link(s), all resolve"


def sentences(lines):
    for line in lines:
        for s in re.split(r"(?<=[.!?])\s+", line):
            if s.strip():
                yield s.strip()


def check6(ctx):
    """Every claim sentence carries a source tag, and every tag resolves."""
    if ctx.page is None:
        return no_page(ctx)
    for err in (ctx.exp_err, ctx.facts_err):
        if err:
            return False, err
    sents = list(sentences(ctx.page.body_lines))
    if not sents:
        return False, "page has no body sentences to examine"
    claims, seen, bad = 0, 0, []
    opening = set(opening_proof_tags(ctx.page))        # outside a claim, check 2 reports these
    for s in sents:
        tags = TAG_RE.findall(s)
        is_claim = bool(CLAIM_RE.search(strip_tags(s)))
        if is_claim:
            claims += 1
            if not tags:
                bad.append(f"untagged claim: {strip_tags(s).strip()[:70]!r}")
        for kind, body in tags:
            seen += 1
            if kind == "exp" and body.strip() in opening and not is_claim:
                continue
            p = tag_problem(kind, body, ctx)
            if p:
                bad.append(p)
    pg = ctx.page
    if LOOSE_TAG_RE.search(f"{pg.title or ''} {pg.desc or ''}"):
        bad.append("a source tag in the title or description: tags belong in the body text")
    in_body = set(TAG_RE.findall(pg.body_text))
    for kind, body in TAG_RE.findall(pg.visible_text):          # menus, header and footer too
        if (kind, body) not in in_body:
            seen += 1
            p = tag_problem(kind, body, ctx)
            bad += [p] if p else []
    if LOOSE_TAG_RE.search(strip_tags(pg.visible_text)):
        bad.append("a source tag is malformed or never closed")
    if bad:
        return False, f"{len(bad)} problem(s): " + "; ".join(dict.fromkeys(bad))[:600]
    return True, f"{claims} claim sentence(s), all tagged; {seen} tag(s), all resolve"


CHECKS = [(1, "differentiation", check1), (2, "first-hand proof", check2),
          (3, "metadata", check3), (4, "schema", check4),
          (5, "internal links", check5), (6, "sourced claims", check6)]


def run_checks(page, site, client):
    ctx = Ctx(page, site, client)
    out = []
    for cid, name, fn in CHECKS:
        try:
            ok, detail = fn(ctx)
        except Exception as e:  # fail closed on any bug or odd input
            ok, detail = False, f"check crashed, treated as fail: {type(e).__name__}: {e}"
        out.append({"id": cid, "name": name, "pass": bool(ok), "detail": detail})
    return out


def write_new(path, text):
    """Create a file that does not exist yet. The gate never replaces anything, so it cannot damage an input."""
    with open(path, "x", encoding="utf-8") as fh:
        fh.write(text)


def main(argv=None):
    ap = argparse.ArgumentParser(description="seo-gate: the six-point page gate")
    ap.add_argument("--page", required=True)
    ap.add_argument("--site", required=True)
    ap.add_argument("--client", required=True)
    ap.add_argument("--json", help="write the JSON report here")
    ap.add_argument("--strip", help="after a full pass, write the page here without source tags")
    args = ap.parse_args(argv)
    outs = [p for p in (args.json, args.strip) if p is not None]
    if not all(p.strip() for p in outs):
        print("usage: --json and --strip need a file name", file=sys.stderr)
        return 2
    taken = [p for p in outs if os.path.lexists(p)]
    if taken or len({os.path.realpath(p) for p in outs}) < len(outs):
        print(f"usage: --json and --strip each need a new file name; already exists: {', '.join(taken) or 'same name twice'}",
              file=sys.stderr)
        return 2
    checks = run_checks(args.page, args.site, args.client)
    ok = all(c["pass"] for c in checks)
    report = {"pass": ok, "checks": checks}
    clean = None
    if ok and args.strip:
        raw = read_text(args.page)
        clean = STRIP_RE.sub("", raw)
        left = parse_text(clean)
        if any("<" in m for m in STRIP_RE.findall(raw)) or LOOSE_TAG_RE.search(
                " ".join([clean, left.title or "", left.desc or "", left.visible_text])):
            print("not stripped, and no report written: a source tag is broken up by markup; write each tag as plain text",
                  file=sys.stderr)
            return 2
    try:
        if args.json:
            write_new(args.json, json.dumps(report, indent=2) + "\n")
    except OSError as e:
        print(f"usage: cannot write --json: {e}", file=sys.stderr)
        return 2
    for c in checks:
        print(f"{'PASS' if c['pass'] else 'FAIL'} {c['id']} {c['name']}: {c['detail']}")
    if clean is not None:
        try:
            write_new(args.strip, clean)
        except (OSError, UnicodeError) as e:
            print(f"usage: cannot write --strip: {e}", file=sys.stderr)
            return 2
        print(f"stripped copy written to {args.strip}")
    elif args.strip:
        print("not stripped: the gate did not pass")
    print("RESULT:", "PASS" if ok else "FAIL")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())

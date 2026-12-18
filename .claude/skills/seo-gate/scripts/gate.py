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
"""
import argparse
import json
import os
import re
import sys
import tempfile
from datetime import datetime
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
STRIP_RE = re.compile(r"[ \t]?\[(?:exp|site|web):[^\]]*\]")
CLAIM_RE = re.compile(
    r"\d|%|[$£€]|\b(?:best|cheapest|fastest|largest|biggest|greatest|finest|leading|"
    r"premier|top-rated|number one|no\.? ?1)\b|#1|"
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
        self.links = []                      # (href, visible)
        self.jsonld = []
        self._body, self._visible = [], []
        self._title_buf = self._ld_buf = self._h1_buf = None

    def _state(self):
        return (any(s[1] for s in self.stack), any(s[2] for s in self.stack))

    def _break(self):
        self._body.append("\n")
        self._visible.append("\n")

    def handle_starttag(self, tag, attrs):
        a = {k.lower(): (v or "") for k, v in attrs}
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
            self.links.append((a["href"], not inv_now and not invisible))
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
        if tag not in VOID:
            return
        self.handle_starttag(tag, attrs)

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


def parse_html(path):
    p = Page()
    p.feed(Path(path).read_text(encoding="utf-8"))
    p.close()
    return p


# ---------------------------------------------------------------- client files

def read_text(path):
    return Path(path).read_text(encoding="utf-8")


def parse_experience(text):
    recs, cur = {}, None
    for line in text.splitlines():
        m = re.match(r"^#{2,3}\s+(\S+)\s*$", line)
        if m:
            cur = m.group(1)
            recs[cur] = {}
            continue
        if cur is not None:
            m = re.match(r"^\s*(?:[-*]\s*)?([A-Za-z_]+)\s*:\s*(.*?)\s*$", line)
            if m:
                recs[cur].setdefault(m.group(1).lower(), m.group(2))
    return recs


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
            facts.setdefault(cells[0].lower(), cells[1])
    return facts


def norm_path(p):
    p = unquote(p).split("#")[0].split("?")[0]
    if not p.startswith("/"):
        p = "/" + p
    if len(p) > 1:
        p = p.rstrip("/")
    return p or "/"


def parse_keyword_map(text):
    """Paths listed as entries: the first cell of a table row, or the start of a list item."""
    paths = set()
    for line in text.splitlines():
        m = re.match(r"\s*(?:\||[-*]\s|\d+\.\s)\s*[`<]?(https?://[^\s|`)>\]]+|/[A-Za-z0-9_\-./]*)", line)
        if m:
            entry = m.group(1)
            paths.add(norm_path((urlparse(entry).path or "/") if "://" in entry else entry))
    return paths


def host_of(domain):
    d = domain.strip().lower()
    d = re.sub(r"^https?://", "", d).split("/")[0]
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
            self.page = parse_html(self.page_path)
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
            except (OSError, UnicodeError) as e:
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
    try:
        datetime.strptime(s, "%d/%m/%Y")
        return True
    except ValueError:
        return False


def tag_problem(kind, body, ctx):
    """None when the tag resolves, else the reason."""
    body = body.strip()
    if kind == "exp":
        if not EXP_ID_RE.match(body):
            return f"[exp:{body}] is not a job id"
        rec = ctx.exp.get(body)
        if rec is None:
            return f"[exp:{body}] has no record in experience.md"
        if rec.get("status", "").lower() != "verified":
            return f"[exp:{body}] record is not status: verified"
        return None
    if kind == "site":
        if body.lower() not in ctx.facts:
            return f"[site:{body}] has no sourced, dated row in site.md"
        return None
    m = WEB_RE.match(body)
    if not m:
        return f"[web:{body}] needs a URL and 'verified DD/MM/YYYY'"
    if not valid_date(m.group(2)):
        return f"[web:...] date {m.group(2)} is not a real date"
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

    def walk(x):
        if isinstance(x, list):
            for i in x:
                walk(i)
        elif isinstance(x, dict):
            if "@type" in x:
                nodes.append(x)
            for v in x.values():
                walk(v)

    for i, raw in enumerate(page.jsonld, 1):
        try:
            walk(json.loads(raw))
        except ValueError as e:
            problems.append(f"block {i} does not parse ({e})")
    return nodes, problems


def type_names(node):
    t = node.get("@type")
    ts = t if isinstance(t, list) else [t]
    return [re.split(r"[/#:]", x)[-1] if isinstance(x, str) else None for x in ts]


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
    good = [t for t in tags if EXP_ID_RE.match(t) and ctx.exp.get(t, {}).get("status", "").lower() == "verified"]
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
    elif not any(squash(x) in vis for x in names):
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
    """JSON-LD parses, real types, entity matches the page."""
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
            elif squash(nm) not in vis:
                problems.append(f"Person {nm!r} is not visible on the page")
    if problems:
        return False, "; ".join(dict.fromkeys(problems))
    return True, f"{len(pg.jsonld)} block(s) parse; types {', '.join(sorted(set(seen)))}"


def resolves(url_path, ctx):
    path = norm_path(url_path)
    if path in ctx.kw or (path.endswith(".html") and path[:-5] in ctx.kw) or (path + ".html") in ctx.kw:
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
        rel = ""
    base = "https://site.invalid/" + rel
    internal, visible_internal, broken = 0, 0, []
    for href, vis in ctx.page.links:
        href = href.strip()
        if not href or href.startswith("#"):
            continue
        u = urlparse(href)
        if u.scheme and u.scheme.lower() not in ("http", "https"):
            continue                                   # mailto:, tel:, javascript:
        if u.netloc and (not host or host_of(u.netloc) != host):
            continue                                   # another site
        internal += 1
        visible_internal += 1 if vis else 0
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
        for s in re.split(r"(?<=[.!?])\s+(?=[A-Z\"'(0-9#$])", line):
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


def write_atomic(path, text):
    p = Path(path)
    fd, tmp = tempfile.mkstemp(dir=str(p.parent), prefix=".gate-")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            fh.write(text)
        os.replace(tmp, p)
    except BaseException:
        if os.path.exists(tmp):
            os.unlink(tmp)
        raise


def output_problem(args):
    """The gate reads the draft and the client folder; it must never write over either."""
    outs = {flag: os.path.realpath(p) for flag, p in (("--json", args.json), ("--strip", args.strip)) if p}
    if len(set(outs.values())) < len(outs):
        return "--json and --strip must be different files"
    inputs = [args.page, *(str(p) for p in Path(args.client).glob("*.md"))]
    for flag, out in outs.items():
        for i in inputs:
            if out == os.path.realpath(i) or (os.path.exists(out) and os.path.exists(i) and os.path.samefile(out, i)):
                return f"{flag} must not be the draft itself or a client file"
    return None


def main(argv=None):
    ap = argparse.ArgumentParser(description="seo-gate: the six-point page gate")
    ap.add_argument("--page", required=True)
    ap.add_argument("--site", required=True)
    ap.add_argument("--client", required=True)
    ap.add_argument("--json", help="write the JSON report here")
    ap.add_argument("--strip", help="after a full pass, write the page here without source tags")
    args = ap.parse_args(argv)
    problem = output_problem(args)
    if problem:
        print(f"usage: {problem}", file=sys.stderr)
        return 2
    checks = run_checks(args.page, args.site, args.client)
    ok = all(c["pass"] for c in checks)
    report = {"pass": ok, "checks": checks}
    try:
        if args.json:
            write_atomic(args.json, json.dumps(report, indent=2) + "\n")
    except OSError as e:
        print(f"usage: cannot write --json: {e}", file=sys.stderr)
        return 2
    for c in checks:
        print(f"{'PASS' if c['pass'] else 'FAIL'} {c['id']} {c['name']}: {c['detail']}")
    if ok and args.strip:
        try:
            write_atomic(args.strip, STRIP_RE.sub("", read_text(args.page)))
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

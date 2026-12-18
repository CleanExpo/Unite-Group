#!/usr/bin/env python3
"""Safe writes into a client folder. Standard library only.

  intake_diff.py write <slug> <file> <proposed-file>   write unless a human edited <file>
  intake_diff.py check <slug>                          list human-edited files
  intake_diff.py gap   <slug> "<text>"                 append an item to _gaps.md
Exit 0 ok, 1 refused, 2 bad usage.
"""
import datetime
import difflib
import hashlib
import json
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

STATE = ".intake-state.json"


def root():
    return Path(os.environ.get("CLIENT_ROOT", "~/clients")).expanduser()


def in_repo(path):
    here = path.resolve()
    while not here.exists() and here != here.parent:
        here = here.parent
    if any((p / ".git").exists() for p in (here, *here.parents)):
        return True
    r = subprocess.run(["git", "-C", str(here), "rev-parse", "--git-dir"], capture_output=True, text=True)
    return r.returncode == 0


def refuse_repo(path):
    if in_repo(path):
        sys.exit(f"STOP: {path} is inside a source-control repository; client data must stay outside every repo")


def folder(slug):
    if not slug or "/" in slug or slug.startswith("."):
        sys.exit("bad slug")
    d = (root() / slug).resolve()
    refuse_repo(d)
    d.mkdir(parents=True, exist_ok=True)
    os.chmod(d, 0o700)
    return d


def safe(d, rel):
    """The only way to turn a name into a path: inside the client folder, no links, not in a repository."""
    parts = Path(rel).parts
    if not parts or ".." in parts or Path(rel).is_absolute():
        sys.exit("path must stay inside the client folder")
    p = d
    for part in parts:
        p = p / part
        if p.is_symlink():
            sys.exit(f"STOP: {p} is a link; client files must be real files in the client folder")
    refuse_repo(p.parent)
    return p


def save(d, rel, text):
    """The only way to replace a file. A crash leaves the old file whole."""
    p = safe(d, rel)
    p.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=str(p.parent), prefix=".intake-")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as h:
            h.write(text)
        os.replace(tmp, p)
    except BaseException:
        if os.path.exists(tmp):
            os.unlink(tmp)
        raise
    return p


def append(d, rel, text):
    """The only way to add to a file."""
    p = safe(d, rel)
    p.parent.mkdir(parents=True, exist_ok=True)
    with p.open("a", encoding="utf-8") as h:
        h.write(text)


def propose(d, rel, text):
    """Save a proposal under a name nobody has used, so an edited proposal is never replaced."""
    n = 1
    while True:
        name = f"{rel}.proposed" + ("" if n == 1 else f"-{n}")
        p = safe(d, name)
        if not p.exists():
            save(d, name, text)
            return name
        if p.is_file() and p.read_bytes() == text.encode("utf-8"):
            return name
        n += 1


def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def state(d):
    p = safe(d, STATE)
    return json.loads(p.read_text()) if p.is_file() else {}


def human_edited(d, rel, st):
    p = safe(d, rel)
    if not p.is_file():
        return False
    if rel in st:
        return sha(p) != st[rel]
    # Content this skill never wrote counts as human, except the exact starter file in layout.md.
    return not re.fullmatch(r"\s*(#[^\n]*\s*\n\s*No records yet\.\s*)?", p.read_text(encoding="utf-8"))


def log(d, text):
    append(d, f"_intake-log/{datetime.date.today():%Y-%m-%d}.md", text.rstrip() + "\n\n")


def main(a):
    if len(a) < 2:
        return 2
    cmd, slug = a[0], a[1]
    d = folder(slug)
    st = state(d)
    if cmd == "check":
        files = [str(p.relative_to(d)) for p in d.rglob("*.md") if "_intake-log" not in p.parts and not p.is_symlink()]
        edited = [f for f in sorted(files) if human_edited(d, f, st)]
        print("\n".join(edited) or "none")
        return 0
    if cmd == "gap" and len(a) == 3:
        start = "" if safe(d, "_gaps.md").exists() else f"# {slug}: gaps\n\n"
        append(d, "_gaps.md", f"{start}- {a[2]} (noted {datetime.date.today():%d/%m/%Y})\n")
        return 0
    if cmd == "write" and len(a) == 4:
        rel = a[2]
        new = Path(a[3]).read_text(encoding="utf-8")
        dest = safe(d, rel)
        safe(d, "_intake-log/x")  # refuse before writing anything if the log cannot be kept
        old = dest.read_text(encoding="utf-8") if dest.is_file() else ""
        diff = "".join(difflib.unified_diff(old.splitlines(True), new.splitlines(True), f"a/{rel}", f"b/{rel}"))
        if human_edited(d, rel, st):
            name = propose(d, rel, new)
            log(d, f"### {rel}: HUMAN EDIT DETECTED, left unchanged; proposal saved as {name}\n```diff\n{diff}```")
            print(f"human edit in {rel}: proposal saved as {name}")
            return 1
        st[rel] = sha(save(d, rel, new))
        save(d, STATE, json.dumps(st, indent=1))
        log(d, f"### {rel}: written\n```diff\n{diff}```")
        print(f"wrote {rel}")
        return 0
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

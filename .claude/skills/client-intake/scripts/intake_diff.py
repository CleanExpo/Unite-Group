#!/usr/bin/env python3
"""Safe writes into a client folder. Standard library only.

  intake_diff.py start <slug>                          create the folder and its starter files
  intake_diff.py write <slug> <file> <proposed-file>   write unless a person owns or edited <file>
  intake_diff.py check <slug>                          list the files a person owns or edited
  intake_diff.py gap   <slug> "<text>"                 append an item to _gaps.md
<file> is one of the four client files. Exit 0 ok, 1 refused, 2 bad usage.

How nothing a person owns is lost: the script keeps a hash of every file it wrote. A file
with no matching hash belongs to a person, whatever it says, and is never replaced. No file
is ever changed in place: each save makes a new file and swaps it in, so a file linked from
somewhere else stays as it was there.
"""
import datetime
import difflib
import hashlib
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

FILES = {"site.md": "facts", "voice.md": "voice", "experience.md": "jobs", "keyword-map.md": "keyword map"}
GAPS, STATE, LOG = "_gaps.md", ".intake-state.json", "_intake-log"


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
    log_dir = d / LOG
    if log_dir.is_symlink():
        sys.exit(f"STOP: {log_dir} is a link; client files must be real files in the client folder")
    log_dir.mkdir(exist_ok=True)
    refuse_repo(log_dir)
    return d


def read(p):
    """Text of a real file, or None when there is none. A link or a folder in its place stops the run."""
    if p.is_symlink() or (p.exists() and not p.is_file()):
        sys.exit(f"STOP: {p} is a link or not a file; client files must be real files in the client folder")
    return p.read_bytes().decode("utf-8") if p.exists() else None


def save(p, text):
    """The only writer. Builds a new file beside the target and swaps it in; never writes in place."""
    read(p)
    fd, tmp = tempfile.mkstemp(dir=str(p.parent), prefix=".intake-")
    try:
        with os.fdopen(fd, "wb") as h:
            h.write(text.encode("utf-8"))
        os.replace(tmp, p)
    except BaseException:
        if os.path.exists(tmp):
            os.unlink(tmp)
        raise


def append(p, text):
    save(p, (read(p) or "") + text)


def sha(text):
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def state(d):
    return json.loads(read(d / STATE) or "{}")


def owned_by_person(text, recorded):
    """Ownership comes from the recorded hash alone, never from what the file says."""
    return text is not None and sha(text) != recorded


def write_ours(d, st, rel, text):
    save(d / rel, text)
    st[rel] = sha(text)
    save(d / STATE, json.dumps(st, indent=1))


def propose(d, rel, text):
    """Save a proposal under an unused name, so an edited proposal is never replaced."""
    n = 1
    while True:
        p = d / (f"{rel}.proposed" + ("" if n == 1 else f"-{n}"))
        if not os.path.lexists(p):
            save(p, text)
            return p.name
        if not p.is_symlink() and p.is_file() and p.read_bytes() == text.encode("utf-8"):
            return p.name
        n += 1


def log(d, text):
    append(d / LOG / f"{datetime.date.today():%Y-%m-%d}.md", text.rstrip() + "\n\n")


def gap(d, slug, text):
    p = d / GAPS
    head = f"# {slug}: gaps\n\n" if read(p) is None else ""
    append(p, f"{head}- {text} (noted {datetime.date.today():%d/%m/%Y})\n")


def main(a):
    if len(a) < 2 or (a[0], len(a)) not in {("start", 2), ("check", 2), ("gap", 3), ("write", 4)}:
        print(__doc__, file=sys.stderr)
        return 2
    cmd, slug = a[0], a[1]
    if cmd == "write" and a[2] not in FILES:
        print(f"<file> must be one of: {', '.join(FILES)}", file=sys.stderr)
        return 2
    d = folder(slug)
    st = state(d)
    if cmd == "start":
        (d / "assets").mkdir(exist_ok=True)
        for rel, name in FILES.items():
            if read(d / rel) is None:
                write_ours(d, st, rel, f"# {slug}: {name}\n\nNo records yet.\n")
                gap(d, slug, f"{rel} has no records yet")
                print(f"created {rel}")
        return 0
    if cmd == "check":
        print("\n".join(f for f in FILES if owned_by_person(read(d / f), st.get(f))) or "none")
        return 0
    if cmd == "gap":
        gap(d, slug, a[2])
        return 0
    rel, new = a[2], Path(a[3]).read_bytes().decode("utf-8")
    old = read(d / rel)
    diff = "".join(difflib.unified_diff((old or "").splitlines(True), new.splitlines(True), f"a/{rel}", f"b/{rel}"))
    if owned_by_person(old, st.get(rel)):
        name = propose(d, rel, new)
        log(d, f"### {rel}: HUMAN EDIT DETECTED, left unchanged; proposal saved as {name}\n```diff\n{diff}```")
        print(f"human edit in {rel}: proposal saved as {name}")
        return 1
    write_ours(d, st, rel, new)
    log(d, f"### {rel}: written\n```diff\n{diff}```")
    print(f"wrote {rel}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

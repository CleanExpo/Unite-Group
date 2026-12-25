"""AC-1: run the new tests against the source as it was before this change.

Every [regression] test must fail there by assertion; every [preserved] test must pass.
On the working tree both groups must pass. Exit 0 only when all of that holds.
Nothing in the repository is changed: the old source is unpacked into a temporary folder.
"""
import io
import json
import os
import subprocess
import sys
import tarfile
import tempfile
from pathlib import Path

BASE = "e50910bf918418f403b843a0a023d140a0d7de83"
NODE = Path.home() / ".nvm/versions/node/v24.14.1/bin"
ROOT = Path(__file__).resolve().parents[4]
WEB = ROOT / "apps/web"
TESTS = Path("src/lib/command-centre/__tests__")
SPEC = TESTS / "approval-before-queue.test.ts"
COPIED = [SPEC, TESTS / "cc-memory-db.ts"]
ENV = {**os.environ, "PATH": f"{NODE}:{os.environ.get('PATH', '/usr/bin:/bin')}"}


def run(cwd: Path, report: Path) -> dict:
    subprocess.run(
        [str(NODE / "node"), str(WEB / "node_modules/vitest/vitest.mjs"), "run", str(SPEC),
         "--reporter=json", f"--outputFile={report}"],
        cwd=cwd, env=ENV, timeout=300, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    results = {}
    for suite in json.loads(report.read_text())["testResults"]:
        for test in suite["assertionResults"]:
            results[test["fullName"]] = (test["status"], "\n".join(test.get("failureMessages") or []))
    return results


with tempfile.TemporaryDirectory() as tmp:
    tmp_path = Path(tmp).resolve()
    archive = subprocess.run(
        ["git", "archive", BASE, "apps/web/src", "apps/web/package.json", "apps/web/tsconfig.json",
         "apps/web/vitest.config.mts", "apps/web/vitest.setup.ts", "scripts/nexus-runner"],
        cwd=ROOT, check=True, capture_output=True,
    ).stdout
    with tarfile.open(fileobj=io.BytesIO(archive)) as tar:
        tar.extractall(tmp_path, filter="data") if sys.version_info >= (3, 12) else tar.extractall(tmp_path)
    old_web = tmp_path / "apps/web"
    (old_web / "node_modules").symlink_to(WEB / "node_modules")
    for name in COPIED:
        (old_web / name).write_bytes((WEB / name).read_bytes())
    old = run(old_web, tmp_path / "old.json")
    new = run(WEB, tmp_path / "new.json")

problems = []
regression = [n for n in new if "[regression]" in n]
preserved = [n for n in new if "[preserved]" in n]
if set(old) != set(new):
    problems.append("the two runs did not contain the same tests")
if not regression or not preserved:
    problems.append("no tagged tests ran")
for name in new:
    if ("[regression]" in name) == ("[preserved]" in name):
        problems.append(f"needs exactly one tag: {name}")
    if new[name][0] != "passed":
        problems.append(f"fails on the new code: {name}")
for name in regression:
    status, message = old.get(name, ("missing", ""))
    if status != "failed" or "AssertionError" not in message:
        problems.append(f"did not fail by assertion on the old code ({status}): {name}: {message[:160]}")
for name in preserved:
    if old.get(name, ("missing", ""))[0] != "passed":
        problems.append(f"preserved behaviour differs on the old code: {name}")

print(f"regression tests: {len(regression)}, preserved tests: {len(preserved)}")
for problem in problems:
    print("PROBLEM", problem)
sys.exit(1 if problems else 0)

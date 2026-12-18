"""Tests for intake_diff.py. Run: python3 test_intake_diff.py"""
import datetime
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(os.environ.get("INTAKE_PATH") or Path(__file__).resolve().parent / "intake_diff.py")
FILES = ("site.md", "voice.md", "experience.md", "keyword-map.md")
FACTS = "# newco: facts\n\n| Key | Fact |\n|---|---|\n| domain | newco.example |\n"
STARTER = "# newco: facts\n\nNo records yet.\n"


class Intake(unittest.TestCase):
    def setUp(self):
        t = tempfile.TemporaryDirectory()
        self.addCleanup(t.cleanup)
        self.root = Path(t.name)
        self.d = self.root / "newco"
        self.d.mkdir()
        self.new = self.root / "proposed.md"
        self.new.write_text(FACTS)

    def run_script(self, *args):
        return subprocess.run([sys.executable, str(SCRIPT), *args],
                              env={**os.environ, "CLIENT_ROOT": str(self.root)}, capture_output=True, text=True)

    def write(self, rel="site.md"):
        return self.run_script("write", "newco", rel, str(self.new)).returncode

    def repo(self, where):
        subprocess.run(["git", "init", "-q", str(where)], check=True)
        return where

    def test_start_then_first_write(self):
        self.assertEqual(self.run_script("start", "fresh").returncode, 0)
        d = self.root / "fresh"
        self.assertEqual(d.stat().st_mode & 0o777, 0o700)
        self.assertEqual((d / "site.md").read_text(), "# fresh: facts\n\nNo records yet.\n")
        self.assertEqual((d / "_gaps.md").read_text().count("has no records yet"), 4)
        self.assertEqual(self.run_script("check", "fresh").stdout.strip(), "none")
        for rel in FILES:
            self.assertEqual(self.run_script("write", "fresh", rel, str(self.new)).returncode, 0)
            self.assertEqual((d / rel).read_text(), FACTS)

    def test_start_leaves_existing_files_alone(self):
        (self.d / "site.md").write_text("mine\n")
        self.assertEqual(self.run_script("start", "newco").returncode, 0)
        self.assertEqual((self.d / "site.md").read_text(), "mine\n")
        self.assertEqual(self.run_script("check", "newco").stdout.strip(), "site.md")

    def test_any_file_we_did_not_write_belongs_to_a_person(self):
        """Whatever it says: ownership is never guessed from the words."""
        for text in (STARTER, "# Call Sam before replacing this file\n\nNo records yet.\n",
                     "# Call Sam\n# Old number is wrong\n", STARTER + "Call Sam first.\n", "notes\n", "\n", FACTS):
            for rel in FILES:
                with self.subTest(text=text, rel=rel):
                    (self.d / rel).write_text(text)
                    self.assertEqual(self.write(rel), 1)
                    self.assertEqual((self.d / rel).read_text(), text)

    def test_edit_after_our_write_is_kept(self):
        self.assertEqual(self.write(), 0)
        edited = FACTS + "| phone | changed by hand |\n"
        (self.d / "site.md").write_text(edited)
        self.assertEqual(self.write(), 1)
        self.assertEqual((self.d / "site.md").read_text(), edited)

    def test_an_edit_that_only_changes_line_endings_is_kept(self):
        self.assertEqual(self.write(), 0)
        edited = FACTS.replace("\n", "\r\n").encode()
        (self.d / "site.md").write_bytes(edited)
        self.assertEqual(self.write(), 1)
        self.assertEqual((self.d / "site.md").read_bytes(), edited)

    def test_edited_proposal_is_never_replaced(self):
        (self.d / "site.md").write_text("a person wrote this\n")
        mine = self.d / "site.md.proposed"
        mine.write_text("a person edited this proposal\n")
        self.assertEqual(self.write(), 1)
        self.assertEqual(mine.read_text(), "a person edited this proposal\n")
        self.assertEqual((self.d / "site.md.proposed-2").read_text(), FACTS)
        self.assertEqual(self.write(), 1)
        self.assertFalse((self.d / "site.md.proposed-3").exists(), "same proposal saved twice")

    def test_gap_and_log_keep_what_a_person_added(self):
        (self.d / "_gaps.md").write_text("my own gap note\n")
        self.assertEqual(self.run_script("gap", "newco", "no photo").returncode, 0)
        text = (self.d / "_gaps.md").read_text()
        self.assertTrue(text.startswith("my own gap note\n- no photo (noted "), text)
        self.assertEqual(self.write(), 0)
        log = next((self.d / "_intake-log").iterdir())
        log.write_text("my own log note\n" + log.read_text())
        self.assertEqual(self.write(), 0)
        self.assertTrue(log.read_text().startswith("my own log note\n### site.md: written"))

    def test_only_the_four_client_files_can_be_named(self):
        for rel in ("_gaps.md", ".intake-state.json", "nested/site.md", "../site.md", "/site.md", "Site.md", "", "."):
            with self.subTest(rel):
                self.assertEqual(self.write(rel), 2)
        self.assertEqual(list(self.d.iterdir()), [])

    def each_save(self):
        """Every file the script can write, with the command that writes it."""
        for rel in FILES:
            yield self.d / rel, ("write", "newco", rel, str(self.new))
        yield self.d / "_gaps.md", ("gap", "newco", "missing fact")
        yield self.d / ".intake-state.json", ("write", "newco", "voice.md", str(self.new))

    def test_a_linked_file_elsewhere_is_never_changed(self):
        outside = self.repo(self.root / "repo") / "notes.md"
        for kind in ("soft", "hard"):
            for target, args in self.each_save():
                with self.subTest(kind=kind, target=target.name):
                    outside.write_text("{}")
                    target.unlink(missing_ok=True)
                    target.symlink_to(outside) if kind == "soft" else os.link(outside, target)
                    r = self.run_script(*args)
                    if kind == "soft":
                        self.assertNotEqual(r.returncode, 0)
                    self.assertEqual(outside.read_text(), "{}")
                    target.unlink()

    def test_a_hard_linked_log_elsewhere_is_never_changed(self):
        self.assertEqual(self.write(), 0)
        log = next((self.d / "_intake-log").iterdir())
        outside = self.repo(self.root / "repo") / "log.md"
        os.link(log, outside)
        before = outside.read_bytes()
        self.assertEqual(self.write(), 0)
        self.assertEqual(outside.read_bytes(), before)
        self.assertNotEqual(log.read_bytes(), before)

    def commands(self, slug):
        return (("start", slug), ("check", slug), ("gap", slug, "x"), ("write", slug, "site.md", str(self.new)))

    def refused(self, args, code=1):
        r = self.run_script(*args)
        self.assertEqual(r.returncode, code, r.stderr)
        self.assertNotIn("Traceback", r.stderr)
        self.assertTrue(r.stderr.strip())

    def test_a_linked_client_folder_is_refused_and_untouched(self):
        outside = self.root / "someone"
        outside.mkdir()
        os.chmod(outside, 0o755)
        (outside / "_gaps.md").write_text("person note\n")
        (self.root / "linked").symlink_to(outside)
        for args in self.commands("linked"):
            with self.subTest(args[0]):
                self.refused(args)
                self.assertEqual([p.name for p in outside.iterdir()], ["_gaps.md"])
                self.assertEqual((outside / "_gaps.md").read_text(), "person note\n")
                self.assertEqual(outside.stat().st_mode & 0o777, 0o755)

    def test_linked_or_wrong_kind_subfolders_are_refused(self):
        outside = self.root / "someone"
        outside.mkdir()
        for name in ("assets", "_intake-log"):
            for make in (lambda p: p.symlink_to(outside), lambda p: p.write_text("a file")):
                make(self.d / name)
                for args in self.commands("newco"):
                    with self.subTest(name=name, cmd=args[0]):
                        self.refused(args)
                (self.d / name).unlink()
        self.assertEqual(list(outside.iterdir()), [])
        self.assertEqual(list(self.d.iterdir()), [])

    def test_repositories_are_refused(self):
        for mark in (".git", ".hg", ".svn"):
            for where in (self.root, self.d, self.d / "_intake-log", self.d / "assets"):
                (where / mark).mkdir(parents=True)
                for args in (*self.commands("newco"), *([("start", "fresh")] if where == self.root else [])):
                    with self.subTest(mark=mark, where=where.name, cmd=args[:2]):
                        self.refused(args)
                (where / mark).rmdir()
                if where not in (self.root, self.d):
                    where.rmdir()
        self.assertEqual(list(self.d.iterdir()), [])
        self.assertFalse((self.root / "fresh").exists())

    def test_without_git_nothing_is_written(self):
        r = subprocess.run([sys.executable, str(SCRIPT), "start", "fresh"], capture_output=True, text=True,
                           env={"CLIENT_ROOT": str(self.root), "PATH": str(self.root / "empty")})
        self.assertEqual(r.returncode, 1)
        self.assertNotIn("Traceback", r.stderr)
        self.assertFalse((self.root / "fresh").exists())

    def test_only_start_creates_a_client(self):
        for args in self.commands("typo")[1:]:
            with self.subTest(args[0]):
                self.refused(args, 2)
                self.assertFalse((self.root / "typo").exists())

    def test_bad_input_is_named_and_writes_nothing(self):
        bad = self.root / "bad.md"
        bad.write_bytes(b"\xff")
        for args in (("gap", "newco", ""), ("gap", "newco", " \n"), ("start", "../newco"), ("start", "New Co"), ("start", ""),
                     ("write", "newco", "site.md", str(self.root / "absent.md")), ("write", "newco", "site.md", str(bad))):
            with self.subTest(args):
                self.refused(args, 2)
        self.assertEqual(list(self.d.iterdir()), [])

    def test_damaged_state_stops_the_run(self):
        for text in ("{", "[]", "3"):
            (self.d / ".intake-state.json").write_text(text)
            for args in self.commands("newco"):
                with self.subTest(text=text, cmd=args[0]):
                    self.refused(args)
        self.assertEqual([p.name for p in self.d.iterdir()], [".intake-state.json"])

    def test_a_file_in_another_encoding_is_kept(self):
        (self.d / "site.md").write_bytes(b"caf\xe9\n")
        (self.d / "_gaps.md").write_bytes(b"caf\xe9\n")
        self.assertEqual(self.write(), 1)
        self.assertEqual((self.d / "site.md").read_bytes(), b"caf\xe9\n")
        self.assertEqual(self.run_script("gap", "newco", "x").returncode, 0)
        self.assertTrue((self.d / "_gaps.md").read_bytes().startswith(b"caf\xe9\n- x"))

    def test_one_bad_path_stops_the_run_before_any_change(self):
        self.assertEqual(self.run_script("start", "newco").returncode, 0)
        log = self.d / "_intake-log"
        log.mkdir(exist_ok=True)
        today = log / f"{datetime.date.today():%Y-%m-%d}.md"
        elsewhere = self.root / "elsewhere.md"
        elsewhere.write_text("person\n")
        for p in (today, self.d / "_gaps.md", self.d / "voice.md"):
            for make in (lambda: p.mkdir(), lambda: p.symlink_to(elsewhere)):
                kept = p.read_bytes() if p.exists() else None
                p.unlink(missing_ok=True)
                make()
                before = {f: (self.d / f).read_bytes() for f in ("site.md", ".intake-state.json")}
                for args in self.commands("newco"):
                    with self.subTest(p=p.name, cmd=args[0]):
                        self.refused(args)
                        self.assertEqual(before, {f: (self.d / f).read_bytes() for f in before})
                p.unlink() if p.is_symlink() else p.rmdir()
                if kept is not None:
                    p.write_bytes(kept)
        self.assertEqual(elsewhere.read_text(), "person\n")

    def test_a_file_a_person_removed_stays_removed(self):
        self.assertEqual(self.write(), 0)
        (self.d / "site.md").unlink()
        self.assertEqual(self.write(), 1)
        self.assertFalse((self.d / "site.md").exists())
        self.assertIn("site.md", self.run_script("check", "newco").stdout)

    def test_a_new_client_root_is_private(self):
        r = subprocess.run([sys.executable, str(SCRIPT), "start", "newco"], capture_output=True, text=True,
                           env={**os.environ, "CLIENT_ROOT": str(self.root / "fresh-root")})
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual((self.root / "fresh-root").stat().st_mode & 0o777, 0o700)


if __name__ == "__main__":
    unittest.main()

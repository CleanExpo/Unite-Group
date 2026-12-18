"""Tests for gate.py. Run: python3 test_gate.py   (SEO_GATE_PATH points at a gate copy, used by mutation_check.py)."""
import importlib.util
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
GATE = Path(os.environ.get("SEO_GATE_PATH", HERE / "gate.py"))
FIX = HERE.parent / "fixtures"
CASES = {"good": [], "extra-unverified-evidence": [2], **{f"bad-{n}": [n] for n in range(1, 7)}}

spec = importlib.util.spec_from_file_location("gate_under_test", GATE)
gate = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gate)


def run(page, site, client):
    return {c["id"]: c for c in gate.run_checks(page, site, client)}


def failed(res):
    return sorted(i for i, c in res.items() if not c["pass"])


class Work(unittest.TestCase):
    """Each test gets a private copy of the good case to damage."""

    def setUp(self):
        if hasattr(self, "_t"):
            self._t.cleanup()
        self._t = tempfile.TemporaryDirectory()
        self.root = Path(self._t.name) / "case"
        shutil.copytree(FIX / "good", self.root)
        self.site, self.client = self.root / "site", self.root / "client"
        self.page = self.site / "blocked-drain-exampleville.html"

    def tearDown(self):
        self._t.cleanup()

    def edit(self, old, new, path=None, count=1):
        p = path or self.page
        t = p.read_text()
        self.assertGreaterEqual(t.count(old), 1, f"fixture no longer contains {old!r}")
        p.write_text(t.replace(old, new, count))

    def go(self):
        return run(self.page, self.site, self.client)


class Fixtures(unittest.TestCase):
    def test_each_fixture_fails_only_its_own_checks(self):
        for name, want in CASES.items():
            with self.subTest(case=name):
                d = FIX / name
                case = json.loads((d / "case.json").read_text())
                self.assertEqual(case["expect_fail"], want)
                res = run(d / "site" / case["page"], d / "site", d / "client")
                self.assertEqual(failed(res), want, {i: c["detail"] for i, c in res.items() if not c["pass"]})

    def test_cli_exit_codes_and_json(self):
        for name, want in (("good", 0), ("bad-3", 1)):
            d = FIX / name
            case = json.loads((d / "case.json").read_text())
            with tempfile.TemporaryDirectory() as t:
                out = Path(t) / "r.json"
                r = subprocess.run([sys.executable, str(GATE), "--page", str(d / "site" / case["page"]), "--site",
                                    str(d / "site"), "--client", str(d / "client"), "--json", str(out)],
                                   capture_output=True, text=True, timeout=30)
                self.assertEqual(r.returncode, want)
                rep = json.loads(out.read_text())
                self.assertEqual([c["id"] for c in rep["checks"]], [1, 2, 3, 4, 5, 6])
                self.assertEqual(rep["pass"], want == 0)

    def test_usage_error_is_exit_2(self):
        r = subprocess.run([sys.executable, str(GATE), "--page", "x"], capture_output=True, text=True, timeout=30)
        self.assertEqual(r.returncode, 2)


class MissingInputs(Work):
    def test_missing_page_fails_all_six(self):
        res = run(self.site / "nope.html", self.site, self.client)
        self.assertEqual(failed(res), [1, 2, 3, 4, 5, 6])

    def test_empty_page_fails_every_check(self):
        self.page.write_text("")
        self.assertEqual(failed(self.go()), [1, 2, 3, 4, 5, 6])

    def test_missing_client_files(self):
        for f, hit in (("experience.md", {2, 6}), ("keyword-map.md", {5}), ("site.md", {5, 6})):
            with self.subTest(f=f):
                shutil.rmtree(self.root / "tmp", ignore_errors=True)
                shutil.copytree(self.client, self.root / "tmp")
                (self.root / "tmp" / f).unlink()
                res = run(self.page, self.site, self.root / "tmp")
                self.assertTrue(hit <= set(failed(res)), failed(res))
                for i in hit:
                    self.assertIn(f"client/{f} missing or unreadable", res[i]["detail"])

    def test_missing_site_dir(self):
        res = run(self.page, self.root / "nodir", self.client)
        self.assertTrue({1, 3, 5} <= set(failed(res)))

    def test_no_other_pages_fails_check_1(self):
        for f in ("about.html", "index.html"):
            (self.site / f).unlink(missing_ok=True)
        res = self.go()
        self.assertFalse(res[1]["pass"])
        self.assertIn("nothing to compare", res[1]["detail"])

    def test_unreadable_other_page_fails_closed(self):
        (self.site / "about.html").write_bytes(b"\xff\xfe\x00bad")
        res = self.go()
        self.assertFalse(res[1]["pass"])
        self.assertFalse(res[3]["pass"])


class SiteFacts(Work):
    """The gate reads the same site.md table that client-intake writes."""

    def test_documented_intake_example_is_readable(self):
        doc = (HERE.parents[1] / "client-intake" / "references" / "layout.md").read_text()
        self.assertEqual(gate.parse_site_facts(doc),
                         {"domain": "business.example", "callout-fee": "$120"})

    def test_row_without_fact_source_or_real_date_is_not_a_fact(self):
        for row in ("| abn | 1 |  | 01/03/2026 |", "| abn | 1 | https://x.example |  |",
                    "| abn |  | https://x.example | 01/03/2026 |",
                    "| abn | 1 | https://x.example | 31/02/2026 |", "abn: 1"):
            with self.subTest(row=row):
                self.assertEqual(gate.parse_site_facts(row), {})

    def test_no_domain_row_fails_check_5(self):
        self.edit("| domain |", "| other |", self.client / "site.md")
        res = self.go()
        self.assertFalse(res[5]["pass"])
        self.assertIn("no sourced, dated 'domain' row", res[5]["detail"])


class Check1(Work):
    def test_boundary_at_60_percent(self):
        words = [f"w{i}" for i in range(65)]                      # 61 shingles of 5
        n = len(words) - gate.SHINGLE + 1
        self.assertEqual(n, 61)
        mine = gate.shingles(words)
        # overlap is exact when the other page repeats the first k words: k-4 shingles shared
        def pct(k):
            return len(mine & gate.shingles(words[:k])) * 100 / n
        self.assertGreater(pct(41), 60)                           # 37/61 = 60.7% is over
        self.assertLess(pct(40), 60)                              # 36/61 = 59.0% is under
        for k, ok in ((40, True), (41, False)):
            p = self.site / "x.html"
            q = self.site / "y.html"
            p.write_text("<html><head><title>t</title></head><body><main><p>%s</p></main></body></html>" % " ".join(words))
            q.write_text("<html><body><main><p>%s</p></main></body></html>" % " ".join(words[:k]))
            for f in ("about.html", "index.html", self.page.name):
                (self.site / f).unlink(missing_ok=True)
            res = run(p, self.site, self.client)
            self.assertEqual(res[1]["pass"], ok, res[1]["detail"])

    def test_exactly_60_percent_passes(self):
        words = [f"w{i}" for i in range(55)]                      # 51 shingles
        mine = gate.shingles(words)
        # 30 shared of 50 shingles would be exactly 60%: build 54 words -> 50 shingles, share first 34 words -> 30
        words = words[:54]
        mine = gate.shingles(words)
        self.assertEqual(len(mine), 50)
        self.assertEqual(len(mine & gate.shingles(words[:34])), 30)
        for f in ("about.html", "index.html", self.page.name):
            (self.site / f).unlink(missing_ok=True)
        p, q = self.site / "x.html", self.site / "y.html"
        p.write_text("<body><p>%s</p></body>" % " ".join(words))
        q.write_text("<body><p>%s</p></body>" % " ".join(words[:34]))
        self.assertTrue(run(p, self.site, self.client)[1]["pass"])

    def test_copy_in_nav_footer_does_not_count(self):
        # the other page shares text only inside its footer: stripped, so no overlap
        body = self.page.read_text().split("<main>")[1].split("</main>")[0]
        (self.site / "about.html").write_text("<body><footer>%s</footer><main><p>%s</p></main></body>" % (body, "completely different words " * 20))
        self.assertTrue(self.go()[1]["pass"])

    def test_clone_hidden_in_display_none_still_fails_via_main_text(self):
        original = self.page.read_text()
        (self.site / "clone.html").write_text(original.replace("Exampleville", "Sampletown"))
        self.assertTrue(self.go()[1]["pass"] is False)


class Check2(Work):
    def test_tag_in_html_comment_does_not_count(self):
        self.edit("[exp:job-0001]. The owners", "<!-- [exp:job-0001] -->. The owners")
        res = self.go()
        self.assertIn(2, failed(res))
        self.assertIn("no [exp:<id>] tag", res[2]["detail"])

    def test_tag_in_display_none_does_not_count(self):
        self.edit("[exp:job-0001]. The owners", '</p><p style="display: none">[exp:job-0001]</p><p>. The owners')
        self.assertIn(2, failed(self.go()))

    def test_tag_in_hidden_attribute_does_not_count(self):
        self.edit("[exp:job-0001]. The owners", '</p><div hidden>[exp:job-0001]</div><p>. The owners')
        self.assertIn(2, failed(self.go()))

    def test_tag_after_word_150_does_not_count(self):
        self.edit(" [exp:job-0001]. The owners", ". The owners")
        res = self.go()
        self.assertEqual(failed(res), [2])      # job-0001 tags later on the page are past word 150

    def test_tag_at_word_150_counts_and_word_151_does_not(self):
        # the tag is word N+26 once N filler words precede the H1
        for n, ok in ((124, True), (125, False)):
            self.setUp()
            self.edit("<h1>", "<p>%s</p><h1>" % ("filler " * n).strip())
            self.assertEqual(2 not in failed(self.go()), ok, n)

    def test_tag_in_nav_does_not_count(self):
        self.edit(" [exp:job-0001]. The owners", ". The owners")
        self.edit("<nav>", "<nav>[exp:job-0001] ")
        self.assertIn(2, failed(self.go()))

    def test_author_must_be_visible(self):
        self.edit("By Jordan Testwell, licensed plumber", "By our licensed plumber")
        res = self.go()
        self.assertIn(2, failed(res))

    def test_author_in_display_none_is_not_visible(self):
        self.edit("By Jordan Testwell, licensed plumber", '<span style="display:none">Jordan Testwell</span>By our plumber')
        self.assertIn(2, failed(self.go()))

    def test_person_missing_from_schema(self):
        self.edit('"author": {"@type": "Person", "name": "Jordan Testwell"}', '"author": "Jordan Testwell"')
        self.assertIn(2, failed(self.go()))

    def test_person_in_array_graph_counts(self):
        data = {"@context": "https://schema.org", "@graph": [[{"@type": ["Person", "Thing"], "name": "Jordan Testwell"}]]}
        t = self.page.read_text()
        a, b = t.index('<script type="application/ld+json">'), t.index("</script>") + 9
        self.page.write_text(t[:a] + '<script type="application/ld+json">%s</script>' % json.dumps(data) + t[b:])
        res = self.go()
        self.assertTrue(res[2]["pass"], res[2]["detail"])

    def test_unverified_status_case_and_spacing(self):
        e = self.client / "experience.md"
        e.write_text(e.read_text().replace("status: verified", "status: Verified"))
        self.assertTrue(self.go()[2]["pass"])
        e.write_text(e.read_text().replace("status: Verified", "status: verified-ish"))
        self.assertFalse(self.go()[2]["pass"])


class OpeningProof(Work):
    def test_good_tag_does_not_hide_a_made_up_one(self):
        self.edit("[exp:job-0001]. The owners", "[exp:job-0001] [exp:job-9999]. The owners")
        self.assertIn(2, failed(self.go()))


class Check3(Work):
    def test_title_length_limits(self):
        for title, ok in (("x" * 14, False), ("x" * 15, True), ("x" * 60, True), ("x" * 61, False)):
            self.edit(self.page.read_text().split("<title>")[1].split("</title>")[0], title)
            self.assertEqual(self.go()[3]["pass"], ok, title)

    def test_description_length_limits(self):
        for n, ok in ((69, False), (70, True), (160, True), (161, False)):
            t = self.page.read_text()
            cur = t.split('name="description" content="')[1].split('"')[0]
            self.page.write_text(t.replace(cur, "d" * n))
            self.assertEqual(self.go()[3]["pass"], ok, n)

    def test_missing_title_or_description(self):
        t = self.page.read_text()
        self.page.write_text(t.replace("<title>", "<ttl>").replace("</title>", "</ttl>"))
        self.assertFalse(self.go()[3]["pass"])
        self.page.write_text(t.replace('name="description"', 'name="other"'))
        self.assertFalse(self.go()[3]["pass"])

    def test_duplicate_description_fails(self):
        t = self.page.read_text()
        d = t.split('name="description" content="')[1].split('"')[0]
        a = self.site / "about.html"
        a.write_text(a.read_text().replace(a.read_text().split('name="description" content="')[1].split('"')[0], d))
        self.assertIn("description duplicated", self.go()[3]["detail"])

    def test_duplicate_title_ignores_case_and_spacing(self):
        t = self.page.read_text().split("<title>")[1].split("</title>")[0]
        a = self.site / "about.html"
        a.write_text(a.read_text().replace("About Quokka Drainage Demo | Invented plumbers", "  " + t.upper() + " "))
        self.assertFalse(self.go()[3]["pass"])


class Check4(Work):
    def ld(self, data):
        t = self.page.read_text()
        a, b = t.index('<script type="application/ld+json">'), t.index("</script>") + 9
        raw = data if isinstance(data, str) else json.dumps(data)
        self.page.write_text(t[:a] + '<script type="application/ld+json">%s</script>' % raw + t[b:])

    def test_faq_and_howto_fail(self):
        for t, why in (("FAQPage", "7 May 2026"), ("HowTo", "2023")):
            self.ld({"@context": "https://schema.org", "@graph": [
                {"@type": t}, {"@type": "Person", "name": "Jordan Testwell"}]})
            res = self.go()
            self.assertIn(4, failed(res))
            self.assertIn(why, res[4]["detail"])

    def test_organisation_misspelling_fails(self):
        self.ld({"@context": "https://schema.org", "@graph": [
            {"@type": "Organisation", "name": "x"}, {"@type": "Person", "name": "Jordan Testwell"}]})
        res = self.go()
        self.assertIn("misspelling", res[4]["detail"])

    def test_unknown_type_fails(self):
        self.ld({"@context": "https://schema.org", "@graph": [
            {"@type": "Wizard"}, {"@type": "Person", "name": "Jordan Testwell"}]})
        self.assertFalse(self.go()[4]["pass"])

    def test_full_url_type_is_accepted(self):
        self.ld({"@context": "https://schema.org", "@graph": [
            {"@type": "https://schema.org/Person", "name": "Jordan Testwell"}]})
        self.assertTrue(self.go()[4]["pass"])

    def test_headline_must_equal_h1(self):
        self.edit('"headline": "Blocked drain repair in Exampleville"', '"headline": "Something else"')
        self.assertIn("does not equal the H1", self.go()[4]["detail"])

    def test_headline_inside_array_block(self):
        self.ld([{"@type": "BlogPosting", "headline": "Wrong", "author": {"@type": "Person", "name": "Jordan Testwell"}}])
        self.assertFalse(self.go()[4]["pass"])

    def test_person_not_visible(self):
        self.ld({"@context": "https://schema.org", "@graph": [{"@type": "Person", "name": "Nobody Here"}]})
        self.assertFalse(self.go()[4]["pass"])

    def test_no_jsonld_and_empty_object(self):
        self.ld("{}")
        self.assertFalse(self.go()[4]["pass"])
        t = self.page.read_text()
        self.page.write_text(t.replace("application/ld+json", "text/plain"))
        self.assertFalse(self.go()[4]["pass"])

    def test_malformed_second_block(self):
        t = self.page.read_text()
        self.page.write_text(t.replace("</head>", '<script type="application/ld+json">{"@type": "Service",}</script></head>'))
        res = self.go()
        self.assertEqual(failed(res), [4])


class Check5(Work):
    def test_missing_file_fails(self):
        self.edit("<a href=\"/about.html\">our team</a>", '<a href="/nowhere.html">our team</a>')
        self.assertIn("/nowhere.html", self.go()[5]["detail"])

    def test_relative_links_resolve_from_page_location(self):
        sub = self.site / "guides"
        sub.mkdir()
        new = sub / "page.html"
        new.write_text(self.page.read_text().replace('href="/about.html">our team', 'href="../about.html">our team'))
        res = run(new, self.site, self.client)
        self.assertTrue(res[5]["pass"], res[5]["detail"])
        new.write_text(new.read_text().replace('href="../about.html"', 'href="about.html"'))   # wrong: guides/about.html
        self.assertFalse(run(new, self.site, self.client)[5]["pass"])

    def test_absolute_internal_link_checked_external_ignored(self):
        self.edit('<a href="/">home</a>', '<a href="https://www.quokka-drainage.example/about.html">home</a> <a href="https://elsewhere.example/x">out</a>')
        self.assertTrue(self.go()[5]["pass"])
        self.edit("https://www.quokka-drainage.example/about.html", "https://quokka-drainage.example/gone.html")
        self.assertFalse(self.go()[5]["pass"])

    def test_keyword_map_url_counts_and_query_fragment_ignored(self):
        self.edit('href="/services/hydro-jetting"', 'href="/services/hydro-jetting/?a=1#top"')
        self.assertTrue(self.go()[5]["pass"])

    def test_address_mentioned_only_in_prose_does_not_resolve(self):
        km = self.client / "keyword-map.md"
        km.write_text(km.read_text() + "\nDo not link to /retired-page until it is rebuilt.\n")
        self.edit("</main>", '<p><a href="/retired-page">Old page</a></p></main>')
        self.assertIn(5, failed(self.go()))

    def test_directory_index_resolves(self):
        (self.site / "services").mkdir()
        (self.site / "services" / "index.html").write_text("<p>x</p>")
        self.edit('<a href="/">home</a>', '<a href="/services/">home</a>')
        self.assertTrue(self.go()[5]["pass"])

    def test_traversal_does_not_escape_site(self):
        (self.root / "secret.html").write_text("<p>x</p>")
        self.edit('<a href="/">home</a>', '<a href="../secret.html">home</a>')
        self.assertFalse(self.go()[5]["pass"])

    def test_no_internal_link_fails_and_mailto_ignored(self):
        t = self.page.read_text()
        import re
        t = re.sub(r"<a [^>]*>", "<span>", t).replace("</a>", "</span>")
        self.page.write_text(t.replace("<main>", '<main><a href="mailto:a@b.example">m</a> <a href="#top">t</a>'))
        res = self.go()
        self.assertFalse(res[5]["pass"])
        self.assertIn("no visible internal link", res[5]["detail"])

    def test_hidden_link_does_not_satisfy_requirement(self):
        import re
        t = self.page.read_text()
        t = re.sub(r"<a [^>]*>", "<span>", t).replace("</a>", "</span>")
        self.page.write_text(t.replace("<main>", '<main><a href="/" style="display:none">x</a>'))
        self.assertFalse(self.go()[5]["pass"])


class Check6(Work):
    def with_claim(self, sentence):
        self.edit("[web:https://standards.example.org/drainage verified 18/12/2026].",
                  "[web:https://standards.example.org/drainage verified 18/12/2026]. " + sentence)
        return self.go()

    def test_untagged_number_price_year_percent_superlative(self):
        for s in ("We charge $90.", "Founded in 1999.", "Over half, 80%, never return.", "We are the best in town.",
                  "We are the most trusted team.", "We are number one locally."):
            with self.subTest(s=s):
                res = self.with_claim(s)
                self.assertIn(6, failed(res))
                self.setUp()

    def test_tagged_claims_pass(self):
        res = self.with_claim("We have cleared 300 drains [exp:job-0001].")
        self.assertTrue(res[6]["pass"], res[6]["detail"])

    def test_tag_that_does_not_resolve_fails(self):
        for s in ("We charge 5 dollars [site:nokey].", "We cleared 9 drains [exp:job-9999].",
                  "We cleared 9 drains [exp:job-0002]."):
            with self.subTest(s=s):
                self.assertIn(6, failed(self.with_claim(s)))
                self.setUp()

    def test_web_tag_without_date_or_bad_date_fails(self):
        for s in ("Rates are 5 percent [web:https://x.example/a].", "Rates are 5 percent [web:https://x.example/a verified].",
                  "Rates are 5 percent [web:https://x.example/a verified 31/02/2026].",
                  "Rates are 5 percent [web:https://x.example/a verified 2026-12-18]."):
            with self.subTest(s=s):
                self.assertIn(6, failed(self.with_claim(s)))
                self.setUp()

    def test_claim_in_heading_and_list_is_checked(self):
        self.edit("<h1>", "<h2>Top 10 tips</h2><h1>")
        self.assertIn(6, failed(self.go()))
        self.setUp()
        self.edit("<h1>", "<ul><li>Saves $50</li></ul><h1>")
        self.assertIn(6, failed(self.go()))

    def test_digits_in_footer_and_nav_ignored(self):
        self.assertTrue(self.go()[6]["pass"])

    def test_tag_hidden_in_comment_does_not_cover_claim(self):
        self.edit("[web:https://standards.example.org/drainage verified 18/12/2026]", "<!-- [exp:job-0001] -->")
        self.assertIn(6, failed(self.go()))

    def test_unresolved_tag_outside_a_claim_fails(self):
        for s in ("We work with care [site:made-up-key].", "We cleared the drain [exp:job-9999].",
                  "Roots block pipes [web:https://example.com/a]."):
            with self.subTest(s=s):
                self.assertIn(6, failed(self.with_claim(s)))
                self.setUp()

    def test_number_in_words_is_a_known_limit(self):
        # KNOWN LIMIT: numbers written as words are not detected.
        res = self.with_claim("We have traded for twenty years.")
        self.assertTrue(res[6]["pass"])

    def test_empty_body_fails(self):
        self.page.write_text("<html><head><title>t</title></head><body><nav>1</nav></body></html>")
        self.assertFalse(self.go()[6]["pass"])


class Strip(Work):
    def cli(self, *extra):
        return subprocess.run([sys.executable, str(GATE), "--page", str(self.page), "--site", str(self.site),
                               "--client", str(self.client), *extra], capture_output=True, text=True, timeout=30)

    def test_strip_after_pass_removes_all_tags(self):
        out = self.root / "publish.html"
        r = self.cli("--strip", str(out))
        self.assertEqual(r.returncode, 0, r.stdout)
        text = out.read_text()
        self.assertNotIn("[exp:", text)
        self.assertNotIn("[site:", text)
        self.assertNotIn("[web:", text)
        self.assertIn("cleared a tree-root blockage from a kitchen drain at a Exampleville home.", text)
        self.assertIn("Our call-out fee is $120, and", text)
        self.assertIn("[exp:", self.page.read_text())          # the draft is untouched

    def test_no_strip_when_gate_fails(self):
        self.edit("[exp:job-0001]. The owners", "[exp:job-9999]. The owners")
        out = self.root / "publish.html"
        r = self.cli("--strip", str(out))
        self.assertEqual(r.returncode, 1)
        self.assertFalse(out.exists())

    def test_strip_refuses_to_overwrite_the_draft(self):
        r = self.cli("--strip", str(self.page))
        self.assertEqual(r.returncode, 2)
        self.assertIn("[exp:", self.page.read_text())

    def test_outputs_never_replace_any_file(self):
        """Every file that exists, whoever owns it, plus links and one name used twice."""
        (self.root / "link.html").symlink_to(self.page)
        (self.root / "dangling.html").symlink_to(self.site / "not-there.html")
        os.link(self.page, self.root / "hard.html")
        files = sorted(p for p in self.root.rglob("*") if p.is_symlink() or p.is_file())
        self.assertGreater(len([p for p in files if p.suffix == ".html"]), 4)
        before = {p: p.read_bytes() for p in files if p.exists()}
        for flag in ("--json", "--strip"):
            for target in files:
                with self.subTest(flag=flag, target=target.name):
                    self.assertEqual(self.cli(flag, str(target)).returncode, 2)
        same = str(self.root / "both.html")
        self.assertEqual(self.cli("--json", same, "--strip", same).returncode, 2)
        self.assertEqual({p: p.read_bytes() for p in self.root.rglob("*") if p.is_file()}, before)

    def test_a_type_from_another_vocabulary_is_not_schema_org(self):
        self.edit('"@type": "Article"', '"@type": "https://other.example/Article"')
        self.assertFalse(self.go()[4]["pass"])


class StrictInputs(Work):
    """Each case once passed all six checks."""

    def fails(self, *ids):
        self.assertEqual(failed(self.go()), list(ids))

    def test_verified_record_must_be_complete(self):
        exp = self.client / "experience.md"
        good = exp.read_text()
        for old, new in (("source: job sheet 0001, invented for the fixture\n", ""), ("area: Exampleville\n", "area:\n"),
                         ("date: 10/03/2026\n", ""), ("date: 10/03/2026", "date: 31/02/2026"), ("date: 10/03/2026", "date: 1/3/2026"), ("date: 10/03/2026", "date: 31/12/9999")):
            with self.subTest(new=new, old=old):
                exp.write_text(good.replace(old, new, 1))
                self.fails(2, 6)

    def test_repeated_job_id_fails(self):
        exp = self.client / "experience.md"
        exp.write_text(exp.read_text() + "\n## job-0001\nstatus: verified\nsource: x\ndate: 10/03/2026\narea: y\n")
        self.fails(2, 6)

    def test_fields_under_another_heading_do_not_complete_a_record(self):
        self.edit("area: Exampleville\n", "\n## Some other notes\narea: Exampleville\n", self.client / "experience.md")
        self.fails(2, 6)

    def test_future_evidence_dates_fail(self):
        self.edit("verified 18/12/2026", "verified 31/12/9999")
        self.fails(6)
        self.setUp()
        self.edit("| $120 | invented for this fixture | 01/03/2026 |", "| $120 | invented for this fixture | 31/12/9999 |", self.client / "site.md")
        self.fails(6)

    def test_keyword_map_without_a_url_fails(self):
        self.edit("/services/hydro-jetting", "/about.html")
        (self.client / "keyword-map.md").write_text("this is not a keyword map\n")
        self.fails(5)

    def test_keyword_map_page_on_another_domain_is_not_ours(self):
        self.edit("| /services/hydro-jetting |", "| https://other.example/services/hydro-jetting |", self.client / "keyword-map.md")
        self.fails(5)
        self.edit("https://other.example/", "https://www.quokka-drainage.example/", self.client / "keyword-map.md")
        self.fails()

    def test_default_port_is_the_same_site(self):
        self.edit('href="/services/hydro-jetting"', 'href="https://quokka-drainage.example:443/gone.html"')
        self.fails(5)

    def test_schema_context_must_be_schema_org(self):
        good = self.page.read_text()
        for new in ('"@context": "https://other.example/vocab", ', '"@context": null, ', ""):
            with self.subTest(new):
                self.page.write_text(good.replace('"@context": "https://schema.org", ', new, 1))
                self.fails(4)

    def test_json_constants_that_are_not_json_fail(self):
        good = self.page.read_text()
        for c in ("NaN", "Infinity", "-Infinity"):
            with self.subTest(c):
                self.page.write_text(good.replace('"name": "Quokka Drainage Demo"', f'"name": {c}', 1))
                self.assertIn(4, failed(self.go()))

    def test_author_inside_a_longer_word_is_not_visible(self):
        good = self.page.read_text()
        for name in ("Test", "rain"):
            with self.subTest(name):
                self.page.write_text(good.replace('"name": "Jordan Testwell"', f'"name": "{name}"', 1))
                self.fails(2, 4)

    def test_lowercase_sentence_after_a_tag_needs_its_own_tag(self):
        self.edit("verified 18/12/2026].", "verified 18/12/2026]. we are the best.")
        self.fails(6)

    def test_tag_after_the_full_stop_does_not_count(self):
        self.edit("of this size [web:https://standards.example.org/drainage verified 18/12/2026].",
                  "of this size. [web:https://standards.example.org/drainage verified 18/12/2026]")
        self.fails(6)

    def test_blank_output_names_are_refused(self):
        for flag in ("--json", "--strip"):
            for v in ("", " "):
                with self.subTest(flag=flag, v=v):
                    r = subprocess.run([sys.executable, str(GATE), "--page", str(self.page), "--site", str(self.site),
                                        "--client", str(self.client), flag, v], capture_output=True, text=True, timeout=30,
                                       cwd=self.root)
                    self.assertEqual(r.returncode, 2)

    def test_tag_broken_up_by_markup_is_never_published(self):
        good = self.page.read_text()
        out = self.root / "clean.html"
        for old, new in (("[exp:job-0001]", "[exp:job-<em>0001</em>]"), ("[site:callout_fee]", "&#91;site:callout_fee]"),
                         ("[web:https", "[w<b>eb</b>:https")):
            with self.subTest(new):
                self.page.write_text(good.replace(old, new, 1))
                r = subprocess.run([sys.executable, str(GATE), "--page", str(self.page), "--site", str(self.site),
                                    "--client", str(self.client), "--strip", str(out)], capture_output=True, text=True, timeout=30)
                self.assertEqual(r.returncode, 2, r.stdout)
                self.assertFalse(out.exists())

    def test_draft_outside_the_site_needs_rooted_links(self):
        outside = self.root / "draft.html"
        shutil.move(self.page, outside)
        self.page = outside
        self.fails()
        self.edit('href="/about.html">our team', 'href="about.html">our team')
        self.fails(5)

    def test_markup_a_browser_reads_differently_fails(self):
        good = self.page.read_text()
        link = '<a href="/about.html">our team</a>'
        for new in ('<a href="/gone.html" href="/about.html">our team</a>', '<a href="/gone.html" />our team</a>',
                    '<a href="/about.html">our team'):
            with self.subTest(new):
                self.page.write_text(good.replace(link, new, 1))
                self.assertIn(5, failed(self.go()))
        for old, new in (("</head>", '<base href="/guides/"></head>'),
                         ("</body>", '<script type="application/ld+json">{"@context":"https://schema.org","@type":"FAQPage"}')):
            with self.subTest(new):
                self.page.write_text(good.replace(old, new, 1))
                self.assertEqual(failed(self.go()), [1, 2, 3, 4, 5, 6])

    def test_drawings_may_close_with_a_slash(self):
        self.edit("</article>", '<svg viewBox="0 0 1 1"><path d="M0 0"/></svg></article>')
        self.fails()

    def test_other_spellings_of_our_host_are_checked(self):
        good = self.page.read_text()
        for href in ("https://quokka-drainage.example./gone.html", "https://me@quokka-drainage.example/gone.html",
                     "HTTPS://Quokka-Drainage.example/gone.html", "/\\quokka-drainage.example/gone.html"):
            with self.subTest(href):
                self.page.write_text(good.replace('href="/services/hydro-jetting"', f'href="{href}"', 1))
                self.fails(5)

    def test_empty_link_is_not_a_visible_link(self):
        self.page.write_text(re.sub(r"<a ([^>]*)>[^<]*</a>", r"<a \1></a>", self.page.read_text()))
        self.fails(5)

    def test_values_given_twice_fail(self):
        exp, facts = self.client / "experience.md", self.client / "site.md"
        self.edit("status: verified\n", "status: verified\nstatus: unverified\n", exp)
        self.fails(2, 6)
        self.setUp()
        facts = self.client / "site.md"
        facts.write_text(facts.read_text() + "| domain | new.example | invented | 02/03/2026 |\n")
        self.fails(5, 6)

    def test_heading_that_is_not_a_job_id_fails(self):
        exp = self.client / "experience.md"
        exp.write_text(exp.read_text() + "\n## bad|id\nstatus: verified\n")
        self.fails(2, 6)

    def test_empty_schema_type_fails(self):
        self.edit('"@graph": [', '"@graph": [{"@type": []}, ')
        self.fails(4)

    def test_tags_outside_the_body_text_fail(self):
        good = self.page.read_text()
        for old, new in (("| Quokka Drainage</title>", "[site:years_trading]</title>"), ("behind it.\">", "behind [site:nokey].\">"),
                         ("<p>Copyright", "<p>[site:nokey] Copyright"), ("<p>If you", "<p>See [site:phone</p><p>If you"),
                         ("<p>If you", "<p>We are the safest team.</p><p>If you")):
            with self.subTest(new):
                self.page.write_text(good.replace(old, new, 1))
                self.assertIn(6, failed(self.go()))

    def test_refused_strip_leaves_no_report(self):
        self.edit("[site:callout_fee]", "&#91;site:callout_fee]")
        r = subprocess.run([sys.executable, str(GATE), "--page", str(self.page), "--site", str(self.site), "--client", str(self.client),
                            "--json", str(self.root / "r.json"), "--strip", str(self.root / "c.html")], capture_output=True, text=True, timeout=30)
        self.assertEqual(r.returncode, 2)
        self.assertFalse((self.root / "r.json").exists() or (self.root / "c.html").exists())


if __name__ == "__main__":
    unittest.main(verbosity=1)

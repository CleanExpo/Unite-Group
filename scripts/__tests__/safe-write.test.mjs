// UNI-3433: one owner for every write the client website tool makes. Kind: "private client material
// is written through a symlink (or hard link) into a git work tree". Round 3, later rounds and round 7
// each found a writer with the same hole, so the design change is a single write module that never follows a
// link, and a check that no other module writes. These tests attack each writer through its public
// function and assert on the artefact: the fake repository must be byte-for-byte unchanged.
import assert from 'node:assert/strict';
import {
  existsSync, linkSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { ingest } from '../website/lib/images.mjs';
import { privateRoot, publicRoot } from '../website/lib/safe-write.mjs';
import { applyRedirects, wpExport } from '../website/lib/wordpress.mjs';
import { draftEmail, liveCheck, newProject, note, offboard } from '../website/lib/workspace.mjs';

const NOW = new Date('2026-11-16T01:00:00Z');
const SLUG = 'sample-cafe';

function sandbox() {
  const base = mkdtempSync(join(tmpdir(), 'safe-write-'));
  const ctx = { clientRoot: join(base, 'client-projects'), sitesDir: join(base, 'sites') };
  mkdirSync(ctx.sitesDir);
  // A stand-in for the public monorepo: anything written here would be committed.
  const repo = join(base, 'repo');
  mkdirSync(join(repo, '.git'), { recursive: true });
  writeFileSync(join(repo, 'tracked.txt'), 'tracked\n');
  return { base, ctx, repo, cleanup: () => rmSync(base, { recursive: true, force: true }) };
}

function scaffold(ctx) {
  return newProject(ctx, { slug: SLUG, name: 'Sample Cafe', domain: 'samplecafe.com.au', host: 'vercel', contactName: 'Alex', now: NOW });
}

// Every path under dir with its bytes (links recorded as links, never followed).
function snapshot(dir) {
  const out = {};
  const walk = (d, rel) => {
    for (const e of readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = join(d, e.name);
      const key = rel ? `${rel}/${e.name}` : e.name;
      if (e.isSymbolicLink()) out[key] = 'LINK';
      else if (e.isDirectory()) { out[key] = 'DIR'; walk(full, key); } else out[key] = readFileSync(full).toString('base64');
    }
  };
  walk(dir, '');
  return out;
}

// Runs the writer; a refusal and a write that lands safely elsewhere are both acceptable, a write into
// the repository is not. Returns the error, if any.
async function attempt(fn) {
  try {
    await fn();
    return null;
  } catch (err) {
    return err;
  }
}

function jpeg(seed = 0x11) {
  return Buffer.from([
    0xff, 0xd8, 0xff, 0xdb, 0x00, 0x04, 0x01, 0x02, 0xff, 0xda, 0x00, 0x04, 0x03, 0x04, seed, 0x22, 0xff, 0xd9,
  ]);
}

function wpSite() {
  const pages = [{ id: 1, slug: 'about', link: 'https://old.example/about/', title: { rendered: 'About' }, type: 'page' }];
  const posts = [{ id: 2, slug: 'news', link: 'https://old.example/2019/05/news/', title: { rendered: 'News' }, type: 'post' }];
  const all = { pages, posts, media: [] };
  return async (url) => {
    const items = all[new URL(url).pathname.split('/').pop()];
    return new Response(JSON.stringify(items), {
      status: 200,
      headers: { 'content-type': 'application/json; charset=UTF-8', 'x-wp-total': String(items.length), 'x-wp-totalpages': '1' },
    });
  };
}

const liveFetch = async (url) => {
  if (url.endsWith('/version.json')) return new Response(JSON.stringify({ sha: 'b'.repeat(40) }), { status: 200, headers: { 'content-type': 'application/json' } });
  return new Response(null, { status: 301, headers: { location: 'https://samplecafe.com.au/' } });
};
const liveGit = (args) => {
  if (args[0] === 'log') return 'a'.repeat(40);
  if (args[0] === 'merge-base') return '';
  throw new Error(`unexpected git ${args.join(' ')}`);
};

// ---------- a linked directory inside the private workspace ----------

test('wp-export refuses an incoming/wordpress folder that is a symlink into a git work tree', async () => {
  const { ctx, repo, cleanup } = sandbox();
  try {
    const { workspace } = scaffold(ctx);
    symlinkSync(repo, join(workspace, 'incoming', 'wordpress'));
    const before = snapshot(repo);
    const err = await attempt(() => wpExport(ctx, { slug: SLUG, url: 'https://old.example/', fetchImpl: wpSite(), now: NOW }));
    assert.ok(err, 'wp-export must refuse');
    assert.deepEqual(snapshot(repo), before);
  } finally {
    cleanup();
  }
});

test('ingest refuses an incoming/done folder that is a symlink into a git work tree, and moves no original', () => {
  const { ctx, repo, cleanup } = sandbox();
  try {
    const { workspace } = scaffold(ctx);
    writeFileSync(join(workspace, 'incoming', 'house.jpg'), jpeg());
    rmSync(join(workspace, 'incoming', 'done'), { recursive: true });
    symlinkSync(repo, join(workspace, 'incoming', 'done'));
    const before = snapshot(repo);
    assert.throws(() => ingest(ctx, { slug: SLUG, select: ['house.jpg'], approvedBy: 'operator', now: NOW }));
    assert.deepEqual(snapshot(repo), before);
    assert.ok(existsSync(join(workspace, 'incoming', 'house.jpg')), 'the original stays where the client put it');
  } finally {
    cleanup();
  }
});

test('email refuses an outgoing/emails folder that is a symlink into a git work tree', () => {
  const { ctx, repo, cleanup } = sandbox();
  try {
    const { workspace } = scaffold(ctx);
    rmSync(join(workspace, 'outgoing', 'emails'), { recursive: true });
    symlinkSync(repo, join(workspace, 'outgoing', 'emails'));
    const before = snapshot(repo);
    assert.throws(() => draftEmail(ctx, { slug: SLUG, kind: 'change-preview', summary: 'Hours', url: 'https://preview.example/', now: NOW }));
    assert.deepEqual(snapshot(repo), before);
  } finally {
    cleanup();
  }
});

// ---------- a linked file inside the private workspace ----------

test('note refuses a NOTES.md that is a symlink to a file in a git work tree', () => {
  const { ctx, repo, cleanup } = sandbox();
  try {
    const { workspace } = scaffold(ctx);
    rmSync(join(workspace, 'NOTES.md'));
    symlinkSync(join(repo, 'tracked.txt'), join(workspace, 'NOTES.md'));
    const before = snapshot(repo);
    assert.throws(() => note(ctx, { slug: SLUG, done: 'Home page', next: 'About page', now: NOW }));
    assert.deepEqual(snapshot(repo), before);
  } finally {
    cleanup();
  }
});

test('note refuses a NOTES.md that is a hard link to a file in a git work tree', () => {
  const { ctx, repo, cleanup } = sandbox();
  try {
    const { workspace } = scaffold(ctx);
    rmSync(join(workspace, 'NOTES.md'));
    linkSync(join(repo, 'tracked.txt'), join(workspace, 'NOTES.md'));
    const before = snapshot(repo);
    assert.throws(() => note(ctx, { slug: SLUG, done: 'Home page', next: 'About page', now: NOW }));
    assert.deepEqual(snapshot(repo), before);
  } finally {
    cleanup();
  }
});

// ---------- a planted link at the temporary name an atomic write uses ----------

test('offboard never writes through a link planted at the old temporary name of project.json', async () => {
  const { ctx, repo, cleanup } = sandbox();
  try {
    const { workspace } = scaffold(ctx);
    symlinkSync(join(repo, 'tracked.txt'), join(workspace, `project.json.tmp-${process.pid}`));
    const before = snapshot(repo);
    await attempt(() => offboard(ctx, { slug: SLUG, now: NOW }));
    assert.deepEqual(snapshot(repo), before);
    assert.ok(lstatSync(join(workspace, 'project.json')).isFile(), 'project.json is still a regular file');
  } finally {
    cleanup();
  }
});

test('live never writes through a link planted at the old temporary name of live-checks.json', async () => {
  const { ctx, repo, cleanup } = sandbox();
  try {
    const { workspace } = scaffold(ctx);
    symlinkSync(join(repo, 'tracked.txt'), join(workspace, `live-checks.json.tmp-${process.pid}`));
    const before = snapshot(repo);
    await attempt(() => liveCheck(ctx, { slug: SLUG, now: NOW, fetchImpl: liveFetch, git: liveGit }));
    assert.deepEqual(snapshot(repo), before);
  } finally {
    cleanup();
  }
});

test('new never builds the workspace through a link planted at its old temporary folder name', async () => {
  const { ctx, repo, cleanup } = sandbox();
  try {
    mkdirSync(ctx.clientRoot);
    symlinkSync(repo, join(ctx.clientRoot, `.${SLUG}.tmp-${process.pid}`));
    const before = snapshot(repo);
    await attempt(() => scaffold(ctx));
    assert.deepEqual(snapshot(repo), before);
  } finally {
    cleanup();
  }
});

// ---------- the public site folder: writes stay inside sites/<slug> ----------

test('redirects never writes through a link planted at the old temporary name of vercel.json', async () => {
  const { base, ctx, cleanup } = sandbox();
  try {
    const { site } = scaffold(ctx);
    await wpExport(ctx, { slug: SLUG, url: 'https://old.example/', fetchImpl: wpSite(), now: NOW });
    const outside = join(base, 'outside.txt');
    writeFileSync(outside, 'outside\n');
    symlinkSync(outside, join(site, `vercel.json.tmp-${process.pid}`));
    await attempt(() => applyRedirects(ctx, { slug: SLUG }));
    assert.equal(readFileSync(outside, 'utf8'), 'outside\n');
    assert.ok(lstatSync(join(site, 'vercel.json')).isFile());
  } finally {
    cleanup();
  }
});

test('ingest refuses a site asset folder that is a symlink out of the site', () => {
  const { base, ctx, cleanup } = sandbox();
  try {
    const { workspace, site } = scaffold(ctx);
    writeFileSync(join(workspace, 'incoming', 'house.jpg'), jpeg());
    const outside = join(base, 'outside');
    mkdirSync(outside);
    mkdirSync(join(site, 'src', 'assets'), { recursive: true });
    symlinkSync(outside, join(site, 'src', 'assets', 'client'));
    assert.throws(() => ingest(ctx, { slug: SLUG, select: ['house.jpg'], approvedBy: 'operator', now: NOW }));
    assert.deepEqual(readdirSync(outside), []);
    assert.ok(existsSync(join(workspace, 'incoming', 'house.jpg')), 'the original stays where the client put it');
  } finally {
    cleanup();
  }
});

// ---------- the owner itself ----------

test('the owner refuses a path that leaves its root, a link at the final name, and a hard-linked file', () => {
  const { base, repo, cleanup } = sandbox();
  try {
    const rootDir = join(base, 'client-projects');
    mkdirSync(rootDir);
    const priv = privateRoot(rootDir);
    assert.throws(() => priv.writeNew(join(rootDir, '..', 'escape.txt'), 'x'), /not a path inside/);
    assert.throws(() => priv.writeNew(join(base, 'escape.txt'), 'x'), /not a path inside/);
    assert.throws(() => priv.writeNew(rootDir, 'x'), /not a path inside/);
    symlinkSync(join(repo, 'tracked.txt'), join(rootDir, 'linked.json'));
    assert.throws(() => priv.writeJson(join(rootDir, 'linked.json'), {}), /is a link/);
    assert.throws(() => priv.append(join(rootDir, 'linked.json'), 'x'), /is a link/);
    assert.throws(() => priv.writeNew(join(rootDir, 'linked.json'), 'x'), /is a link|already exists/);
    linkSync(join(repo, 'tracked.txt'), join(rootDir, 'hard.md'));
    assert.throws(() => priv.append(join(rootDir, 'hard.md'), 'x'), /hard links/);
    assert.equal(readFileSync(join(repo, 'tracked.txt'), 'utf8'), 'tracked\n');
    assert.equal(existsSync(join(base, 'escape.txt')), false);
  } finally {
    cleanup();
  }
});

test('the private owner refuses a real git work tree inside the client projects folder', () => {
  const { base, cleanup } = sandbox();
  try {
    const rootDir = join(base, 'client-projects');
    mkdirSync(join(rootDir, 'sample-cafe', 'incoming', '.git'), { recursive: true });
    const priv = privateRoot(rootDir);
    assert.throws(() => priv.writeNew(join(rootDir, 'sample-cafe', 'incoming', 'notes.md'), 'x'), /inside the git work tree/);
    assert.throws(() => priv.dir(join(rootDir, 'sample-cafe', 'incoming', 'wordpress')), /inside the git work tree/);
    assert.deepEqual(readdirSync(join(rootDir, 'sample-cafe', 'incoming')), ['.git']);
    assert.throws(() => privateRoot(join(base, 'repo')), /inside the git work tree/);
  } finally {
    cleanup();
  }
});

test('the owner never removes or renames through a link, and copies no link out of a source tree', () => {
  const { base, repo, cleanup } = sandbox();
  try {
    const rootDir = join(base, 'sites');
    const pub = publicRoot(rootDir);
    symlinkSync(repo, join(rootDir, 'linked'));
    assert.equal(pub.remove(join(rootDir, 'linked', 'tracked.txt')), false);
    assert.ok(existsSync(join(repo, 'tracked.txt')));
    // A link further up the path: lstat of the full path follows it, so only the real-location check sees it.
    mkdirSync(join(repo, 'sub'));
    writeFileSync(join(repo, 'sub', 'deep.txt'), 'deep\n');
    assert.equal(pub.remove(join(rootDir, 'linked', 'sub', 'deep.txt')), false);
    assert.throws(() => pub.rename(join(rootDir, 'linked', 'sub', 'deep.txt'), join(rootDir, 'moved.txt')), /reached through a link/);
    assert.equal(readFileSync(join(repo, 'sub', 'deep.txt'), 'utf8'), 'deep\n');
    assert.throws(() => pub.rename(join(rootDir, 'linked'), join(rootDir, 'moved')), /not a regular file or folder/);
    mkdirSync(join(rootDir, 'a'));
    mkdirSync(join(rootDir, 'b'));
    assert.throws(() => pub.rename(join(rootDir, 'a'), join(rootDir, 'b')), /already exists/);
    const source = join(base, 'template');
    mkdirSync(source);
    writeFileSync(join(source, 'index.md'), '{{X}}');
    symlinkSync(join(repo, 'tracked.txt'), join(source, 'leak.txt'));
    assert.throws(() => pub.copyTree(source, join(rootDir, 'copy')), /is a link/);
    assert.equal(pub.remove(join(rootDir, 'linked')), true, 'a link is removed as a link');
    assert.ok(existsSync(join(repo, 'tracked.txt')), 'the link target is untouched');
  } finally {
    cleanup();
  }
});

// ---------- no other module writes ----------

const WEBSITE_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'website');
// Allow-list: the only node:fs functions a module other than safe-write.mjs may import.
const READ_ONLY_FS = new Set(['existsSync', 'lstatSync', 'readFileSync', 'readdirSync', 'realpathSync', 'statSync']);

// Allow-list shape: the fs module may be named ONLY inside a static named import whose every name is
// read-only. Any other quoted 'fs' / 'node:fs' / 'fs/...' in the source (a default or namespace import,
// fs/promises, a re-export, require('fs'), getBuiltinModule('fs')) is a problem. Named limit: a module
// name assembled at run time from pieces that are not themselves 'fs' is not seen.
function fsImportProblems(src) {
  const problems = [];
  let rest = src;
  for (const m of src.matchAll(/\bimport\s*(\{[^}]*\})\s*from\s*(['"])(?:node:)?fs\2/g)) {
    for (const part of m[1].slice(1, -1).split(',').map((s) => s.trim()).filter(Boolean)) {
      const name = part.split(/\s+as\s+/)[0];
      if (!READ_ONLY_FS.has(name)) problems.push(`imports ${name} from fs`);
    }
    rest = rest.replace(m[0], '');
  }
  const stray = rest.match(/(['"`])(?:node:)?fs(?:\/[^'"`]*)?\1/g);
  if (stray) problems.push(`names the fs module outside a read-only named import: ${stray.join(', ')}`);
  if (/\brequire\s*\(|\bcreateRequire\b|\bimport\s*\(|\bprocess\s*\.\s*(binding|getBuiltinModule)\b/.test(src)) {
    problems.push('loads a module at run time (require, createRequire, import(), process.binding or getBuiltinModule)');
  }
  return problems;
}

test('the import check catches every planted way of reaching a write function, and passes read-only imports', () => {
  for (const planted of [
    "import { writeFileSync } from 'node:fs';",
    "import { existsSync, rmSync as gone } from 'fs';",
    "import * as fs from 'node:fs';",
    "import fs from 'fs';",
    "import fs, { existsSync } from 'node:fs';",
    "import { writeFile } from 'node:fs/promises';",
    "export { writeFileSync } from 'node:fs';",
    "const fs = require('fs');",
    "const fs = await import('node:fs');",
    "import{writeFileSync}from'node:fs';",
    "import {rmSync}from\"fs\"",
    "const fs = process.getBuiltinModule('fs');",
    "const fs = process.getBuiltinModule(`node:${'fs'}`);",
  ]) assert.notDeepEqual(fsImportProblems(planted), [], planted);
  assert.deepEqual(fsImportProblems("import {\n  existsSync, readFileSync as read,\n} from 'node:fs';\nimport { join } from 'node:path';"), []);
});

test('no module under scripts/website except safe-write.mjs can write: fs imports are read-only by name', () => {
  const files = [];
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, e.name);
      if (e.isDirectory()) {
        if (e.name !== 'template' && e.name !== 'node_modules') walk(full);
      } else if (/\.(mjs|cjs|js)$/.test(e.name)) files.push(full);
    }
  };
  walk(WEBSITE_DIR);
  const owner = join(WEBSITE_DIR, 'lib', 'safe-write.mjs');
  assert.ok(files.includes(owner), 'the owner exists where the check expects it');
  const others = files.filter((f) => f !== owner);
  assert.ok(others.length >= 6, `expected the website modules, found ${others.length}`);
  const found = others.flatMap((f) => fsImportProblems(readFileSync(f, 'utf8')).map((p) => `${f}: ${p}`));
  assert.deepEqual(found, []);
});

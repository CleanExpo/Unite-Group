// The one owner of every file-system write the client website tool makes (UNI-3433).
//
// Kind it closes: "client material is written through a link into a git work tree". Review round 3
// found it through a symlinked client root, later rounds through a nested link, and round 7 through a
// linked incoming/wordpress folder and a linked NOTES.md: each time a writer checked the path it was
// given and then followed a link somewhere else. Patching each writer did not stop the kind, so every
// write now goes through this module and nothing else in scripts/website may write (enforced by
// scripts/__tests__/safe-write.test.mjs).
//
// The rule: a write is bound to a root folder (the private client projects folder, or the public
// sites folder) and to a path beneath it. Below the root, no component may be a link: each folder's
// real location must equal its spelled location, checked before and after the write. Files are created
// with O_NOFOLLOW and O_EXCL, appends refuse a file with more than one hard link, and the private root
// additionally refuses any folder that sits inside a git work tree (assertOutsideGitWorkTree, called,
// never copied).
//
// Named limit: a process that swaps a checked folder for a link between the check and the write (a
// time-of-check/time-of-use race) is not prevented, only narrowed by the re-check after each write.
// Node has no openat(), so a race-free walk is not available here.
import { randomBytes } from 'node:crypto';
import {
  closeSync, constants, fstatSync, lstatSync, mkdirSync, openSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, unlinkSync,
  writeFileSync,
} from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';

import { ToolError, assertOutsideGitWorkTree } from './common.mjs';

const { O_APPEND, O_CREAT, O_EXCL, O_NOFOLLOW, O_NONBLOCK, O_WRONLY } = constants;
const FILE_MODE = 0o666;

function lstatOrNull(path) {
  try {
    return lstatSync(path);
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }
}

class SafeRoot {
  #spelled;
  #real;
  #isPrivate;
  #label;

  constructor(spelled, real, isPrivate, label) {
    this.#spelled = resolve(spelled);
    this.#real = real;
    this.#isPrivate = isPrivate;
    this.#label = label;
  }

  get path() {
    return this.#spelled;
  }

  #refuse(target, why) {
    return new ToolError(`refusing to write ${target}: ${why}. Every write stays inside ${this.#label} ${this.#spelled} and never follows a link.`, 2);
  }

  // The components of `target` below the root. `target` is spelled under the root (as the callers
  // build it from ctx) or is relative to it. ".." and empty components are refused.
  #parts(target) {
    const rel = isAbsolute(target) ? relative(this.#spelled, resolve(target)) : target;
    const parts = rel.split(sep);
    if (!rel || isAbsolute(rel) || parts.some((p) => !p || p === '.' || p === '..' || p.includes('\0'))) {
      throw this.#refuse(target, `it is not a path inside ${this.#label}`);
    }
    return parts;
  }

  // An existing folder whose real location is its spelled location under the real root.
  #verifyDir(parts, target) {
    const want = join(this.#real, ...parts);
    let real;
    try {
      real = realpathSync(want);
    } catch (err) {
      throw this.#refuse(target, `the folder ${want} cannot be resolved (${err.code ?? err.message})`);
    }
    if (real !== want) throw this.#refuse(target, `the folder ${want} is reached through a link to ${real}`);
    if (!lstatSync(want).isDirectory()) throw this.#refuse(target, `${want} is not a folder`);
    if (this.#isPrivate) assertOutsideGitWorkTree(want, this.#label);
    return want;
  }

  // Creates the missing folders one level at a time; a link or a file in the way is refused.
  #ensureDir(parts, target) {
    for (let i = 1; i <= parts.length; i += 1) {
      const path = join(this.#real, ...parts.slice(0, i));
      const st = lstatOrNull(path);
      if (!st) {
        this.#verifyDir(parts.slice(0, i - 1), target);
        mkdirSync(path);
      } else if (st.isSymbolicLink()) {
        throw this.#refuse(target, `${path} is a link`);
      } else if (!st.isDirectory()) {
        throw this.#refuse(target, `${path} is not a folder`);
      }
    }
    return this.#verifyDir(parts, target);
  }

  // Opens a file for writing; a link at the final name is refused by the system (O_NOFOLLOW).
  #open(path, flags, target) {
    try {
      return openSync(path, flags | O_NOFOLLOW | O_NONBLOCK, FILE_MODE);
    } catch (err) {
      if (err.code === 'ELOOP' || err.code === 'EMLINK') throw this.#refuse(target, `${path} is a link`);
      if (err.code === 'EEXIST') throw this.#refuse(target, `${path} already exists`);
      throw err;
    }
  }

  #writeFd(fd, data, path, target) {
    try {
      const st = fstatSync(fd);
      if (!st.isFile()) throw this.#refuse(target, `${path} is not a regular file`);
      if (st.nlink !== 1) throw this.#refuse(target, `${path} has ${st.nlink} hard links, so writing it would change another file`);
      writeFileSync(fd, data);
    } finally {
      closeSync(fd);
    }
  }

  // Ensures a folder exists inside the root. Returns the path as the caller spelled it.
  dir(target) {
    this.#ensureDir(this.#parts(target), target);
    return target;
  }

  // Replaces a file atomically: write a new, unpredictably named file beside it, then rename over.
  writeAtomic(target, data) {
    const parts = this.#parts(target);
    const name = parts.pop();
    const dir = this.#ensureDir(parts, target);
    const final = join(dir, name);
    const st = lstatOrNull(final);
    if (st && !st.isFile()) throw this.#refuse(target, `${final} is ${st.isSymbolicLink() ? 'a link' : 'not a regular file'}`);
    const tmp = join(dir, `.${name}.${process.pid}-${randomBytes(6).toString('hex')}.tmp`);
    try {
      this.#writeFd(this.#open(tmp, O_WRONLY | O_CREAT | O_EXCL, target), data, tmp, target);
      this.#verifyDir(parts, target);
      renameSync(tmp, final);
    } catch (err) {
      try { unlinkSync(tmp); } catch { /* not created, or already renamed */ }
      throw err;
    }
  }

  writeJson(target, value) {
    this.writeAtomic(target, `${JSON.stringify(value, null, 2)}\n`);
  }

  // Creates a file that must not exist yet.
  writeNew(target, data) {
    const parts = this.#parts(target);
    const name = parts.pop();
    const path = join(this.#ensureDir(parts, target), name);
    this.#writeFd(this.#open(path, O_WRONLY | O_CREAT | O_EXCL, target), data, path, target);
  }

  // Appends to a file, creating it if missing. A link or a hard-linked file is refused.
  append(target, data) {
    const parts = this.#parts(target);
    const name = parts.pop();
    const path = join(this.#ensureDir(parts, target), name);
    const fd = this.#open(path, O_WRONLY | O_APPEND | O_CREAT, target);
    try {
      this.#verifyDir(parts, target);
    } catch (err) {
      closeSync(fd);
      throw err;
    }
    this.#writeFd(fd, data, path, target);
  }

  // Moves a file or folder within the root. The source must not be a link; the destination must not exist.
  rename(fromTarget, toTarget) {
    const fromParts = this.#parts(fromTarget);
    const fromName = fromParts.pop();
    const from = join(this.#verifyDir(fromParts, fromTarget), fromName);
    const st = lstatOrNull(from);
    if (!st || st.isSymbolicLink() || !(st.isFile() || st.isDirectory())) throw this.#refuse(fromTarget, `${from} is not a regular file or folder`);
    const toParts = this.#parts(toTarget);
    const toName = toParts.pop();
    const to = join(this.#ensureDir(toParts, toTarget), toName);
    if (lstatOrNull(to)) throw this.#refuse(toTarget, `${to} already exists`);
    renameSync(from, to);
  }

  // Removes a file or folder tree if present. Never follows a link: a link is removed as a link, and
  // nothing is removed when the parent is reached through a link. Returns true when it removed something.
  remove(target) {
    const parts = this.#parts(target);
    const name = parts.pop();
    let dir;
    try {
      dir = this.#verifyDir(parts, target);
    } catch {
      return false;
    }
    const path = join(dir, name);
    if (!lstatOrNull(path)) return false;
    rmSync(path, { recursive: true, force: true });
    return true;
  }

  // Copies a source folder tree (outside the root, e.g. the template) to a new folder inside it.
  // A link in the source is refused. transform(name, bytes) returns the bytes or text to write.
  copyTree(sourceDir, target, { skip = new Set(), transform = (name, bytes) => bytes } = {}) {
    const parts = this.#parts(target);
    const name = parts.pop();
    const dir = this.#ensureDir(parts, target);
    if (lstatOrNull(join(dir, name))) throw this.#refuse(target, `${join(dir, name)} already exists`);
    mkdirSync(join(dir, name));
    const walk = (src, dest) => {
      for (const e of readdirSync(src, { withFileTypes: true })) {
        if (skip.has(e.name)) continue;
        const from = join(src, e.name);
        const to = join(dest, e.name);
        if (e.isSymbolicLink()) throw this.#refuse(to, `the source ${from} is a link`);
        if (e.isDirectory()) {
          this.dir(to);
          walk(from, to);
        } else if (e.isFile()) {
          this.writeNew(to, transform(e.name, readFileSync(from)));
        } else {
          throw this.#refuse(to, `the source ${from} is not a regular file or folder`);
        }
      }
    };
    walk(sourceDir, join(this.#spelled, ...parts, name));
  }
}

function existingDir(path, label) {
  let real;
  try {
    real = realpathSync(resolve(path));
  } catch (err) {
    throw new ToolError(`${label} ${path} does not exist (${err.code ?? err.message})`, 2);
  }
  if (!lstatSync(real).isDirectory()) throw new ToolError(`${label} ${path} is not a folder`, 2);
  return real;
}

// The private client projects folder. Must exist, and must sit outside every git work tree.
export function privateRoot(path, label = 'client projects folder') {
  assertOutsideGitWorkTree(path, label);
  return new SafeRoot(path, existingDir(path, label), true, label);
}

// As privateRoot, creating the folder first when it does not exist yet (new project).
export function ensurePrivateRoot(path, label = 'client projects folder') {
  const canonical = assertOutsideGitWorkTree(path, label);
  mkdirSync(canonical, { recursive: true });
  return privateRoot(path, label);
}

// The public sites folder inside the repository. Writes stay inside it and never follow a link.
export function publicRoot(path, label = 'sites folder') {
  return new SafeRoot(path, existingDir(path, label), false, label);
}

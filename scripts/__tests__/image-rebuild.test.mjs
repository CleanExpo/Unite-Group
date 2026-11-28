// UNI-3626: a published client image must hold its picture and nothing else.
//
// Kind: "private client bytes reach the published image". It was found three times (a fullwidth `@`
// past an approver deny-list, an APP2 ICC segment past a JPEG marker deny-list, then bytes inside and
// after IDAT/IEND and inside JPEG segments past a segment allow-list). Each fix listed what to remove
// or keep, and each review found a place the list did not name. The design now is: decode the picture
// and write a new file from the decoded picture alone, so nothing the client sent is copied through.
// The check is the same rebuild: a file passes only if rebuilding it gives the same bytes.
//
// These tests import only stripMetadata and findMetadata (the functions ingest and the project check
// call), so they test the published behaviour, not one implementation of it. Every plant below puts
// PRIVATE in a different place a JPEG or PNG can hold bytes, and every one must come out without it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { ToolError } from '../website/lib/common.mjs';
import { findMetadata, stripMetadata } from '../website/lib/images.mjs';
import { PRIVATE, jpegSegment, pngChunk, pngContent, pngPixels, tinyJpeg, tinyPng, withSegmentsAfterSoi } from './helpers/test-images.mjs';

const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'images');
const fixture = (name) => readFileSync(join(FIXTURES, name));

// A refusal must be the tool's own error, so a crash in the decoder never counts as a refusal.
function refused(fn, label, pattern = /./) {
  assert.throws(fn, (err) => err instanceof ToolError && pattern.test(err.message), `${label} must be refused with a ToolError`);
}

// The plant was reported, the rebuilt file has no PRIVATE, it is exactly what the clean picture
// rebuilds to, and the check passes the rebuilt file.
function assertCleaned(dirty, cleanSource, ext, label) {
  assert.notDeepEqual(findMetadata(dirty, ext), [], `${label}: the planted bytes must be reported`);
  const out = stripMetadata(dirty, ext);
  assert.equal(out.indexOf(PRIVATE), -1, `${label}: planted bytes reached the published file`);
  assert.ok(out.equals(stripMetadata(cleanSource, ext)), `${label}: output differs from the clean picture's rebuild`);
  assert.deepEqual(findMetadata(out, ext), [], `${label}: the check rejects what ingest publishes`);
}

// ---------------------------------------------------------------- real encoder output

const JPEG_FIXTURES = ['apple', 'photo-420', 'photo-444', 'restart-422', 'cmyk', 'grey'];
const PNG_FIXTURES = ['palette', 'rgba-interlaced', 'grey2', 'rgb16'];

test('real JPEGs from sips, libjpeg and ImageMagick rebuild to the committed, pixel-checked files', () => {
  for (const name of JPEG_FIXTURES) {
    const golden = fixture(`${name}.rebuilt.jpg`);
    const out = stripMetadata(fixture(`${name}.jpg`), '.jpg');
    assert.ok(out.equals(golden), `${name}.jpg: rebuild differs from ${name}.rebuilt.jpg`);
    assert.deepEqual(findMetadata(golden, '.jpg'), [], `${name}.rebuilt.jpg must pass the check`);
  }
  assert.notDeepEqual(findMetadata(fixture('apple.jpg'), '.jpg'), [], 'the sips file carries EXIF and must be reported');
  assert.equal(stripMetadata(fixture('apple.jpg'), '.jpg').indexOf(Buffer.from('Exif')), -1);
});

// PNG goldens are compared by content (IDAT inflated), because deflate output may differ between zlib
// builds; that is a named limit, and it fails closed (a file that does not rebuild byte for byte is
// reported, never passed). Within one process, ingest and the check always agree.
test('real PNGs from ImageMagick rebuild to the committed picture content, and the rebuild passes the check', () => {
  for (const name of PNG_FIXTURES) {
    const out = stripMetadata(fixture(`${name}.png`), '.png');
    assert.deepEqual(pngContent(out), pngContent(fixture(`${name}.rebuilt.png`)), `${name}.png: content differs from the golden`);
    assert.deepEqual(findMetadata(out, '.png'), [], `${name}.png: the check rejects what ingest publishes`);
  }
});

test('a progressive JPEG is refused with the command that converts it', () => {
  refused(() => stripMetadata(fixture('progressive.jpg'), '.jpg'), 'progressive (strip)', /progressive JPEG.*sips/);
  refused(() => findMetadata(fixture('progressive.jpg'), '.jpg'), 'progressive (check)', /progressive JPEG/);
});

// ---------------------------------------------------------------- JPEG plants

const JFIF = Buffer.concat([Buffer.from('JFIF\0'), Buffer.from([1, 1, 0, 0, 1, 0, 1, 0, 0])]);
const ADOBE = Buffer.concat([Buffer.from('Adobe'), Buffer.from([0, 100, 0, 0, 0, 0, 1])]);

test('JPEG: APP1, APP2, APP13, APP15 and COM segments in a real camera-app file are not published', () => {
  const apple = fixture('apple.jpg');
  for (const marker of [0xe1, 0xe2, 0xed, 0xef, 0xfe]) {
    const dirty = withSegmentsAfterSoi(apple, [jpegSegment(marker, Buffer.concat([Buffer.from('ICC_PROFILE\0'), PRIVATE]))]);
    assertCleaned(dirty, apple, '.jpg', `marker 0x${marker.toString(16)}`);
  }
});

test('JPEG: bytes after the picture data, after EOI, in unused tables, a JFIF thumbnail or a long Adobe segment are not published', () => {
  const picture = { dcs: [40, -40, 10, 0, -300, 7], width: 24, height: 16 };
  const base = tinyJpeg(picture);
  assertCleaned(tinyJpeg({ ...picture, scanTail: PRIVATE }), base, '.jpg', 'scan tail');
  assertCleaned(tinyJpeg({ ...picture, afterEoi: PRIVATE }), base, '.jpg', 'after EOI');
  assertCleaned(tinyJpeg({ ...picture, beforeSos: [jpegSegment(0xfe, PRIVATE)] }), base, '.jpg', 'COM before SOS');
  const unused = tinyJpeg({ ...picture, unusedTables: true });
  assert.ok(stripMetadata(unused, '.jpg').equals(stripMetadata(base, '.jpg')), 'unused quantisation and Huffman tables are dropped');
  assert.notDeepEqual(findMetadata(unused, '.jpg'), []);
  const thumb = Buffer.concat([JFIF.subarray(0, 12), Buffer.from([2, 2]), PRIVATE.subarray(0, 12)]);
  assertCleaned(tinyJpeg({ ...picture, afterSoi: [jpegSegment(0xe0, thumb)] }), base, '.jpg', 'JFIF thumbnail');
  const adobe = tinyJpeg({ ...picture, afterSoi: [jpegSegment(0xee, ADOBE)] });
  assertCleaned(tinyJpeg({ ...picture, afterSoi: [jpegSegment(0xee, Buffer.concat([ADOBE, PRIVATE]))] }), adobe, '.jpg', 'long Adobe segment');
});

test('JPEG: restart markers in the input do not change the published file', () => {
  const picture = { dcs: [40, -40, 10, 0, -300, 7], width: 24, height: 16 };
  assert.ok(stripMetadata(tinyJpeg({ ...picture, restart: 1 }), '.jpg').equals(stripMetadata(tinyJpeg(picture), '.jpg')));
  assert.ok(stripMetadata(tinyJpeg({ ...picture, restart: 4 }), '.jpg').equals(stripMetadata(tinyJpeg(picture), '.jpg')));
});

test('JPEG: extra bytes inside a picture segment (DQT, SOF, DHT, SOS, DRI) are refused, never copied', () => {
  for (const key of ['dqtExtra', 'sofExtra', 'dhtExtra', 'sosExtra', 'driExtra']) {
    const dirty = tinyJpeg({ dcs: [40], width: 16, height: 8, restart: 1, [key]: PRIVATE });
    refused(() => stripMetadata(dirty, '.jpg'), key, /re-export the image/);
  }
});

test('JPEG: a truncated or markerless file is refused', () => {
  const base = tinyJpeg({ dcs: [40], width: 16, height: 8 });
  refused(() => stripMetadata(Buffer.from('not a picture'), '.jpg'), 'text', /not a valid JPEG/);
  refused(() => stripMetadata(base.subarray(0, base.length - 6), '.jpg'), 'truncated scan');
  refused(() => stripMetadata(Buffer.from([0xff, 0xd8, 0xff, 0xd9]), '.jpg'), 'SOI and EOI only');
});

// ---------------------------------------------------------------- PNG plants

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

test('PNG: bytes after the zlib stream, inside IEND and after IEND are not published', () => {
  const base = tinyPng({ width: 5, height: 4 });
  assertCleaned(tinyPng({ width: 5, height: 4, idatTail: PRIVATE }), base, '.png', 'inside IDAT after the zlib stream');
  assertCleaned(tinyPng({ width: 5, height: 4, afterIend: PRIVATE }), base, '.png', 'after IEND');
  assertCleaned(tinyPng({ width: 5, height: 4, iendData: PRIVATE }), base, '.png', 'inside IEND');
});

test('PNG: every ancillary chunk is dropped, including colour and density chunks and unknown ones', () => {
  const base = tinyPng({ width: 5, height: 4 });
  for (const type of ['tEXt', 'iTXt', 'zTXt', 'eXIf', 'iCCP', 'gAMA', 'sRGB', 'pHYs', 'bKGD', 'sPLT', 'tIME', 'prVt', 'zzZz']) {
    assertCleaned(tinyPng({ width: 5, height: 4, beforeIdat: [pngChunk(type, PRIVATE)] }), base, '.png', `${type} before IDAT`);
    assertCleaned(tinyPng({ width: 5, height: 4, afterIdat: [pngChunk(type, PRIVATE)] }), base, '.png', `${type} after IDAT`);
  }
});

test('PNG: palette entries and transparency no pixel uses are dropped', () => {
  const used = [10, 20, 30, 200, 100, 50];
  const pixel = (x, y) => [(x + y) % 2];
  const base = tinyPng({ colour: 3, width: 5, height: 4, palette: used, pixel });
  const padded = Buffer.concat([PRIVATE, Buffer.alloc(3 - (PRIVATE.length % 3))]);
  assertCleaned(tinyPng({ colour: 3, width: 5, height: 4, palette: Buffer.concat([Buffer.from(used), padded]), pixel }), base, '.png', 'unused palette entries');
  const alpha = Buffer.concat([Buffer.from([255, 255]), PRIVATE.subarray(0, 8)]);
  const palette = Buffer.concat([Buffer.from(used), padded]);
  assertCleaned(tinyPng({ colour: 3, width: 5, height: 4, palette, trns: alpha, pixel }), base, '.png', 'transparency of unused entries');
  assertCleaned(tinyPng({ width: 5, height: 4, trns: [0, 1, 0, 2, 0, 3] }), tinyPng({ width: 5, height: 4 }), '.png', 'a transparent colour no pixel has');
  assertCleaned(tinyPng({ width: 5, height: 4, palette: padded }), tinyPng({ width: 5, height: 4 }), '.png', 'a suggested palette on an RGB image');
});

test('PNG: the published picture is the same pixels, whatever row filters the input used', () => {
  const cases = [
    { colour: 2 },
    { colour: 6, pixel: (x, y) => [x * 40, y * 60, 90, (x + y) * 30] },
    { colour: 0, pixel: (x, y) => [(x * 37 + y * 11) & 0xff] },
    { colour: 3, palette: [1, 2, 3, 40, 50, 60, 250, 240, 230], pixel: (x, y) => [(x + 2 * y) % 3] },
  ];
  for (const opts of cases) {
    const plain = tinyPng({ width: 6, height: 5, ...opts });
    const sub = tinyPng({ width: 6, height: 5, filter: 1, ...opts });
    const out = stripMetadata(plain, '.png');
    assert.ok(stripMetadata(sub, '.png').equals(out), `colour ${opts.colour}: filter choice in the input changed the output`);
    assert.deepEqual(pngPixels(out), pngPixels(plain), `colour ${opts.colour}: pixels changed`);
    assert.deepEqual(findMetadata(out, '.png'), []);
  }
});

function withIdat(head, raw, { split = false, between = null } = {}) {
  const z = Buffer.from(raw);
  const idats = split ? [z.subarray(0, 4), z.subarray(4)] : [z];
  return Buffer.concat([
    SIGNATURE, pngChunk('IHDR', head),
    pngChunk('IDAT', idats[0]), ...(between ? [between] : []), ...idats.slice(1).map((d) => pngChunk('IDAT', d)),
    pngChunk('IEND'),
  ]);
}

test('PNG: malformed files are refused, never passed through', async () => {
  const { deflateSync } = await import('node:zlib');
  const head = Buffer.from([0, 0, 0, 2, 0, 0, 0, 2, 8, 2, 0, 0, 0]);
  const rows = Buffer.from([0, 1, 2, 3, 4, 5, 6, 0, 7, 8, 9, 10, 11, 12]);
  assert.ok(stripMetadata(withIdat(head, deflateSync(rows)), '.png').length > 0, 'positive control: the well-formed file rebuilds');

  refused(() => stripMetadata(SIGNATURE, '.png'), 'signature only');
  const good = tinyPng({ width: 5, height: 4 });
  const badCrc = Buffer.from(good);
  badCrc[33 - 1] ^= 0xff; // last byte of the IHDR CRC
  refused(() => stripMetadata(badCrc, '.png'), 'bad CRC');
  refused(() => stripMetadata(tinyPng({ width: 5, height: 4, beforeIdat: [pngChunk('ABCD', PRIVATE)] }), '.png'), 'unknown critical chunk');
  refused(() => stripMetadata(withIdat(head, deflateSync(rows), { split: true, between: pngChunk('tEXt', PRIVATE) }), '.png'), 'IDAT split by another chunk');
  refused(() => stripMetadata(withIdat(head, deflateSync(Buffer.concat([rows, PRIVATE]))), '.png'), 'more picture data than the header allows');
  const badFilter = Buffer.from(rows);
  badFilter[0] = 5;
  refused(() => stripMetadata(withIdat(head, deflateSync(badFilter)), '.png'), 'filter type 5');
  const pal = Buffer.from([0, 0, 0, 2, 0, 0, 0, 2, 8, 3, 0, 0, 0]);
  const palFile = Buffer.concat([
    SIGNATURE, pngChunk('IHDR', pal), pngChunk('PLTE', Buffer.from([1, 2, 3])),
    pngChunk('IDAT', deflateSync(Buffer.from([0, 0, 1, 0, 0, 0]))), pngChunk('IEND'),
  ]);
  refused(() => stripMetadata(palFile, '.png'), 'palette index out of range');
});

test('the check reports every plant and passes exactly what ingest publishes', () => {
  const dirty = [
    ['.jpg', withSegmentsAfterSoi(fixture('photo-420.jpg'), [jpegSegment(0xe2, PRIVATE)])],
    ['.jpg', tinyJpeg({ dcs: [5], afterEoi: PRIVATE })],
    ['.png', tinyPng({ idatTail: PRIVATE })],
    ['.png', tinyPng({ afterIdat: [pngChunk('eXIf', PRIVATE)] })],
  ];
  for (const [ext, buf] of dirty) {
    assert.notDeepEqual(findMetadata(buf, ext), []);
    assert.deepEqual(findMetadata(stripMetadata(buf, ext), ext), []);
  }
  assert.notDeepEqual(findMetadata(Buffer.from('GIF89a'), '.gif'), []);
  refused(() => stripMetadata(Buffer.from('GIF89a'), '.gif'), 'GIF', /export as JPEG or PNG/);
});

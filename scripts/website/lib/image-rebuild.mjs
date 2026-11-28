// The one owner of what a published client image may contain (UNI-3626).
//
// A published image is never the client's file with parts cut out. Four review rounds found four
// places a filtered file could still carry private bytes (a fullwidth @, a JPEG ICC segment, data after
// the PNG end chunk, data inside IDAT and IEND), so filtering is not the design. Instead the image is
// rebuilt from its decoded picture alone, and nothing from the original file is copied:
//
//  - PNG: the pixels are decoded (inflate, then unfilter). Palette entries no pixel uses are removed,
//    a transparent colour no pixel has is removed, and padding bits are zeroed. A new file is written:
//    fresh IHDR, PLTE and tRNS, freshly chosen filters, a fresh deflate stream, an empty IEND.
//  - JPEG: the compressed picture is decoded to its quantised DCT coefficients (no quality is lost) and
//    encoded again with the standard Huffman tables of ITU-T T.81 Annex K, under fresh headers. Only
//    baseline and extended sequential Huffman JPEGs with one scan are read; anything else is refused
//    with a re-export instruction, the way an animated PNG already is.
//
// So a byte placed anywhere outside the picture (a header field, a table, an unused table entry,
// after the image data inside a chunk or a scan, a restart interval, a thumbnail) cannot reach the
// public site. The audit accepts a public image only if rebuilding it gives back the same bytes.
//
// Named limits:
//  - The picture itself is published as supplied: pixel values, DCT coefficients and quantisation
//    tables. Data hidden in the picture's own values (steganography) is not detected.
//  - Colour profiles, gamma, rendering intent and pixel density are dropped, so every image is shown
//    as sRGB. A wide-gamut photo loses its extra range.
//  - The audit's byte comparison relies on the deflate output of the zlib that ships with Node. A
//    Node release with a different zlib may report a committed PNG as not rebuilt; that fails closed,
//    and re-running ingest fixes it.
import { crc32, deflateSync, inflateSync } from 'node:zlib';

import { ToolError } from './common.mjs';

// Pictures above this many pixels are refused before any large buffer is made.
export const MAX_PIXELS = 25_000_000;

function refuse(message) {
  return new ToolError(`${message}; re-export the image`);
}

// ---------------------------------------------------------------- PNG

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
// colour type -> [channels, allowed bit depths]
const PNG_TYPES = new Map([
  [0, [1, [1, 2, 4, 8, 16]]],
  [2, [3, [8, 16]]],
  [3, [1, [1, 2, 4, 8]]],
  [4, [2, [8, 16]]],
  [6, [4, [8, 16]]],
]);
const ADAM7 = [[0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4], [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2]];

function pngChunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'latin1');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

function readPngChunks(buf) {
  if (buf.length < 8 || !buf.subarray(0, 8).equals(PNG_SIGNATURE)) throw new ToolError('not a valid PNG (bad signature)');
  let ihdr = null;
  let plte = null;
  let trns = null;
  const idat = [];
  let idatClosed = false;
  let i = 8;
  for (;;) {
    if (i + 12 > buf.length) throw refuse('PNG has no end chunk or is cut short');
    const len = buf.readUInt32BE(i);
    const type = buf.toString('latin1', i + 4, i + 8);
    const end = i + 12 + len;
    if (len > 0x7fffffff || end > buf.length) throw refuse('PNG chunk runs past the end of the file');
    if (crc32(buf.subarray(i + 4, i + 8 + len)) !== buf.readUInt32BE(i + 8 + len)) throw refuse('PNG chunk fails its checksum');
    const data = buf.subarray(i + 8, i + 8 + len);
    if (!ihdr && type !== 'IHDR') throw refuse('PNG does not start with its header chunk');
    // An animated PNG keeps its extra frames in chunks a still image does not have; rebuilding it would
    // publish one frame that looks valid. Refuse it instead, and say what to do.
    if (type === 'acTL') throw new ToolError('animated PNG (APNG); animation is not supported, export a still image (one frame) as PNG or JPEG first');
    if (type === 'IDAT') {
      if (idatClosed) throw refuse('PNG image data is split by another chunk');
      idat.push(data);
    } else {
      if (idat.length) idatClosed = true;
      if (type === 'IHDR') {
        if (ihdr || len !== 13) throw refuse('PNG header chunk is damaged');
        ihdr = data;
      } else if (type === 'PLTE') {
        if (plte || idat.length) throw refuse('PNG palette is repeated or out of place');
        plte = data;
      } else if (type === 'tRNS') {
        if (trns || idat.length) throw refuse('PNG transparency chunk is repeated or out of place');
        trns = data;
      } else if (type === 'IEND') {
        break;
      } else if ((buf[i + 4] & 0x20) === 0) {
        throw refuse(`PNG has a critical chunk this tool cannot read (${type.replace(/[^\x20-\x7e]/g, '?')})`);
      }
      // every other (ancillary) chunk is read past and never copied
    }
    i = end;
  }
  if (!idat.length) throw refuse('PNG has no image data');
  return { ihdr, plte, trns, idat: Buffer.concat(idat) };
}

function pngPasses(width, height, interlace) {
  if (!interlace) return [{ w: width, h: height }];
  return ADAM7.map(([x0, y0, dx, dy]) => ({
    w: width > x0 ? Math.ceil((width - x0) / dx) : 0,
    h: height > y0 ? Math.ceil((height - y0) / dy) : 0,
  }));
}

function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  return pb <= pc ? b : c;
}

// Reverses the PNG row filters of one pass. Returns the pass's pixel rows without filter bytes.
function unfilterPass(raw, offset, h, rowBytes, bpp) {
  const out = Buffer.alloc(h * rowBytes);
  for (let y = 0; y < h; y += 1) {
    const f = raw[offset];
    if (f > 4) throw refuse('PNG image data uses an unknown row filter');
    offset += 1;
    const row = y * rowBytes;
    const prev = row - rowBytes;
    for (let x = 0; x < rowBytes; x += 1) {
      const a = x >= bpp ? out[row + x - bpp] : 0;
      const b = y > 0 ? out[prev + x] : 0;
      const c = x >= bpp && y > 0 ? out[prev + x - bpp] : 0;
      let v = raw[offset + x];
      if (f === 1) v += a;
      else if (f === 2) v += b;
      else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) v += paeth(a, b, c);
      out[row + x] = v & 0xff;
    }
    offset += rowBytes;
  }
  return { rows: out, offset };
}

// Chooses each row's filter from the pixels alone: none for palette and sub-byte images, otherwise the
// filter with the smallest sum of absolute signed bytes (lowest filter number on a tie).
function filterPass(rows, h, rowBytes, bpp, adaptive) {
  const out = Buffer.alloc(h * (rowBytes + 1));
  const trial = Buffer.alloc(rowBytes);
  const best = Buffer.alloc(rowBytes);
  for (let y = 0; y < h; y += 1) {
    const row = y * rowBytes;
    const prev = row - rowBytes;
    let bestFilter = 0;
    let bestCost = Infinity;
    for (let f = 0; f <= (adaptive ? 4 : 0); f += 1) {
      let cost = 0;
      for (let x = 0; x < rowBytes; x += 1) {
        const a = x >= bpp ? rows[row + x - bpp] : 0;
        const b = y > 0 ? rows[prev + x] : 0;
        const c = x >= bpp && y > 0 ? rows[prev + x - bpp] : 0;
        let v = rows[row + x];
        if (f === 1) v -= a;
        else if (f === 2) v -= b;
        else if (f === 3) v -= (a + b) >> 1;
        else if (f === 4) v -= paeth(a, b, c);
        v &= 0xff;
        trial[x] = v;
        cost += v < 128 ? v : 256 - v;
      }
      if (cost < bestCost) {
        bestCost = cost;
        bestFilter = f;
        trial.copy(best);
      }
    }
    const o = y * (rowBytes + 1);
    out[o] = bestFilter;
    best.copy(out, o + 1);
  }
  return out;
}

function sampleAt(rows, rowStart, index, depth) {
  if (depth === 8) return rows[rowStart + index];
  if (depth === 16) return rows.readUInt16BE(rowStart + index * 2);
  const bit = index * depth;
  return (rows[rowStart + (bit >> 3)] >> (8 - depth - (bit & 7))) & ((1 << depth) - 1);
}

function setSample(rows, rowStart, index, depth, value) {
  if (depth === 8) {
    rows[rowStart + index] = value;
    return;
  }
  const bit = index * depth;
  const shift = 8 - depth - (bit & 7);
  const mask = ((1 << depth) - 1) << shift;
  const at = rowStart + (bit >> 3);
  rows[at] = (rows[at] & ~mask) | (value << shift);
}

export function rebuildPng(buf) {
  const { ihdr, plte, trns, idat } = readPngChunks(buf);
  const width = ihdr.readUInt32BE(0);
  const height = ihdr.readUInt32BE(4);
  const depth = ihdr[8];
  const colour = ihdr[9];
  const interlace = ihdr[12];
  const kind = PNG_TYPES.get(colour);
  if (!kind || !kind[1].includes(depth) || ihdr[10] !== 0 || ihdr[11] !== 0 || interlace > 1) throw refuse('PNG header uses a format this tool cannot read');
  if (!width || !height || width > 0x7fffffff || height > 0x7fffffff) throw refuse('PNG header has an impossible size');
  if (width * height > MAX_PIXELS) throw new ToolError(`PNG is ${width} x ${height} pixels; resize to about 2400 px wide first (macOS: sips -Z 2400 <file>)`);
  const channels = kind[0];
  const bitsPerPixel = channels * depth;
  const bpp = Math.max(1, bitsPerPixel >> 3);
  const passes = pngPasses(width, height, interlace).map((p) => ({ ...p, rowBytes: Math.ceil((p.w * bitsPerPixel) / 8) }));
  const expected = passes.reduce((n, p) => n + (p.w && p.h ? p.h * (p.rowBytes + 1) : 0), 0);

  let raw;
  try {
    raw = inflateSync(idat, { maxOutputLength: expected });
  } catch {
    throw refuse('PNG image data cannot be read or is larger than its header says');
  }
  if (raw.length !== expected) throw refuse('PNG image data does not match the size in its header');

  // Decode every pass to pixel rows, zeroing the padding bits at the end of a sub-byte row.
  let offset = 0;
  for (const p of passes) {
    if (!p.w || !p.h) continue;
    const r = unfilterPass(raw, offset, p.h, p.rowBytes, bpp);
    offset = r.offset;
    p.rows = r.rows;
    const used = (p.w * bitsPerPixel) % 8;
    if (used) {
      const mask = (0xff << (8 - used)) & 0xff;
      for (let y = 0; y < p.h; y += 1) p.rows[y * p.rowBytes + p.rowBytes - 1] &= mask;
    }
  }
  const live = passes.filter((p) => p.rows);
  const eachPixel = (fn) => {
    for (const p of live) for (let y = 0; y < p.h; y += 1) for (let x = 0; x < p.w; x += 1) fn(p, y * p.rowBytes, x);
  };

  let plteOut = null;
  let trnsOut = null;
  if (colour === 3) {
    if (!plte || plte.length === 0 || plte.length % 3 || plte.length > 768) throw refuse('PNG palette is missing or damaged');
    const entries = plte.length / 3;
    if (trns && trns.length > entries) throw refuse('PNG transparency chunk is longer than its palette');
    const used = new Uint8Array(entries);
    eachPixel((p, row, x) => {
      const index = sampleAt(p.rows, row, x, depth);
      if (index >= entries) throw refuse('PNG pixel refers to a palette colour that does not exist');
      used[index] = 1;
    });
    // Keep only the palette entries a pixel uses, in their original order, and renumber the pixels.
    const map = new Int16Array(entries).fill(-1);
    const colours = [];
    const alphas = [];
    for (let k = 0; k < entries; k += 1) {
      if (!used[k]) continue;
      map[k] = colours.length;
      colours.push(plte.subarray(k * 3, k * 3 + 3));
      alphas.push(trns && k < trns.length ? trns[k] : 255);
    }
    eachPixel((p, row, x) => setSample(p.rows, row, x, depth, map[sampleAt(p.rows, row, x, depth)]));
    plteOut = Buffer.concat(colours);
    while (alphas.length && alphas[alphas.length - 1] === 255) alphas.pop();
    if (alphas.length) trnsOut = Buffer.from(alphas);
  } else if (trns && (colour === 0 || colour === 2)) {
    // A transparent colour key is kept only if some pixel has exactly that colour.
    if (trns.length !== channels * 2) throw refuse('PNG transparency chunk is damaged');
    const key = Array.from({ length: channels }, (_, c) => trns.readUInt16BE(c * 2));
    let present = false;
    if (key.every((v) => v < 2 ** depth)) {
      eachPixel((p, row, x) => {
        if (present) return;
        present = key.every((v, c) => sampleAt(p.rows, row, x * channels + c, depth) === v);
      });
    }
    if (present) {
      trnsOut = Buffer.alloc(channels * 2);
      key.forEach((v, c) => trnsOut.writeUInt16BE(v, c * 2));
    }
  }
  // A suggested palette on a truecolour image, and tRNS on an image with an alpha channel, carry no
  // picture and are dropped with every ancillary chunk.

  const adaptive = colour !== 3 && depth >= 8;
  const filtered = Buffer.concat(live.map((p) => filterPass(p.rows, p.h, p.rowBytes, bpp, adaptive)));
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head[8] = depth;
  head[9] = colour;
  head[12] = interlace;
  return Buffer.concat([
    PNG_SIGNATURE,
    pngChunk('IHDR', head),
    ...(plteOut ? [pngChunk('PLTE', plteOut)] : []),
    ...(trnsOut ? [pngChunk('tRNS', trnsOut)] : []),
    pngChunk('IDAT', deflateSync(filtered, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------- JPEG

// ITU-T T.81 Annex K, tables K.3 to K.6: the standard Huffman tables every decoder reads.
const STD_DC_LUMA = { counts: [0, 1, 5, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0], symbols: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] };
const STD_DC_CHROMA = { counts: [0, 3, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0], symbols: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] };
const STD_AC_LUMA = {
  counts: [0, 2, 1, 3, 3, 2, 4, 3, 5, 5, 4, 4, 0, 0, 1, 0x7d],
  symbols: [
    0x01, 0x02, 0x03, 0x00, 0x04, 0x11, 0x05, 0x12, 0x21, 0x31, 0x41, 0x06, 0x13, 0x51, 0x61, 0x07,
    0x22, 0x71, 0x14, 0x32, 0x81, 0x91, 0xa1, 0x08, 0x23, 0x42, 0xb1, 0xc1, 0x15, 0x52, 0xd1, 0xf0,
    0x24, 0x33, 0x62, 0x72, 0x82, 0x09, 0x0a, 0x16, 0x17, 0x18, 0x19, 0x1a, 0x25, 0x26, 0x27, 0x28,
    0x29, 0x2a, 0x34, 0x35, 0x36, 0x37, 0x38, 0x39, 0x3a, 0x43, 0x44, 0x45, 0x46, 0x47, 0x48, 0x49,
    0x4a, 0x53, 0x54, 0x55, 0x56, 0x57, 0x58, 0x59, 0x5a, 0x63, 0x64, 0x65, 0x66, 0x67, 0x68, 0x69,
    0x6a, 0x73, 0x74, 0x75, 0x76, 0x77, 0x78, 0x79, 0x7a, 0x83, 0x84, 0x85, 0x86, 0x87, 0x88, 0x89,
    0x8a, 0x92, 0x93, 0x94, 0x95, 0x96, 0x97, 0x98, 0x99, 0x9a, 0xa2, 0xa3, 0xa4, 0xa5, 0xa6, 0xa7,
    0xa8, 0xa9, 0xaa, 0xb2, 0xb3, 0xb4, 0xb5, 0xb6, 0xb7, 0xb8, 0xb9, 0xba, 0xc2, 0xc3, 0xc4, 0xc5,
    0xc6, 0xc7, 0xc8, 0xc9, 0xca, 0xd2, 0xd3, 0xd4, 0xd5, 0xd6, 0xd7, 0xd8, 0xd9, 0xda, 0xe1, 0xe2,
    0xe3, 0xe4, 0xe5, 0xe6, 0xe7, 0xe8, 0xe9, 0xea, 0xf1, 0xf2, 0xf3, 0xf4, 0xf5, 0xf6, 0xf7, 0xf8,
    0xf9, 0xfa,
  ],
};
const STD_AC_CHROMA = {
  counts: [0, 2, 1, 2, 4, 4, 3, 4, 7, 5, 4, 4, 0, 1, 2, 0x77],
  symbols: [
    0x00, 0x01, 0x02, 0x03, 0x11, 0x04, 0x05, 0x21, 0x31, 0x06, 0x12, 0x41, 0x51, 0x07, 0x61, 0x71,
    0x13, 0x22, 0x32, 0x81, 0x08, 0x14, 0x42, 0x91, 0xa1, 0xb1, 0xc1, 0x09, 0x23, 0x33, 0x52, 0xf0,
    0x15, 0x62, 0x72, 0xd1, 0x0a, 0x16, 0x24, 0x34, 0xe1, 0x25, 0xf1, 0x17, 0x18, 0x19, 0x1a, 0x26,
    0x27, 0x28, 0x29, 0x2a, 0x35, 0x36, 0x37, 0x38, 0x39, 0x3a, 0x43, 0x44, 0x45, 0x46, 0x47, 0x48,
    0x49, 0x4a, 0x53, 0x54, 0x55, 0x56, 0x57, 0x58, 0x59, 0x5a, 0x63, 0x64, 0x65, 0x66, 0x67, 0x68,
    0x69, 0x6a, 0x73, 0x74, 0x75, 0x76, 0x77, 0x78, 0x79, 0x7a, 0x82, 0x83, 0x84, 0x85, 0x86, 0x87,
    0x88, 0x89, 0x8a, 0x92, 0x93, 0x94, 0x95, 0x96, 0x97, 0x98, 0x99, 0x9a, 0xa2, 0xa3, 0xa4, 0xa5,
    0xa6, 0xa7, 0xa8, 0xa9, 0xaa, 0xb2, 0xb3, 0xb4, 0xb5, 0xb6, 0xb7, 0xb8, 0xb9, 0xba, 0xc2, 0xc3,
    0xc4, 0xc5, 0xc6, 0xc7, 0xc8, 0xc9, 0xca, 0xd2, 0xd3, 0xd4, 0xd5, 0xd6, 0xd7, 0xd8, 0xd9, 0xda,
    0xe2, 0xe3, 0xe4, 0xe5, 0xe6, 0xe7, 0xe8, 0xe9, 0xea, 0xf2, 0xf3, 0xf4, 0xf5, 0xf6, 0xf7, 0xf8,
    0xf9, 0xfa,
  ],
};

function isAcSymbol(sym) {
  const size = sym & 0x0f;
  return sym === 0x00 || sym === 0xf0 || (size >= 1 && size <= 10);
}

function decodeTable(counts, symbols) {
  const mincode = new Int32Array(17);
  const maxcode = new Int32Array(18).fill(-1);
  const valptr = new Int32Array(17);
  let code = 0;
  let k = 0;
  for (let l = 1; l <= 16; l += 1) {
    valptr[l] = k;
    mincode[l] = code;
    code += counts[l - 1];
    k += counts[l - 1];
    if (code > 2 ** l) throw refuse('JPEG Huffman table is invalid');
    maxcode[l] = counts[l - 1] ? code - 1 : -1;
    code <<= 1;
  }
  return { mincode, maxcode, valptr, symbols };
}

function encodeTable(counts, symbols) {
  const code = new Int32Array(256).fill(-1);
  const size = new Uint8Array(256);
  let c = 0;
  let k = 0;
  for (let l = 1; l <= 16; l += 1) {
    for (let n = 0; n < counts[l - 1]; n += 1) {
      code[symbols[k]] = c;
      size[symbols[k]] = l;
      c += 1;
      k += 1;
    }
    c <<= 1;
  }
  return { code, size };
}

// The standard tables must be able to encode every symbol a decoded picture can need. Checked once at
// load, so a mistyped table fails every run instead of one unlucky image.
for (const [name, t, dc] of [['DC luma', STD_DC_LUMA, true], ['DC chroma', STD_DC_CHROMA, true], ['AC luma', STD_AC_LUMA, false], ['AC chroma', STD_AC_CHROMA, false]]) {
  const total = t.counts.reduce((a, b) => a + b, 0);
  const want = dc ? Array.from({ length: 12 }, (_, i) => i) : Array.from({ length: 256 }, (_, i) => i).filter(isAcSymbol);
  if (total !== t.symbols.length || new Set(t.symbols).size !== total || want.some((s) => !t.symbols.includes(s)) || t.symbols.length !== want.length) {
    throw new Error(`image-rebuild: the standard ${name} Huffman table is wrong`);
  }
  decodeTable(t.counts, t.symbols);
}
const ENC = {
  dc: [encodeTable(STD_DC_LUMA.counts, STD_DC_LUMA.symbols), encodeTable(STD_DC_CHROMA.counts, STD_DC_CHROMA.symbols)],
  ac: [encodeTable(STD_AC_LUMA.counts, STD_AC_LUMA.symbols), encodeTable(STD_AC_CHROMA.counts, STD_AC_CHROMA.symbols)],
};

function readDqt(body, tables) {
  let p = 0;
  while (p < body.length) {
    const precision = body[p] >> 4;
    const id = body[p] & 0x0f;
    if (precision > 1 || id > 3) throw refuse('JPEG quantisation table is invalid');
    const size = precision ? 128 : 64;
    if (p + 1 + size > body.length) throw refuse('JPEG quantisation table is cut short');
    const values = new Uint16Array(64);
    for (let k = 0; k < 64; k += 1) values[k] = precision ? body.readUInt16BE(p + 1 + k * 2) : body[p + 1 + k];
    if (values.includes(0)) throw refuse('JPEG quantisation table holds a zero');
    tables.set(id, values);
    p += 1 + size;
  }
}

function readDht(body, dc, ac) {
  let p = 0;
  while (p < body.length) {
    if (p + 17 > body.length) throw refuse('JPEG Huffman table is cut short');
    const klass = body[p] >> 4;
    const id = body[p] & 0x0f;
    if (klass > 1 || id > 3) throw refuse('JPEG Huffman table is invalid');
    const counts = Array.from(body.subarray(p + 1, p + 17));
    const total = counts.reduce((a, b) => a + b, 0);
    if (total > 256 || p + 17 + total > body.length) throw refuse('JPEG Huffman table is cut short');
    const symbols = Array.from(body.subarray(p + 17, p + 17 + total));
    if (symbols.some((s) => (klass === 0 ? s > 11 : !isAcSymbol(s)))) throw refuse('JPEG Huffman table holds a value no 8-bit picture uses');
    (klass === 0 ? dc : ac).set(id, decodeTable(counts, symbols));
    p += 17 + total;
  }
}

function readSof(body) {
  if (body.length < 6) throw refuse('JPEG frame header is damaged');
  if (body[0] !== 8) throw refuse('JPEG uses 12-bit samples, which this tool does not read');
  const height = body.readUInt16BE(1);
  const width = body.readUInt16BE(3);
  const count = body[5];
  if (![1, 3, 4].includes(count) || body.length !== 6 + count * 3) throw refuse('JPEG frame header is damaged');
  if (!height) throw refuse('JPEG gives its height only after the picture (a DNL marker), which this tool does not read');
  if (!width) throw refuse('JPEG frame header has no width');
  if (width * height > MAX_PIXELS) throw new ToolError(`JPEG is ${width} x ${height} pixels; resize to about 2400 px wide first (macOS: sips -Z 2400 <file>)`);
  const components = [];
  for (let c = 0; c < count; c += 1) {
    const o = 6 + c * 3;
    const h = body[o + 1] >> 4;
    const v = body[o + 1] & 0x0f;
    if (h < 1 || h > 4 || v < 1 || v > 4 || body[o + 2] > 3) throw refuse('JPEG frame header is damaged');
    if (components.some((x) => x.id === body[o])) throw refuse('JPEG frame header repeats a component');
    components.push({ id: body[o], h, v, tq: body[o + 2] });
  }
  if (components.reduce((n, x) => n + x.h * x.v, 0) > 10) throw refuse('JPEG frame header is damaged');
  return { width, height, components };
}

class ScanReader {
  constructor(buf, pos) {
    this.buf = buf;
    this.pos = pos;
    this.bits = 0;
    this.left = 0;
  }

  bit() {
    if (this.left === 0) {
      const { buf } = this;
      if (this.pos >= buf.length) throw refuse('JPEG image data is cut short');
      const b = buf[this.pos];
      if (b === 0xff) {
        if (buf[this.pos + 1] !== 0x00) throw refuse('JPEG image data ends before the picture is complete');
        this.pos += 2;
      } else {
        this.pos += 1;
      }
      this.bits = b;
      this.left = 8;
    }
    this.left -= 1;
    return (this.bits >> this.left) & 1;
  }

  receive(n) {
    let v = 0;
    for (let k = 0; k < n; k += 1) v = (v << 1) | this.bit();
    return v;
  }

  decode(table) {
    let code = 0;
    for (let l = 1; l <= 16; l += 1) {
      code = (code << 1) | this.bit();
      if (table.maxcode[l] >= 0 && code >= table.mincode[l] && code <= table.maxcode[l]) return table.symbols[table.valptr[l] + code - table.mincode[l]];
    }
    throw refuse('JPEG image data holds a code its Huffman table does not define');
  }

  restart(n) {
    this.left = 0;
    while (this.buf[this.pos] === 0xff && this.buf[this.pos + 1] === 0xff) this.pos += 1;
    if (this.buf[this.pos] !== 0xff || this.buf[this.pos + 1] !== 0xd0 + n) throw refuse('JPEG restart marker is missing or out of order');
    this.pos += 2;
  }
}

function extend(v, s) {
  return v < 1 << (s - 1) ? v - (1 << s) + 1 : v;
}

// Decodes one block into out[offset..offset+64) in zig-zag order (the order the file stores).
function decodeBlock(reader, comp, out, offset) {
  const t = reader.decode(comp.dcTable);
  comp.pred += t ? extend(reader.receive(t), t) : 0;
  // An 8-bit picture's quantised DC lies in -1024..1023; anything else is not a real picture.
  if (comp.pred < -1024 || comp.pred > 1023) throw refuse('JPEG image data is out of range');
  out[offset] = comp.pred;
  for (let k = 1; k < 64;) {
    const rs = reader.decode(comp.acTable);
    const r = rs >> 4;
    const s = rs & 0x0f;
    if (s === 0) {
      if (r !== 15) break;
      k += 16;
      if (k > 64) throw refuse('JPEG image data overruns a block');
      continue;
    }
    k += r;
    if (k > 63) throw refuse('JPEG image data overruns a block');
    out[offset + k] = extend(reader.receive(s), s);
    k += 1;
  }
}

function readJpeg(buf) {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) throw new ToolError('not a valid JPEG (no start marker)');
  const quant = new Map();
  const dc = new Map();
  const ac = new Map();
  let frame = null;
  let interval = 0;
  let adobe = null;
  let i = 2;
  for (;;) {
    if (i + 1 >= buf.length) throw refuse('JPEG has no image data');
    if (buf[i] !== 0xff) throw refuse('JPEG structure is damaged');
    const m = buf[i + 1];
    if (m === 0xff) {
      i += 1;
      continue;
    }
    if (m === 0xd9) throw refuse('JPEG has no image data');
    if (m === 0x00 || m === 0x01 || m === 0xd8 || (m >= 0xd0 && m <= 0xd7)) throw refuse('JPEG structure is damaged');
    if (i + 4 > buf.length) throw refuse('JPEG structure is damaged');
    const end = i + 2 + buf.readUInt16BE(i + 2);
    if (end < i + 4 || end > buf.length) throw refuse('JPEG segment runs past the end of the file');
    const body = buf.subarray(i + 4, end);
    if (m === 0xdb) readDqt(body, quant);
    else if (m === 0xc4) readDht(body, dc, ac);
    else if (m === 0xdd) {
      if (body.length !== 2) throw refuse('JPEG restart interval is damaged');
      interval = body.readUInt16BE(0);
    } else if (m === 0xee) {
      if (body.length >= 12 && body.toString('latin1', 0, 5) === 'Adobe') adobe = body[11];
    } else if (m === 0xc0 || m === 0xc1) {
      if (frame) throw refuse('JPEG has two frame headers');
      frame = readSof(body);
    } else if (m === 0xc2) {
      throw new ToolError('progressive JPEG; save it as a standard (baseline) JPEG first (macOS: sips -s format jpeg <file> --out <new file>)');
    } else if ((m >= 0xc3 && m <= 0xcf) || m === 0xdc || m === 0xde || m === 0xdf) {
      throw refuse('JPEG uses a lossless, hierarchical or arithmetic coding this tool does not read');
    } else if (m === 0xda) {
      return decodeScan(buf, body, end, { frame, quant, dc, ac, interval, adobe });
    }
    // every other segment (APPn, COM and the rest) is read past and never copied
    i = end;
  }
}

function decodeScan(buf, body, start, { frame, quant, dc, ac, interval, adobe }) {
  if (!frame) throw refuse('JPEG has image data before its frame header');
  const count = body[0];
  if (!count || body.length !== 1 + count * 2 + 3) throw refuse('JPEG scan header is damaged');
  if (count !== frame.components.length) throw refuse('JPEG stores its colours in separate scans, which this tool does not read');
  const ss = body[1 + count * 2];
  const se = body[2 + count * 2];
  const approx = body[3 + count * 2];
  if (ss !== 0 || se !== 63 || approx !== 0) throw refuse('JPEG scan header is damaged');
  const order = [];
  for (let c = 0; c < count; c += 1) {
    const comp = frame.components.find((x) => x.id === body[1 + c * 2]);
    if (!comp || order.includes(comp)) throw refuse('JPEG scan names a component its frame does not have');
    comp.dcTable = dc.get(body[2 + c * 2] >> 4);
    comp.acTable = ac.get(body[2 + c * 2] & 0x0f);
    comp.quant = quant.get(comp.tq);
    if (!comp.dcTable || !comp.acTable || !comp.quant) throw refuse('JPEG scan uses a table the file does not define');
    order.push(comp);
  }
  const { width, height, components } = frame;
  const hmax = Math.max(...components.map((x) => x.h));
  const vmax = Math.max(...components.map((x) => x.v));
  const single = count === 1;
  const mcusX = Math.ceil(width / (8 * hmax));
  const mcusY = Math.ceil(height / (8 * vmax));
  for (const comp of components) {
    comp.pred = 0;
    if (single) {
      comp.blocksW = Math.ceil(Math.ceil((width * comp.h) / hmax) / 8);
      comp.blocksH = Math.ceil(Math.ceil((height * comp.v) / vmax) / 8);
    } else {
      comp.blocksW = mcusX * comp.h;
      comp.blocksH = mcusY * comp.v;
    }
    comp.coef = new Int16Array(comp.blocksW * comp.blocksH * 64);
  }
  const reader = new ScanReader(buf, start);
  const total = single ? components[0].blocksW * components[0].blocksH : mcusX * mcusY;
  let restarts = 0;
  for (let m = 0; m < total; m += 1) {
    if (single) {
      const comp = components[0];
      decodeBlock(reader, comp, comp.coef, m * 64);
    } else {
      const mx = m % mcusX;
      const my = Math.floor(m / mcusX);
      for (const comp of order) {
        for (let v = 0; v < comp.v; v += 1) {
          for (let h = 0; h < comp.h; h += 1) {
            const block = (my * comp.v + v) * comp.blocksW + mx * comp.h + h;
            decodeBlock(reader, comp, comp.coef, block * 64);
          }
        }
      }
    }
    if (interval && (m + 1) % interval === 0 && m + 1 < total) {
      reader.restart(restarts & 7);
      restarts += 1;
      for (const comp of components) comp.pred = 0;
    }
  }
  // After the picture: anything up to the end marker is read past (never copied), but a second scan
  // would change the picture and is refused.
  let j = reader.pos;
  for (;;) {
    while (j < buf.length && buf[j] !== 0xff) j += 1;
    if (j + 1 >= buf.length) throw refuse('JPEG has no end marker');
    const m = buf[j + 1];
    if (m === 0xd9) break;
    if (m === 0xda) throw refuse('JPEG has more than one scan, which this tool does not read');
    if (m === 0x00 || m === 0x01 || m === 0xff || (m >= 0xd0 && m <= 0xd7)) {
      j += 1;
      continue;
    }
    if (j + 4 > buf.length) throw refuse('JPEG has no end marker');
    j += 2 + buf.readUInt16BE(j + 2);
  }
  // Colour handling is carried in the APP markers, so it is restated, not copied: an Adobe transform
  // when the file had one (or used R, G, B component ids), a plain JFIF header otherwise.
  const rgbIds = components.length === 3 && components.every((x, k) => x.id === [0x52, 0x47, 0x42][k]);
  let transform = adobe;
  if (transform !== null && transform > 2) throw refuse('JPEG colour transform is invalid');
  if (transform === null && rgbIds) transform = 0;
  return { width, height, components, transform };
}

class ScanWriter {
  constructor() {
    this.bytes = [];
    this.acc = 0;
    this.n = 0;
  }

  put(code, size) {
    for (let k = size - 1; k >= 0; k -= 1) {
      this.acc = (this.acc << 1) | ((code >> k) & 1);
      this.n += 1;
      if (this.n === 8) {
        this.bytes.push(this.acc);
        if (this.acc === 0xff) this.bytes.push(0x00);
        this.acc = 0;
        this.n = 0;
      }
    }
  }

  finish() {
    if (this.n) this.put((1 << (8 - this.n)) - 1, 8 - this.n);
    return Buffer.from(this.bytes);
  }
}

function category(v) {
  let a = Math.abs(v);
  let s = 0;
  while (a) {
    s += 1;
    a >>= 1;
  }
  return s;
}

function putValue(writer, v, s) {
  if (s) writer.put(v < 0 ? v + (1 << s) - 1 : v, s);
}

function encodeBlock(writer, coef, offset, dcTab, acTab, comp) {
  const diff = coef[offset] - comp.pred;
  comp.pred = coef[offset];
  const t = category(diff);
  writer.put(dcTab.code[t], dcTab.size[t]);
  putValue(writer, diff, t);
  let run = 0;
  for (let k = 1; k < 64; k += 1) {
    const c = coef[offset + k];
    if (c === 0) {
      run += 1;
      continue;
    }
    while (run > 15) {
      writer.put(acTab.code[0xf0], acTab.size[0xf0]);
      run -= 16;
    }
    const s = category(c);
    const sym = (run << 4) | s;
    writer.put(acTab.code[sym], acTab.size[sym]);
    putValue(writer, c, s);
    run = 0;
  }
  if (run) writer.put(acTab.code[0x00], acTab.size[0x00]);
}

function jpegSegment(marker, body) {
  const out = Buffer.alloc(4 + body.length);
  out[0] = 0xff;
  out[1] = marker;
  out.writeUInt16BE(body.length + 2, 2);
  Buffer.from(body).copy(out, 4);
  return out;
}

export function rebuildJpeg(buf) {
  const { width, height, components, transform } = readJpeg(buf);
  const single = components.length === 1;
  // Quantisation tables are renumbered in order of first use, and only used ones are written.
  const tableIds = [];
  for (const comp of components) {
    if (!tableIds.includes(comp.quant)) tableIds.push(comp.quant);
    comp.tqOut = tableIds.indexOf(comp.quant);
  }
  const dqt = [];
  tableIds.forEach((values, id) => {
    if (values.some((v) => v > 255)) throw refuse('JPEG uses quantisation values above 255, which a standard JPEG cannot hold');
    dqt.push(id, ...values);
  });
  const sof = [8, height >> 8, height & 0xff, width >> 8, width & 0xff, components.length];
  components.forEach((comp, k) => sof.push(k + 1, single ? 0x11 : (comp.h << 4) | comp.v, comp.tqOut));
  const dht = [];
  const tables = single ? [[0, 0, STD_DC_LUMA], [1, 0, STD_AC_LUMA]] : [[0, 0, STD_DC_LUMA], [1, 0, STD_AC_LUMA], [0, 1, STD_DC_CHROMA], [1, 1, STD_AC_CHROMA]];
  for (const [klass, id, t] of tables) dht.push((klass << 4) | id, ...t.counts, ...t.symbols);
  const sos = [components.length];
  components.forEach((comp, k) => sos.push(k + 1, k === 0 ? 0x00 : 0x11));
  sos.push(0, 63, 0);

  const writer = new ScanWriter();
  for (const comp of components) comp.pred = 0;
  const tab = (k) => [ENC.dc[k === 0 ? 0 : 1], ENC.ac[k === 0 ? 0 : 1]];
  if (single) {
    const comp = components[0];
    const [d, a] = tab(0);
    for (let b = 0; b < comp.blocksW * comp.blocksH; b += 1) encodeBlock(writer, comp.coef, b * 64, d, a, comp);
  } else {
    const hmax = Math.max(...components.map((x) => x.h));
    const vmax = Math.max(...components.map((x) => x.v));
    const mcusX = Math.ceil(width / (8 * hmax));
    const mcusY = Math.ceil(height / (8 * vmax));
    for (let my = 0; my < mcusY; my += 1) {
      for (let mx = 0; mx < mcusX; mx += 1) {
        components.forEach((comp, k) => {
          const [d, a] = tab(k);
          for (let v = 0; v < comp.v; v += 1) {
            for (let h = 0; h < comp.h; h += 1) encodeBlock(writer, comp.coef, ((my * comp.v + v) * comp.blocksW + mx * comp.h + h) * 64, d, a, comp);
          }
        });
      }
    }
  }
  const app = transform !== null
    ? [jpegSegment(0xee, [0x41, 0x64, 0x6f, 0x62, 0x65, 0x00, 0x64, 0, 0, 0, 0, transform])]
    : components.length === 4 ? [] : [jpegSegment(0xe0, [0x4a, 0x46, 0x49, 0x46, 0x00, 1, 1, 0, 0, 1, 0, 1, 0, 0])];
  return Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    ...app,
    jpegSegment(0xdb, dqt),
    jpegSegment(0xc0, sof),
    jpegSegment(0xc4, dht),
    jpegSegment(0xda, sos),
    writer.finish(),
    Buffer.from([0xff, 0xd9]),
  ]);
}

// ---------------------------------------------------------------- entry points

const JPEG_EXTENSIONS = new Set(['.jpg', '.jpeg']);
const PNG_EXTENSIONS = new Set(['.png']);

// Returns the image rebuilt from its picture, or null for a format this owner does not read.
export function rebuildImage(buf, ext) {
  const e = ext.toLowerCase();
  if (JPEG_EXTENSIONS.has(e)) return rebuildJpeg(buf);
  if (PNG_EXTENSIONS.has(e)) return rebuildPng(buf);
  return null;
}

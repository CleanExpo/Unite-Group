// Test-only builders for small but REAL images: every file here decodes in an ordinary viewer, so the
// rebuild in scripts/website/lib/image-rebuild.mjs is tested on what a client could actually send, not
// on byte strings that merely start with the right markers. Each builder takes "plant" options that put
// private bytes in one specific place, so a test can show those bytes never reach a published file.
//
// The encoders here are written independently of the module under test (no shared code), so they act
// as a second implementation, not a mirror.
import { crc32, deflateSync, inflateSync } from 'node:zlib';

export const PRIVATE = Buffer.from('PRIVATE-CLIENT-MATERIAL');

// ---------------------------------------------------------------- JPEG

export function jpegSegment(marker, body) {
  const out = Buffer.alloc(4 + body.length);
  out[0] = 0xff;
  out[1] = marker;
  out.writeUInt16BE(body.length + 2, 2);
  Buffer.from(body).copy(out, 4);
  return out;
}

// ITU-T T.81 table K.3 (luminance DC), the only DC table these test pictures use.
const DC_COUNTS = [0, 1, 5, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0];
const DC_SYMBOLS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
// An AC table holding only end-of-block (code "0"): every block is flat, which is a valid picture.
const AC_COUNTS = [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const AC_SYMBOLS = [0x00];

function dcCodes() {
  const codes = new Map();
  let code = 0;
  let k = 0;
  for (let len = 1; len <= 16; len += 1) {
    for (let n = 0; n < DC_COUNTS[len - 1]; n += 1) {
      codes.set(DC_SYMBOLS[k], [code, len]);
      code += 1;
      k += 1;
    }
    code <<= 1;
  }
  return codes;
}

function bitWriter() {
  const bytes = [];
  let acc = 0;
  let n = 0;
  const put = (value, size) => {
    for (let b = size - 1; b >= 0; b -= 1) {
      acc = (acc << 1) | ((value >> b) & 1);
      n += 1;
      if (n === 8) {
        bytes.push(acc);
        if (acc === 0xff) bytes.push(0x00);
        acc = 0;
        n = 0;
      }
    }
  };
  const pad = () => {
    if (n) put((1 << (8 - n)) - 1, 8 - n);
  };
  return { put, pad, bytes };
}

// A greyscale baseline JPEG whose 8x8 blocks are flat, with the given DC value per block (row-major).
// Options plant bytes: afterSoi / beforeSos are extra segments; dqtExtra, sofExtra, dhtExtra, sosExtra
// and driExtra append bytes inside those segments; scanTail goes between the picture data and EOI;
// afterEoi follows EOI; unusedTables adds a quantisation table and a Huffman table no component uses.
export function tinyJpeg({
  dcs = [0], width = 8, height = 8, restart = 0, afterSoi = [], beforeSos = [], dqtExtra = null, sofExtra = null,
  dhtExtra = null, sosExtra = null, driExtra = null, scanTail = null, afterEoi = null, unusedTables = false,
} = {}) {
  const blocks = Math.ceil(width / 8) * Math.ceil(height / 8);
  const codes = dcCodes();
  const w = bitWriter();
  let pred = 0;
  const scan = [];
  let restarts = 0;
  for (let b = 0; b < blocks; b += 1) {
    const dc = dcs[b % dcs.length];
    const diff = dc - pred;
    pred = dc;
    let size = 0;
    for (let a = Math.abs(diff); a; a >>= 1) size += 1;
    const [code, len] = codes.get(size);
    w.put(code, len);
    if (size) w.put(diff < 0 ? diff + (1 << size) - 1 : diff, size);
    w.put(0, 1); // end of block
    if (restart && (b + 1) % restart === 0 && b + 1 < blocks) {
      w.pad();
      scan.push(...w.bytes.splice(0), 0xff, 0xd0 + (restarts & 7));
      restarts += 1;
      pred = 0;
    }
  }
  w.pad();
  scan.push(...w.bytes);
  const with_ = (body, extra) => (extra ? Buffer.concat([Buffer.from(body), extra]) : Buffer.from(body));
  const dqt = [0x00, ...new Array(64).fill(1)];
  if (unusedTables) dqt.push(0x01, ...new Array(64).fill(7));
  const dht = [0x00, ...DC_COUNTS, ...DC_SYMBOLS, 0x10, ...AC_COUNTS, ...AC_SYMBOLS];
  if (unusedTables) dht.push(0x11, ...AC_COUNTS, ...AC_SYMBOLS);
  return Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    ...afterSoi,
    jpegSegment(0xdb, with_(dqt, dqtExtra)),
    jpegSegment(0xc0, with_([8, height >> 8, height & 0xff, width >> 8, width & 0xff, 1, 1, 0x11, 0], sofExtra)),
    jpegSegment(0xc4, with_(dht, dhtExtra)),
    ...(restart ? [jpegSegment(0xdd, with_([restart >> 8, restart & 0xff], driExtra))] : []),
    ...beforeSos,
    jpegSegment(0xda, with_([1, 1, 0x00, 0, 63, 0], sosExtra)),
    Buffer.from(scan),
    ...(scanTail ? [scanTail] : []),
    Buffer.from([0xff, 0xd9]),
    ...(afterEoi ? [afterEoi] : []),
  ]);
}

// Inserts segments right after SOI of an existing JPEG (used to plant APP1/APP2/COM in a real file).
export function withSegmentsAfterSoi(jpeg, segments) {
  return Buffer.concat([jpeg.subarray(0, 2), ...segments, jpeg.subarray(2)]);
}

// ---------------------------------------------------------------- PNG

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export function pngChunk(type, data = Buffer.alloc(0)) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'latin1');
  Buffer.from(data).copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

// An 8-bit, non-interlaced PNG. colour 2 (RGB), 6 (RGBA), 0 (grey) or 3 (palette, one index byte per
// pixel). pixel(x, y) returns the samples for one pixel. filter is the row filter written (0 none,
// 1 sub). Planting options: beforeIdat / afterIdat chunks, idatTail (bytes after the zlib stream inside
// IDAT), iendData (bytes inside IEND), afterIend (bytes after the file's end chunk).
export function tinyPng({
  width = 4, height = 3, colour = 2, pixel = (x, y) => [x * 40, y * 60, 90], palette = null, trns = null,
  filter = 0, beforeIdat = [], afterIdat = [], idatTail = null, iendData = null, afterIend = null,
} = {}) {
  const channels = { 0: 1, 2: 3, 3: 1, 6: 4 }[colour];
  const rowBytes = width * channels;
  const raw = Buffer.alloc(height * (rowBytes + 1));
  for (let y = 0; y < height; y += 1) {
    const row = Buffer.alloc(rowBytes);
    for (let x = 0; x < width; x += 1) Buffer.from(pixel(x, y)).copy(row, x * channels);
    const o = y * (rowBytes + 1);
    raw[o] = filter;
    for (let k = 0; k < rowBytes; k += 1) raw[o + 1 + k] = filter === 1 ? (row[k] - (k >= channels ? row[k - channels] : 0)) & 0xff : row[k];
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head[8] = 8;
  head[9] = colour;
  const idat = deflateSync(raw);
  return Buffer.concat([
    SIGNATURE,
    pngChunk('IHDR', head),
    ...(palette ? [pngChunk('PLTE', Buffer.from(palette))] : []),
    ...(trns ? [pngChunk('tRNS', Buffer.from(trns))] : []),
    ...beforeIdat,
    pngChunk('IDAT', idatTail ? Buffer.concat([idat, idatTail]) : idat),
    ...afterIdat,
    pngChunk('IEND', iendData ?? Buffer.alloc(0)),
    ...(afterIend ? [afterIend] : []),
  ]);
}

// Reads the chunks of a PNG with each IDAT run inflated, so two files can be compared by content
// without depending on how a particular zlib compresses.
export function pngContent(buf) {
  const out = [];
  let i = 8;
  const idat = [];
  while (i < buf.length) {
    const len = buf.readUInt32BE(i);
    const type = buf.toString('latin1', i + 4, i + 8);
    const data = buf.subarray(i + 8, i + 8 + len);
    if (type === 'IDAT') idat.push(data);
    else {
      if (idat.length) out.push(['IDAT', inflateSync(Buffer.concat(idat.splice(0))).toString('hex')]);
      out.push([type, data.toString('hex')]);
    }
    i += 12 + len;
    if (type === 'IEND') break;
  }
  return out;
}

// Decodes an 8-bit non-interlaced PNG to its pixel bytes (palette images to their RGB(A) colours):
// an independent decoder, used to show the rebuild keeps the picture exactly.
export function pngPixels(buf) {
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  const colour = buf[25];
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[colour];
  let plte = null;
  let trns = null;
  const idat = [];
  for (let i = 8; i < buf.length;) {
    const len = buf.readUInt32BE(i);
    const type = buf.toString('latin1', i + 4, i + 8);
    const data = buf.subarray(i + 8, i + 8 + len);
    if (type === 'PLTE') plte = data;
    if (type === 'tRNS') trns = data;
    if (type === 'IDAT') idat.push(data);
    i += 12 + len;
    if (type === 'IEND') break;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const rowBytes = width * channels;
  const rows = Buffer.alloc(height * rowBytes);
  for (let y = 0; y < height; y += 1) {
    const f = raw[y * (rowBytes + 1)];
    for (let x = 0; x < rowBytes; x += 1) {
      const a = x >= channels ? rows[y * rowBytes + x - channels] : 0;
      const b = y ? rows[(y - 1) * rowBytes + x] : 0;
      const c = x >= channels && y ? rows[(y - 1) * rowBytes + x - channels] : 0;
      const p = a + b - c;
      const paeth = Math.abs(p - a) <= Math.abs(p - b) && Math.abs(p - a) <= Math.abs(p - c) ? a : Math.abs(p - b) <= Math.abs(p - c) ? b : c;
      const pred = [0, a, b, (a + b) >> 1, paeth][f];
      rows[y * rowBytes + x] = (raw[y * (rowBytes + 1) + 1 + x] + pred) & 0xff;
    }
  }
  if (colour !== 3) return rows;
  const out = [];
  for (const index of rows) out.push(...plte.subarray(index * 3, index * 3 + 3), trns && index < trns.length ? trns[index] : 255);
  return Buffer.from(out);
}

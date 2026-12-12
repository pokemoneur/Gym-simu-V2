import fs from 'node:fs';
import zlib from 'node:zlib';

const root = new URL('../', import.meta.url);
const modelPath = new URL('models/Pokemon_Gym_Arena_WebGame.glb', root);
const leaguePath = new URL('models/Pokemon_Gym_League_Battlefield.glb', root);
const source = fs.readFileSync(modelPath);

function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) {
    c ^= byte;
    for (let bit = 0; bit < 8; bit++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type, data) {
  const name = Buffer.from(type), out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0); name.copy(out, 4); data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}
function png(width, height, rgba) {
  const rows = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) rgba.copy(rows, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  const header = Buffer.alloc(13); header.writeUInt32BE(width, 0); header.writeUInt32BE(height, 4);
  header[8] = 8; header[9] = 6;
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]), pngChunk('IHDR', header), pngChunk('IDAT', zlib.deflateSync(rows, { level: 9 })), pngChunk('IEND', Buffer.alloc(0))]);
}
function hash2(x, y) {
  let n = (Math.imul(x | 0, 0x1f123bb5) ^ Math.imul(y | 0, 0x5f356495)) >>> 0;
  n = Math.imul(n ^ (n >>> 15), n | 1); n ^= n + Math.imul(n ^ (n >>> 7), n | 61);
  return ((n ^ (n >>> 14)) >>> 0) / 4294967295;
}
function noise(x, y, scale) {
  const gx = x / scale, gy = y / scale, ix = Math.floor(gx), iy = Math.floor(gy);
  const fx = gx - ix, fy = gy - iy, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy), b = hash2(ix + 1, iy), c = hash2(ix, iy + 1), d = hash2(ix + 1, iy + 1);
  return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
}
function segmentDistance(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}
function makeDirtPng(width = 2048, height = 1280) {
  const pixels = Buffer.alloc(width * height * 4);
  const r = Math.min(width, height) * 0.145, ri = Math.min(width, height) * 0.078;
  const line = Math.max(5, width * 0.0034), left = width * 0.115, right = width * 0.885, top = height * 0.135, bottom = height * 0.865;
  const midX = width / 2, midY = height / 2, boxW = width * 0.062, boxH = height * 0.23;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const nx = x / width * 2 - 1, ny = y / height * 2 - 1;
    const edge = Math.pow(Math.max(0, Math.min(1, (Math.hypot(nx * .92, ny * 1.05) - .35) / .85)), 1.35);
    const grain = (hash2(x, y) - .5) * 18;
    const n = (noise(x, y, 16) - .5) * 30 + (noise(x, y, 42) - .5) * 23 + (noise(x, y, 110) - .5) * 17 + (noise(x, y, 280) - .5) * 11 + grain;
    let red = 212 * (1 - edge) + 166 * edge + n;
    let green = 162 * (1 - edge) + 104 * edge + n * .8;
    let blue = 74 * (1 - edge) + 34 * edge + n * .45;
    // Fine, irregular chalk markings and a center circle.
    const d = Math.min(Math.abs(x - left), Math.abs(x - right), Math.abs(y - top), Math.abs(y - bottom), Math.abs(x - midX));
    const circle = Math.abs(Math.hypot(x - midX, y - midY) - r);
    const innerCircle = Math.abs(Math.hypot(x - midX, y - midY) - ri);
    const boxDist = Math.min(segmentDistance(x,y,left,midY-boxH/2,left+boxW,midY-boxH/2),segmentDistance(x,y,left,midY+boxH/2,left+boxW,midY+boxH/2),segmentDistance(x,y,right-boxW,midY-boxH/2,right,midY-boxH/2),segmentDistance(x,y,right-boxW,midY+boxH/2,right,midY+boxH/2));
    if ((x >= left && x <= right && y >= top && y <= bottom && (d < line / 2 || circle < line / 2 || innerCircle < line / 2)) || (boxDist < line / 2 && Math.abs(y - midY) < boxH / 2)) {
      red = 246; green = 244; blue = 238;
    }
    const i = (y * width + x) * 4;
    pixels[i] = Math.max(0, Math.min(255, red)); pixels[i + 1] = Math.max(0, Math.min(255, green));
    pixels[i + 2] = Math.max(0, Math.min(255, blue)); pixels[i + 3] = 255;
  }
  return png(width, height, pixels);
}
function parseGlb(bytes) {
  if (bytes.readUInt32LE(0) !== 0x46546c67 || bytes.readUInt32LE(4) !== 2) throw new Error('Unsupported GLB');
  let offset = 12, json, bin;
  while (offset < bytes.length) {
    const length = bytes.readUInt32LE(offset), type = bytes.readUInt32LE(offset + 4), part = bytes.subarray(offset + 8, offset + 8 + length);
    if (type === 0x4e4f534a) json = JSON.parse(part.toString('utf8').trimEnd());
    if (type === 0x004e4942) bin = Buffer.from(part);
    offset += 8 + length;
  }
  if (!json || !bin) throw new Error('GLB chunks are incomplete');
  return { json, bin };
}
function buildGlb(doc, binary) {
  const pad = (b, byte) => Buffer.concat([b, Buffer.alloc((4 - b.length % 4) % 4, byte)]);
  const json = pad(Buffer.from(JSON.stringify(doc)), 0x20), bin = pad(binary, 0);
  const out = Buffer.alloc(12 + 8 + json.length + 8 + bin.length);
  out.writeUInt32LE(0x46546c67, 0); out.writeUInt32LE(2, 4); out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(json.length, 12); out.writeUInt32LE(0x4e4f534a, 16); json.copy(out, 20);
  const b = 20 + json.length; out.writeUInt32LE(bin.length, b); out.writeUInt32LE(0x004e4942, b + 4); bin.copy(out, b + 8);
  return out;
}

if (!fs.existsSync(leaguePath)) fs.copyFileSync(modelPath, leaguePath);
const { json, bin } = parseGlb(source);
if (json.images?.some(image => image.name === 'Dirt_Training_Field_Tex')) {
  console.log('G4 field texture is already embedded; League Battlefield backup refreshed.');
  process.exit(0);
}
const dirt = makeDirtPng();
const offset = (bin.length + 3) & ~3;
const binary = Buffer.concat([bin, Buffer.alloc(offset - bin.length), dirt]);
json.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: dirt.length });
json.images.push({ name: 'Dirt_Training_Field_Tex', bufferView: json.bufferViews.length - 1, mimeType: 'image/png' });
const courtTexture = json.textures.find(texture => texture.source === 1);
json.textures.push({ name: 'Dirt_Training_Field_Tex', sampler: courtTexture?.sampler ?? 0, source: json.images.length - 1 });
json.buffers[0].byteLength = binary.length;
fs.writeFileSync(modelPath, buildGlb(json, binary));
console.log(`Embedded ${dirt.length.toLocaleString()} byte dirt-field texture; kept the original court in ${leaguePath.pathname}.`);

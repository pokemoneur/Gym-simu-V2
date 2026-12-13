import fs from 'node:fs';
import zlib from 'node:zlib';

const root = new URL('../', import.meta.url);
const modelPath = new URL('models/Pokemon_Gym_Arena_WebGame.glb', root);
const leaguePath = new URL('models/Pokemon_Gym_League_Battlefield.glb', root);
const floorAssets = new URL('assets/arena/floors/', root);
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
function makeFloorPng(style, width = 1536, height = 960) {
  const palettes = {
    futuristic: [[12, 45, 70], [20, 112, 142], [30, 196, 220]],
    grass: [[22, 75, 43], [44, 132, 61], [89, 169, 79]],
    fire: [[38, 22, 29], [116, 35, 29], [224, 72, 24]],
  };
  const [edgeColor, baseColor, brightColor] = palettes[style];
  const rgba = Buffer.alloc(width * height * 4);
  const left=width*.09,right=width*.91,top=height*.1,bottom=height*.9,mx=width/2,my=height/2;
  const circle=Math.min(width,height)*.16, line=Math.max(4,width*.0035);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const n=(noise(x,y,20)-.5)*34+(noise(x,y,64)-.5)*28+(noise(x,y,190)-.5)*16+(hash2(x,y)-.5)*13;
    const edge=Math.max(0,Math.min(1,(Math.hypot((x/width*2-1)*.92,(y/height*2-1)*1.04)-.32)/.88));
    let c=baseColor.map((v,i)=>v*(1-edge)+edgeColor[i]*edge+n);
    if(style==='futuristic'){
      const gx=Math.abs((x%96)-48),gy=Math.abs((y%96)-48);
      if(gx<1.6||gy<1.6)c=[26,206,244];
      if(gx<3.5||gy<3.5)c=c.map((v,i)=>v*.72+brightColor[i]*.28);
    }else if(style==='fire'){
      const cellX=Math.floor(x/62),cellY=Math.floor(y/62),fx=x%62,fy=y%62;
      const crack=Math.min(Math.abs(fx-(14+hash2(cellX,cellY)*34)),Math.abs(fy-(14+hash2(cellX+7,cellY+3)*34)));
      if(crack<1.7)c=[255,132+Math.floor(hash2(cellX,cellY)*90),29];
    }else{
      const tile=(x%128<2||y%128<2);
      if(tile)c=c.map(v=>v*.7);
    }
    const d=Math.min(Math.abs(x-left),Math.abs(x-right),Math.abs(y-top),Math.abs(y-bottom),Math.abs(x-mx));
    const ring=Math.abs(Math.hypot(x-mx,y-my)-circle), ringInner=Math.abs(Math.hypot(x-mx,y-my)-circle*.54);
    if(d<line/2||ring<line/2||ringInner<line/2)c=[247,245,238];
    const i=(y*width+x)*4;rgba[i]=Math.max(0,Math.min(255,c[0]));rgba[i+1]=Math.max(0,Math.min(255,c[1]));rgba[i+2]=Math.max(0,Math.min(255,c[2]));rgba[i+3]=255;
  }
  return png(width,height,rgba);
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
const { json, bin: originalBin } = parseGlb(source);
const binaryChunks = [originalBin];
let binaryLength = originalBin.length;
fs.mkdirSync(floorAssets, { recursive: true });
const floorSpecs = [
  { texture:'Battle_Court_Tex', file:'red_court.png', style:null },
  { texture:'Dirt_Training_Field_Tex', file:'dirt_court.png', style:'dirt' },
  { texture:'Futuristic_Cyan_Grid_Tex', file:'futuristic_court.png', style:'futuristic' },
  { texture:'Turf_Court_Tex', file:'grass_court.png', style:'grass' },
  { texture:'Magma_Cracked_Court_Tex', file:'fire_court.png', style:'fire' },
];
const existingImageNames = new Set((json.images||[]).map(image=>image.name));
const imageByName = new Map((json.images||[]).map((image,index)=>[image.name,index]));
const sampler = json.textures.find(texture=>texture.source===1)?.sampler ?? 0;
const imageBytes = image => image?.bufferView===undefined ? null : (()=>{const view=json.bufferViews[image.bufferView],start=view.byteOffset||0;return originalBin.subarray(start,start+view.byteLength)})();
const embeddedDirt=imageBytes(json.images.find(image=>image.name==='Dirt_Training_Field_Tex'));
if(!embeddedDirt) {
  const dirt=makeDirtPng();
  const aligned=(binaryLength+3)&~3;binaryChunks.push(Buffer.alloc(aligned-binaryLength),dirt);binaryLength=aligned+dirt.length;
  json.bufferViews.push({buffer:0,byteOffset:aligned,byteLength:dirt.length});
  json.images.push({name:'Dirt_Training_Field_Tex',bufferView:json.bufferViews.length-1,mimeType:'image/png'});
  imageByName.set('Dirt_Training_Field_Tex',json.images.length-1);
}
const fileBytes = new Map();
for(const spec of floorSpecs){
  let bytes;
  if(spec.style===null)bytes=imageBytes(json.images.find(image=>image.name===spec.texture));
  else if(spec.style==='dirt')bytes=embeddedDirt||makeDirtPng();
  else bytes=makeFloorPng(spec.style);
  if(!bytes)throw new Error(`Missing source image for ${spec.texture}`);
  fileBytes.set(spec.file,bytes);fs.writeFileSync(new URL(spec.file,floorAssets),bytes);
  let imageIndex=imageByName.get(spec.texture);
  if(imageIndex===undefined){const aligned=(binaryLength+3)&~3;binaryChunks.push(Buffer.alloc(aligned-binaryLength),bytes);binaryLength=aligned+bytes.length;json.bufferViews.push({buffer:0,byteOffset:aligned,byteLength:bytes.length});json.images.push({name:spec.texture,bufferView:json.bufferViews.length-1,mimeType:'image/png'});imageIndex=json.images.length-1;imageByName.set(spec.texture,imageIndex)}
  if(!json.textures.some(texture=>texture.name===spec.texture))json.textures.push({name:spec.texture,sampler,source:imageIndex});
}
const binary=Buffer.concat(binaryChunks);
json.buffers[0].byteLength=binary.length;
fs.writeFileSync(modelPath,buildGlb(json,binary));
console.log(`Built ${floorSpecs.length} arena floor textures and embedded them in the G4 GLB. Original league arena backup: ${leaguePath.pathname}.`);

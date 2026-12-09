// Strip a Thrixel GLB to what the game renders (POSITION, NORMAL, indices) and bake each
// material's team-colour role + average colour into it (material.extras.role, baseColorFactor).
// usage: node tools/optimize-glb.mjs <in.glb> <out.glb> <key>    (table: tools/mech-materials.json)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const [, , inPath, outPath, key] = process.argv;
const here = path.dirname(fileURLToPath(import.meta.url));
const table = JSON.parse(fs.readFileSync(path.join(here, 'mech-materials.json'), 'utf8'))[key] || [];
const lin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));

const buf = fs.readFileSync(inPath);
if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error('not a GLB');
const jsonLen = buf.readUInt32LE(12);
const json = JSON.parse(buf.slice(20, 20 + jsonLen).toString('utf8'));
const binStart = 20 + jsonLen;
const bin = buf.slice(binStart + 8, binStart + 8 + buf.readUInt32LE(binStart));

const keep = new Set();
for (const m of json.meshes) for (const p of m.primitives) {
  for (const k of Object.keys(p.attributes)) if (k !== 'POSITION' && k !== 'NORMAL') delete p.attributes[k];
  keep.add(p.attributes.POSITION);
  if (p.attributes.NORMAL != null) keep.add(p.attributes.NORMAL);
  if (p.indices != null) keep.add(p.indices);
  delete p.targets;
}

const views = [], viewMap = new Map(), parts = [], accessors = [], accMap = new Map();
let cursor = 0;
json.accessors.forEach((a, i) => {
  if (!keep.has(i)) return;
  let nv = viewMap.get(a.bufferView);
  if (nv == null) {
    const bv = json.bufferViews[a.bufferView];
    const start = bv.byteOffset || 0;
    const pad = (4 - (cursor % 4)) % 4;
    if (pad) { parts.push(Buffer.alloc(pad)); cursor += pad; }
    const v = { buffer: 0, byteOffset: cursor, byteLength: bv.byteLength };
    if (bv.byteStride) v.byteStride = bv.byteStride;
    if (bv.target) v.target = bv.target;
    parts.push(bin.slice(start, start + bv.byteLength));
    cursor += bv.byteLength;
    nv = views.length; views.push(v); viewMap.set(a.bufferView, nv);
  }
  accMap.set(i, accessors.length);
  accessors.push({ ...a, bufferView: nv });
});
for (const m of json.meshes) for (const p of m.primitives) {
  for (const k of Object.keys(p.attributes)) p.attributes[k] = accMap.get(p.attributes[k]);
  if (p.indices != null) p.indices = accMap.get(p.indices);
}
delete json.animations; delete json.skins;
json.accessors = accessors;
json.bufferViews = views;
json.buffers = [{ byteLength: cursor }];

let baked = 0;
for (const mat of json.materials || []) {
  const pbr = (mat.pbrMetallicRoughness ||= {});
  delete pbr.baseColorTexture; delete pbr.metallicRoughnessTexture;
  delete mat.normalTexture; delete mat.occlusionTexture; delete mat.emissiveTexture;
  const row = table.find((r) => r.name === mat.name);
  if (row) {
    pbr.baseColorFactor = [...row.rgb.map(lin), 1];
    mat.extras = { ...(mat.extras || {}), role: row.role };
    baked++;
  }
}
delete json.textures; delete json.images; delete json.samplers;
const noTex = (arr) => (arr || []).filter((e) => !/texture/i.test(e));
if (json.extensionsUsed) json.extensionsUsed = noTex(json.extensionsUsed);
if (json.extensionsRequired) { json.extensionsRequired = noTex(json.extensionsRequired); if (!json.extensionsRequired.length) delete json.extensionsRequired; }

const jsonBuf = Buffer.from(JSON.stringify(json), 'utf8');
const jsonChunk = Buffer.concat([jsonBuf, Buffer.alloc((4 - (jsonBuf.length % 4)) % 4, 0x20)]);
const binBuf = Buffer.concat(parts);
const binChunk = Buffer.concat([binBuf, Buffer.alloc((4 - (binBuf.length % 4)) % 4)]);
const head = Buffer.alloc(12); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4);
head.writeUInt32LE(12 + 8 + jsonChunk.length + 8 + binChunk.length, 8);
const h0 = Buffer.alloc(8); h0.writeUInt32LE(jsonChunk.length, 0); h0.writeUInt32LE(0x4e4f534a, 4);
const h1 = Buffer.alloc(8); h1.writeUInt32LE(binChunk.length, 0); h1.writeUInt32LE(0x004e4942, 4);
fs.writeFileSync(outPath, Buffer.concat([head, h0, jsonChunk, h1, binChunk]));
console.log(`${key}: ${(buf.length / 1024).toFixed(0)} KB -> ${(fs.statSync(outPath).size / 1024).toFixed(0)} KB, roles baked ${baked}/${(json.materials || []).length}`);

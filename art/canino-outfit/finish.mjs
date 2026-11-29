import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { authorMotions } from "./motions.mjs";

const assets = new URL("../../assets/vendor/three.module.js", import.meta.url);
const deployedAssets = new URL("../../dist/assets/vendor/three.module.js", import.meta.url);
const T = await import(existsSync(assets) ? assets.href : deployedAssets.href);
const { workspace } = await import(new URL("../farah/hero-layout.mjs", existsSync(assets) ? assets : deployedAssets).href);
const require = createRequire(process.env.FARAH_TEXTURE_TOOLS ?
    join(process.env.FARAH_TEXTURE_TOOLS, "package.json") : import.meta.url);
const sharp = require("sharp");
const [input, output] = process.argv.slice(2);
if (!input || !output) throw new Error("Usage: node finish.mjs <tailored GLB> <animated GLB>");

const source = readFileSync(input);
const end = 20 + source.readUInt32LE(12);
const gltf = JSON.parse(source.subarray(20, end));
const originalData = source.subarray(end + 8);
const pad = n => (4 - n % 4) % 4;
const mesh = gltf.meshes.find(item => item.name === "model:Mesh_lambert10_0");
const hairMaterial = gltf.materials[mesh.primitives[0].material];
const image = gltf.images[gltf.textures[hairMaterial.pbrMetallicRoughness.baseColorTexture.index].source];
const imageView = gltf.bufferViews[image.bufferView];
const textureStart = imageView.byteOffset;
const textureEnd = textureStart + imageView.byteLength + pad(imageView.byteLength);
const { data, info: { width, height } } = await sharp(originalData.subarray(textureStart, textureStart + imageView.byteLength))
    .ensureAlpha().raw().toBuffer({ resolveWithObject: true });

for (let i = 0; i < data.length; i += 4) {
    const lightness = (.40 * data[i] + .49 * data[i + 1] + .11 * data[i + 2]) / 255;
    const tone = lightness ** .94;
    data[i] = 29 + 118 * tone;
    data[i + 1] = 22 + 91 * tone;
    data[i + 2] = 18 + 73 * tone;
}
const brown = await sharp(data, { raw: { width, height, channels: 4 } }).png({ compressionLevel: 9 }).toBuffer();
const shift = brown.length + pad(brown.length) - (textureEnd - textureStart);
const binary = [originalData.subarray(0, textureStart), brown, Buffer.alloc(pad(brown.length)), originalData.subarray(textureEnd)];
let offset = originalData.length + shift;
for (const view of gltf.bufferViews) if ((view.byteOffset ?? 0) >= textureEnd) view.byteOffset += shift;
imageView.byteLength = brown.length;
image.name = "Natural brown hair • original strand texture";

function accessor(values, type, size, bounds = false) {
    const result = gltf.accessors.length;
    const view = gltf.bufferViews.length;
    const bytes = Buffer.from(values.buffer, values.byteOffset, values.byteLength);
    gltf.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length });
    binary.push(bytes);
    offset += bytes.length;
    const attributes = { bufferView: view, componentType: 5126, type, count: values.length / size };
    if (bounds) {
        attributes.min = Array(size).fill(Infinity);
        attributes.max = Array(size).fill(-Infinity);
        for (let i = 0; i < values.length; i++) {
            const channel = i % size;
            attributes.min[channel] = Math.min(attributes.min[channel], values[i]);
            attributes.max[channel] = Math.max(attributes.max[channel], values[i]);
        }
    }
    gltf.accessors.push(attributes);
    return result;
}

// A mild expression target affects the mouth corners and cheeks while leaving the base mesh intact.
const faceNode = gltf.nodes.findIndex(node => node.name === "Object_9");
const face = gltf.meshes[gltf.nodes[faceNode].mesh];
const vertex = gltf.accessors[face.primitives[0].attributes.POSITION];
const sourceView = gltf.bufferViews[vertex.bufferView];
const rawStart = (sourceView.byteOffset ?? 0) - ((sourceView.byteOffset ?? 0) >= textureEnd + shift ? shift : 0);
const morph = new Float32Array(vertex.count * 3);
const gaussian = (x, y) => Math.exp(-(x * x + y * y));
for (let i = 0; i < vertex.count; i++) {
    const start = rawStart + (vertex.byteOffset ?? 0) + i * (sourceView.byteStride ?? 12);
    const x = originalData.readFloatLE(start);
    const y = originalData.readFloatLE(start + 4);
    const z = originalData.readFloatLE(start + 8);
    const side = Math.abs(x);
    const front = T.MathUtils.smoothstep(z, .52, 2.3);
    const corner = front * gaussian((side - 2.53) / 1.18, (y - 149.92) / .93);
    const cheek = front * gaussian((side - 4.84) / 1.89, (y - 152.22) / 1.85);
    morph[i * 3] = Math.sign(x) * (.19 * corner + .037 * cheek);
    morph[i * 3 + 1] = .74 * corner + .32 * cheek;
    morph[i * 3 + 2] = -.08 * corner + .10 * cheek;
}
face.primitives[0].targets = [{ POSITION: accessor(morph, "VEC3", 3, true) }];
face.weights = [0];
face.extras = { ...face.extras, targetNames: ["SoftSmile"] };

gltf.animations = authorMotions(T, gltf, .129, workspace).map(({ name, times, tracks, expression }) => {
    const input = accessor(times, "SCALAR", 1, true);
    const samplers = [];
    const channels = [];
    for (const { target, values } of [...tracks, { target: { node: faceNode, path: "weights" }, values: expression }]) {
        const size = target.path === "rotation" ? 4 : target.path === "translation" ? 3 : 1;
        channels.push({ sampler: samplers.length, target });
        samplers.push({
            input, interpolation: "LINEAR",
            output: accessor(values, size === 1 ? "SCALAR" : `VEC${size}`, size)
        });
    }
    return { name, samplers, channels };
});
gltf.asset.extras.variation = "Farah portfolio adaptation. Replaced outfit, natural brown hair, soft smile, and animation clips on the original character rig.";
gltf.buffers[0].byteLength = offset;
const json = Buffer.from(JSON.stringify(gltf));
const jsonPadding = Buffer.alloc(pad(json.length), 32);
const header = Buffer.from(source.subarray(0, 20));
const binaryHeader = Buffer.from(source.subarray(end, end + 8));
header.writeUInt32LE(28 + json.length + jsonPadding.length + offset, 8);
header.writeUInt32LE(json.length + jsonPadding.length, 12);
binaryHeader.writeUInt32LE(offset, 0);
writeFileSync(output, Buffer.concat([header, json, jsonPadding, binaryHeader, ...binary]));

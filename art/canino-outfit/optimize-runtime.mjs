import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// Usage: node optimize-runtime.mjs <original-motion.glb> <output.glb> <meshopt_encoder.module.js>
const [, , input, output, encoder] = process.argv;
if (!input || !output || !encoder || resolve(input) === resolve(output)) {
    throw new Error("Supply a source GLB, a different output GLB, and the Meshoptimizer encoder.");
}
const { MeshoptEncoder } = await import(pathToFileURL(resolve(encoder)));
const decoderHere = new URL("../../assets/vendor/libs/meshopt_decoder.module.js", import.meta.url);
const decoder = existsSync(decoderHere) ? decoderHere : new URL("../../dist/assets/vendor/libs/meshopt_decoder.module.js", import.meta.url);
const { MeshoptDecoder } = await import(decoder);
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);

const original = readFileSync(input);
const jsonLength = original.readUInt32LE(12);
const gltf = JSON.parse(original.toString("utf8", 20, 20 + jsonLength));
const data = original.subarray(28 + jsonLength);
const ext = "EXT_meshopt_compression";
if (gltf.extensionsUsed?.includes(ext)) throw new Error("Use the original uncompressed GLB as input.");
const source = view => data.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength);
const textureCaps = [256,256,1344,1024,768,512,896,736,640,512,512,384,64,256,320,320,
    768,768,768,768,64,64,64,64,832,1216,960,1456,640];
const textureViews = new Map();
const scratch = mkdtempSync(join(tmpdir(), "farah-rig-"));
try {
    const textures = gltf.images.map((image, index) => {
        writeFileSync(join(scratch, index + ".source"), source(gltf.bufferViews[image.bufferView]));
        return { index, limit: textureCaps[index] ?? 1024 };
    });
    writeFileSync(join(scratch, "textures.json"), JSON.stringify(textures));
    const resizeScript = readFileSync(fileURLToPath(new URL("./resize-runtime-textures.ps1", import.meta.url)), "utf8");
    const command = "& {\n" + resizeScript + "\n} -Directory '" + scratch.replaceAll("'", "''") + "'";
    const resize = spawnSync("pwsh.exe", ["-NoProfile", "-NonInteractive", "-EncodedCommand",
        Buffer.from(command, "utf16le").toString("base64")], { stdio: "inherit" });
    if (resize.status !== 0) throw new Error("Texture resizing failed.");
    for (const [index, image] of gltf.images.entries()) {
        const file = join(scratch, index + ".png");
        const raw = source(gltf.bufferViews[image.bufferView]);
        const resized = existsSync(file) ? readFileSync(file) : raw;
        const useResized = resized.length < raw.length;
        if (useResized) image.mimeType = "image/png";
        textureViews.set(image.bufferView, useResized ? resized : raw);
    }
} finally {
    for (const name of readdirSync(scratch)) unlinkSync(join(scratch, name));
    rmdirSync(scratch);
}

const components = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const sizes = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const parts = [];
let offset = 0;
let fallbackOffset = 0;
const seenTextures = new Map();
const align = number => Math.ceil(number / 4) * 4;
function append(bytes) {
    const start = offset;
    parts.push(bytes);
    if (align(bytes.length) !== bytes.length) parts.push(Buffer.alloc(align(bytes.length) - bytes.length));
    offset += align(bytes.length);
    return start;
}

for (const [index, view] of gltf.bufferViews.entries()) {
    const texture = textureViews.get(index);
    if (texture) {
        const hash = createHash("sha256").update(texture).digest("hex");
        if (!seenTextures.has(hash)) seenTextures.set(hash, append(texture));
        view.byteOffset = seenTextures.get(hash);
        view.byteLength = texture.length;
        continue;
    }
    const raw = source(view);
    const matching = gltf.accessors.filter(a => a.bufferView === index);
    const strides = new Set(matching.map(a => sizes[a.componentType] * components[a.type]));
    const stride = view.byteStride ?? (strides.size === 1 ? [...strides][0] : 0);
    const indexData = view.target === 34963;
    const mode = indexData ? "INDICES" : "ATTRIBUTES";
    if (matching.length && stride && Number.isInteger(raw.length / stride) &&
        (indexData ? stride === 4 || stride === 2 : stride % 4 === 0 && stride <= 256)) {
        const count = raw.length / stride;
        const zipped = Buffer.from(MeshoptEncoder.encodeGltfBuffer(raw, count, stride, mode));
        if (zipped.length < raw.length * .98) {
            const confirmed = new Uint8Array(raw.length);
            MeshoptDecoder.decodeGltfBuffer(confirmed, count, stride, zipped, mode);
            if (!raw.equals(confirmed)) throw new Error("Meshoptimizer round trip failed for buffer view " + index);
            view.extensions = { ...view.extensions, [ext]: {
                buffer: 0, byteOffset: append(zipped), byteLength: zipped.length, byteStride: stride, count, mode
            } };
            view.buffer = 1;
            view.byteOffset = fallbackOffset;
            fallbackOffset += align(raw.length);
            continue;
        }
    }
    view.byteOffset = append(raw);
}

if (fallbackOffset) {
    gltf.extensionsUsed = [...(gltf.extensionsUsed ?? []), ext];
    gltf.extensionsRequired = [...(gltf.extensionsRequired ?? []), ext];
    gltf.buffers.push({ byteLength: fallbackOffset, extensions: { [ext]: { fallback: true } } });
}
gltf.buffers[0].byteLength = offset;
const text = Buffer.from(JSON.stringify(gltf));
const length = align(text.length);
const padded = Buffer.alloc(length, 0x20);
text.copy(padded);
const header = Buffer.alloc(20);
header.writeUInt32LE(0x46546c67, 0);
header.writeUInt32LE(2, 4);
header.writeUInt32LE(28 + length + offset, 8);
header.writeUInt32LE(length, 12);
header.writeUInt32LE(0x4e4f534a, 16);
const binary = Buffer.alloc(8);
binary.writeUInt32LE(offset, 0);
binary.writeUInt32LE(0x004e4942, 4);
const result = Buffer.concat([header, padded, binary, ...parts]);
writeFileSync(output, result);
process.stdout.write(original.length + " → " + result.length + " bytes\n");

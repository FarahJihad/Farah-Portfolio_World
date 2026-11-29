import { existsSync, readFileSync, writeFileSync } from "node:fs";

const assets = new URL("../../assets/vendor/three.module.js", import.meta.url);
const deployedAssets = new URL("../../dist/assets/vendor/three.module.js", import.meta.url);
const T = await import(existsSync(assets) ? assets.href : deployedAssets.href);
const [input, output] = process.argv.slice(2);
if (!input || !output) throw new Error("Usage: node build.mjs <Canino3d source GLB> <tailored GLB>");

const original = readFileSync(input);
const jsonEnd = 20 + original.readUInt32LE(12);
const asset = JSON.parse(original.subarray(20, jsonEnd));
if (asset.asset.extras?.title !== "Free Stylized Cartoon Girl Rigged Character" ||
    !asset.asset.extras.author?.startsWith("Canino3d") || asset.skins[0]?.joints.length !== 172) {
    throw new Error("The supplied Canino3d model with its complete skeleton is required.");
}

const originalData = original.subarray(jsonEnd + 8);
const binary = [originalData];
let offset = originalData.length;
const tau = Math.PI * 2;
const { cos, sin, abs, max } = Math;
const { lerp, smoothstep } = T.MathUtils;
const V = (x, y, z) => new T.Vector3(x, y, z);
const pad = (n) => (4 - n % 4) % 4;
const oldOutfit = new Set([31, 33, 37, 39, 41]);
// The original gray chest insert is fully covered by this sweater. Keep the mesh
// and its weights in the GLB, with the insert hidden in the outfit scene.
const coveredByOutfit = new Set([11]);
const [fittingRoot] = asset.nodes.filter(node => node.name === "Object_4");
const skinJoints = asset.skins[0].joints;

function readComponent(accessorIndex, element, channel, size) {
    const a = asset.accessors[accessorIndex];
    const view = asset.bufferViews[a.bufferView];
    const width = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 }[a.componentType];
    const cursor = (view.byteOffset ?? 0) + (a.byteOffset ?? 0) + (view.byteStride ?? size * width) * element + channel * width;
    if (a.componentType === 5126) return originalData.readFloatLE(cursor);
    const value = originalData.readUIntLE(cursor, width);
    return a.normalized ? value / (2 ** (width * 8) - 1) : value;
}

const parents = new Map();
asset.nodes.forEach((node, i) => node.children?.forEach(child => parents.set(child, i)));
const nodeWorld = new Map();
function worldMatrix(index) {
    if (nodeWorld.has(index)) return nodeWorld.get(index);
    const n = asset.nodes[index];
    const matrix = n.matrix ? new T.Matrix4().fromArray(n.matrix) : new T.Matrix4().compose(
        V(...(n.translation ?? [0, 0, 0])),
        new T.Quaternion().fromArray(n.rotation ?? [0, 0, 0, 1]),
        V(...(n.scale ?? [1, 1, 1]))
    );
    if (parents.has(index)) matrix.premultiply(worldMatrix(parents.get(index)));
    nodeWorld.set(index, matrix);
    return matrix;
}
const inverseRoot = worldMatrix(asset.nodes.indexOf(fittingRoot)).clone().invert();
const skinMatrices = skinJoints.map((nodeIndex, i) => inverseRoot.clone().multiply(worldMatrix(nodeIndex))
    .multiply(new T.Matrix4().fromArray(Array.from({ length: 16 },
        (_, channel) => readComponent(asset.skins[0].inverseBindMatrices, i, channel, 16)))));

function inverseSkinTransform(point, skin) {
    // The supplied GLB's evaluated A-pose differs from the bind matrices of several forearm joints.
    // Store the inverse of the blended transform so the garment fits in the evaluated source pose.
    const matrix = new T.Matrix4();
    matrix.elements.fill(0);
    for (const [slot, weight] of skin) {
        const jointMatrix = skinMatrices[slot].elements;
        for (let i = 0; i < 16; i++) matrix.elements[i] += weight * jointMatrix[i];
    }
    return point.applyMatrix4(matrix.invert());
}

function joint(label) {
    const index = asset.nodes.findIndex(node => new RegExp(`^CC_Base_${label}_0\\d+$`).test(node.name));
    const slot = skinJoints.indexOf(index);
    if (slot === -1) throw new Error(`Missing fitting joint: ${label}`);
    return slot;
}

const torso = {
    hip: joint("Hip"), waist: joint("Waist"), spine: joint("Spine01"), chest: joint("Spine02")
};
const limbs = Object.fromEntries(["L", "R"].map(side => [side, Object.fromEntries(
    ["Upperarm", "Forearm", "Hand", "Thigh", "Calf", "Foot", "ToeBase"].map(label => [label, joint(`${side}_${label}`)])
)]));

function interpolate(rows, value) {
    let i = 0;
    while (i < rows.length - 2 && value > rows[i + 1][0]) i++;
    const a = rows[i];
    const b = rows[i + 1];
    const previous = rows[max(0, i - 1)];
    const next = rows[Math.min(rows.length - 1, i + 2)];
    const length = b[0] - a[0];
    const t = T.MathUtils.clamp((value - a[0]) / length, 0, 1);
    return a.slice(1).map((left, index) => {
        const k = index + 1;
        const right = b[k];
        const l = (right - previous[k]) * length / (b[0] - previous[0]);
        const r = (next[k] - left) * length / (next[0] - a[0]);
        return (2 * t ** 3 - 3 * t ** 2 + 1) * left + (t ** 3 - 2 * t ** 2 + t) * l
            + (-2 * t ** 3 + 3 * t ** 2) * right + (t ** 3 - t ** 2) * r;
    });
}

function addAccessor(array, type, componentType, bounds = false) {
    const size = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[type];
    const contents = Buffer.from(array.buffer, array.byteOffset, array.byteLength);
    const index = asset.accessors.length;
    const bufferView = asset.bufferViews.length;
    asset.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: contents.length });
    binary.push(contents, Buffer.alloc(pad(contents.length)));
    offset += contents.length + pad(contents.length);
    const accessor = { bufferView, componentType, count: array.length / size, type };
    if (bounds) {
        accessor.min = Array(size).fill(Infinity);
        accessor.max = Array(size).fill(-Infinity);
        for (let i = 0; i < array.length; i++) {
            const axis = i % size;
            accessor.min[axis] = Math.min(accessor.min[axis], array[i]);
            accessor.max[axis] = max(accessor.max[axis], array[i]);
        }
    }
    asset.accessors.push(accessor);
    return index;
}

function material(name, color, roughness, doubleSided = false) {
    const index = asset.materials.length;
    asset.materials.push({
        name, doubleSided,
        pbrMetallicRoughness: {
            baseColorFactor: [...new T.Color(color).toArray(), 1], metallicFactor: 0, roughnessFactor: roughness
        }
    });
    return index;
}

const wool = material("Farah • plain white sweater", 0xf5f1eb, .89, true);
const ribbing = material("Farah • white ribbing", 0xf0ece6, .92, true);
const denim = material("Farah • washed blue denim", 0x7892ae, .93, true);
const denimHem = material("Farah • turned denim", 0x6c86a2, .92, true);
const sneakerCanvas = material("Farah • white sneaker canvas", 0xf2f1ee, .83);
const sneakerSole = material("Farah • matte white rubber", 0xeceae6, .88);
const lace = material("Farah • cotton laces", 0xfaf8f3, .86);
const shoeDetail = material("Farah • tonal shoe stitching", 0xd7d4cf, .86);

function weightedMesh(name, materialIndex, rows, columns, tessellate) {
    const positions = [];
    const colors = [];
    const indices = [];
    const skinIndices = [];
    const weights = [];
    for (let row = 0; row <= rows; row++) for (let column = 0; column <= columns; column++) {
        const { point, skin, tone = 1 } = tessellate(column / columns, row / rows);
        positions.push(...inverseSkinTransform(point, skin).toArray());
        colors.push(tone, tone, tone);
        for (let i = 0; i < 4; i++) {
            const [jointIndex, weight] = skin[i] ?? [skin[0][0], 0];
            skinIndices.push(jointIndex);
            weights.push(weight);
        }
        if (row === rows || column === columns) continue;
        const a = row * (columns + 1) + column;
        const b = a + columns + 1;
        indices.push(a, a + 1, b, a + 1, b + 1, b);
    }

    const geometry = new T.BufferGeometry();
    geometry.setIndex(indices);
    geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
    geometry.computeVertexNormals();
    const normals = geometry.attributes.normal;
    for (let row = 0; row <= rows; row++) {
        const a = row * (columns + 1);
        const b = a + columns;
        const n = V(normals.getX(a) + normals.getX(b), normals.getY(a) + normals.getY(b),
            normals.getZ(a) + normals.getZ(b)).normalize();
        normals.setXYZ(a, n.x, n.y, n.z);
        normals.setXYZ(b, n.x, n.y, n.z);
    }
    const mesh = asset.meshes.length;
    asset.meshes.push({ name, primitives: [{
        attributes: {
            POSITION: addAccessor(geometry.attributes.position.array, "VEC3", 5126, true),
            NORMAL: addAccessor(normals.array, "VEC3", 5126),
            COLOR_0: addAccessor(new Float32Array(colors), "VEC3", 5126),
            JOINTS_0: addAccessor(new Uint16Array(skinIndices), "VEC4", 5123),
            WEIGHTS_0: addAccessor(new Float32Array(weights), "VEC4", 5126)
        },
        indices: addAccessor(new Uint16Array(indices), "SCALAR", 5123), material: materialIndex
    }] });
    fittingRoot.children.push(asset.nodes.length);
    asset.nodes.push({ name, mesh, skin: 0 });
}

function torsoWeights(y) {
    const pelvis = 1 - smoothstep(y, 94, 107);
    const chest = smoothstep(y, 106, 128);
    const spine = smoothstep(y, 100, 115);
    const middle = 1 - pelvis - chest;
    return [[torso.hip, pelvis], [torso.waist, middle * (1 - spine)], [torso.spine, middle * spine], [torso.chest, chest]];
}

// Horizontal garment profiles use height, half-width, front depth, rear depth and center depth.
function shell(name, mat, profile, weightsForPoint, { folds = .16, knit = 0, tone = .97, drape } = {}) {
    weightedMesh(name, mat, knit ? 18 : 48, knit ? 128 : 72, (u, v) => {
        const a = tau * u;
        const y = lerp(profile[0][0], profile.at(-1)[0], v);
        const [width, front, back, middle] = interpolate(profile, y);
        const r = folds * (sin(a * 9 + v * 24) + .5 * cos(a * 17 - v * 18)) * sin(Math.PI * v)
            + knit * (.5 + .5 * cos(a * 48));
        const x = (width + r) * sin(a);
        const z = middle + ((cos(a) > 0 ? front : back) + r) * cos(a);
        const point = V(x, y, z);
        if (drape) drape(point, a);
        return { point, skin: weightsForPoint(y, a), tone: tone + .013 * cos(a) };
    });
}

function crewFit(point, angle) {
    const facing = max(0, cos(angle));
    const shoulder = smoothstep(point.y, 132.5, 143.7);
    const hairChannel = Math.exp(-(((abs(point.x) - 10.4) / 4.7) ** 2))
        * smoothstep(point.y, 110, 123) * (1 - smoothstep(point.y, 138, 143));
    point.y -= shoulder * (1.5 + 2.65 * facing ** 2);
    point.z -= 3.05 * facing ** 1.7 * hairChannel;
}

shell("Sweater body", wool, [
    [93.3, 16.45, 11.65, 11.65, -4.1], [96.8, 17.55, 12.15, 11.75, -4],
    [103, 17.5, 11.5, 11.2, -3.75], [112, 16.3, 10.7, 10.2, -3.42],
    [121.5, 18.5, 10.2, 12.1, -3.75], [129.8, 19.7, 11.8, 11.8, -4.8],
    [136.4, 18.5, 8.4, 10.1, -5.3], [140.8, 13.8, 7.2, 8.5, -5.2],
    [143.2, 7.0, 6.3, 6.7, -5.1], [144.3, 5.8, 5.25, 5.3, -5.1]
], torsoWeights, { folds: .32, drape: crewFit });
shell("Ribbed sweater hem", ribbing, [
    [92.7, 16.34, 11.60, 11.63, -4.1], [93.2, 16.63, 11.87, 11.83, -4.1],
    [95.2, 17.33, 12.18, 11.91, -4], [97.8, 17.73, 12.30, 11.88, -4]
], torsoWeights, { knit: .19, folds: .12 });
shell("White crew neckline", ribbing, [
    [142.9, 7.5, 6.7, 6.9, -5.1], [143.7, 6.8, 6.1, 6.35, -5.1],
    [144.5, 5.92, 5.51, 5.55, -5.1], [144.85, 5.8, 5.4, 5.45, -5.1]
], torsoWeights, { knit: .072, folds: 0, drape: crewFit });

function sweep(name, mat, points, profile, skinForPoint, { detail = 0, tone = .98, rows = 38, columns = 62 } = {}) {
    const path = new T.CatmullRomCurve3(points.map(p => V(...p)));
    const frame = path.computeFrenetFrames(rows, false);
    weightedMesh(name, mat, rows, columns, (u, v) => {
        const row = Math.round(v * rows);
        const [width, depth] = interpolate(profile, v);
        const a = tau * u;
        const bump = detail * (.5 + .5 * cos(a * 38)) + .10 * sin(a * 7 + v * 15) * sin(Math.PI * v);
        const point = path.getPointAt(v).addScaledVector(frame.normals[row], cos(a) * (width + bump))
            .addScaledVector(frame.binormals[row], sin(a) * (depth + bump));
        return { point, skin: skinForPoint(v, point), tone: tone - .019 * cos(a) };
    });
}

const sourceArms = asset.meshes[4].primitives[0].attributes;
const armSamples = Array.from({ length: asset.accessors[sourceArms.POSITION].count }, (_, vertex) => {
    const position = [0, 1, 2].map(axis => readComponent(sourceArms.POSITION, vertex, axis, 3));
    const skin = [0, 1, 2, 3].map(channel => [
        readComponent(sourceArms.JOINTS_0, vertex, channel, 4), readComponent(sourceArms.WEIGHTS_0, vertex, channel, 4)
    ]);
    return { position, skin };
});
const armBins = new Map();
for (const sample of armSamples) {
    const key = Math.floor(sample.position[0] / 2);
    if (!armBins.has(key)) armBins.set(key, []);
    armBins.get(key).push(sample);
}

function sampleArmWeights(point, shoulder) {
    const bin = Math.floor(point.x / 2);
    const near = [];
    for (let key = bin - 2; key <= bin + 2; key++) {
        for (const sample of armBins.get(key) ?? []) {
            const [x, y, z] = sample.position;
            const distance = (x - point.x) ** 2 * 1.25 + (y - point.y) ** 2 + (z - point.z) ** 2;
            if (near.length === 6 && near[5][0] <= distance) continue;
            near.push([distance, sample.skin]);
            near.sort((a, b) => a[0] - b[0]);
            if (near.length > 6) near.pop();
        }
    }
    const weights = new Map([[torso.chest, shoulder]]);
    for (const [distance, skin] of near) {
        const influence = (1 - shoulder) / (1 + .19 * distance);
        for (const [slot, weight] of skin) weights.set(slot, (weights.get(slot) ?? 0) + weight * influence);
    }
    const result = [...weights].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const sum = result.reduce((amount, [, weight]) => amount + weight, 0);
    return result.map(([slot, weight]) => [slot, weight / sum]);
}

function makeSleeve(side, sign) {
    const weights = (t, p) => sampleArmWeights(p, .64 * (1 - smoothstep(t, 0, .20)));
    sweep(`${side} relaxed sweater sleeve`, wool, [
        [sign * 10.3, 138.6, -8.1], [sign * 21.5, 132.9, -8.3],
        [sign * 33.4, 125.5, -8.25], [sign * 42.6, 121.2, -8.35], [sign * 49.60, 116.95, -8.1]
    ], [
        [0, 6, 5.2], [.18, 7.8, 7.5], [.36, 6.7, 6.35], [.53, 5.95, 5.4],
        [.68, 5.4, 4.8], [.86, 4.7, 4.25], [.97, 3.65, 3.6], [1, 3.35, 3.25]
    ], weights);
    sweep(`${side} white rib cuff`, ribbing, [
        [sign * 46.6, 118.85, -8.2], [sign * 48.3, 117.95, -8.15], [sign * 50.16, 116.58, -8.1]
    ], [
        [0, 4.14, 3.9], [.18, 4.1, 3.88], [.68, 3.62, 3.52], [1, 3.25, 3.28]
    ], (v, p) => weights(lerp(.925, 1, v), p), { detail: .13, rows: 11, columns: 84 });
}

shell("Jeans waist and seat", denim, [
    [86.8, 11.9, 7.8, 8.0, -4.1], [89.7, 15.1, 10.2, 10.8, -4.6],
    [94.1, 16.05, 10.8, 10.6, -4.5], [100.5, 14.2, 9.5, 8.9, -3.6], [104.7, 11.4, 7.4, 8.2, -2.6]
], torsoWeights);

const jeanProfile = [
    [19.7, 6.45, 5.06, 5.22, -3.65], [23, 6.45, 5.19, 5.31, -3.9],
    [30, 6.42, 5.33, 5.49, -4.35], [39, 6.55, 5.63, 5.84, -5.45],
    [48, 6.75, 5.94, 6.46, -5.5], [56.5, 7.0, 6.20, 6.15, -4.1],
    [64, 7.35, 6.70, 6.96, -4.05], [74.5, 7.57, 7.81, 8.40, -3.9],
    [82.5, 7.77, 8.64, 9.58, -3.5], [89.4, 7.60, 9.02, 10.1, -3.7],
    [94.1, 6.42, 7.74, 9.08, -4.25], [96.3, 5.82, 7.20, 8.25, -4.37]
];

function pantWeights(side, y) {
    const { Thigh, Calf, Foot } = limbs[side];
    const hip = .72 * smoothstep(y, 86, 99);
    const thigh = smoothstep(y, 52, 68);
    const foot = .34 * (1 - smoothstep(y, 19.7, 25.6));
    return [[torso.hip, hip], [Thigh, thigh - hip], [Calf, 1 - thigh - foot], [Foot, foot]];
}

function makeJeans(side, sign, cuff = false) {
    weightedMesh(`${side} ${cuff ? "turned jean hem" : "relaxed jean leg"}`, cuff ? denimHem : denim, cuff ? 11 : 62, 62, (u, v) => {
        const y = cuff ? lerp(19.7, 22.8, v) : lerp(19.9, 96.3, v);
        const [center, width, depth, zCenter] = interpolate(jeanProfile, y);
        const a = tau * u;
        const crease = .45 * sin(y * .7 + cos(a * 5) * .55) * (1 - smoothstep(y, 23, 33));
        const knee = .32 * sin(y * .51 + a * 4) * smoothstep(y, 49, 53) * (1 - smoothstep(y, 62, 67));
        const w = (width + crease + knee + (cuff ? .26 : 0)) * sin(a);
        const limit = y > 84 ? -.16 : .055;
        const x = sign * max(limit, center + sign * w);
        const z = zCenter + (depth + crease + knee + (cuff ? .22 : 0)) * cos(a);
        const fadedFront = max(0, cos(a)) * (1 - .42 * smoothstep(y, 73, 91));
        return { point: V(x, y, z), skin: pantWeights(side, y), tone: .82 + .15 * fadedFront };
    });
}

function makeSneaker(side, sign) {
    const { Foot, ToeBase } = limbs[side];
    const footWeights = z => {
        const toe = smoothstep(z, .4, 9.2);
        return [[Foot, 1 - toe], [ToeBase, toe]];
    };
    const outline = [
        [-9.1, 1.4, 13.9, 16.7], [-7.8, 3.0, 12.4, 22.7],
        [-4.8, 3.78, 12.3, 25.55], [-1.0, 4.05, 12.34, 24.2],
        [3.8, 4.28, 12.34, 20.65], [7.4, 4.42, 12.44, 18.9],
        [10, 3.89, 12.73, 18], [11.7, 2.46, 13.0, 16.9], [12.55, .26, 14.6, 15.15]
    ];
    function shoeSurface(mat, sole) {
        weightedMesh(`${side} ${sole ? "white sneaker sole" : "white sneaker upper"}`, mat, 35, 42, (u, v) => {
            const z = lerp(outline[0][0], outline.at(-1)[0], v);
            const [width, low, high] = interpolate(outline, z);
            const a = -tau * u;
            const arch = cos(a);
            const floor = sole ? Math.min(low - .77, 13.85) : low + 1.17;
            const roof = sole ? Math.max(floor + 1.9, low + 1.83) : high;
            const x = sign * (6.35 + smoothstep(z, 0, 12) * .53) + sin(a) * width * (sole ? 1.07 : 1);
            const y = (roof + floor) * .5 + (roof - floor) * .5 * Math.sign(arch) * abs(arch) ** .53;
            return { point: V(x, y, z), skin: footWeights(z), tone: .96 };
        });
    }
    shoeSurface(sneakerSole, true);
    shoeSurface(sneakerCanvas, false);
    for (let i = 0; i < 4; i++) {
        const z = -1 + i * 1.55;
        const y = interpolate(outline, z)[2] - .18;
        const center = sign * 6.36;
        sweep(`${side} white cotton lace ${i + 1}`, lace, [
            [center - 2.05, y - .34, z], [center - .65, y + .31, z + .22],
            [center + .65, y + .26, z + .44], [center + 2.05, y - .40, z + .63]
        ], [[0, .107, .102], [.4, .172, .109], [.7, .169, .113], [1, .096, .089]],
        () => footWeights(z), { rows: 16, columns: 9 });
    }
    sweep(`${side} toe cap seam`, shoeDetail, [
        [sign * 3.30, 17.31, 7.14], [sign * 4.74, 18.60, 8.1],
        [sign * 6.63, 18.81, 8.42], [sign * 8.63, 18.64, 8.0], [sign * 10.38, 17.37, 7.02]
    ], [[0, .07, .075], [.5, .13, .10], [1, .072, .07]], t => footWeights(7 + t), { rows: 20, columns: 9 });
}

for (const [side, sign] of [["L", 1], ["R", -1]]) {
    makeSleeve(side, sign);
    makeJeans(side, sign);
    makeJeans(side, sign, true);
    makeSneaker(side, sign);
}

fittingRoot.children = fittingRoot.children.filter(index => !oldOutfit.has(index) && !coveredByOutfit.has(index));
asset.asset.extras.variation = "Farah portfolio outfit. Sweater, jeans, and sneakers replaced and weighted to the supplied skeleton.";
asset.buffers[0].byteLength = offset;
const json = Buffer.from(JSON.stringify(asset));
const jsonPadding = Buffer.alloc(pad(json.length), 0x20);
const header = Buffer.from(original.subarray(0, 20));
const binHeader = Buffer.from(original.subarray(jsonEnd, jsonEnd + 8));
header.writeUInt32LE(28 + json.length + jsonPadding.length + offset, 8);
header.writeUInt32LE(json.length + jsonPadding.length, 12);
binHeader.writeUInt32LE(offset, 0);
writeFileSync(output, Buffer.concat([header, json, jsonPadding, binHeader, ...binary]));

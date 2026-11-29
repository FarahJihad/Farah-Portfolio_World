import * as T from "three";

const { abs, sin, cos, PI, sqrt, exp } = Math;
const { clamp, lerp, smoothstep } = T.MathUtils;
const TAU = 2 * PI;
const V = (x, y, z) => new T.Vector3(x, y, z);
const C = (value) => new T.Color(value);
const mixColor = (a, b, amount) => C(a).lerp(C(b), amount);

function curve(points) {
    return new T.CatmullRomCurve3(points.map(p => Array.isArray(p) ? V(...p) : p));
}

function mesh(parent, name, geometry, material) {
    const object = new T.Mesh(geometry, material);
    object.name = name;
    parent.add(object);
    return object;
}

function surface(rows, columns, vertex, closed = false) {
    const positions = [];
    const colors = [];
    const uv = [];
    const indices = [];
    for (let i = 0; i <= rows; i++) {
        for (let j = 0; j <= columns; j++) {
            const u = j / columns;
            const v = i / rows;
            const { point, color, texture = [u, v] } = vertex(u, v);
            positions.push(point.x, point.y, point.z);
            if (color) colors.push(color.r, color.g, color.b);
            uv.push(...texture);
            if (i === rows || j === columns) continue;
            const a = i * (columns + 1) + j;
            const b = a + columns + 1;
            indices.push(a, a + 1, b, a + 1, b + 1, b);
        }
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    if (colors.length) geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    if (closed) {
        const normals = geometry.attributes.normal;
        for (let row = 0; row <= rows; row++) {
            const a = row * (columns + 1);
            const b = a + columns;
            const n = V(normals.getX(a) + normals.getX(b), normals.getY(a) + normals.getY(b),
                normals.getZ(a) + normals.getZ(b)).normalize();
            normals.setXYZ(a, n.x, n.y, n.z);
            normals.setXYZ(b, n.x, n.y, n.z);
        }
    }
    return geometry;
}

// A profile is [height, half width, front depth, back depth, centre depth].
function profile(points, height) {
    const end = points.length - 1;
    let k = 0;
    while (k < end - 1 && height > points[k + 1][0]) k++;
    const left = points[k];
    const right = points[k + 1];
    const previous = points[Math.max(0, k - 1)];
    const next = points[Math.min(end, k + 2)];
    const step = right[0] - left[0];
    const t = clamp((height - left[0]) / step, 0, 1);
    const tt = t * t;
    const ttt = tt * t;
    return left.slice(1).map((value, j) => {
        const i = j + 1;
        const tangentA = (right[i] - previous[i]) * step / (right[0] - previous[0]);
        const tangentB = (next[i] - value) * step / (next[0] - left[0]);
        return (2 * ttt - 3 * tt + 1) * value + (ttt - 2 * tt + t) * tangentA
            + (-2 * ttt + 3 * tt) * right[i] + (ttt - tt) * tangentB;
    });
}

function volume(points, rows, columns, detail = {}) {
    return surface(rows, columns, (u, v) => {
        const y = lerp(points[0][0], points.at(-1)[0], v);
        const [width, front, rear, centre] = profile(points, y);
        const angle = u * TAU;
        const forward = cos(angle);
        const x = sin(angle) * Math.max(.0001, width);
        const z = centre + forward * Math.max(.0001, forward > 0 ? front : rear);
        const point = V(x, y, z);
        return {
            point: detail.shape?.(point, angle, v) ?? point,
            color: detail.color?.(point, angle, v),
            texture: detail.texture?.(u, v)
        };
    }, true);
}

function strand(parent, name, nodes, radius, material, steps = 28, sides = 10, aspect = 1) {
    const path = curve(nodes);
    const frames = path.computeFrenetFrames(steps, false);
    const geometry = surface(steps, sides, (u, v) => {
        const row = Math.round(v * steps);
        const r = typeof radius === "function" ? radius(v) : radius;
        const a = TAU * u;
        const point = path.getPointAt(v).addScaledVector(frames.normals[row], cos(a) * r)
            .addScaledVector(frames.binormals[row], sin(a) * r * aspect);
        return { point };
    }, true);
    return mesh(parent, name, geometry, material);
}

function ellipsoid(parent, name, centre, axes, material, angle = 0) {
    const object = mesh(parent, name, new T.SphereGeometry(1, 32, 24), material);
    object.position.fromArray(centre);
    object.scale.fromArray(axes);
    object.rotation.z = angle;
    return object;
}

function createFabric(createCanvas, kind) {
    const size = 512;
    const canvas = createCanvas(size, size);
    const ctx = canvas.getContext("2d");
    const denim = kind === "denim";
    ctx.fillStyle = denim ? "#7188a4" : "#eae5df";
    ctx.fillRect(0, 0, size, size);
    const stitch = Math.PI * .75;
    if (denim) {
        ctx.lineWidth = 1;
        for (let i = -size; i < size * 2; i += 5) {
            ctx.strokeStyle = i % 10 === 0 ? "#889ab0" : "#637b98";
            ctx.beginPath();
            ctx.moveTo(i, 0);
            ctx.lineTo(i + size, size);
            ctx.stroke();
        }
    } else {
        const cable = kind === "cable";
        const column = cable ? 64 : 22;
        const row = cable ? 22 : 16;
        for (let x = -column; x <= size + column; x += column) {
            for (let y = -row; y <= size + row; y += row) {
                const drift = cable ? sin(y / 67) * 10 : 0;
                const middle = x + drift;
                for (const side of [-1, 1]) {
                    const a = middle + side * (cable ? 13 : 4);
                    ctx.lineCap = "round";
                    ctx.lineWidth = cable ? 8 : 5;
                    ctx.strokeStyle = "#c9bfb3";
                    ctx.beginPath();
                    ctx.moveTo(a + side * 4 + 1, y + 3);
                    ctx.bezierCurveTo(a, y + 10, a - side * 9, y + row - 2, a - side * 7, y + row + 2);
                    ctx.stroke();
                    ctx.strokeStyle = side < 0 ? "#e5dfd7" : "#f5f0e8";
                    ctx.lineWidth = cable ? 5 : 3;
                    ctx.beginPath();
                    ctx.moveTo(a + side * 4, y + 1);
                    ctx.quadraticCurveTo(a - side * 8, y + 13, a - side * 7, y + row);
                    ctx.stroke();
                }
                ctx.fillStyle = "#d6cec4";
                ctx.beginPath();
                ctx.ellipse(middle + column * .41, y + row * .75, cable ? 2 : 1, 1, stitch, 0, TAU);
                ctx.fill();
            }
        }
    }
    const pixels = ctx.getImageData(0, 0, size, size);
    const height = (x, y) => pixels.data[((y + size) % size * size + (x + size) % size) * 4];
    const normals = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const offset = (y * size + x) * 4;
        const strength = denim ? .0025 : .009;
        const v = V((height(x - 1, y) - height(x + 1, y)) * strength,
            (height(x, y + 1) - height(x, y - 1)) * strength, 1).normalize();
        normals.data.set([128 + 127 * v.x, 128 + 127 * v.y, 128 + 127 * v.z, 255], offset);
    }
    function makeTexture(data) {
        const flipped = new Uint8Array(data.length);
        const stride = size * 4;
        for (let row = 0; row < size; row++) {
            flipped.set(data.subarray(row * stride, (row + 1) * stride), (size - row - 1) * stride);
        }
        return new T.DataTexture(flipped, size, size);
    }
    const map = makeTexture(pixels.data);
    map.colorSpace = T.SRGBColorSpace;
    const normalMap = makeTexture(normals.data);
    for (const texture of [map, normalMap]) {
        texture.wrapS = texture.wrapT = T.RepeatWrapping;
        texture.anisotropy = 4;
        texture.generateMipmaps = true;
        texture.magFilter = T.LinearFilter;
        texture.minFilter = T.LinearMipmapLinearFilter;
        texture.needsUpdate = true;
    }
    return [map, normalMap];
}

export function makeMaterials(createCanvas) {
    const standard = (name, color, options = {}) => new T.MeshStandardMaterial({
        name, color, roughness: .78, ...options
    });
    const fabric = (name, base, weave) => {
        const [map, normalMap] = createFabric(createCanvas, weave);
        return standard(name, base, { map, normalMap, normalScale: new T.Vector2(.67, -.67), roughness: .9 });
    };
    return {
        skin: standard("Warm peach skin", 0xffffff, { vertexColors: true, roughness: .72 }),
        hand: standard("Warm peach", 0xf1ae81),
        ear: standard("Ear warmth", 0xe89771),
        lid: standard("Warm eyelids", 0xca8261),
        crease: standard("Smile shadow", 0x95503d),
        lips: standard("Peach lips", 0xe89275, { roughness: .56 }),
        nose: standard("Soft nose shadow", 0xae644d),
        white: standard("Warm eye white", 0xfff5ea, { roughness: .27 }),
        iris: standard("Chestnut irises", 0xffffff, { roughness: .27, vertexColors: true }),
        pupil: standard("Warm black pupils", 0x180e0e, { roughness: .16 }),
        shine: new T.MeshBasicMaterial({ name: "Catchlights", color: 0xfffaf0 }),
        brow: standard("Espresso brows", 0x342019),
        lashes: standard("Soft upper lash", 0x46291f),
        hair: standard("Dark brown hair", 0xffffff, { vertexColors: true, roughness: .48 }),
        wisps: standard("Soft chestnut wisps", 0x30201b),
        knit: fabric("White cable knit", 0xf9f6f1, "cable"),
        cuff: fabric("White rib knit", 0xfffbf6, "rib"),
        denim: fabric("Washed blue denim", 0xb4c8de, "denim"),
        shoe: standard("Off-white canvas sneakers", 0xf0edea),
        sole: standard("Warm white rubber", 0xe7dfd6),
        piping: standard("Sneaker seams", 0xc4bab4),
        laces: standard("Ivory cotton laces", 0xfff7ee),
        eyelet: standard("Satin eyelets", 0x887e75, { metalness: .35 })
    };
}

const skull = [
    [.000, .008, .025, .024, -.019], [.025, .088, .103, .082, -.020],
    [.063, .151, .170, .139, -.018], [.112, .191, .203, .170, -.018],
    [.173, .217, .220, .204, -.017], [.239, .229, .221, .224, -.017],
    [.306, .226, .206, .221, -.020], [.377, .194, .160, .189, -.021],
    [.427, .122, .111, .124, -.025], [.452, .004, .005, .005, -.024]
];
const gaussian = (x, y, cx, cy, sx, sy) => exp(-(((x - cx) / sx) ** 2 + ((y - cy) / sy) ** 2));

function faceRelief(x, y) {
    return .034 * gaussian(x, y, 0, .158, .042, .034)
        + .016 * gaussian(x, y, 0, .194, .031, .060)
        + .012 * gaussian(x, y, .136, .145, .061, .039)
        + .012 * gaussian(x, y, -.136, .145, .061, .039)
        - .017 * gaussian(x, y, .096, .224, .059, .041)
        - .017 * gaussian(x, y, -.096, .224, .059, .041);
}

function faceDepth(x, y) {
    const [width, depth, , center] = profile(skull, y);
    return center + depth * sqrt(Math.max(.001, 1 - (x / width) ** 2)) + faceRelief(x, y);
}

function facePath(nodes, offset) {
    return nodes.map(([x, y]) => [x, y, faceDepth(x, y) + offset]);
}

function eyeCoordinates(side, u, v) {
    const angle = u * TAU;
    const x = side * .098 + cos(angle) * v * .073;
    const high = sin(angle);
    const y = .216 + high * v * (high > 0 ? .058 : .048) + (x - side * .098) * side * .092;
    const z = faceDepth(x, y) + .008 + .034 * (1 - v * v);
    return V(x, y, z);
}

function sculptEye(head, side, materials) {
    const pivot = new T.Group();
    pivot.name = side < 0 ? "BlinkRight" : "BlinkLeft";
    pivot.position.set(side * .098, .215, 0);
    head.add(pivot);
    const surfacePoint = (u, v) => eyeCoordinates(side, 1 - u, v).sub(pivot.position);
    mesh(pivot, "Sculpted almond sclera", surface(23, 54, (u, v) => ({ point: surfacePoint(u, v) })), materials.white);
    const irisX = side * .092;
    const irisY = .213;
    const irisDepth = (x, y) => {
        const radius = ((x - side * .098) / .073) ** 2 + ((y - .216) / .055) ** 2;
        return faceDepth(x, y) + .011 + .034 * (1 - radius);
    };
    function irisDisk(inner, outer, color) {
        return surface(16, 74, (u, v) => {
            const a = (1 - u) * TAU;
            const r = lerp(inner, outer, v);
            const x = irisX + cos(a) * r;
            const y = irisY + sin(a) * r;
            return { point: V(x, y, irisDepth(x, y) + .002).sub(pivot.position), color: color?.(a, v) };
        });
    }
    mesh(pivot, "Iris radial fibres", irisDisk(0, .044, (a, t) => {
        const flecks = .48 + .16 * sin(a * 34 + t * 7) + .12 * sin(a * 65 + t * 4) + .1 * sin(a * 13);
        return mixColor(0x342019, 0x966143, clamp(flecks * (1 - smoothstep(t, .66, 1) * .81), 0, 1));
    }), materials.iris);
    const pupil = irisDisk(0, .028);
    pupil.translate(0, 0, .0015);
    mesh(pivot, "Pupil", pupil, materials.pupil);
    for (const [x, y, size] of [[-.012, .015, .010], [.015, -.012, .0042]]) {
        ellipsoid(pivot, "Eye catchlight", [irisX + x - pivot.position.x, irisY + y - pivot.position.y,
            irisDepth(irisX + x, irisY + y) + .006], [size, size * .76, .0025], materials.shine);
    }
    const upper = [];
    const lower = [];
    for (let i = 0; i <= 18; i++) {
        upper.push(surfacePoint(i / 36 + .5, 1));
        lower.push(surfacePoint(i / 36, 1));
    }
    strand(pivot, "Tapered upper eyelid", upper, t => .0025 + .0054 * sin(PI * t) ** .8, materials.lashes, 36, 10);
    strand(pivot, "Soft lower eyelid", lower, t => .0015 + .0037 * sin(PI * t), materials.lid, 36, 10);
    const brow = new T.Group();
    brow.name = side < 0 ? "BrowRight" : "BrowLeft";
    head.add(brow);
    const coordinates = [[.042, .292], [.072, .307], [.109, .307], [.144, .291], [.163, .278]];
    strand(brow, "Sculpted brow", facePath(coordinates.map(([x, y]) => [side * x, y]), .007),
        t => .0011 + .0091 * sin(PI * t) ** .66 * (1.05 - t * .44), materials.brow, 34, 10, .7);
    return { pivot, brow };
}

function sculptFace(head, materials) {
    const geometry = volume(skull, 84, 144, {
        shape(point, angle) {
            if (cos(angle) > 0) point.z += faceRelief(point.x, point.y);
            return point;
        },
        color(point, angle) {
            const front = Math.max(0, cos(angle));
            const blush = front * (gaussian(point.x, point.y, -.151, .143, .064, .048)
                + gaussian(point.x, point.y, .151, .143, .064, .048));
            const nose = front * gaussian(point.x, point.y, 0, .159, .045, .044);
            return mixColor(0xedaa7d, 0xde805f, clamp(blush * .46 + nose * .16, 0, .52));
        }
    });
    mesh(head, "Continuous head and cheek mesh", geometry, materials.skin);
    const eyes = [-1, 1].map(side => sculptEye(head, side, materials));
    for (const side of [-1, 1]) {
        const ear = new T.Group();
        ear.name = side < 0 ? "Right ear" : "Left ear";
        ear.position.set(side * .214, .160, .012);
        ear.rotation.z = side * -.19;
        head.add(ear);
        ellipsoid(ear, "Ear silhouette", [side * .012, 0, 0], [.041, .059, .029], materials.hand);
        ellipsoid(ear, "Inner ear", [side * .020, -.005, .018], [.024, .036, .013], materials.ear);
        strand(ear, "Ear fold", [[side * .035, .032, .018], [side * .045, .018, .022],
            [side * .042, -.006, .024], [side * .028, -.026, .023]], t => .003 + .004 * sin(PI * t), materials.hand, 22, 8);
        const x = side * .021;
        ellipsoid(head, "Nostril", [x, .141, faceDepth(x, .141) + .002], [.009, .004, .003], materials.nose, side * -.25);
    }
    const mouth = new T.Group();
    mouth.name = "Mouth";
    mouth.position.set(0, .104, faceDepth(0, .104));
    head.add(mouth);
    const origin = mouth.position;
    const lipPath = (points, offset) => facePath(points, offset).map(point => V(...point).sub(origin));
    const crease = [[-.044, .113], [-.028, .104], [-.012, .101], [0, .101], [.014, .102], [.029, .106], [.043, .115]];
    strand(mouth, "Lower lip", lipPath([[-.039, .110], [-.022, .096], [0, .092], [.025, .097], [.04, .111]], .003),
        t => .002 + .0065 * sin(t * PI), materials.lips, 32, 10, .7);
    strand(mouth, "Smile crease", lipPath(crease, .0085), t => .0014 + .0029 * sin(t * PI), materials.crease, 32, 9, .8);
    return { eyes, mouth };
}

function sculptHair(head, materials) {
    const hairColor = (a, t, delta = 0) => {
        const fibers = .18 + sin(a * 63 + t * 5) * .052 + sin(a * 121 - t * 4) * .039 + cos(a * 21) * .06;
        return mixColor(0x221512, 0x775340, clamp(fibers + delta, .05, .51));
    };
    const cap = surface(57, 105, (u, v) => {
        const a = TAU * u;
        const appear = cos(a);
        const front = Math.max(0, appear);
        const rear = Math.max(0, -appear);
        const fringe = .82 + .91 * (1 - front) ** .86 + rear * .62
            + .15 * (1 - exp(-abs(sin(a)) * 14)) * front;
        const angle = lerp(fringe, .006, v);
        const ridge = (.0021 * sin(u * TAU * 74 + v * 5) + .003 * sin(u * TAU * 19 - v * 6)) * sin(angle);
        const x = sin(angle) * sin(a) * (.245 + ridge);
        const y = .264 + cos(angle) * (.213 + ridge);
        const depth = appear < 0 ? .240 : .223;
        const z = -.027 + sin(angle) * appear * (depth + ridge);
        return { point: V(x, y, z), color: hairColor(a, v) };
    }, true);
    mesh(head, "Hair cap with strand grooves", cap, materials.hair);

    for (const side of [-1, 1]) {
        const path = curve([
            [side * .022, .436, .110], [side * .081, .411, .167], [side * .150, .355, .184],
            [side * .199, .277, .147], [side * .215, .201, .110]
        ]);
        const fringe = surface(57, 48, (u, v) => {
            const p = path.getPoint(v);
            const tangent = path.getTangent(v);
            const across = V(-tangent.y, tangent.x, 0).normalize();
            const span = sin(PI * clamp(v, .003, .997)) ** .68 * (side < 0 ? .094 : .081);
            const s = u * 2 - 1;
            const curl = (1 - s * s) * (.032 + .0033 * sin(u * TAU * 14 + v * .8));
            const point = p.addScaledVector(across, span * s);
            point.z += curl - span * s * side * .15;
            return { point, color: hairColor(u * TAU + side, v, (1 - abs(s)) * .09) };
        });
        mesh(head, "Swept fringe panel", fringe, materials.hair).material.side = T.DoubleSide;
        for (let i = 0; i < 4; i++) {
            const s = i * .004;
            strand(head, "Face-framing hair", [[side * (.213 + s), .280, .141 - s], [side * (.219 + s), .194, .116 - s],
                [side * (.210 + s), .130, .109 - s], [side * (.196 + s), .083 + i * .010, .101 - s]],
            t => (.0011 + .0062 * sin(PI * t) ** .66) * (1 - t * .82), materials.wisps, 36, 7);
        }
    }
    const bunProfile = [
        [.432, .029, .026, .040, -.060], [.455, .090, .100, .095, -.065],
        [.487, .133, .118, .124, -.074], [.542, .151, .123, .127, -.085],
        [.594, .133, .107, .114, -.088], [.629, .089, .072, .074, -.077], [.648, .005, .005, .006, -.063]
    ];
    mesh(head, "Twisted high bun", volume(bunProfile, 60, 112, {
        shape(p, a, t) {
            const ridges = sin(16 * a + t * 7) * .0048 + sin(43 * a + t * 8) * .0018;
            p.x += sin(a) * ridges * sin(PI * t);
            p.z += cos(a) * ridges * sin(PI * t);
            return p;
        },
        color: (_, a, t) => hairColor(a + t * .22, t, .03)
    }), materials.hair);
}

const knitBody = [
    [.562, .105, .070, .061, 0], [.586, .153, .101, .095, 0],
    [.626, .173, .121, .112, -.005], [.711, .181, .130, .114, -.007],
    [.799, .192, .130, .120, -.010], [.886, .205, .127, .121, -.011],
    [.939, .192, .106, .110, -.009], [.980, .132, .083, .095, -.005],
    [1.015, .070, .063, .060, .005], [1.026, .062, .057, .054, .006]
];

function lowerTube(nodes, sections, rows, sides, detail = {}) {
    const path = curve(nodes);
    const frames = path.computeFrenetFrames(rows, false);
    return surface(rows, sides, (u, v) => {
        const index = Math.round(v * rows);
        const p = path.getPointAt(v);
        const [width, depth] = profile(sections, v);
        const a = u * TAU;
        const ripple = detail.ripple?.(a, v) ?? 0;
        p.addScaledVector(frames.normals[index], cos(a) * (width + ripple));
        p.addScaledVector(frames.binormals[index], sin(a) * (depth + ripple));
        return { point: p, texture: detail.texture?.(u, v) };
    }, true);
}

function skin(parent, name, geometry, material, skeleton, influences) {
    const indices = [];
    const weights = [];
    const p = geometry.attributes.position;
    const texture = geometry.attributes.uv;
    for (let i = 0; i < p.count; i++) {
        const active = influences(p.getY(i), texture.getY(i));
        const sum = active.reduce((total, [, w]) => total + w, 0);
        for (let j = 0; j < 4; j++) {
            const [bone, weight] = active[j] ?? [skeleton.bones[0], 0];
            indices.push(skeleton.bones.indexOf(bone));
            weights.push(weight / sum);
        }
    }
    geometry.setAttribute("skinIndex", new T.Uint16BufferAttribute(indices, 4));
    geometry.setAttribute("skinWeight", new T.Float32BufferAttribute(weights, 4));
    const object = new T.SkinnedMesh(geometry, material);
    object.name = name;
    parent.add(object);
    object.bind(skeleton, new T.Matrix4());
    return object;
}

function sculptShoe(foot, mats) {
    const outline = [
        [-.083, .020, .014, .028, -.003], [-.065, .044, .019, .026, -.003],
        [-.028, .049, .018, .050, -.004], [.025, .052, .015, .052, -.002],
        [.072, .058, .014, .033, -.005], [.115, .048, .014, .024, -.005],
        [.144, .030, .009, .016, -.007], [.151, .004, .003, .003, -.010]
    ];
    function sneaker(scale, drop, label, material) {
        const geo = surface(42, 56, (u, v) => {
            const z = lerp(outline[0][0], outline.at(-1)[0], v);
            const [width, underside, apex, elevation] = profile(outline, z);
            const a = -TAU * u;
            const arch = cos(a);
            const y = arch >= 0 ? apex * arch ** .67 : underside * arch;
            const point = V(sin(a) * width * scale, y * (drop ? .24 : 1) + elevation - (drop ? .019 : 0), z);
            return { point };
        }, true);
        mesh(foot, label, geo, material);
    }
    sneaker(1.06, true, "Molded rubber outsole", mats.sole);
    sneaker(1, false, "Canvas sneaker upper", mats.shoe);
    for (const sign of [-1, 1]) {
        strand(foot, "Toe-cap stitching", [[sign * .046, .010, .118], [sign * .052, .023, .092],
            [sign * .051, .028, .056], [sign * .044, .025, .006]], .0018, mats.piping, 20, 6);
    }
    for (let step = 0; step < 5; step++) {
        const z = .004 + .016 * step;
        const h = .047 - step * .0027;
        ellipsoid(foot, "Left lace eyelet", [-.029, h, z], [.006, .002, .005], mats.eyelet);
        ellipsoid(foot, "Right lace eyelet", [.029, h, z], [.006, .002, .005], mats.eyelet);
        strand(foot, "Cotton shoelace", [[-.029, h, z], [-.012, h + .011, z + .005],
            [.012, h + .010, z + .011], [.029, h - .002, z + .012]], .0029, mats.laces, 14, 7);
    }
    strand(foot, "Lace bow", [[-.031, .052, .004], [-.020, .065, -.010], [0, .060, .004],
        [.019, .064, -.011], [.030, .051, .003], [.004, .058, .006]], .0027, mats.laces, 25, 7);
}

function sculptHand(hand, materials) {
    const palm = [
        [-.075, .006, .007, .005, .002], [-.068, .029, .012, .011, .003],
        [-.042, .040, .018, .015, .004], [-.014, .032, .017, .016, .002], [.008, .021, .014, .014, 0]
    ];
    mesh(hand.wrist, "Sculpted palm", volume(palm, 27, 34), materials.hand);
    for (const [index, finger] of hand.fingers.entries()) {
        const length = [.045, .050, .043, .034][index];
        const radius = [.0115, .0117, .0104, .0093][index];
        strand(finger, "Tapered finger", [[0, .006, 0], [0, -length * .38, .003],
            [0, -length * .77, .008], [0, -length, .010]],
        t => .0012 + radius * (1 - .30 * t) * (1 - smoothstep(t, .87, 1)), materials.hand, 18, 10, .84);
    }
    strand(hand.wrist, "Thumb", [[hand.sign * -.023, -.029, .006], [hand.sign * -.044, -.046, .012],
        [hand.sign * -.046, -.064, .022], [hand.sign * -.042, -.076, .022]],
    t => .0016 + .013 * (1 - .34 * t) * (1 - smoothstep(t, .86, 1)), materials.hand, 22, 11);
}

export function sculptCharacter(root, rig, createCanvas) {
    const mat = makeMaterials(createCanvas);
    root.updateMatrixWorld(true);
    const skeleton = new T.Skeleton(rig.bones);
    const world = (bone) => bone.getWorldPosition(V());
    const torso = (height) => {
        const chest = smoothstep(height, .718, .94);
        const hip = 1 - smoothstep(height, .59, .78);
        return [[rig.hip, hip], [rig.spine, 1 - hip - chest], [rig.chest, chest]];
    };
    const sweater = volume(knitBody, 60, 90, {
        shape(p, a, t) {
            const folds = (.003 * sin(11 * a + t * 7) + .0018 * sin(22 * a - t * 9)) * sin(PI * t);
            p.z += cos(a) * folds;
            p.x += sin(a) * folds;
            return p;
        },
        texture: (u, v) => [u * 4, v * 1.8]
    });
    skin(root, "Oversized white cable-knit sweater", sweater, mat.knit, skeleton, torso);
    skin(root, "Ribbed lower hem", volume([
        [.558, .111, .077, .066, -.001], [.563, .142, .099, .083, 0],
        [.581, .157, .111, .100, 0], [.611, .166, .118, .109, -.003], [.614, .162, .115, .105, -.003]
    ], 24, 80, { texture: (u, v) => [u * 4, v * .55] }), mat.cuff, skeleton, torso);
    skin(root, "Ribbed crew neck", volume([
        [1.001, .092, .076, .079, .003], [1.013, .078, .067, .067, .005],
        [1.027, .070, .060, .058, .006], [1.030, .062, .053, .054, .006]
    ], 18, 62, { texture: (u, v) => [u * 2, v * .36] }), mat.cuff, skeleton, torso);
    skin(root, "Denim waist", volume([
        [.465, .077, .056, .057, -.002], [.504, .133, .088, .095, -.007],
        [.558, .158, .100, .115, -.010], [.605, .149, .094, .102, -.007], [.629, .132, .078, .090, -.004]
    ], 33, 72, { texture: (u, v) => [u * 3, v] }), mat.denim, skeleton, () => [[rig.hip, 1]]);
    ellipsoid(rig.head, "Neck", [0, -.052, -.009], [.059, .090, .056], mat.hand);

    for (const side of rig.sides) {
        const ladder = (t) => {
            const shoulder = 1 - smoothstep(t, 0, .19);
            const forearm = smoothstep(t, .39, .64);
            return [[rig.chest, shoulder * .65], [side.arm, 1 - forearm - shoulder * .65], [side.elbow, forearm]];
        };
        const armPath = [world(side.arm).add(V(0, .011, -.009)), world(side.elbow), world(side.wrist)];
        const sleeve = lowerTube(armPath, [
            [0, .026, .030], [.13, .076, .074], [.34, .068, .065],
            [.53, .059, .060], [.70, .057, .056], [.88, .052, .049], [1, .046, .044]
        ], 50, 66, {
            ripple: (a, t) => .0036 * sin(a * 7 - t * 5) * sin(PI * t),
            texture: (u, v) => [u * 2.2, v * 1.8]
        });
        skin(root, "Continuous knitted sleeve", sleeve, mat.knit, skeleton, (_, v) => ladder(v / 1.8));
        mesh(side.wrist, "Ribbed sweater cuff", volume([
            [-.026, .036, .039, .041, .003], [-.018, .039, .043, .042, .001],
            [.009, .046, .046, .046, 0], [.027, .048, .048, .048, 0], [.037, .044, .045, .044, 0]
        ], 24, 58, { texture: (u, v) => [u * 1.4, v * .52] }), mat.cuff);
        sculptHand(side, mat);
        const legPath = [world(side.thigh).add(V(0, .044, 0)), world(side.knee), world(side.ankle).add(V(0, .013, 0))];
        const leg = lowerTube(legPath, [
            [0, .040, .055], [.09, .081, .085], [.24, .082, .080], [.41, .064, .066],
            [.55, .053, .059], [.68, .052, .053], [.88, .047, .048], [1, .041, .044]
        ], 63, 62, {
            ripple: (a, t) => .0029 * sin(a * 6 + t * 38) * sin(PI * t),
            texture: (u, v) => [u * 2.2, v * 2.5]
        });
        skin(root, "Continuous washed denim leg", leg, mat.denim, skeleton, (_, uv) => {
            const t = uv / 2.5;
            const hip = (1 - smoothstep(t, .02, .22)) * .64;
            const shin = smoothstep(t, .42, .68);
            return [[rig.hip, hip], [side.thigh, 1 - hip - shin], [side.knee, shin]];
        });
        mesh(side.ankle, "Turned denim hem", volume([
            [.010, .040, .039, .043, -.001], [.015, .047, .046, .048, -.002],
            [.044, .048, .049, .050, -.003], [.051, .045, .046, .046, -.003]
        ], 23, 52, { texture: (u, v) => [u * 1.25, v * .35] }), mat.denim);
        sculptShoe(side.ankle, mat);
    }
    const face = sculptFace(rig.head, mat);
    sculptHair(rig.head, mat);
    return face;
}

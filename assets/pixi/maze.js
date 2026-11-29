import * as THREE from "three";
import { block, material } from "./workshop.js";

const { lerp, smoothstep: ease } = THREE.MathUtils;
const pi = Math.PI;
const size = .405;

// The original PIXI maze route, side paths, and question-gate positions.
const route = [[0, 4], [1, 4], [2, 4], [2, 3], [2, 2], [3, 2], [4, 2], [5, 2], [5, 3],
    [5, 4], [6, 4], [7, 4], [8, 4], [8, 3], [8, 2], [9, 2], [10, 2], [11, 2], [11, 3], [11, 4], [12, 4], [13, 4]];
const branches = [[0, 5], [0, 6], [1, 6], [3, 1], [3, 0], [4, 0], [5, 5], [5, 6], [6, 6],
    [7, 6], [8, 1], [8, 0], [7, 0], [12, 2], [12, 1], [12, 0]];
const gateSpecs = [[6, "#e4a6c0", .678, .694], [11, "#afd3be", .731, .746], [16, "#efcb7c", .778, .794]];
const steps = [[.633, 0], [.678, 5.33], [.694, 5.42], [.731, 10.38], [.746, 10.54],
    [.778, 15.32], [.794, 15.56], [.855, 21], [.889, 22.3]];
const point = ([x, z]) => new THREE.Vector3((x - 6) * size + .46, 0, (z - 3) * size);
const trail = [...route.map(point), point([13.30, 4.53])];

function gateAt(board, index, color) {
    const gate = new THREE.Group();
    const point = trail[index];
    gate.position.set(point.x, .012, point.z);
    gate.rotation.y = pi / 2;
    board.add(gate);
    const stone = material("#f2e4ed");
    const brass = material(color, { metalness: .15, roughness: .38 });
    const doors = [];
    for (const sign of [-1, 1]) {
        block(gate, .056, .345, .063, .018, stone, sign * .183, .169, 0);
        block(gate, .073, .05, .08, .018, brass, sign * .183, .336, 0);
        const hinge = new THREE.Group();
        hinge.position.set(sign * .153, 0, 0);
        gate.add(hinge);
        block(hinge, .159, .253, .037, .048, brass, -sign * .077, .145, 0);
        block(hinge, .015, .192, .004, .006, stone, -sign * .077, .148, .021);
        const pin = new THREE.Mesh(new THREE.SphereGeometry(.019, 12, 8), stone);
        pin.position.set(-sign * .123, .14, .034);
        hinge.add(pin);
        doors.push({ hinge, sign });
    }
    return doors;
}

export function buildMaze(world) {
    const board = new THREE.Group();
    world.add(board);
    const routeTiles = new Set(route.map((pair) => pair.join(",")));
    const sideTiles = new Set(branches.map((pair) => pair.join(",")));
    const lavender = ["#b88cc5", "#b59ac9", "#af83ba", "#bd9fcc"].map((color) => new THREE.Color(color));
    const pale = new THREE.Color("#f2dfec");
    const side = new THREE.Color("#d2b5d3");
    const pavingTemplate = block(new THREE.Group(), size * .935, size * .935, .245, .045, material("#ffffff"));
    const pavers = new THREE.InstancedMesh(pavingTemplate.geometry, pavingTemplate.material, 13 * 7);
    const dummy = new THREE.Object3D();
    const base = block(board, 13 * size + .06, 7 * size + .06, .101, .11, material("#d7b8d9"), .46, -.063, 0);
    base.rotation.x = -pi / 2;
    for (let z = 0; z < 7; z++) {
        for (let x = 0; x < 13; x++) {
            const key = `${x},${z}`;
            const path = routeTiles.has(key);
            const branch = sideTiles.has(key);
            const height = path || branch ? .115 : 1 + (x + 7 * z) % 3 * .09;
            const center = point([x, z]);
            dummy.position.set(center.x, .245 * height / 2 - .025, center.z);
            dummy.rotation.x = -pi / 2;
            dummy.scale.set(1, 1, height);
            dummy.updateMatrix();
            const index = z * 13 + x;
            pavers.setMatrixAt(index, dummy.matrix);
            pavers.setColorAt(index, path ? pale : branch ? side : lavender[(x + z * 3) % lavender.length]);
        }
    }
    pavers.receiveShadow = true;
    pavers.castShadow = true;
    board.add(pavers);

    const trailInlay = new THREE.InstancedMesh(new THREE.CircleGeometry(.016, 9),
        new THREE.MeshBasicMaterial({ color: "#aa80ba", toneMapped: false }), 84);
    dummy.scale.setScalar(1);
    for (let i = 0; i < 84; i++) {
        const segment = Math.floor(i / 4);
        dummy.position.copy(trail[segment]).lerp(trail[segment + 1], i % 4 / 4);
        dummy.position.y = .007;
        dummy.updateMatrix();
        trailInlay.setMatrixAt(i, dummy.matrix);
    }
    board.add(trailInlay);
    const gates = gateSpecs.map(([index, color, start, end]) => ({ doors: gateAt(board, index, color), start, end }));
    const finishes = new Set();
    board.traverse((part) => {
        if (part.isMesh) finishes.add(part.material);
    });
    let fading = false;

    return (p) => {
        const reveal = ease(p, .575, .634);
        const departure = ease(p, .851, .938);
        board.visible = reveal > .001 && departure < .999;
        board.position.set(-.47 * departure, -.55 * (1 - reveal) - .39 * departure, -.22 * departure);
        board.scale.setScalar(.90 + reveal * .10);
        if (fading !== (departure > 0)) {
            fading = departure > 0;
            for (const finish of finishes) {
                finish.transparent = fading;
                finish.depthWrite = !fading;
                finish.needsUpdate = true;
            }
            pavers.castShadow = !fading;
        }
        for (const finish of finishes) finish.opacity = 1 - departure;
        for (const { doors, start, end } of gates) {
            const open = ease(p, start, end);
            for (const { hinge, sign } of doors) hinge.rotation.y = sign * open * 1.68;
        }
    };
}

export function mazeWalk(p, position, heading, lookAhead) {
    const key = Math.max(1, steps.findIndex(([time]) => p <= time));
    const active = p >= steps[0][0] && p < steps.at(-1)[0];
    const current = p >= steps.at(-1)[0] ? steps.at(-1)[1] : lerp(steps[key - 1][1], steps[key][1],
        ease(p, steps[key - 1][0], steps[key][0]));
    const section = Math.min(trail.length - 2, Math.floor(current));
    position.copy(trail[section]).lerp(trail[section + 1], Math.min(1, current - section));
    const forward = Math.min(trail.length - 1, current + .54);
    const next = Math.min(trail.length - 2, Math.floor(forward));
    lookAhead.copy(trail[next]).lerp(trail[next + 1], forward - next);
    heading.set(lookAhead.x - position.x, 0, lookAhead.z - position.z);
    return { current, active };
}

function bowLoop(parent, sign, surface) {
    const vertices = [], faces = [];
    const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, .012, 0), new THREE.Vector3(sign * .22, .19, -.009),
        new THREE.Vector3(sign * .36, .145, .047), new THREE.Vector3(sign * .25, .052, .08),
        new THREE.Vector3(0, .016, 0)
    ]);
    for (let i = 0; i <= 30; i++) {
        const t = i / 30;
        const at = curve.getPoint(t);
        const spread = .025 + .053 * Math.sin(pi * t);
        const twist = Math.sin(t * pi * 1.3) * .04;
        vertices.push(at.x, at.y - twist, at.z - spread, at.x, at.y + twist, at.z + spread);
        if (i < 30) faces.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 2, i * 2 + 3, i * 2 + 1);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setIndex(faces);
    geometry.computeVertexNormals();
    const loop = new THREE.Mesh(geometry, surface);
    loop.castShadow = true;
    parent.add(loop);
}

export const giftX = 3.88;

export function surprise(world) {
    const gift = new THREE.Group();
    gift.position.set(giftX, .015, .42);
    gift.rotation.y = -.16;
    world.add(gift);
    const wrap = material("#c4a0db", { roughness: .48 });
    const cap = material("#dcc1ed", { roughness: .43 });
    const satin = new THREE.MeshPhysicalMaterial({ color: "#f5c880", side: THREE.DoubleSide,
        roughness: .34, sheen: .85, sheenColor: "#fbe2ac", metalness: .16 });
    const gold = material("#ffdf9d", { roughness: .35, metalness: .27 });
    const box = block(gift, .69, .405, .56, .065, wrap, 0, .219, 0);
    box.receiveShadow = true;
    block(gift, .102, .407, .006, .023, satin, 0, .22, .298);
    const sideWrap = block(gift, .096, .403, .008, .024, satin, .357, .219, 0);
    sideWrap.rotation.y = pi / 2;

    const lid = new THREE.Group();
    lid.position.set(0, .417, -.293);
    gift.add(lid);
    block(lid, .735, .111, .613, .077, cap, 0, .034, .299);
    block(lid, .115, .107, .624, .024, satin, 0, .034, .299);
    const cross = block(lid, .752, .092, .106, .025, satin, 0, .044, .299);
    cross.receiveShadow = true;
    const knot = new THREE.Group();
    knot.position.set(0, .095, .30);
    knot.rotation.y = -.24;
    lid.add(knot);
    bowLoop(knot, -1, satin);
    bowLoop(knot, 1, satin);
    block(knot, .102, .062, .108, .034, gold, 0, .018, 0);

    const glow = new THREE.PointLight(0xffd58d, 0, 1.8);
    glow.position.set(0, .48, .04);
    gift.add(glow);
    const spark = new THREE.Shape();
    spark.moveTo(0, .062); spark.quadraticCurveTo(.015, .018, .063, 0);
    spark.quadraticCurveTo(.013, -.017, 0, -.061); spark.quadraticCurveTo(-.012, -.015, -.064, 0);
    spark.quadraticCurveTo(-.015, .018, 0, .062);
    const star = new THREE.ExtrudeGeometry(spark, { depth: .016, bevelEnabled: false, curveSegments: 6 });
    const confetti = Array.from({ length: 12 }, (_, i) => {
        const mesh = new THREE.Mesh(star, material(i % 3 === 0 ? "#b792d7" : i % 3 === 1 ? "#f6c572" : "#e8a8c8",
            { transparent: true, depthWrite: false, roughness: .49 }));
        gift.add(mesh);
        return mesh;
    });
    return (p) => {
        const arrive = ease(p, .791, .841);
        const open = ease(p, .882, .949);
        gift.visible = arrive > .001;
        gift.scale.setScalar(.42 + arrive * .58);
        gift.position.y = -.16 + arrive * .175;
        lid.rotation.x = -1.41 * open;
        glow.intensity = open * .86;
        for (const [i, piece] of confetti.entries()) {
            const fall = ease(p, .908 + i * .0017, 1);
            piece.visible = fall > .001 && fall < .999;
            const spread = Math.sin(fall * pi / 2);
            const angle = i * 2.39;
            piece.position.set(Math.cos(angle) * spread * (.46 + i % 3 * .15),
                .39 + Math.sin(fall * pi * .77) * (.64 + i % 4 * .12), Math.sin(angle) * spread * .54);
            piece.rotation.set(fall * 5 + i, fall * 1.92, fall * 3 + i * .7);
            piece.scale.setScalar(.37 + i % 4 * .11);
            piece.material.opacity = ease(fall, 0, .12) * (1 - ease(fall, .76, 1));
        }
    };
}

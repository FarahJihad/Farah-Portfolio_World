import * as THREE from "three";
import { GLTFLoader } from "./vendor/loaders/GLTFLoader.js";

const materials = new Map();
const boxGeometry = new THREE.BoxGeometry();
const sphereGeometry = new THREE.SphereGeometry(1, 24, 16);
const cylinderGeometry = new THREE.CylinderGeometry(1, 1, 1, 24);
const softened = new Map();
const clamp = (value) => THREE.MathUtils.clamp(value, 0, 1);
const between = (value, start, end) => clamp((value - start) / (end - start));
const finish = (color, roughness, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const metal = finish(0x9caaa8, .27, .75);
const graphite = finish(0x253238, .3, .48);
const glass = finish(0x416473, .16, .42);

function material(color) {
    if (color.isMaterial) return color;
    if (!materials.has(color)) {
        materials.set(color, new THREE.MeshStandardMaterial({ color, roughness: .67 }));
    }
    return materials.get(color);
}

function roundedShape(width, height, radius) {
    const x = width / 2;
    const y = height / 2;
    return new THREE.Shape()
        .moveTo(-x + radius, -y).lineTo(x - radius, -y)
        .quadraticCurveTo(x, -y, x, -y + radius).lineTo(x, y - radius)
        .quadraticCurveTo(x, y, x - radius, y).lineTo(-x + radius, y)
        .quadraticCurveTo(-x, y, -x, y - radius).lineTo(-x, -y + radius)
        .quadraticCurveTo(-x, -y, -x + radius, -y);
}

function panel(parent, color, width, height, depth, radius, x = 0, y = 0, z = 0) {
    const key = [width, height, depth, radius].join("/");
    if (!softened.has(key)) {
        const bevel = Math.min(depth * .23, radius * .42);
        const geometry = new THREE.ExtrudeGeometry(
            roundedShape(width - bevel * 2, height - bevel * 2, radius - bevel),
            { depth: depth - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 6 }
        );
        geometry.translate(0, 0, -depth / 2 + bevel);
        softened.set(key, geometry);
    }
    return mesh(parent, softened.get(key), color, x, y, z);
}

function slab(parent, color, width, depth, thickness, radius, x = 0, y = 0, z = 0) {
    const shape = panel(parent, color, width, depth, thickness, radius, x, y, z);
    shape.rotation.x = -Math.PI / 2;
    return shape;
}

function mesh(parent, geometry, color, x, y, z) {
    const object = new THREE.Mesh(geometry, material(color));
    object.position.set(x, y, z);
    object.castShadow = true;
    object.receiveShadow = true;
    parent.add(object);
    return object;
}

function box(parent, color, width, height, depth, x = 0, y = 0, z = 0) {
    const object = mesh(parent, boxGeometry, color, x, y, z);
    object.scale.set(width, height, depth);
    return object;
}

function ball(parent, color, radius, x, y, z) {
    const object = mesh(parent, sphereGeometry, color, x, y, z);
    object.scale.setScalar(radius);
    return object;
}

function cylinder(parent, color, radius, height, x, y, z) {
    const object = mesh(parent, cylinderGeometry, color, x, y, z);
    object.scale.set(radius, height, radius);
    return object;
}

function group(parent, x = 0, y = 0, z = 0) {
    const object = new THREE.Group();
    object.position.set(x, y, z);
    parent.add(object);
    return object;
}

function tree(parent, x, z, color = 0x95af9c, size = 1) {
    const treeModel = group(parent, x, 0, z);
    cylinder(treeModel, 0x776b57, .037, .61, 0, .31, 0);
    const branch = cylinder(treeModel, 0x776b57, .022, .36, .07, .49, 0);
    branch.rotation.z = -.45;
    const foliage = new THREE.Color(color);
    const lighter = foliage.clone().lerp(new THREE.Color(0xa9b49f), .21).getHex();
    ball(treeModel, color, .22, -.06, .72, 0).scale.set(.19, .34, .22);
    ball(treeModel, lighter, .16, .12, .66, .06).scale.set(.17, .23, .14);
    ball(treeModel, lighter, .16, -.12, .81, -.09).scale.set(.16, .21, .14);
    treeModel.scale.setScalar(size);
}

function screenTexture(variant) {
    const canvas = document.createElement("canvas");
    canvas.width = 576;
    canvas.height = 768;
    const context = canvas.getContext("2d");
    const navy = "#233e55";
    context.fillStyle = "#f6f8f9";
    context.fillRect(0, 0, 576, 768);
    const shape = (x, y, width, height, radius, color) => {
        context.fillStyle = color;
        context.beginPath();
        context.roundRect(x, y, width, height, radius);
        context.fill();
    };
    const label = (text, x, y, size, color, weight = 500) => {
        context.fillStyle = color;
        context.font = `${weight} ${size}px Arial`;
        context.fillText(text, x, y);
    };
    label("ATC", 43, 78, 28, navy, 700);
    for (let dot = 0; dot < 3; dot++) shape(490 + dot * 13, 64, 5, 5, 2, "#6f8291");
    label(["Overview", "Workspace", "Details"][variant], 43, 139, 40, navy, 700);
    if (variant === 1) {
        const gradient = context.createLinearGradient(60, 185, 520, 378);
        gradient.addColorStop(0, "#254158");
        gradient.addColorStop(1, "#42677e");
        shape(43, 173, 490, 226, 17, gradient);
        context.strokeStyle = "#acc1c9";
        context.lineWidth = 4;
        context.beginPath();
        context.moveTo(69, 342);
        context.bezierCurveTo(183, 345, 183, 249, 246, 281);
        context.bezierCurveTo(333, 326, 358, 224, 493, 222);
        context.stroke();
        shape(67, 199, 108, 9, 4, "#cad8df");
        shape(67, 221, 61, 7, 3, "#8ba3b2");
    } else {
        shape(43, 173, 490, 226, 17, "#dce7ec");
        for (let row = 0; row < 3; row++) {
            shape(65, 190 + row * 63, 445, 53, 9, "#f7f9fa");
            shape(79, 203 + row * 63, 26, 26, 7, "#7995a6");
            shape(120, 210 + row * 63, variant ? 124 : 158, 7, 3, "#415d70");
            shape(120, 227 + row * 63, 84, 5, 2, "#a6b8c1");
        }
    }
    for (let column = 0; column < 2; column++) {
        const x = 43 + column * 251;
        shape(x, 426, 239, 130, 12, "#e8eef0");
        shape(x + 17, 443, 28, 28, 8, column ? "#abbab3" : "#7394aa");
        shape(x + 17, 492, 142, 8, 4, "#5a7585");
        shape(x + 17, 514, 104, 6, 3, "#a1b3bd");
    }
    shape(43, 589, 490, 70, 9, "#e0e8eb");
    shape(60, 614, 194, 11, 5, "#829ba9");
    shape(218, 721, 140, 6, 3, "#8c9ca5");
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
}

export function createAtc(world) {
    slab(world, 0xdadedc, 7.4, 4.3, .16, .65, 0, -.08);
    const cards = [
        { x: -1.94, y: 1.38, z: -.1, angle: .29 },
        { x: .12, y: 1.65, z: .51, angle: -.06 },
        { x: 1.98, y: 1.17, z: .96, angle: -.24 }
    ];
    const devices = cards.map(({ x, y, z, angle }, index) => {
        const device = group(world, x, y, z);
        device.rotation.set(-.065, angle, 0);
        const width = [1.36, 2.16, 1.2][index];
        const height = [2.31, 2.85, 2.03][index];
        panel(device, metal, width, height, .13, .16);
        panel(device, graphite, width - .035, height - .035, .042, .135, 0, 0, .062);
        const screen = new THREE.Mesh(
            new THREE.ShapeGeometry(roundedShape(width - .14, height - .18, .088), 12),
            new THREE.MeshBasicMaterial({ map: screenTexture(index), toneMapped: false })
        );
        const uv = screen.geometry.attributes.uv;
        for (let vertex = 0; vertex < uv.count; vertex++) {
            uv.setXY(vertex, uv.getX(vertex) / (width - .14) + .5, uv.getY(vertex) / (height - .18) + .5);
        }
        screen.position.z = .087;
        device.add(screen);
        panel(device, graphite, width * .18, .042, .014, .018, 0, height / 2 - .11, .094);
        panel(device, metal, .038, .21, .04, .012, width / 2, .37, -.015);
        return device;
    });
    return (progress) => {
        devices.forEach((device, index) => {
            const settle = THREE.MathUtils.smoothstep(progress, index * .1, .67 + index * .11);
            device.position.y = cards[index].y + (1 - settle) * .21;
            device.position.x = cards[index].x * (.76 + settle * .24);
            device.rotation.y = cards[index].angle + (1 - settle) * .29;
        });
    };
}

function vehicleMark(parent, label, width, x, y, z, side) {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 64;
    const brush = canvas.getContext("2d");
    brush.fillStyle = label === "MASARI" ? "#fcf8ea" : "#2f5556";
    brush.textAlign = "center";
    brush.font = "bold 41px Arial";
    brush.fillText(label, 128, 48);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const mark = new THREE.Mesh(new THREE.PlaneGeometry(width, width / 4), new THREE.MeshBasicMaterial({
        map, transparent: true, depthWrite: false
    }));
    mark.position.set(x, y, z);
    mark.rotation.y = side * Math.PI / 2;
    parent.add(mark);
}

function vehicle(parent, color, isBus = false) {
    const vehicleModel = group(parent);
    const length = isBus ? 1.76 : 1.17;
    const width = isBus ? .65 : .57;
    const cabin = finish(color, .25, .25);
    const trim = finish(0x343c3b, .38, .32);
    const bottom = isBus ? .33 : .285;
    panel(vehicleModel, trim, width * .99, .142, length - .035, .06, 0, .18);
    panel(vehicleModel, cabin, width, .462, length, .105, 0, .39);
    panel(vehicleModel, 0xeeeade, width - .039, .105, length - .05, .052, 0, .6);
    const screen = panel(vehicleModel, glass, width - .065, .219, .036, .052, 0, .481, length / 2 -.004);
    screen.rotation.x = -.075;
    panel(vehicleModel, trim, width * .78, .07, .038, .029, 0, .236, length / 2 + .015);
    panel(vehicleModel, 0x9fa2a0, width * .3, .039, .043, .015, 0, .25, length / 2 + .023);
    if (isBus) {
        slab(vehicleModel, 0xadbbc0, .36, .32, .046, .045, -.04, .655, -.35);
        panel(vehicleModel, trim, .36, .047, .022, .021, 0, .61, length / 2 - .012);
    }
    for (const side of [-1, 1]) {
        for (const offset of [-length * .29, length * .28]) {
            const wheel = cylinder(vehicleModel, 0x252c30, .125, .078, side * width / 2, .145, offset);
            wheel.rotation.z = Math.PI / 2;
            const hub = cylinder(vehicleModel, metal, .077, .023, side * (width / 2 + .04), .145, offset);
            hub.rotation.z = Math.PI / 2;
        }
        const windowCount = isBus ? 5 : 1;
        for (let index = 0; index < windowCount; index++) {
            const sideWindow = panel(vehicleModel, glass, isBus ? .245 : .238, .17, .015, .032,
                side * (width / 2 + .001), .487, length * .35 - index * .278);
            sideWindow.rotation.y = side * Math.PI / 2;
        }
        if (isBus) {
            box(vehicleModel, trim, .018, .23, .017, side * (width / 2 + .007), .389, length * .349);
            box(vehicleModel, 0xc0a777, .014, .021, length * .87, side * (width / 2 + .004), .362);
        }
        vehicleMark(vehicleModel, isBus ? "MASARI" : "FIXER CO", isBus ? .45 : .33,
            side * (width / 2 + .013), bottom, isBus ? -.08 : -.19, side);
        panel(vehicleModel, 0xffedc2, .098, .063, .028, .026, side * width * .36, .283, length / 2 + .018);
        panel(vehicleModel, 0xa84e47, .07, .065, .027, .022, side * width * .37, .287, -length / 2 -.011);
    }
    return vehicleModel;
}

function securityCamera(world, x, z, yaw) {
    const stand = group(world, x, 0, z);
    cylinder(stand, metal, .031, 1.22, 0, .62, 0);
    cylinder(stand, graphite, .09, .07, 0, .04, 0);
    const head = group(stand, 0, 1.23, 0);
    cylinder(head, 0xd4d5ca, .097, .32, 0, .015, .03).rotation.x = Math.PI / 2;
    cylinder(head, graphite, .074, .05, 0, .015, .205).rotation.x = Math.PI / 2;
    cylinder(head, glass, .044, .025, 0, .015, .235).rotation.x = Math.PI / 2;
    panel(head, 0xd4d5ca, .163, .033, .32, .015, 0, .09, .063);
    const beam = new THREE.Mesh(
        new THREE.ConeGeometry(.46, 1.5, 16, 1, true),
        new THREE.MeshBasicMaterial({ color: 0x75a4b4, transparent: true, opacity: .1, depthWrite: false, side: THREE.DoubleSide })
    );
    beam.rotation.x = -Math.PI / 2;
    beam.position.z = 1;
    head.add(beam);
    head.rotation.y = yaw;
    return { head, beam, yaw };
}

export function createConstruct(world) {
    slab(world, 0xbfc3bb, 8.15, 5.55, .12, .8, 0, -.058);
    slab(world, 0xc4c3b9, 4.15, 3.45, .09, .68, 0, .047);
    slab(world, 0xd5d4cb, 3.64, 3.06, .07, .57, 0, .087);
    const curtainWall = finish(0x637e88, .18, .45);
    const edge = finish(0xafb5b0, .3, .55);
    for (const x of [-3.25, 3.15]) {
        slab(world, 0xaeb8a5, .59, 2.2, .038, .27, x, .02, -.53);
        tree(world, x, -.96, 0x859a85, .88);
        tree(world, x, .06, 0x899c80, .63);
    }
    const floorHeight = .372;
    const floors = Array.from({ length: 9 }, (_, index) => {
        const floor = group(world, -.023 * index, .135 + index * floorHeight, -.19 - .023 * index);
        const span = 2.57 - index * .072;
        const depth = 1.98 - index * .043;
        slab(floor, edge, span + .062, depth + .058, .042, .72, 0, .026);
        slab(floor, curtainWall, span, depth, .334, .69, 0, .207);
        for (let face = -1; face <= 1; face += 2) {
            for (let column = -3; column <= 3; column++) {
                box(floor, edge, .018, .324, .023, column * span * .09, .207, face * depth / 2);
            }
            for (let row = -1; row <= 1; row++) {
                box(floor, edge, .021, .322, .023, face * span / 2, .207, row * depth * .138);
            }
        }
        return floor;
    });
    const roof = group(world, -.184, 3.49, -.37);
    slab(roof, edge, 2.09, 1.73, .078, .65);
    slab(roof, 0xb5bdb9, 1.75, 1.42, .071, .54, 0, .075);
    slab(roof, graphite, .59, .46, .17, .12, .27, .15, -.12);
    cylinder(roof, metal, .018, .42, -.36, .19, -.09);
    ball(roof, 0xbb6553, .034, -.36, .39, -.09);
    const cameras = [securityCamera(world, -2.69, 1.28, 2.13), securityCamera(world, 2.63, .97, -2.14)];
    const outline = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.CylinderGeometry(1, 1.24, 3.37, 8)),
        new THREE.LineDashedMaterial({ color: 0x657a7c, dashSize: .095, gapSize: .06, transparent: true, opacity: .34 })
    );
    outline.scale.z = .75;
    outline.position.set(-.08, 1.81, -.21);
    outline.computeLineDistances();
    world.add(outline);
    return (progress) => {
        floors.forEach((floor, index) => {
            const visible = index < 2 ? 1 : THREE.MathUtils.smoothstep(progress, .09 + index * .06, .29 + index * .067);
            floor.visible = visible > 0;
            floor.scale.y = Math.max(.001, visible);
        });
        const rooftop = THREE.MathUtils.smoothstep(progress, .72, .94);
        roof.visible = rooftop > 0;
        roof.scale.setScalar(Math.max(.001, rooftop));
        outline.visible = progress < .78;
        outline.material.opacity = .34 * (1 - THREE.MathUtils.smoothstep(progress, .5, .78));
        for (const { head, beam, yaw } of cameras) {
            head.rotation.y = yaw + Math.sin(progress * Math.PI * 2.2) * .38;
            head.rotation.x = -.11 + between(progress, .38, .9) * .35;
            beam.material.opacity = .02 + between(progress, .31, .83) * .09;
        }
    };
}

function house(world) {
    const home = group(world, 1.16, 0, -.65);
    slab(home, 0xc5bfaf, 2.52, 1.93, .08, .15, 0, .04);
    slab(home, 0xd8cfc0, 2.04, 1.48, 1.43, .075, 0, .76);
    const outline = new THREE.Shape().moveTo(-1.17, 0).lineTo(0, .8).lineTo(1.17, 0).closePath();
    const roof = new THREE.ExtrudeGeometry(outline, {
        depth: 1.63, bevelEnabled: true, bevelThickness: .023, bevelSize: .023, bevelSegments: 2
    });
    mesh(home, roof, 0x505d5a, 0, 1.43, -.816);
    for (let slat = 0; slat < 13; slat++) {
        const z = -.735 + slat * .12;
        for (const side of [-1, 1]) {
            const seam = box(home, 0x82908a, 1.39, .015, .014, side * .58, 1.85, z);
            seam.rotation.z = -side * .59;
        }
    }
    for (let slat = 1; slat < 14; slat++) {
        box(home, 0xb8ab95, .011, 1.16, .014, -1 + slat * .143, .79, .744);
    }
    panel(home, graphite, .48, .83, .057, .025, .48, .449, .759);
    panel(home, 0x677d72, .388, .735, .03, .018, .48, .444, .794);
    ball(home, metal, .028, .347, .462, .825);
    panel(home, 0xeae3d8, .88, .62, .045, .028, -.48, .874, .76);
    panel(home, glass, .794, .528, .026, .021, -.48, .874, .791);
    box(home, 0xd8dcd1, .024, .522, .027, -.49, .874, .81);
    box(home, 0xd8dcd1, .79, .024, .027, -.48, .88, .81);
    slab(home, 0xcfc9bc, .71, .34, .075, .062, .48, .04, .925);
    slab(home, 0xc2bdae, .55, 1.05, .02, .04, .48, .011, 1.58);
}

export function createFixer(world) {
    slab(world, 0xb8b49c, 8.1, 5.25, .128, .65, 0, -.06);
    house(world);
    tree(world, 2.7, -1.24, 0x819680, 1.16);
    tree(world, 3.01, .46, 0x919d78, .75);
    slab(world, 0xa8a49a, 5.78, .85, .038, .26, -.31, .023, 1.41);
    const van = vehicle(world, 0xe7e2d5);
    van.position.set(-2.65, 0, 1.35);
    van.rotation.y = Math.PI / 2;

    const kit = group(world, 1.5, .084, .66);
    panel(kit, graphite, .4, .185, .21, .043, 0, .095);
    panel(kit, 0xb48b50, .398, .041, .21, .012, 0, .176);
    const handle = mesh(kit, new THREE.TorusGeometry(.084, .011, 8, 24, Math.PI), metal, 0, .191, 0);
    handle.scale.y = .63;
    const anchors = [[.68, .9, .19], [-2.4, .56, 1.38], [1.5, .32, .66]]
        .map((point) => new THREE.Vector3(...point));
    return {
        anchors,
        animate(progress) {
            const drive = THREE.MathUtils.smoothstep(progress, .12, .68);
            van.position.x = -3.36 + drive * 2.92;
            anchors[1].x = van.position.x;
            const arrive = THREE.MathUtils.smoothstep(progress, .64, .89);
            kit.visible = arrive > 0;
            kit.scale.setScalar(Math.max(.001, arrive));
            kit.rotation.y = -.42 + .21 * arrive;
        }
    };
}

function addPixi(parent, invalidate) {
    const avatar = group(parent);
    new GLTFLoader().load(new URL("./pixi.glb", import.meta.url).href, ({ scene }) => {
        const bounds = new THREE.Box3().setFromObject(scene);
        const center = bounds.getCenter(new THREE.Vector3());
        const size = bounds.getSize(new THREE.Vector3());
        const ratio = .81 / size.y;
        scene.scale.setScalar(ratio);
        scene.position.set(-center.x * ratio, -bounds.min.y * ratio, -center.z * ratio);
        scene.traverse((part) => {
            if (!part.isMesh) return;
            part.castShadow = true;
            part.receiveShadow = true;
        });
        avatar.add(scene);
        invalidate();
    }, undefined, () => {});
    return avatar;
}

function arcRail(parent, radius, start, end, color) {
    const outer = radius + .075;
    const inner = radius - .075;
    const outline = new THREE.Shape()
        .moveTo(Math.cos(start) * outer, Math.sin(start) * outer)
        .absarc(0, 0, outer, start, end, false)
        .lineTo(Math.cos(end) * inner, Math.sin(end) * inner)
        .absarc(0, 0, inner, end, start, true)
        .closePath();
    const rail = mesh(parent, new THREE.ExtrudeGeometry(outline, {
        depth: .299, bevelEnabled: true, bevelThickness: .024, bevelSize: .024, bevelSegments: 3, curveSegments: 32
    }), color, 0, .025, 0);
    rail.rotation.x = -Math.PI / 2;
}

export function createPixi(world, invalidate) {
    const labyrinth = group(world, .67, .02, -.28);
    slab(world, 0xc8c2cc, 8.1, 5.65, .13, .86, 0, -.07);
    cylinder(labyrinth, 0xd4cfd5, 2.43, .083, 0, .016, 0);
    const rail = finish(0x94869b, .37, .24);
    for (const [radius, start, end] of [
        [2.18, -.8, 2.24], [2.18, 2.51, 4.9], [1.66, -.61, .56], [1.66, .83, 2.98],
        [1.66, 3.34, 5.04], [1.13, -.38, 2.13], [1.13, 2.62, 4.87], [.62, .89, 4.64]
    ]) {
        arcRail(labyrinth, radius, start, end, rail);
    }
    const goal = cylinder(labyrinth, finish(0xc6a36e, .31, .43), .34, .077, 0, .067, 0);
    const gate = group(labyrinth, 1.16, .27, -.89);
    panel(gate, finish(0xb49a76, .33, .41), .488, .283, .099, .05);
    gate.rotation.y = .5;
    cylinder(world, 0xa9a4aa, .82, .089, -2.58, .037, 1.23);
    const pixi = addPixi(world, invalidate);
    pixi.position.set(-2.58, .088, 1.23);
    pixi.rotation.y = .46;
    pixi.scale.setScalar(1.31);
    return (progress) => {
        const unlock = THREE.MathUtils.smoothstep(progress, .64, .94);
        gate.rotation.y = .5 + unlock * Math.PI / 2;
        gate.position.y = .27 + unlock * .13;
        goal.position.y = .067 + unlock * .039;
    };
}

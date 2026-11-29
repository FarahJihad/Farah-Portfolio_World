import * as THREE from "three";
import { clone } from "./SkeletonUtils.js";

const metres = .205;
const from = (name) => new URL(name, import.meta.url).href;
const ease = THREE.MathUtils.smoothstep;
const vec = (x, y, z) => new THREE.Vector3(x, y, z);
const boardingEnd = .777;
const stop = 1.11;
const travel = new THREE.CatmullRomCurve3([
    vec(-5.15, .018, -1.46), vec(-3.15, .018, -.95), vec(-1.7, .018, -.19),
    vec(-.2, .018, 0), vec(stop, .018, 0), vec(2.3, .018, 0), vec(4.28, .018, -.11), vec(6.05, .018, -.95)
], false, "catmullrom", .22);
const arrivalT = 4 / 7;
const anchor = travel.getPoint(arrivalT);
const heading = travel.getTangent(arrivalT);
const stopYaw = Math.atan2(heading.x, heading.z);
const boardingDoor = vec(-1.245 * metres, .08, 4.76 * metres).applyAxisAngle(vec(0, 1, 0), stopYaw).add(anchor);
const routeLengths = travel.getLengths(320);

function busParameter(progress) {
    return ease(progress, .01, .57) * arrivalT + ease(progress, .811, .96) * (1 - arrivalT);
}

function surface(color, roughness = .9) {
    return new THREE.MeshStandardMaterial({ color, roughness });
}

function mesh(parent, geometry, material, x = 0, y = 0, z = 0) {
    const object = new THREE.Mesh(geometry, material);
    object.position.set(x, y, z);
    object.receiveShadow = true;
    parent.add(object);
    return object;
}

function gradeTexture(base, light, dark) {
    const image = document.createElement("canvas");
    image.width = image.height = 128;
    const brush = image.getContext("2d");
    brush.fillStyle = base;
    brush.fillRect(0, 0, 128, 128);
    let seed = 5178;
    for (let index = 0; index < 3700; index++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const x = seed >>> 16;
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        brush.fillStyle = index % 3 ? light : dark;
        brush.fillRect(x % 128, (seed >>> 16) % 128, 1, 1);
    }
    const map = new THREE.CanvasTexture(image);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.anisotropy = 4;
    return map;
}

function roadStrip(world, halfWidth, elevation, material) {
    const geometry = new THREE.BufferGeometry();
    const vertices = [];
    const uv = [];
    const index = [];
    const count = 110;
    for (let step = 0; step <= count; step++) {
        const progress = step / count;
        const point = travel.getPointAt(progress);
        const direction = travel.getTangentAt(progress);
        for (const side of [-1, 1]) {
            vertices.push(point.x + direction.z * halfWidth * side, elevation,
                point.z - direction.x * halfWidth * side);
            uv.push(side, progress * 23);
        }
        if (step > 0) {
            const a = (step - 1) * 2;
            index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        }
    }
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    mesh(world, geometry, material);
}

function addGround(world) {
    const paving = gradeTexture("#aeb4a1", "#d4d2ba30", "#52554119");
    paving.repeat.set(32, 24);
    const land = mesh(world, new THREE.PlaneGeometry(34, 24), new THREE.MeshStandardMaterial({ map: paving, roughness: 1 }), 0, -.012, 0);
    land.rotation.x = -Math.PI / 2;
    roadStrip(world, .79, .005, new THREE.MeshStandardMaterial({ color: 0xc4baaa, side: THREE.DoubleSide }));
    roadStrip(world, .713, .011, new THREE.MeshStandardMaterial({
        map: gradeTexture("#555e60", "#acaea033", "#1f24293d"), roughness: .98, side: THREE.DoubleSide
    }));
    const marking = surface(0xe7dbb9);
    const dash = new THREE.PlaneGeometry(.155, .013);
    for (let index = 0; index < 30; index++) {
        const p = (index + .4) / 30;
        const point = travel.getPointAt(p);
        const tangent = travel.getTangentAt(p);
        const paint = mesh(world, dash, marking, point.x, .013, point.z - .32);
        paint.rotation.set(-Math.PI / 2, 0, Math.atan2(tangent.z, tangent.x));
    }
    const square = gradeTexture("#cbc2ad", "#eee3cb37", "#675e5232");
    square.repeat.set(6, 4);
    const platform = mesh(world, new THREE.BoxGeometry(4.34, .086, 1.23),
        new THREE.MeshStandardMaterial({ map: square, roughness: .86 }), 1.32, .016, 1.38);
    platform.receiveShadow = true;
    const plaza = mesh(world, new THREE.BoxGeometry(7.8, .047, 1.75),
        new THREE.MeshStandardMaterial({ map: square, roughness: .87 }), 1.25, .013, -1.39);
    plaza.receiveShadow = true;
    const mutedJoint = surface(0xaaa28f);
    const joint = new THREE.PlaneGeometry(.009, 1.2);
    for (let index = 0; index < 10; index++) {
        mesh(world, joint, mutedJoint, -.61 + index * .43, .060, 1.38).rotation.x = -Math.PI / 2;
    }
}

function positionAsset(asset, parent, scale, x, y, z, angle = 0) {
    const model = asset.scene;
    model.scale.setScalar(scale);
    model.position.set(x, y, z);
    model.rotation.y = angle;
    model.traverse((part) => {
        if (!part.isMesh) return;
        part.castShadow = !part.material?.transparent;
        part.receiveShadow = true;
    });
    parent.add(model);
    return model;
}

function brandBus(label, parent) {
    const tile = document.createElement("canvas");
    tile.width = 512;
    tile.height = 96;
    const brush = tile.getContext("2d");
    brush.font = "bold 63px Arial";
    brush.textAlign = "center";
    brush.textBaseline = "middle";
    brush.fillStyle = "#f6f1e1";
    brush.fillText(label, 256, 49);
    const map = new THREE.CanvasTexture(tile);
    map.colorSpace = THREE.SRGBColorSpace;
    const text = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false });
    for (const side of [-1, 1]) {
        const plate = mesh(parent, new THREE.PlaneGeometry(4.6, .86), text, side * 1.276, 1.22, -1.55);
        plate.rotation.y = side * Math.PI / 2;
    }
}

function attachAtPivot(bus, name, position) {
    const part = bus.getObjectByName(name);
    if (!part) throw new Error(`The city bus is missing its ${name} part.`);
    const pivot = new THREE.Group();
    pivot.position.fromArray(position);
    bus.add(pivot);
    pivot.attach(part);
    return pivot;
}

function outfitBus(asset, world) {
    const bus = positionAsset(asset, world, metres, 0, 0, 0);
    asset.scene.traverse((part) => {
        if (part.material?.name === "Livery_City") {
            part.material.color.set("#345b68");
            part.material.roughness = .42;
        }
    });
    brandBus("MASARI", bus);
    // Geometry compression recenters these meshes. Reattach them at the pivots in the source GLB.
    const doors = [
        attachAtPivot(bus, "Door_1a", [-1.245, .38, 5.39839258]),
        attachAtPivot(bus, "Door_1b", [-1.245, .38, 4.12])
    ];
    const wheels = [
        attachAtPivot(bus, "Wheel_Front_L", [1.075, .481, 3.23]),
        attachAtPivot(bus, "Wheel_Front_R", [-1.075, .481, 3.23]),
        attachAtPivot(bus, "Wheel_Rear_L", [.925, .481, -2.65]),
        attachAtPivot(bus, "Wheel_Rear_R", [-.925, .481, -2.65])
    ];
    return { bus, doors, wheels };
}

export async function loadMasariPreview(loader, world) {
    const { bus, wheels } = outfitBus(await loader.loadAsync(from("bus.glb")), world);
    const wheelRadius = .482 * metres;
    return {
        subject: bus, angle: [1.02, .61, 1.42],
        animate(seconds) {
            const distance = .18 * Math.sin(seconds * .74);
            bus.position.z = distance;
            bus.rotation.y = -.42 + .15 * Math.sin(seconds * .43);
            for (const wheel of wheels) wheel.rotation.x = distance / wheelRadius;
        }
    };
}

function buildBus(asset, world) {
    const { bus, doors, wheels } = outfitBus(asset, world);
    const shadow = document.createElement("canvas");
    shadow.width = shadow.height = 128;
    const brush = shadow.getContext("2d");
    const gradient = brush.createRadialGradient(64, 64, 18, 64, 64, 62);
    gradient.addColorStop(0, "#192224a0");
    gradient.addColorStop(.58, "#19222467");
    gradient.addColorStop(1, "#19222400");
    brush.fillStyle = gradient;
    brush.fillRect(0, 0, 128, 128);
    const contact = mesh(world, new THREE.PlaneGeometry(.9, 3), new THREE.MeshBasicMaterial({
        map: new THREE.CanvasTexture(shadow), transparent: true, depthWrite: false
    }));
    contact.rotation.order = "YXZ";
    contact.rotation.x = -Math.PI / 2;
    return (p) => {
        const t = busParameter(p);
        bus.position.copy(travel.getPoint(t));
        const tangent = travel.getTangent(t);
        bus.rotation.y = Math.atan2(tangent.x, tangent.z);
        const open = ease(p, .568, .619) * (1 - ease(p, .775, .818));
        doors[0].rotation.y = -1.36 * open;
        doors[1].rotation.y = 1.36 * open;
        contact.position.set(bus.position.x, .017, bus.position.z);
        contact.rotation.y = bus.rotation.y;
        const grid = t * (routeLengths.length - 1);
        const before = Math.floor(grid);
        const distance = THREE.MathUtils.lerp(routeLengths[before], routeLengths[Math.min(before + 1, routeLengths.length - 1)], grid - before);
        for (const wheel of wheels) wheel.rotation.x = distance / (.482 * metres);
    };
}

function buildStudents(asset, world) {
    const offsets = [[.39, 1.38], [.75, 1.53], [.08, 1.39]];
    const walk = asset.animations.find((clip) => clip.name === "walk");
    const idle = asset.animations.find((clip) => clip.name === "idle");
    if (!walk || !idle) throw new Error("The student model is missing its walk or idle animation.");
    const people = offsets.map(([x, z], index) => {
        const person = positionAsset({ scene: clone(asset.scene) }, world, metres * [1, 1.035, .965][index], x + stop, .06, z);
        const colors = ["#f4e7de", "#e6ece0", "#e5e1ef"];
        person.traverse((part) => {
            if (!part.isMesh || Array.isArray(part.material)) return;
            part.material = part.material.clone();
            part.material.color.multiply(new THREE.Color(colors[index]));
        });
        const mixer = new THREE.AnimationMixer(person);
        const start = person.position.clone();
        const door = boardingDoor.clone();
        const turn = door.clone().add(vec(-.025, -.07, .24));
        const inside = door.clone().add(vec(-.019, .025, -.24));
        const route = new THREE.CatmullRomCurve3([start, turn, door, inside], false, "catmullrom", .19);
        return { person, route, mixer, idle: mixer.clipAction(idle).play(), walk: mixer.clipAction(walk).play() };
    });
    return (p) => {
        people.forEach(({ person, route, idle, walk, mixer }, index) => {
            const start = .622 + index * .025;
            const end = boardingEnd - .043 + index * .021;
            const progress = THREE.MathUtils.clamp((p - start) / (end - start), 0, 1);
            person.visible = p >= .275 && progress < .998;
            if (!person.visible) return;
            person.position.copy(route.getPointAt(progress));
            const tangent = route.getTangentAt(progress);
            person.rotation.y = Math.atan2(tangent.x, tangent.z) + (1 - ease(progress, 0, .2)) * .3;
            const blend = ease(progress, 0, .095);
            idle.setEffectiveWeight(1 - blend);
            walk.setEffectiveWeight(blend);
            idle.time = ((p * 9) + index * .67) % idle.getClip().duration;
            walk.time = ((progress * route.getLength()) / (.205 * 1.3) + index * .12) % walk.getClip().duration;
            mixer.update(0);
        });
    };
}

const shots = [
    // progress, subject, camera offset
    [0, -5.1, .42, -1.45, 3.22, 1.58, 3.8],
    [.19, -3.85, .48, -1.01, 3.02, 1.54, 3.65],
    [.34, -.93, .76, -.65, 3.29, 2.42, 5],
    [.49, 1.32, .55, .03, 3.08, 1.86, 4.03],
    [.585, 1.68, .42, .64, 2.12, .98, 3.04],
    [.772, 1.87, .39, .61, 1.96, .9, 2.89],
    [.87, 2.47, .62, .07, 2.76, 1.88, 4.17],
    [1, 4.31, .72, -.17, 2.77, 2.4, 4.23]
];
const subject = new THREE.Vector3();
const framing = new THREE.Vector3();
const busFocus = new THREE.Vector3();
const cameraRail = new THREE.CatmullRomCurve3(shots.map((shot) => vec(...shot.slice(4, 7))), false, "catmullrom", .43);
const aimRail = new THREE.CatmullRomCurve3(shots.map((shot) => vec(...shot.slice(1, 4))), false, "catmullrom", .43);

function frame(camera, width, height, p) {
    const nextIndex = Math.max(1, shots.findIndex((shot) => p <= shot[0]));
    const previous = shots[nextIndex - 1];
    const next = shots[nextIndex];
    const t = THREE.MathUtils.clamp((p - previous[0]) / (next[0] - previous[0]), 0, 1);
    const journey = (nextIndex - 1 + t) / (shots.length - 1);
    const portrait = width < 650;
    const depth = portrait ? 1.27 : 1;
    aimRail.getPoint(journey, subject);
    cameraRail.getPoint(journey, framing);
    travel.getPoint(busParameter(p), busFocus);
    const routeTracking = .52 * (1 - ease(p, .39, .55)) + .62 * ease(p, .8, .98);
    subject.x = THREE.MathUtils.lerp(subject.x, busFocus.x, routeTracking) - (portrait ? .06 : .36);
    subject.y += portrait ? .47 : .28;
    subject.z = THREE.MathUtils.lerp(subject.z, busFocus.z, routeTracking * .55);
    camera.aspect = width / height;
    camera.fov = portrait ? 45 : 34;
    camera.updateProjectionMatrix();
    camera.position.copy(subject).addScaledVector(framing, depth);
    camera.lookAt(subject);
}

export function loadMasariWorld(loader, scene) {
    const firstFrame = ["bus.glb", "campus.glb", "shelter.glb", "tree.glb", "palm.glb"]
        .map(file => loader.loadAsync(from(file)));
    // Riders only enter the shot later. Start fetching them now without blocking the opening frame.
    const riders = loader.loadAsync(from("student.glb")).catch(error => ({ error }));
    return Promise.all(firstFrame)
        .then(([bus, campus, shelter, tree, palm]) => {
            addGround(scene);
            scene.fog = new THREE.FogExp2(0xe4e8e0, .045);
            const building = positionAsset(campus, scene, .204, .08, .01, -3.41);
            building.traverse((part) => {
                if (part.material?.name === "orange_paint") part.material.color.set("#b6a585");
                if (part.material?.name === "accent_school-building") part.material.color.set("#a8c4bd");
            });
            positionAsset(shelter, scene, .218, 1.39, .055, 1.22, Math.PI);
            for (const [x, z, scale] of [[-3.44, 1.3, .17], [-1.01, 1.82, .15], [3.82, 2.84, .18], [4.28, -1.74, .152], [-3.33, -1.96, .144]]) {
                positionAsset({ scene: tree.scene.clone(true) }, scene, scale, x, 0, z);
            }
            for (const [x, z, size, yaw] of [[-3.9, -2.7, .155, .2], [3.84, -2.43, .15, 1.13], [-.46, 2.69, .111, .62]]) {
                positionAsset({ scene: palm.scene.clone(true) }, scene, size, x, .012, z, yaw);
            }
            const drive = buildBus(bus, scene);
            let board;
            const finishLoading = riders.then(student => {
                if (student.error) throw student.error;
                board = buildStudents(student, scene);
            });
            return { frame, finishLoading, animate(p) { drive(p); board?.(p); } };
        });
}

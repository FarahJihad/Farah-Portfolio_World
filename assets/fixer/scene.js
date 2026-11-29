import * as THREE from "three";

const url = (file) => new URL(file, import.meta.url).href;
const v = (x, y, z) => new THREE.Vector3(x, y, z);
const ease = THREE.MathUtils.smoothstep;
const scale = .235;
const navy = "#15384f";
const green = "#276e5b";
const mint = "#48a98b";
const unitX = 1.44;
const unitZ = -.29;
const travel = (progress, start, end) => THREE.MathUtils.clamp((progress - start) / (end - start), 0, 1);

function selectMeshes(model, callback) {
    model.traverse((part) => {
        if (part.isMesh) callback(part);
    });
}

function place(world, model, size, x, z, yaw = 0, lift = 0) {
    const rig = new THREE.Group();
    const bounds = new THREE.Box3().setFromObject(model);
    const centre = bounds.getCenter(new THREE.Vector3());
    model.scale.multiplyScalar(size);
    model.position.set(-centre.x * size, -bounds.min.y * size, -centre.z * size);
    rig.add(model);
    rig.rotation.y = yaw;
    rig.position.set(x, lift, z);
    selectMeshes(model, (part) => {
        part.castShadow = !part.material?.transparent;
        part.receiveShadow = true;
    });
    world.add(rig);
    return rig;
}

function surfaceTexture(colour) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 128;
    const pen = canvas.getContext("2d");
    pen.fillStyle = colour;
    pen.fillRect(0, 0, 128, 128);
    let random = 1631;
    for (let i = 0; i < 3800; i++) {
        random = (Math.imul(random, 1664525) + 1013904223) >>> 0;
        pen.fillStyle = i % 2 ? "#ffffff14" : "#251d1817";
        pen.fillRect((random >>> 16) & 127, (random >>> 24) & 127, 1, 1);
    }
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    return map;
}

function ground(world) {
    const edge = document.createElement("canvas");
    edge.width = edge.height = 128;
    const pen = edge.getContext("2d");
    const falloff = pen.createRadialGradient(64, 66, 15, 64, 66, 61);
    falloff.addColorStop(0, "white");
    falloff.addColorStop(.48, "#e8e8e8");
    falloff.addColorStop(.8, "#505050");
    falloff.addColorStop(1, "black");
    pen.fillStyle = falloff;
    pen.fillRect(0, 0, edge.width, edge.height);
    const terrainEdges = new THREE.CanvasTexture(edge);

    const layer = (width, depth, y, z, colour, tiles, alphaMap = null) => {
        const map = surfaceTexture(colour);
        map.repeat.set(width * tiles, depth * tiles);
        const plane = new THREE.Mesh(new THREE.PlaneGeometry(width, depth),
            new THREE.MeshStandardMaterial({ map, roughness: .9, alphaMap, transparent: !!alphaMap }));
        plane.rotation.x = -Math.PI / 2;
        plane.position.set(0, y, z);
        plane.receiveShadow = true;
        if (alphaMap) plane.renderOrder = -1;
        world.add(plane);
    };
    layer(32, 24, -.028, 0, "#c6d3c9", 1.4, terrainEdges);
    layer(32, 1.89, -.012, 1.82, "#bdc9c3", 1.6);
    layer(32, 1.73, -.006, 1.83, "#627780", 1.7);
    layer(15, 1.04, .008, .35, "#ced9d2", 2.6);
    const lane = new THREE.MeshStandardMaterial({ color: "#e4ede6", roughness: .91 });
    const dash = new THREE.PlaneGeometry(.24, .015);
    for (let i = -14; i <= 14; i++) {
        const line = new THREE.Mesh(dash, lane);
        line.rotation.x = -Math.PI / 2;
        line.position.set(i * .61, -.004, 2.12);
        world.add(line);
    }
}

function character(asset, world, x, z, yaw) {
    const person = place(world, asset.scene, scale, x, z, yaw, .012);
    person.rotation.order = "YXZ";
    const mixer = new THREE.AnimationMixer(asset.scene);
    const actions = new Map(asset.animations.map((clip) => [clip.name, mixer.clipAction(clip).play()]));
    const upperarm = asset.scene.getObjectByName("upperarm_R");
    const forearm = asset.scene.getObjectByName("forearm_R");
    const hand = asset.scene.getObjectByName("hand_R");
    const arm = upperarm && forearm && hand ? [upperarm, forearm] : [];
    const armPose = arm.map(() => new THREE.Quaternion());
    const elbow = new THREE.Vector3();
    const wrist = new THREE.Vector3();
    const origin = new THREE.Vector3();
    const direction = new THREE.Vector3();
    const targetDirection = new THREE.Vector3();
    const correction = new THREE.Quaternion();
    const desired = new THREE.Quaternion();
    const parentRotation = new THREE.Quaternion();
    let armRaised = false;

    function aim(joint, end, target, weight) {
        joint.getWorldPosition(origin);
        end.getWorldPosition(direction).sub(origin).normalize();
        targetDirection.copy(target).sub(origin).normalize();
        correction.setFromUnitVectors(direction, targetDirection);
        joint.getWorldQuaternion(desired).premultiply(correction);
        joint.parent.getWorldQuaternion(parentRotation).invert();
        joint.quaternion.slerp(desired.premultiply(parentRotation), weight);
        joint.updateWorldMatrix(false, true);
    }

    return {
        person,
        bone(name) { return asset.scene.getObjectByName(name); },
        pose(primary, time, mix = 1, idleTime = time, gesture = 0, reach = null) {
            if (armRaised) arm.forEach((joint, index) => joint.quaternion.copy(armPose[index]));
            for (const [name, action] of actions) {
                const weight = name === primary ? mix : (name === "idle" ? 1 - mix : 0);
                action.setEffectiveWeight(weight);
                action.time = (name === primary ? time : idleTime) % action.getClip().duration;
            }
            mixer.update(0);
            armRaised = arm.length > 0 && gesture > 0;
            if (armRaised) {
                arm.forEach((joint, index) => armPose[index].copy(joint.quaternion));
                person.worldToLocal(upperarm.getWorldPosition(elbow));
                const side = Math.sign(elbow.x);
                elbow.x += side * .014;
                elbow.y -= .05;
                elbow.z += .035;
                wrist.set(elbow.x - side * .038, elbow.y + .029, elbow.z + .05);
                aim(upperarm, forearm, person.localToWorld(elbow), gesture);
                aim(forearm, hand, reach ?? person.localToWorld(wrist), gesture);
            }
        }
    };
}

function handheld(hand, model, size, orientation) {
    if (!hand) return;
    model.scale.setScalar(size);
    model.position.set(0, .052, .024);
    model.rotation.set(...orientation);
    hand.add(model);
}

function labelVan(model) {
    const tile = document.createElement("canvas");
    tile.width = 1024;
    tile.height = 320;
    const pen = tile.getContext("2d");
    pen.font = "750 207px sans-serif";
    pen.textBaseline = "middle";
    const start = (tile.width - pen.measureText("Fixer.Co").width) / 2;
    pen.fillStyle = navy;
    pen.fillText("Fixer", start, 145);
    pen.fillRect(60, 271, 772, 16);
    pen.fillStyle = mint;
    pen.fillRect(832, 271, 132, 16);
    pen.fillStyle = green;
    pen.fillText(".Co", start + pen.measureText("Fixer").width, 145);
    const map = new THREE.CanvasTexture(tile);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    const panel = new THREE.PlaneGeometry(2.58, .81);
    const ink = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false });
    for (const side of [-1, 1]) {
        const lettering = new THREE.Mesh(panel, ink);
        lettering.position.set(side * 1.037, 1.57, -.71);
        lettering.rotation.y = side * Math.PI / 2;
        model.add(lettering);
    }
}

export async function loadFixerPreview(loader, world) {
    const [house, van] = await Promise.all(["house.glb", "van.glb"].map(name => loader.loadAsync(url(name))));
    const composition = new THREE.Group();
    world.add(composition);
    place(composition, house.scene, scale, .20, -.56);
    const vehicle = place(composition, van.scene, scale * 1.16, -.28, .89, Math.PI / 2, .005);
    labelVan(van.scene);
    const wheels = ["wheel_FL", "wheel_FR", "wheel_RL", "wheel_RR"]
        .map(name => van.scene.getObjectByName(name)).filter(Boolean)
        .map(wheel => ({ wheel, rest: wheel.quaternion.clone() }));
    const spin = new THREE.Quaternion();
    const axis = v(1, 0, 0);
    return {
        subject: composition, angle: [.71, .83, 1.6],
        animate(seconds) {
            const travel = .32 * Math.sin(seconds * .52);
            vehicle.position.x = -.38 + travel;
            for (const { wheel, rest } of wheels) {
                wheel.quaternion.copy(rest).multiply(spin.setFromAxisAngle(axis, travel / .088));
            }
        }
    };
}

function illuminatePhone(model) {
    const glass = model.getObjectByName("screen");
    if (!glass) return () => {};
    const bounds = new THREE.Box3().setFromObject(glass);
    const size = bounds.getSize(v(0, 0, 0));
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 256;
    const pen = canvas.getContext("2d");
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const display = new THREE.Mesh(new THREE.PlaneGeometry(size.x * .97, size.y * .97),
        new THREE.MeshBasicMaterial({ map, toneMapped: false }));
    bounds.getCenter(display.position);
    display.position.z = bounds.max.z + .001;
    model.add(display);
    let confirmed;

    return (sent) => {
        if (sent === confirmed) return;
        confirmed = sent;
        pen.fillStyle = "#eef6f2";
        pen.fillRect(0, 0, 128, 256);
        pen.fillStyle = navy;
        pen.fillRect(0, 0, 128, 53);
        pen.fillStyle = "#ffffff";
        pen.font = "bold 23px sans-serif";
        pen.textAlign = "center";
        pen.fillText("Fixer.Co", 64, 36);
        pen.fillStyle = sent ? green : mint;
        pen.beginPath();
        pen.roundRect(17, 86, 94, sent ? 95 : 35, 8);
        pen.fill();
        if (sent) {
            pen.strokeStyle = "#ffffff";
            pen.lineWidth = 9;
            pen.beginPath();
            pen.moveTo(43, 133);
            pen.lineTo(58, 149);
            pen.lineTo(88, 119);
            pen.stroke();
        } else {
            pen.fillStyle = "#c1d7ce";
            pen.fillRect(17, 144, 94, 11);
            pen.fillRect(17, 172, 79, 11);
            pen.fillStyle = navy;
            pen.fillRect(17, 214, 94, 25);
        }
        map.needsUpdate = true;
    };
}

function animateCondenser(world, condenser) {
    const tile = document.createElement("canvas");
    tile.width = tile.height = 128;
    const pen = tile.getContext("2d");
    for (const [x, y, radius, alpha] of [[64, 65, 61, .75], [47, 70, 39, .48], [83, 50, 32, .38], [75, 91, 31, .43]]) {
        const fog = pen.createRadialGradient(x, y, 2, x, y, radius);
        fog.addColorStop(0, `rgba(84, 100, 105, ${alpha})`);
        fog.addColorStop(.48, `rgba(101, 117, 122, ${alpha * .55})`);
        fog.addColorStop(1, "rgba(114, 126, 132, 0)");
        pen.fillStyle = fog;
        pen.fillRect(0, 0, 128, 128);
    }
    const map = new THREE.CanvasTexture(tile);
    map.colorSpace = THREE.SRGBColorSpace;
    const haze = Array.from({ length: 7 }, () => {
        const plume = new THREE.Sprite(new THREE.SpriteMaterial({ map, opacity: 0, depthWrite: false }));
        world.add(plume);
        return plume;
    });
    const vent = v(unitX + .064, .226, unitZ + .11);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(.008, 8, 6),
        new THREE.MeshBasicMaterial({ color: "#e58e38", toneMapped: false }));
    lamp.position.set(vent.x + .032, .179, vent.z + .008);
    world.add(lamp);
    const spark = new THREE.PointLight(0xff982f, 0, .24);
    spark.position.copy(vent);
    world.add(spark);

    return (p) => {
        const fault = ease(p, .145, .185) * (1 - ease(p, .792, .827));
        // All effects use scroll position so rewinding restores the same fault state.
        const surge = Math.max(0, Math.sin(p * 209)) ** 8;
        condenser.rotation.z = fault * surge * .015 * Math.sin(p * 1200);
        condenser.position.x = unitX + fault * surge * .007 * Math.sin(p * 2077);
        spark.intensity = fault * surge * .63;
        const repaired = p >= .827;
        lamp.visible = repaired || (fault > .3 && Math.sin(p * 126) > -.16);
        lamp.material.color.set(repaired ? mint : "#e58e38");

        // Strongest on the first inspection, then a light wisp until the repair.
        const smoke = fault * (1 - .57 * ease(p, .319, .475));
        for (const [index, plume] of haze.entries()) {
            const phase = (p * 29 + index / haze.length) % 1;
            plume.visible = smoke > .001;
            plume.material.opacity = smoke * Math.sin(phase * Math.PI) * .74;
            plume.material.rotation = index * 1.8 + phase * .64;
            plume.position.set(vent.x + phase * .093 + Math.sin(index * 3 + phase * 4) * phase * .058,
                vent.y + phase * .39, vent.z + phase * .105);
            plume.scale.setScalar(.075 + phase * .24);
        }
    };
}

const shots = [
    [0, -.86, .8, -.05, 4.35, 2.84, 5.08],
    [.14, -.43, .8, -.19, 3.92, 2.3, 4.6],
    [.235, 1.13, .46, .13, 2.1, 1.09, 2.56],
    [.32, 1.21, .41, .15, 1.88, .98, 2.23],
    [.43, 1.02, .47, .25, 1.94, 1.04, 2.2],
    [.55, 1.15, .47, .38, 2.09, 1.11, 2.42],
    [.665, -.59, .60, 1.05, 2.78, 1.47, 3.49],
    [.728, .02, .58, .88, 2.67, 1.44, 3.29],
    [.81, 1.43, .42, .12, 1.76, .85, 2.34],
    [.865, 1.32, .48, .14, 2.14, .99, 2.61],
    [1, .45, .86, -.15, 3.65, 2.1, 4.44]
];
const rail = new THREE.CatmullRomCurve3(shots.map((p) => v(...p.slice(4, 7))));
const aims = new THREE.CatmullRomCurve3(shots.map((p) => v(...p.slice(1, 4))));
const aim = new THREE.Vector3();
const offset = new THREE.Vector3();

function frame(camera, width, height, p) {
    const next = Math.max(1, shots.findIndex((point) => p <= point[0]));
    const t = (p - shots[next - 1][0]) / (shots[next][0] - shots[next - 1][0]);
    const fraction = (next - 1 + t) / (shots.length - 1);
    const portrait = width < 650;
    aims.getPoint(fraction, aim);
    rail.getPoint(fraction, offset);
    aim.y += portrait ? .48 : .15;
    aim.x -= portrait ? .18 : .42;
    camera.position.copy(aim).addScaledVector(offset, portrait ? 1.16 : 1);
    camera.fov = portrait ? 44 : 36;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    camera.lookAt(aim);
}

export function loadFixerWorld(loader, world) {
    const files = ["house.glb", "van.glb", "ac.glb", "technician.glb", "resident.glb", "toolbox.glb", "phone.glb", "../masari/tree.glb"];
    return Promise.all(files.map((name) => loader.loadAsync(url(name)))).then(([house, van, ac, worker, client, kit, phone, tree]) => {
        world.fog = new THREE.FogExp2("#e9f1ed", .059);
        ground(world);
        place(world, house.scene, .235, -.12, -1.9);
        const condenser = place(world, ac.scene, scale, unitX, unitZ, 0, .015);
        const condenserAt = animateCondenser(world, condenser);
        for (const [x, z, size] of [[-2.56, -.73, .175], [2.77, -.87, .2], [-3.05, -2.9, .19], [2.98, 2.99, .17]]) {
            place(world, tree.scene.clone(true), size, x, z);
        }
        const restored = new THREE.PointLight(0xc4ecf0, 0, .43);
        restored.position.set(unitX, .21, -.07);
        world.add(restored);
        const residence = character(client, world, -.37, .11, 1.11);
        const inspectPath = new THREE.CatmullRomCurve3([v(-.37, .012, .11), v(.11, .012, .25), v(.66, .012, .32), v(1.13, .012, .17)]);
        const inspectDistance = inspectPath.getLength();
        const phoneScreen = illuminatePhone(phone.scene);
        handheld(residence.bone("hand_R"), phone.scene, 1.04, [Math.PI / 2, 0, .1]);
        const technician = character(worker, world, -.88, 1.23, .53);
        const toolbox = kit.scene.clone(true);
        handheld(technician.bone("hand_R"), kit.scene, .8, [.12, -.1, 1.44]);
        const dropped = place(world, toolbox, .193, 1.42, -.025, .41, .009);
        const serviceVan = place(world, van.scene, scale, -9.2, 1.59, Math.PI / 2, .005);
        labelVan(van.scene);
        const wheels = ["wheel_FL", "wheel_FR", "wheel_RL", "wheel_RR"]
            .map((name) => van.scene.getObjectByName(name)).filter(Boolean)
            .map((wheel) => ({ wheel, rest: wheel.quaternion.clone() }));
        const spin = new THREE.Quaternion();
        const axis = v(1, 0, 0);
        const walk = new THREE.CatmullRomCurve3([v(-.88, .012, 1.23), v(-.18, .012, .8), v(.87, .012, .57), v(1.47, .012, .082)]);
        const walkDistance = walk.getLength();
        const stepBack = new THREE.CatmullRomCurve3([v(1.13, .012, .17), v(.99, .012, .34), v(.70, .012, .42)]);
        const stepBackDistance = stepBack.getLength();
        const grip = v(unitX + .02, .156, unitZ + .178);
        const heading = (direction) => Math.atan2(direction.x, direction.z);
        return {
            frame,
            animate(p) {
                const inspect = travel(p, .178, .291);
                const checking = ease(p, .27, .293) * (1 - ease(p, .321, .347));
                const booking = ease(p, .332, .388) * (1 - ease(p, .575, .613));
                const retreat = travel(p, .61, .682);
                const walkIn = ease(inspect, 0, .10) * (1 - ease(inspect, .88, 1));
                const walkOut = ease(retreat, 0, .12) * (1 - ease(retreat, .87, 1));
                const position = residence.person.position;
                const residentAngle = THREE.MathUtils.lerp(heading(inspectPath.getTangentAt(inspect)), 2.55, ease(inspect, .83, 1));
                if (retreat > 0) stepBack.getPointAt(retreat, position);
                else inspectPath.getPointAt(inspect, position);
                const turnToPhone = ease(p, .326, .373);
                const turnBack = ease(p, .592, .678);
                residence.person.rotation.y = THREE.MathUtils.lerp(residentAngle, .43, turnToPhone) + 1.01 * turnBack;
                residence.person.rotation.x = .18 * checking + .05 * booking;
                residence.pose("walk", (inspect * inspectDistance + retreat * stepBackDistance) / (scale * 1.3),
                    Math.max(walkIn, walkOut), p * 3.5, booking);
                phone.scene.visible = booking > .09;
                if (phone.scene.visible) phoneScreen(p > .551);

                const drive = ease(p, .61, .711);
                serviceVan.visible = p > .61;
                serviceVan.position.x = -9.2 + drive * 8.83;
                spin.setFromAxisAngle(axis, drive * 8.83 / (.352 * scale));
                for (const { wheel, rest } of wheels) wheel.quaternion.copy(spin).multiply(rest);
                const approach = travel(p, .706, .778);
                technician.person.visible = p >= .706;
                walk.getPointAt(approach, technician.person.position);
                technician.person.rotation.y = THREE.MathUtils.lerp(heading(walk.getTangentAt(approach)), Math.PI, ease(approach, .85, 1));
                const repair = ease(p, .778, .792) * (1 - ease(p, .824, .852));
                const walking = ease(approach, 0, .16) * (1 - ease(approach, .85, 1));
                technician.person.rotation.x = .33 * repair;
                grip.x = unitX + .02 + .019 * Math.sin(p * 285);
                grip.y = .156 + .022 * Math.sin(p * 260);
                technician.pose("walk", approach * walkDistance / (scale * 1.3), walking, p * 3.8, repair, grip);
                kit.scene.visible = p < .778;
                dropped.visible = p >= .778;

                const cooled = ease(p, .823, .85);
                condenserAt(p);
                restored.intensity = .37 * cooled;
            }
        };
    });
}

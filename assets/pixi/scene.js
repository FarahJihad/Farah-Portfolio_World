import * as THREE from "three";
import { artwork, material, workshop } from "./workshop.js";
import { buildMaze, mazeWalk, surprise } from "./maze.js";

const { lerp, smoothstep: ease } = THREE.MathUtils;
const pi = Math.PI;
const word = (name) => THREE.PropertyBinding.sanitizeNodeName(name);
const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const modelUrl = new URL("../pixi.glb", import.meta.url).href;

function spectacles(model, eyes) {
    const frame = new THREE.Group();
    const rim = material("#684477", { metalness: .22, roughness: .34 });
    const lens = new THREE.MeshPhysicalMaterial({ color: "#f0dfff", transparent: true, opacity: .085,
        roughness: .16, metalness: .08, depthWrite: false });
    const dimensions = eyes.map((eye) => {
        const bounds = new THREE.Box3().setFromObject(eye);
        const center = bounds.getCenter(v());
        center.z = bounds.max.z + .041;
        return { center, size: bounds.getSize(v()) };
    }).sort((a, b) => a.center.x - b.center.x);
    const [left, right] = dimensions;
    for (const { center, size } of dimensions) {
        const loop = new THREE.Mesh(new THREE.TorusGeometry(1, .075, 12, 40), rim);
        loop.scale.set(size.x * .63, size.y * .57, .25);
        loop.position.copy(center);
        frame.add(loop);
        const glass = new THREE.Mesh(new THREE.CircleGeometry(1, 40), lens);
        glass.position.copy(center);
        glass.scale.set(size.x * .63, size.y * .57, 1);
        frame.add(glass);
    }
    const innerLeft = left.center.clone().add(v(left.size.x * .62, .04, 0));
    const innerRight = right.center.clone().add(v(-right.size.x * .62, .04, 0));
    const bridge = new THREE.QuadraticBezierCurve3(innerLeft,
        innerLeft.clone().lerp(innerRight, .5).add(v(0, .11, .03)), innerRight);
    frame.add(new THREE.Mesh(new THREE.TubeGeometry(bridge, 14, .021, 8, false), rim));
    model.add(frame);
    return frame;
}

function pixiRig(asset, world) {
    const model = asset.getObjectByName("PIXI");
    const part = (name) => model.getObjectByName(word(name));
    const eyes = [part("Left Eye"), part("Right Eye")];
    const brows = [part("Left Brow"), part("Right Brow")];
    const gaze = [part("Left Gaze"), part("Right Gaze")];
    const arms = [part("Left Arm"), part("Right Arm")];
    const feet = [part("Left Foot"), part("Right Foot")];
    const smile = part("Smile"), surprise = part("Surprised mouth"), frown = part("Sad mouth");
    const surprisedRest = surprise.position.z;
    const armRest = arms[1].position.clone();
    const pupilRest = gaze.map((pupil) => pupil.position.clone());
    const sole = feet.map((foot) => foot.position.y);
    const bounds = new THREE.Box3().setFromObject(model);
    const glasses = spectacles(model, eyes);
    const ratio = 1.44 / bounds.getSize(v()).y;
    model.scale.setScalar(ratio);
    model.position.y = -bounds.min.y * ratio;
    model.traverse((node) => {
        if (node.isMesh) node.castShadow = /body|Ear|Foot|Paw/.test(node.name);
    });
    const avatar = new THREE.Group();
    avatar.rotation.order = "YXZ";
    avatar.add(model);
    world.add(avatar);
    return {
        avatar,
        pose(p, walk, lean, turn) {
            const wave = ease(p, .005, .034) * (1 - ease(p, .102, .149));
            const idea = ease(p, .158, .204) * (1 - ease(p, .262, .307));
            const designing = ease(p, .286, .335) * (1 - ease(p, .515, .567));
            const open = ease(p, .88, .917) * (1 - ease(p, .927, .972));
            const delighted = ease(p, .91, .936) * (1 - ease(p, .957, .98));
            const blink = Math.max(...[.14, .279, .48, .584, .864].map((cue) => Math.max(0, 1 - Math.abs(p - cue) * 108)));
            const raised = Math.max(wave, designing * .51, open * .65);
            arms[1].position.copy(armRest).addScaledVector(v(.24, .51, .30), raised);
            arms[1].rotation.z = wave * (1.58 + Math.sin(p * 153) * .29) + designing * .44 + open * .94 - walk * .09;
            arms[1].rotation.x = -.18 * raised - .37 * open;
            arms[0].rotation.z = walk * .19 - idea * .17 - delighted * .42;
            feet.forEach((foot, i) => {
                foot.position.y = sole[i] + Math.max(0, (i === 0 ? walk : -walk)) * .083;
                foot.rotation.x = (i === 0 ? walk : -walk) * .27;
            });
            eyes.forEach((eye, i) => {
                eye.scale.y = Math.max(.11, 1 - blink * .88) * (1 + delighted * .13 - idea * .065);
                brows[i].rotation.z = (i === 0 ? -.15 : .24) * idea;
                gaze[i].position.copy(pupilRest[i]);
                gaze[i].position.x += .043 * Math.max(idea, designing, open);
                gaze[i].position.y += .039 * idea - .025 * designing;
            });
            smile.visible = delighted < .59;
            surprise.visible = !smile.visible;
            surprise.position.z = surprisedRest + .15 * delighted;
            frown.visible = false;
            glasses.visible = designing > .055;
            glasses.scale.setScalar(.94 + designing * .06);
            avatar.rotation.set(lean + .075 * idea - .05 * delighted, turn, -.13 * idea - .058 * wave + walk * .059);
        }
    };
}

export async function loadPixiPreview(loader, world) {
    const { scene } = await loader.loadAsync(modelUrl);
    const { avatar, pose } = pixiRig(scene, world);
    return {
        subject: avatar, angle: [.34, .22, 1.46],
        animate(seconds) {
            const phase = (seconds % 4.8) / 4.8;
            pose(.004 + phase * .147, 0, .025 * Math.sin(seconds * 1.26), -.18);
        }
    };
}

function softShadow(world) {
    const texture = artwork(96, 96, (ink) => {
        const drop = ink.createRadialGradient(48, 48, 6, 48, 48, 48);
        drop.addColorStop(0, "#5c36795a");
        drop.addColorStop(.65, "#5c36792a");
        drop.addColorStop(1, "#5c367900");
        ink.fillStyle = drop;
        ink.fillRect(0, 0, 96, 96);
    });
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(2.24, 1.66),
        new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }));
    shadow.rotation.x = -pi / 2;
    world.add(shadow);
    return shadow;
}

// Time, camera aim, and camera offset share one continuous rail through the room and maze.
const shots = [
    [0, -.53, .94, .19, .47, 1.62, 5.50],
    [.20, -.47, .94, .16, .74, 1.48, 5.59],
    [.42, -.49, .94, .14, .79, 1.53, 5.76],
    [.55, -.45, .96, .16, .83, 1.63, 5.96],
    [.633, -.73, .36, .02, 1.13, 5.50, 7.34],
    [.754, -.43, .37, .07, .81, 5.71, 7.55],
    [.83, .88, .38, .05, .77, 4.21, 6.43],
    [.905, 2.50, .69, .36, .46, 1.79, 4.47],
    [1, 2.51, .72, .38, .34, 1.56, 4.50]
];
const aims = new THREE.CatmullRomCurve3(shots.map((shot) => v(...shot.slice(1, 4))));
const offsets = new THREE.CatmullRomCurve3(shots.map((shot) => v(...shot.slice(4))));
const target = v(), lens = v();

function frame(camera, width, height, p) {
    const next = Math.max(1, shots.findIndex(([time]) => p <= time));
    const t = (p - shots[next - 1][0]) / (shots[next][0] - shots[next - 1][0]);
    const fraction = (next - 1 + t) / (shots.length - 1);
    const aspect = width / height;
    const portrait = width < 730;
    aims.getPoint(fraction, target);
    offsets.getPoint(fraction, lens);
    let fit = 1;
    if (portrait) {
        const labyrinth = ease(p, .56, .65) * (1 - ease(p, .812, .896));
        const design = ease(p, .20, .34) * (1 - ease(p, .53, .63));
        target.x += 1.07 * (1 - labyrinth * .22) - .13 * design;
        target.y += .42 * (1 - labyrinth * .6);
        fit = Math.max(1, (.585 + .135 * design + .23 * labyrinth) / aspect);
    }
    camera.position.copy(target).addScaledVector(lens, fit);
    camera.aspect = aspect;
    camera.fov = portrait ? 41 : 35;
    camera.lookAt(target);
    camera.updateProjectionMatrix();
}

export async function loadPixiWorld(loader, world) {
    const { scene: asset } = await loader.loadAsync(modelUrl);
    const key = world.children.find((light) => light.isDirectionalLight && light.castShadow);
    if (key) key.shadow.intensity = .43;
    const rim = new THREE.DirectionalLight("#e2bef6", .84);
    rim.position.set(3.5, 3.2, -2.7);
    world.add(rim);
    const { avatar, pose } = pixiRig(asset, world);
    const roomAt = workshop(world);
    const mazeAt = buildMaze(world);
    const giftAt = surprise(world);
    const shadow = softShadow(world);
    const walking = v(), heading = v(), ahead = v();

    return {
        frame,
        animate(p, incoming = 1) {
            roomAt(p);
            mazeAt(p);
            giftAt(p);
            const portal = ease(p, .559, .639);
            const approach = ease(p, .847, .902);
            const unsettled = Math.sin(ease(p, .568, .642) * pi);
            const stride = mazeWalk(p, walking, heading, ahead);
            const walk = stride.active ? Math.sin(stride.current * 10) * (1 - approach * .99) : 0;
            const slide = ease(p, .18, .367);
            const angle = heading.lengthSq() > .00001 ? Math.atan2(heading.x, heading.z) : pi / 2;
            const atDesk = ease(p, .225, .335) * (1 - ease(p, .55, .62));
            const scale = lerp(1.07 - .155 * atDesk, .307, portal) + .37 * approach;
            avatar.scale.setScalar(scale);
            avatar.position.set(lerp(.56 - .77 * slide, walking.x - .23 * approach, portal),
                unsettled * .15 + Math.abs(walk) * .023 + .12 * Math.sin(ease(p, .0, .058) * pi) - .16 * (1 - incoming),
                lerp(.48 + .20 * slide, walking.z, portal));
            const faceGift = ease(p, .837, .884) * (1 - ease(p, .915, .982));
            const pivot = p < .635 ? lerp(.11 + slide * .41, pi / 2, portal) : lerp(angle, -.19, approach);
            pose(p, walk, .15 * faceGift, lerp(pivot, 1.02, faceGift));
            shadow.position.set(avatar.position.x, portal > .5 ? .011 : .008, avatar.position.z);
            shadow.scale.setScalar(scale);
            shadow.material.opacity = (.78 - .29 * unsettled) * Math.max(.12, incoming);
        }
    };
}

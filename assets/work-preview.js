import * as T from "three";
import { loadFarah, loadPersonalObject, makeFarahLoader } from "./farah/character.js";
import { lap, folder, departureLaptop } from "./work/layout.mjs";
import { makeArchiveFolder } from "./experience/folder.js";
import { contactShadow } from "./experience/landscape.js";
import { readFarahClip } from "./farah/read-clip.js";

const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const ease = T.MathUtils.smootherstep;
const standardFov = 37;
const thoughts = ["What's next?", "New project!", "What if...?", "Let's build it!"];

function groundShadow(world) {
    const tile = document.createElement("canvas");
    tile.width = tile.height = 128;
    const context = tile.getContext("2d");
    const ink = context.createRadialGradient(64, 64, 6, 64, 64, 63);
    ink.addColorStop(0, "rgba(43,65,99,.28)");
    ink.addColorStop(.54, "rgba(48,73,107,.15)");
    ink.addColorStop(1, "rgba(48,73,107,0)");
    context.fillStyle = ink;
    context.fillRect(0, 0, 128, 128);
    const material = new T.MeshBasicMaterial({
        map: new T.CanvasTexture(tile), transparent: true, depthWrite: false, toneMapped: false
    });
    const ground = new T.Mesh(new T.PlaneGeometry(1.88, 1.26), material);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(.02, -.015, .12);
    world.add(ground);
}

function laptopDisplay(laptop, firstImage) {
    const screen = laptop.getObjectByName("screen");
    const geometry = screen.geometry.clone();
    const positions = geometry.getAttribute("position");
    const bounds = new T.Box3().setFromBufferAttribute(positions);
    const textureCoords = [];
    for (let i = 0; i < positions.count; i++) {
        textureCoords.push((positions.getX(i) - bounds.min.x) / (bounds.max.x - bounds.min.x),
            (positions.getZ(i) - bounds.min.z) / (bounds.max.z - bounds.min.z));
    }
    geometry.setAttribute("uv", new T.Float32BufferAttribute(textureCoords, 2));
    screen.geometry = geometry;

    const image = document.createElement("canvas");
    image.width = 768;
    image.height = 483;
    const ink = image.getContext("2d", { alpha: false });
    const texture = new T.CanvasTexture(image);
    texture.colorSpace = T.SRGBColorSpace;
    texture.anisotropy = 4;
    screen.material = new T.MeshBasicMaterial({ map: texture, toneMapped: false, side: T.DoubleSide });

    const width = image.width;
    const height = image.height;
    let current = firstImage;
    let started = -Infinity;
    function drawCover(photo, tint = 0) {
        ink.drawImage(photo, 0, 0, width, height);
        if (tint > 0) {
            ink.fillStyle = `rgba(30, 56, 83, ${tint})`;
            ink.fillRect(0, 0, width, height);
        }
        texture.needsUpdate = true;
    }
    drawCover(current);
    screen.updateWorldMatrix(true, false);
    const corners = [
        v(bounds.min.x, 0, bounds.max.z), v(bounds.max.x, 0, bounds.max.z),
        v(bounds.max.x, 0, bounds.min.z), v(bounds.min.x, 0, bounds.min.z)
    ].map(local => screen.localToWorld(local));
    const center = corners[0].clone().lerp(corners[2], .5);
    const normal = v(0, -1).applyQuaternion(screen.getWorldQuaternion(new T.Quaternion())).normalize();
    const faceWidth = corners[0].distanceTo(corners[1]);
    return {
        center, normal, corners, faceWidth,
        select(next, now, immediate) {
            if (next === current) return;
            current = next;
            started = immediate ? -Infinity : now;
            drawCover(current, immediate ? 0 : .18);
        },
        update(now) {
            if (started === -Infinity) return;
            const amount = ease(now - started, 0, 185);
            drawCover(current, .18 * (1 - amount));
            if (amount === 1) started = -Infinity;
        }
    };
}

export async function makeLaptopScene(stage, firstImage) {
    const canvas = stage.querySelector("canvas");
    const bubble = stage.querySelector(".work-thought");
    const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "low-power" });
    renderer.setClearColor(0, 0);
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    const loader = makeFarahLoader(renderer);
    const world = new T.Scene();
    const camera = new T.PerspectiveCamera(standardFov, 1, .021, 20);
    const key = new T.DirectionalLight(0xfff4e8, 2.3);
    key.position.set(-3.0, 5.3, 4.0);
    const bounce = new T.DirectionalLight(0xd5e9ff, 1.32);
    bounce.position.set(3, 3.6, -3);
    world.add(key, bounce, new T.HemisphereLight(0xf2f7ff, 0xc7bfb5, 1.73));
    groundShadow(world);

    let character, laptop, sketchbook, books, clip, departure;
    try {
        [character, laptop, sketchbook, books, clip, departure] = await Promise.all([
            loadFarah(loader), loadPersonalObject(loader, "laptop"), loadPersonalObject(loader, "sketchbook"),
            loadPersonalObject(loader, "books"), readFarahClip(new URL("./work/farah-sitting.bin", import.meta.url), "WorkSit"),
            readFarahClip(new URL("./work/farah-departure.bin", import.meta.url), "WorkDeparture").catch(() => null)
        ]);
    } catch (error) {
        renderer.dispose();
        throw error;
    }
    laptop.position.set(lap.x, lap.y, lap.z);
    laptop.scale.setScalar(lap.width / .34);
    laptop.rotation.y = Math.PI;
    const lid = laptop.getObjectByName("lid");
    lid.rotateX(-.56);
    const seatedLid = lid.rotation.x;
    sketchbook.position.set(.77, -.001, -.24);
    sketchbook.rotation.y = -.28;
    books.position.set(-.72, 0, .05);
    books.rotation.y = .24;
    const { object: archiveFolder, open: openArchiveFolder } = makeArchiveFolder();
    archiveFolder.position.set(folder.x, folder.y, folder.z);
    archiveFolder.rotation.set(-Math.PI / 2, .02, -.075);
    const folderShadow = contactShadow(.52, .33, .21);
    folderShadow.position.set(folder.x, -.003, folder.z);
    world.add(character.model, laptop, sketchbook, books, archiveFolder, folderShadow);
    const screen = laptopDisplay(laptop, firstImage);
    const mixer = new T.AnimationMixer(character.model);
    const sit = mixer.clipAction(clip).play();
    mixer.setTime(.49);
    const seatedHandoff = departure && mixer.clipAction(departure).setLoop(T.LoopOnce, 1).play();
    seatedHandoff?.setEffectiveWeight(0);
    const head = character.model.getObjectByName("CC_Base_Head_038");
    const look = v();
    const eye = v();
    const folderEye = v();
    const folderLook = v();
    const headWorld = v();
    const from = v(0, .51, .115);
    const heading = new T.Vector3();
    let width = 1;
    let height = 1;
    let path;
    let pullback;
    let compact;
    let angleDistance;
    let currentThought = "";

    function resize() {
        width = stage.clientWidth;
        height = stage.clientHeight;
        if (!width || !height) return;
        compact = matchMedia("(max-width: 900px)").matches;
        const h = Math.tan(T.MathUtils.degToRad(standardFov / 2));
        const screenWidth = compact ? Math.min(width * .78, height * .59) : Math.min(width * .52, height * 1.01);
        angleDistance = Math.max(.34, screen.faceWidth * height / (2 * h * screenWidth));
        const distance = compact ? Math.max(1, .77 * height / width) : 1;
        const end = screen.center.clone().addScaledVector(screen.normal, angleDistance);
        end.x -= .055;
        end.y += compact ? .17 : .20;
        path = new T.CatmullRomCurve3([
            v(-1.04 * distance, 1.14 * distance, 1.82 * distance),
            v(-1.48 * Math.sqrt(distance), 1.32, .83),
            v(-.76, 1.46, -.43),
            end
        ], false, "catmullrom", .43);
        pullback = new T.CatmullRomCurve3([end, v(-.91, 1.65, -.29), v(-1.14, 1.40, 1.29),
            v(compact ? -.83 : -.71, compact ? 1.57 : 1.70, compact ? 2.86 : 2.30)], false, "catmullrom", .40);
        renderer.setPixelRatio(Math.min(devicePixelRatio, compact ? 1.18 : 1.3, Math.sqrt(1050000 / (width * height))));
        renderer.setSize(width, height, false);
    }

    function project(point) {
        const p = point.clone().project(camera);
        return { x: (.5 + p.x * .5) * width, y: (.5 - p.y * .5) * height };
    }

    function paintThought(progress, mood, entry, motion) {
        const span = 1.34;
        const cycle = mood % (span * thoughts.length);
        const index = Math.floor(cycle / span);
        const moment = cycle - index * span;
        const shown = motion ? ease(moment, .03, .24) * (1 - ease(moment, .95, 1.31)) * (1 - ease(progress, .38, .64)) * entry : 0;
        if (!shown || !head) {
            bubble.style.opacity = "0";
            return;
        }
        if (currentThought !== thoughts[index]) {
            currentThought = thoughts[index];
            bubble.textContent = currentThought;
        }
        head.getWorldPosition(headWorld);
        const side = index % 2 === 0 ? -1 : 1;
        headWorld.y += .20 + (1 - shown) * .028;
        headWorld.x += side * .30;
        const place = project(headWorld);
        const x = T.MathUtils.clamp(place.x - (side === -1 ? (compact ? 89 : 105) : 12), 15, width - 138);
        const y = T.MathUtils.clamp(place.y - 23 - (1 - shown) * 6, 16, height - 46);
        bubble.style.translate = x.toFixed(1) + "px " + y.toFixed(1) + "px";
        bubble.style.opacity = shown.toFixed(3);
        bubble.classList.toggle("work-thought-right", side === 1);
    }

    function render({ progress, entry, zoom, elapsed, mood, now, motion, bridge = 0 }) {
        if (!path || !width || !height) return null;
        const depart = seatedHandoff && bridge > 0 ? ease(bridge, .025, .13) : 0;
        sit.setEffectiveWeight(1 - depart);
        if (seatedHandoff) {
            seatedHandoff.setEffectiveWeight(depart);
            seatedHandoff.time = Math.min(seatedHandoff.getClip().duration - .001, bridge * seatedHandoff.getClip().duration);
        }
        const placed = departureLaptop(bridge * depart, T.MathUtils.smoothstep);
        laptop.position.set(placed.x, placed.y, placed.z);
        lid.rotation.x = bridge ? placed.lid : seatedLid;
        openArchiveFolder(ease(bridge, .79, .97));
        mixer.update(motion ? elapsed : 0);
        screen.update(now);
        const orbit = ease(progress, .24, .94);
        path.getPoint(orbit, eye);
        look.copy(from).lerp(screen.center, ease(progress, .17, .91));
        const arriving = (1 - entry) * (1 - orbit);
        eye.sub(look).multiplyScalar(1 + .43 * arriving).add(look);
        const folderFocus = ease(bridge, .64, .97);
        const stackedArchive = width <= 780;
        if (bridge > 0) {
            pullback.getPoint(ease(bridge, 0, .38), eye);
            look.lerp(heading.set(.115, .44, .09), ease(bridge, 0, .38));
            const folderWidth = width * (stackedArchive ? .92 : .49);
            const lens = folder.width * height / (2 * Math.tan(T.MathUtils.degToRad(standardFov / 2)) * folderWidth);
            folderLook.copy(archiveFolder.position);
            const overhead = Math.max(.27, 1.24 * lens);
            folderEye.set(.028 * overhead, overhead, .23 * overhead).add(folderLook);
            eye.lerp(folderEye, folderFocus);
            look.lerp(folderLook, folderFocus);
        }
        if (zoom > 0) {
            heading.copy(screen.center).addScaledVector(screen.normal, Math.max(.073, angleDistance * .15));
            eye.lerp(heading, zoom);
            look.lerp(screen.center, zoom);
        }
        camera.position.copy(eye);
        camera.up.set(.03 * folderFocus, 1 - folderFocus, -folderFocus).normalize();
        camera.lookAt(look);
        const mobileDrop = height / width > 1.2 ? .11 : .16;
        const departFraming = ease(bridge, 0, .43);
        const x = (compact ? .04 * arriving : .066 + .119 * orbit + .125 * arriving) * (1 - zoom) * (1 - departFraming);
        const y = (compact ? mobileDrop * orbit : -.022 * orbit) * (1 - zoom) * (1 - departFraming);
        camera.setViewOffset(width, height, -width * (x + (stackedArchive ? 0 : .155) * folderFocus),
            -height * (y + (stackedArchive ? .218 : .091) * folderFocus), width, height);
        renderer.render(world, camera);
        paintThought(progress, mood, entry, motion);
        if (orbit < .8 || zoom > .05 || bridge > .09) return null;
        const points = screen.corners.map(project);
        if (points.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y))) return null;
        const bottom = Math.max(...points.map(p => p.y));
        const top = Math.min(...points.map(p => p.y));
        const centerX = points.reduce((sum, p) => sum + p.x, 0) / points.length;
        const beside = Math.min(...points.map(p => p.x)) - 115;
        return {
            points,
            controlX: compact ? (width > 450 ? width - 105 : centerX) :
                T.MathUtils.clamp(beside, width * .30, width * .43),
            controlY: compact ? top - 58 :
                T.MathUtils.clamp(bottom, height * .61, height - 57)
        };
    }

    return { resize, render, setImage: screen.select, dispose: () => renderer.dispose() };
}

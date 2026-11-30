import {
    ACESFilmicToneMapping, AmbientLight, Box3, CanvasTexture, CircleGeometry, Color, DirectionalLight,
    Float32BufferAttribute, Group, HemisphereLight, MathUtils, Mesh, MeshBasicMaterial,
    MeshStandardMaterial, PCFSoftShadowMap, PerspectiveCamera, PlaneGeometry, Scene, ShadowMaterial, SRGBColorSpace,
    Vector3, WebGLRenderer
} from "three";
import { loadFarah, loadPersonalObject, makeFarahLoader } from "./character.js";
import { workspace } from "./hero-layout.mjs";
import { opening, refreshConnection, sampleHandoff } from "../education/handoff.js";
import { makeDissolve } from "../education/dissolve.js";
import { frameStage } from "./framing.js";

const hero = document.querySelector(".world-hero");
const stage = hero.querySelector(".world-hero-stage");
const viewfinder = stage.querySelector(".world-art-area");
const canvas = stage.querySelector("canvas");
const progressBar = hero.querySelector("progress");
const heroCopy = hero.querySelector(".world-hero-copy");
const typing = hero.querySelector("[data-hero-typing]");
const motion = matchMedia("(prefers-reduced-motion: reduce)");

const titles = ["Software Engineering Student", "Web Developer", "UI/UX Designer"];
const typeSpeed = .053;
const eraseSpeed = .025;
const readingPause = 1.95;
const pauseBetweenTitles = .26;
const titleSeconds = (title) => title.length * (typeSpeed + eraseSpeed) + readingPause + pauseBetweenTitles;
const rotationDuration = titles.reduce((sum, title) => sum + titleSeconds(title), 0);

function updateTyping(seconds) {
    let time = seconds % rotationDuration;
    for (const title of titles) {
        const duration = titleSeconds(title);
        if (time >= duration) {
            time -= duration;
            continue;
        }
        const entered = Math.floor(time / typeSpeed);
        const erased = Math.floor((time - title.length * typeSpeed - readingPause) / eraseSpeed);
        const letters = Math.max(0, Math.min(entered, title.length - Math.max(0, erased)));
        const text = title.slice(0, letters);
        if (typing.textContent !== text) typing.textContent = text;
        return;
    }
}

function drawNotebookNote(ink) {
    ink.save();
    ink.translate(91, 454);
    ink.rotate(-.035);
    ink.fillStyle = "#4e6680";
    ink.font = 'italic 22px "Segoe Print", "Bradley Hand", cursive';
    ink.fillText("My goals", 0, 0);
    ink.font = 'italic 19px "Segoe Print", "Bradley Hand", cursive';
    ink.fillText("Next step: KAUST", 3, 28);
    ink.restore();
}

function campusDraft(width, height) {
    const paper = document.createElement("canvas");
    paper.width = width;
    paper.height = height;
    const ink = paper.getContext("2d");
    ink.fillStyle = "#f0f1ed";
    ink.fillRect(0, 0, width, height);
    ink.strokeStyle = "#a3adad4d";
    ink.lineWidth = 1;
    for (let x = 18; x < width; x += 17) {
        ink.beginPath();
        ink.moveTo(x, 0);
        ink.lineTo(x, height);
        ink.stroke();
    }
    for (let y = 14; y < height; y += 17) {
        ink.beginPath();
        ink.moveTo(0, y);
        ink.lineTo(width, y);
        ink.stroke();
    }
    ink.strokeStyle = "#597895";
    ink.lineWidth = 3;
    ink.lineCap = ink.lineJoin = "round";
    function line(points) {
        ink.beginPath();
        ink.moveTo(...points[0]);
        for (const point of points.slice(1)) ink.lineTo(...point);
        ink.stroke();
    }
    line([[38, 233], [99, 166], [323, 166], [339, 223], [339, 387], [38, 387], [38, 233], [339, 223]]);
    line([[160, 387], [160, 306], [218, 306], [218, 387]]);
    line([[151, 308], [158, 296], [221, 296], [232, 309]]);
    for (const [x, y] of [[63, 257], [119, 257], [230, 257], [286, 257], [63, 320], [286, 320]]) {
        ink.strokeRect(x, y, 34, 28);
        line([[x + 17, y], [x + 17, y + 28]]);
    }
    ink.strokeStyle = "#718578";
    line([[428, 405], [488, 370], [523, 324], [575, 313], [612, 290], [641, 242], [685, 235]]);
    ink.setLineDash([6, 7]);
    line([[464, 429], [530, 384], [556, 343], [610, 335], [648, 310], [679, 266], [712, 260]]);
    ink.setLineDash([]);
    for (const [x, y, radius] of [[468, 309, 27], [580, 245, 35], [698, 355, 29], [646, 404, 24]]) {
        ink.beginPath();
        ink.arc(x, y, radius, 0, Math.PI * 2);
        ink.stroke();
        line([[x - 6, y], [x + 6, y]]);
        line([[x, y - 6], [x, y + 6]]);
    }
    ink.fillStyle = "#385975";
    ink.font = '650 24px "DM Sans", sans-serif';
    ink.fillText("University of Jeddah", 38, 93);
    ink.font = '550 15px "DM Sans", sans-serif';
    ink.fillText("CAMPUS STUDY", 38, 121);
    drawNotebookNote(ink);
    return paper;
}

function sketchbookPages(book) {
    const sheet = document.createElement("canvas");
    sheet.width = 768;
    sheet.height = 544;
    const pen = sheet.getContext("2d");
    pen.fillStyle = "#f8f1e4";
    pen.fillRect(0, 0, sheet.width, sheet.height);
    pen.lineJoin = pen.lineCap = "round";
    function stroke(points, width = 3, color = "#7a879c") {
        pen.strokeStyle = color;
        pen.lineWidth = width;
        pen.beginPath();
        pen.moveTo(...points[0]);
        for (const point of points.slice(1)) pen.lineTo(...point);
        pen.stroke();
    }
    for (let y = 50; y < 514; y += 19) stroke([[28, y], [740, y]], 1, "#e8e1d5");
    stroke([[70, 106], [321, 104], [325, 315], [68, 319], [70, 106]], 4);
    stroke([[70, 139], [322, 138]]);
    stroke([[88, 157], [179, 158], [180, 258], [86, 257], [88, 157]]);
    stroke([[93, 247], [128, 209], [149, 230], [173, 207]]);
    stroke([[197, 169], [299, 168]]);
    stroke([[197, 186], [274, 188]]);
    stroke([[195, 214], [247, 214], [246, 235], [194, 237], [195, 214]], 4, "#8ea4be");
    stroke([[189, 337], [187, 398], [257, 399], [248, 390], [257, 399], [246, 408]], 3, "#8ea4be");
    stroke([[93, 389], [151, 382], [128, 428], [93, 389]], 4, "#8ea4be");
    stroke([[479, 118], [579, 117], [584, 274], [477, 276], [479, 118]], 4);
    stroke([[457, 299], [459, 447], [564, 446], [558, 300], [457, 299]], 4);
    stroke([[620, 199], [702, 200], [704, 342], [616, 339], [620, 199]], 4);
    for (const [x, y] of [[489, 145], [470, 325], [629, 224]]) {
        stroke([[x, y], [x + 47, y - 1]]);
        stroke([[x, y + 18], [x + 65, y + 15]]);
        stroke([[x, y + 40], [x + 58, y + 43], [x + 58, y + 68], [x, y + 69], [x, y + 40]], 3, "#8ea4be");
    }
    stroke([[579, 173], [610, 178], [618, 194], [607, 190]], 3, "#8ea4be");
    stroke([[614, 334], [588, 350], [575, 381], [565, 373]], 3, "#8ea4be");
    stroke([[123, 64], [208, 60]], 5, "#8ea4be");
    stroke([[478, 64], [537, 62]], 5, "#8ea4be");
    drawNotebookNote(pen);
    const notes = document.createElement("canvas");
    notes.width = sheet.width;
    notes.height = sheet.height;
    notes.getContext("2d").drawImage(sheet, 0, 0);
    const draft = campusDraft(sheet.width, sheet.height);
    const texture = new CanvasTexture(sheet);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 4;
    book.traverse(node => {
        if (!node.isMesh || node.material.name !== "Warm unprinted paper") return;
        const geometry = node.geometry;
        const positions = geometry.getAttribute("position");
        const uv = [];
        for (let i = 0; i < positions.count; i++) {
            uv.push((positions.getX(i) + .149) / .298, (.105 - positions.getZ(i)) / .210);
        }
        geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
        node.material = node.material.clone();
        node.material.map = texture;
        node.material.color.set(0xffffff);
    });
    let previous = 0;
    return (amount) => {
        const sample = Math.round(amount * 30);
        if (sample === previous) return;
        previous = sample;
        pen.drawImage(notes, 0, 0);
        pen.globalAlpha = sample / 30;
        pen.drawImage(draft, 0, 0);
        pen.globalAlpha = 1;
        texture.needsUpdate = true;
    };
}

function softGround(room) {
    const surface = document.createElement("canvas");
    surface.width = surface.height = 128;
    const ink = surface.getContext("2d");
    const wash = ink.createRadialGradient(64, 64, 0, 64, 64, 64);
    wash.addColorStop(0, "rgba(59, 86, 117, .27)");
    wash.addColorStop(.48, "rgba(74, 103, 138, .13)");
    wash.addColorStop(1, "rgba(74, 103, 138, 0)");
    ink.fillStyle = wash;
    ink.fillRect(0, 0, 128, 128);
    const texture = new CanvasTexture(surface);
    texture.colorSpace = SRGBColorSpace;
    const material = new MeshBasicMaterial({
        map: texture, transparent: true, depthWrite: false, toneMapped: false
    });
    const plane = new PlaneGeometry(1, 1);
    for (const [x, z, width, depth, opacity] of [
        [.038, .19, 1.94, 1.32, .70],
        [-.53, .48, .34, .37, .57],
        [.66, .48, .34, .37, .57],
        [.075, .33, .34, .40, .54],
        [-.11, .38, .32, .40, .54]
    ]) {
        const shade = new Mesh(plane, material.clone());
        shade.material.opacity = opacity;
        shade.scale.set(width, depth, 1);
        shade.rotation.x = -Math.PI / 2;
        shade.position.set(x, -.009, z);
        room.add(shade);
    }
}

const deskAsset = ["Walnut writing desk", "walnut-writing-desk.glb", 1.4];
const cupRest = new Vector3(workspace.cup.x, workspace.desktopY, workspace.cup.z);
const bookFocus = new Vector3(.43, .77, .30);

function observeAssets(loader) {
    const files = new Map();
    function update(url, fraction) {
        files.set(url, fraction);
        progressBar.value = Math.min(.96, [...files.values()].reduce((sum, value) => sum + value, 0) / 9);
    }
    return {
        loadAsync(url) {
            return loader.loadAsync(url, event => {
                if (event.lengthComputable && event.total) update(url, Math.min(.92, event.loaded / event.total));
            }).then(model => {
                update(url, 1);
                return model;
            });
        }
    };
}

function useShadows(object) {
    object.traverse(node => {
        if (!node.isMesh) return;
        const opaque = [node.material].flat().every(material => !material.transparent);
        node.castShadow = opaque;
        node.receiveShadow = opaque;
    });
}

async function arrangeWorld(loader, room, folio) {
    const [character, chair, desk, laptop, cup, books, sketchbook, pencil, headphones] =
        await Promise.all([
            loadFarah(loader, { reducedMotion: motion.matches }),
            loadPersonalObject(loader, "chair"),
            loadPersonalObject(loader, "writing-desk", deskAsset),
            loadPersonalObject(loader, "laptop"),
            loadPersonalObject(loader, "coffee"),
            loadPersonalObject(loader, "books"),
            loadPersonalObject(loader, "sketchbook"),
            loadPersonalObject(loader, "pencil"),
            loadPersonalObject(loader, "headphones")
        ]);
    const desktop = desk.getObjectsByProperty("isMesh", true).find(mesh => /^Solid[_ ]walnut[_ ]worktop/.test(mesh.name));
    const deskSurface = desktop ? new Box3().setFromObject(desktop).max.y : desk.userData.size.y;
    const hardware = desk.getObjectsByProperty("isMesh", true)
        .filter(mesh => /drawer[_ ]pull/i.test(mesh.name));
    for (const piece of hardware) piece.removeFromParent();
    const { x, z, width, depth } = workspace.desk;
    desk.position.set(x, 0, z);
    desk.scale.set(width / desk.userData.size.x, workspace.desktopY / deskSurface, depth / desk.userData.size.z);
    chair.position.set(.004, 0, -.237);
    laptop.position.set(workspace.laptop.x, workspace.desktopY, workspace.laptop.z);
    laptop.rotation.y = Math.PI;
    laptop.getObjectByName("lid").rotateX(-.215);
    laptop.traverse(node => {
        if (!node.isMesh) return;
        for (const material of [node.material].flat()) {
            material.metalness = .48;
            material.roughness = .41;
        }
    });

    const coffee = new Mesh(new CircleGeometry(.029, 32), new MeshStandardMaterial({
        color: 0x39241c, roughness: .29, metalness: .03
    }));
    coffee.rotation.x = -Math.PI / 2;
    coffee.position.set(0, .068, -.011);
    cup.add(coffee);

    books.position.set(.518, workspace.desktopY, .278);
    books.scale.setScalar(.94);
    books.rotation.y = -.18;
    const drawFolio = sketchbookPages(sketchbook);
    sketchbook.position.set(.330, workspace.desktopY, .422);
    sketchbook.scale.setScalar(.91);
    sketchbook.rotation.y = .14;
    pencil.position.set(.342, workspace.desktopY + .018, .442);
    pencil.scale.setScalar(.75);
    pencil.rotation.y = -.63;
    headphones.getObjectByName("cable")?.removeFromParent();
    const headphoneBand = new Box3().setFromObject(headphones);
    const bandCenter = headphoneBand.getCenter(new Vector3());
    headphones.children[0].position.sub(new Vector3(bandCenter.x, headphoneBand.min.y, bandCenter.z));
    headphones.position.set(-.447, workspace.desktopY, .407);
    headphones.rotation.y = -.275;
    headphones.scale.setScalar(.243 / headphoneBand.getSize(new Vector3()).length());
    const folioRest = sketchbook.position.clone();
    folio.position.copy(folioRest);
    room.add(character.model, chair, desk, laptop, books, headphones);
    folio.attach(sketchbook);
    folio.attach(pencil);
    useShadows(room);
    useShadows(folio);
    useShadows(cup);

    function restCup() {
        room.add(cup);
        cup.position.copy(cupRest);
        cup.rotation.set(0, workspace.cup.yaw, 0);
    }
    function introCup() {
        character.coffeeSocket.add(cup);
        cup.position.set(0, 0, 0);
        cup.rotation.set(0, 0, 0);
    }
    function turnFolio(progress) {
        const lift = MathUtils.smootherstep(progress, .07, .76);
        folio.position.copy(folioRest);
        folio.position.x -= .105 * lift;
        folio.position.y += .24 * lift + .045 * Math.sin(Math.PI * lift);
        folio.position.z += .135 * lift;
        folio.rotation.set(.59 * lift, -.26 * lift, -.077 * lift);
        drawFolio(MathUtils.smootherstep(progress, .35, .72));
        return folio.position;
    }
    return { character, restCup, introCup, turnFolio };
}

function createViewer() {
    const compact = matchMedia("(max-width: 650px)").matches;
    const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: compact ? "low-power" : "high-performance" });
    renderer.setClearColor(0, 0);
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.type = PCFSoftShadowMap;
    const world = new Scene();
    const room = new Group();
    const folio = new Group();
    const ground = new Group();
    const camera = new PerspectiveCamera(32, 1, .05, 12);
    const key = new DirectionalLight(0xfff1e1, 2.35);
    key.position.set(-3.10, 5.6, 3.12);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.normalBias = .005;
    key.shadow.bias = -.00017;
    Object.assign(key.shadow.camera, { left: -1.36, right: 1.37, top: 1.76, bottom: -1.24, near: .5, far: 9 });
    key.shadow.camera.updateProjectionMatrix();
    const rim = new DirectionalLight(0xd5e5ff, 1.45);
    rim.position.set(2.9, 2.8, -3);
    const floor = new Mesh(new PlaneGeometry(5, 5), new ShadowMaterial({ color: new Color(0x2c4562), opacity: .055 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -.005;
    floor.receiveShadow = true;
    ground.add(floor);
    softGround(ground);
    world.add(room, folio, ground, key, rim, new HemisphereLight(0xf0f5ff, 0xc5b5a8, 1.72),
        new AmbientLight(0xffefe3, .27));
    const focus = new Vector3();
    const openingFocus = new Vector3(.049, .64, .21);
    const folioFocus = new Vector3();
    const folioEye = new Vector3();
    const dissolve = makeDissolve(renderer);
    let dimensions = "";
    let shadowFrame = -Infinity;
    let workspaceVisible;

    function paint(showWorkspace, moving) {
        room.visible = ground.visible = showWorkspace;
        const now = performance.now();
        if (workspaceVisible !== showWorkspace || now - shadowFrame >= (moving ? 76 : 140)) {
            renderer.shadowMap.needsUpdate = true;
            shadowFrame = now;
            workspaceVisible = showWorkspace;
        }
        renderer.render(world, camera);
    }

    return {
        loader: makeFarahLoader(renderer), room, folio,
        compile() { return renderer.compileAsync(world, camera); },
        resize() {
            const size = frameStage(camera, stage, viewfinder);
            if (!size) return;
            const { width, height } = size;
            const ratio = Math.min(devicePixelRatio, width < 600 ? 1.08 : 1.38, Math.sqrt(1050000 / (width * height)));
            const sizeKey = `${width}:${height}:${ratio}`;
            if (sizeKey === dimensions) return;
            dimensions = sizeKey;
            renderer.setPixelRatio(ratio);
            renderer.setSize(width, height, false);
        },
        render(travel, greeting, handoff, bookPosition) {
            const distance = Math.max(2.99, 2.83 / camera.aspect);
            const yaw = -.79 + .37 * greeting + .25 * travel;
            focus.copy(openingFocus).lerp(bookFocus, .43 * travel);
            const cameraDistance = distance - .41 * travel;
            camera.position.set(focus.x + Math.sin(yaw) * cameraDistance,
                focus.y + (.43 - .15 * greeting + .065 * travel) * distance,
                focus.z + Math.cos(yaw) * cameraDistance);
            const push = MathUtils.smootherstep(handoff, .09, .835);
            if (push > 0) {
                folioFocus.copy(bookPosition);
                folioFocus.y += .024;
                folioFocus.z += .012;
                folioEye.set(-.06, .275, .425).multiplyScalar(Math.max(1, 1.03 / camera.aspect))
                    .add(folioFocus);
                focus.lerp(folioFocus, push);
                camera.position.lerp(folioEye, push);
            }
            camera.lookAt(focus);
            const isolateBook = MathUtils.smootherstep(handoff, .23, .59);
            if (isolateBook > 0 && isolateBook < 1) {
                dissolve.render(() => paint(true, true), () => paint(false, true), isolateBook);
            } else paint(isolateBook === 0, greeting > 0 || handoff > 0);
        },
        dispose() { dissolve.dispose(); renderer.dispose(); }
    };
}

let viewer;
let loading;
let assets;
let ready = false;
let visible = true;
let activeIntro = false;
let animationTime = 0;
let unpaintedTime = 0;
let typingTime = titles[0].length * typeSpeed;
let lastFrame = 0;
let lastPaint = -Infinity;
let paintedHandoff = -1;
let frame = 0;
let cameraTravel = 0;
let targetTravel = 0;
let heroTop = 0;
let heroHeight = 1;
let handoff = 0;
let linked = false;

function applyHandoff() {
    const state = sampleHandoff();
    if (state.progress === handoff && state.linked === linked) return;
    handoff = state.progress;
    linked = state.linked;
    const copy = MathUtils.smootherstep(handoff, .09, .48);
    const image = MathUtils.smootherstep(handoff, .59, .96);
    hero.style.setProperty("--opening-copy", (1 - copy).toFixed(4));
    hero.style.setProperty("--opening-copy-rise", `${(-13 * copy).toFixed(1)}px`);
    hero.style.setProperty("--opening-workspace", (1 - image).toFixed(4));
    hero.style.setProperty("--opening-sky", (1 - MathUtils.smootherstep(handoff, .59, 1)).toFixed(4));
    hero.toggleAttribute("data-ambient", visible && handoff < 1);
    heroCopy.inert = state.linked && copy > .985;
}

function revealCopy() {
    hero.dataset.intro = "revealed";
}

function requestFrame() {
    if (!frame && visible && !document.hidden) frame = requestAnimationFrame(draw);
}

function draw(now) {
    frame = 0;
    const sceneVisible = visible && handoff < .96;
    const running = sceneVisible && !document.hidden && !motion.matches;
    const elapsed = running && lastFrame ? Math.min((now - lastFrame) / 1000, .09) : 0;
    lastFrame = now;
    if (running && ready && hero.dataset.intro === "revealed") {
        typingTime += elapsed;
        updateTyping(typingTime);
        if (hero.dataset.type !== "on") hero.dataset.type = "on";
    }
    if (ready && sceneVisible) {
        if (activeIntro && running) {
            animationTime += elapsed;
            if (animationTime >= workspace.introDuration) {
                assets.restCup();
                assets.character.play("HeroDeskWork");
                assets.character.seek(workspace.introDuration % workspace.workDuration);
                unpaintedTime = 0;
                activeIntro = false;
            }
        }
        unpaintedTime += elapsed;
        cameraTravel = MathUtils.damp(cameraTravel, targetTravel, 6, elapsed);
        const greeting = MathUtils.smoothstep(animationTime, 4.88, 6.25) * (1 - MathUtils.smoothstep(animationTime, 7.24, 9.32));
        const cameraMoving = Math.abs(cameraTravel - targetTravel) > .006;
        if (!running || (now - lastPaint >= (activeIntro || cameraMoving ? 25 : 32)) || paintedHandoff !== handoff) {
            if (running) assets.character.update(unpaintedTime);
            unpaintedTime = 0;
            const folio = assets.turnFolio(handoff);
            viewer.render(motion.matches ? 0 : cameraTravel, motion.matches ? 0 : greeting, handoff, folio);
            paintedHandoff = handoff;
            lastPaint = now;
        }
    }
    if (running && ready) requestFrame();
    else lastFrame = 0;
}

function applyMotionPreference() {
    refreshConnection();
    applyHandoff();
    if (motion.matches) {
        revealCopy();
        hero.dataset.type = "off";
    }
    if (motion.matches) {
        activeIntro = false;
        typing.textContent = titles[0];
        typingTime = 0;
        if (assets) {
            assets.character.setPaused(true);
            assets.character.play("HeroDeskWork", true);
            assets.restCup();
        }
    } else assets?.character.setPaused(false);
    lastFrame = 0;
    unpaintedTime = 0;
    requestFrame();
}

async function startHero() {
    const openAtHero = window.scrollY < 32 && (!location.hash || location.hash === "#home");
    progressBar.hidden = !openAtHero;
    hero.dataset.scene = "loading";
    revealCopy();
    try {
        viewer = createViewer();
        const loader = observeAssets(viewer.loader);
        assets = await arrangeWorld(loader, viewer.room, viewer.folio);
        const hasIntro = assets.character.animations.some(clip => clip.name === "HeroIntro");
        activeIntro = openAtHero && visible && !motion.matches && hasIntro;
        if (activeIntro) {
            assets.introCup();
            assets.character.play("HeroIntro", true, { once: true });
        } else {
            assets.restCup();
            assets.character.play("HeroDeskWork", true);
            revealCopy();
        }
        viewer.resize();
        await viewer.compile();
        if (visible && !document.hidden) viewer.render(0, 0, 0, assets.turnFolio(0));
        ready = true;
        progressBar.value = 1;
        hero.dataset.scene = "ready";
        performance.mark("hero-scene-ready");
        applyMotionPreference();
    } catch (error) {
        viewer?.dispose();
        hero.dataset.scene = "unavailable";
        revealCopy();
        console.warn("The Farah Hero scene could not load.", error);
        requestFrame();
    } finally {
        progressBar.hidden = true;
    }
}

function followScroll() {
    targetTravel = MathUtils.smoothstep((window.scrollY - heroTop) / heroHeight, .12, .78);
    applyHandoff();
    if (visible && window.scrollY - heroTop < heroHeight * .90) loading ??= startHero();
    if (handoff < .96 && visible && ready) requestFrame();
}

const layout = new ResizeObserver(() => {
    heroTop = opening.getBoundingClientRect().top + window.scrollY;
    heroHeight = Math.max(hero.getBoundingClientRect().height, 1);
    lastPaint = -Infinity;
    opening.style.setProperty("--opening-hero-height", `${heroHeight}px`);
    followScroll();
    viewer?.resize();
    requestFrame();
});
layout.observe(hero);
layout.observe(stage);
layout.observe(viewfinder);
window.addEventListener("scroll", () => { if (visible) followScroll(); }, { passive: true });
opening.addEventListener("openingconnection", followScroll);
new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    hero.toggleAttribute("data-ambient", visible && handoff < 1);
    if (!visible) revealCopy();
    lastFrame = 0;
    unpaintedTime = 0;
    if (visible) {
        followScroll();
    } else {
        cancelAnimationFrame(frame);
        frame = 0;
    }
}).observe(hero);
document.addEventListener("visibilitychange", () => { lastFrame = 0; requestFrame(); });
motion.addEventListener("change", applyMotionPreference);
canvas.addEventListener("webglcontextlost", () => {
    ready = false;
    hero.dataset.scene = "unavailable";
    applyMotionPreference();
});
if (!location.hash || location.hash === "#home") loading = startHero();

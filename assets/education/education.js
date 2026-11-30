import * as T from "three";
import { loadFarah, loadPersonalObject, makeFarahLoader } from "../farah/character.js";
import { addShadows, buildBooks, buildCampus, buildLab, ease, point } from "./scenery.js";
import { makeAcademicScreen } from "./display.js";
import { makeDissolve } from "./dissolve.js";
import { opening, refreshConnection, sampleHandoff, sampleWorkHandoff } from "./handoff.js";
import { frameStage } from "../farah/framing.js";

const section = document.querySelector(".education-world");
const stage = section.querySelector(".education-stage");
const viewfinder = stage.querySelector(".world-art-area");
const frame = section.querySelector(".education-frame");
const years = [...section.querySelectorAll(".education-year-list li")].map(item => {
    const [name, status] = item.textContent.trim().split(" — ");
    return { name, status, active: item.getAttribute("aria-current") === "step" };
});
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const canvas = stage.querySelector("canvas");
const clamp = T.MathUtils.clamp;
const mix = T.MathUtils.lerp;
const time = (value, a, b) => clamp((value - a) / (b - a), 0, 1);
const bump = (value, a, b, c, d) => ease(value, a, b) * (1 - ease(value, c, d));
const up = point(0, 1, 0);
const endCampus = .287;
const endLab = .721;
const enterJourney = .518;
const campusDissolve = [.263, .322];
const campusActorHandoff = .34;
const booksDissolve = [.685, .756];

function sceneViewer() {
    const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
    renderer.setClearColor(0, 0);
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    const world = new T.Scene();
    const camera = new T.PerspectiveCamera(34, 1, .035, 65);
    const key = new T.DirectionalLight(0xfff0dd, 2.08);
    key.position.set(-5.4, 11.2, 6.6);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.normalBias = .014;
    key.shadow.bias = -.00019;
    key.shadow.radius = 2;
    Object.assign(key.shadow.camera, { left: -9, right: 9, top: 8, bottom: -8, near: .5, far: 34 });
    const rim = new T.DirectionalLight(0xd4e7ff, 1.24);
    rim.position.set(3.8, 7.1, -7);
    world.add(key, key.target, rim, new T.HemisphereLight(0xf5f8ff, 0xc5b8a9, 1.66),
        new T.AmbientLight(0xe3eaf5, .32));

    const outside = new T.Group();
    const interior = new T.Group();
    const books = new T.Group();
    world.add(outside, interior, books);
    return {
        renderer, camera, world, outside, interior, books, loader: makeFarahLoader(renderer), dissolve: makeDissolve(renderer),
        resize() {
            const size = frameStage(camera, stage, viewfinder);
            if (!size) return;
            const { width, height } = size;
            renderer.setPixelRatio(Math.min(devicePixelRatio, width < 600 ? 1.2 : 1.4, Math.sqrt(1200000 / (width * height))));
            renderer.setSize(width, height, false);
        }
    };
}

function layoutMotion(progress, loaded, bridge, workProgress, distancePastEnd) {
    const campusVisible = bridge.linked ? T.MathUtils.smootherstep(bridge.progress, .56, .94) : 1;
    const campusExit = ease(progress, .09, .22);
    const campusCopy = loadedChapters.has("campus")
        ? (1 - campusExit) * (bridge.linked ? ease(bridge.progress, .69, .97) : 1)
        : 0;
    const journeyCopy = loadedChapters.has("lab") ? bump(progress, .505, .566, .680, .719) : 0;
    const workFade = Math.max(ease(workProgress, .26, .84), ease(distancePastEnd, 0, workExitDistance()));
    const scoreCopy = loadedChapters.has("books")
        ? ease(progress, .803, .843) * (1 - Math.max(ease(workProgress, .13, .53), ease(distancePastEnd, 0, 58)))
        : 0;
    const visual = campusVisible * (1 - workFade);
    for (const [name, opacity] of [["campus", campusCopy], ["years", journeyCopy], ["gpa", scoreCopy]]) {
        frame.style.setProperty(`--education-${name}`, opacity.toFixed(4));
        const travel = name === "campus" ? 56 * ease(progress, .025, .22) : 0;
        frame.style.setProperty(`--education-${name}-y`, `${((1 - opacity) * 13 - travel).toFixed(2)}px`);
    }
    frame.style.setProperty("--education-visual", loaded ? visual.toFixed(4) : "0");
    frame.style.setProperty("--education-glow", (.86 * visual).toFixed(4));
    frame.style.setProperty("--opening-campus-lift", `${(-bridge.lift).toFixed(2)}px`);
    section.dataset.chapter = progress < endCampus ? "campus" : progress < enterJourney ? "lab" : progress < endLab ? "journey" : "gpa";
    return visual;
}

function cameraFrom(camera, eye, target, { fit = 1, fov = 34 } = {}) {
    camera.position.copy(eye);
    camera.position.sub(target).multiplyScalar(fit).add(target);
    camera.fov = fov;
    camera.up.copy(up);
    camera.lookAt(target);
    camera.updateProjectionMatrix();
}

function campusTravel(progress) {
    return .038 + .949 * ease(time(progress, 0, endCampus), .055, .97);
}

function walkCycles(progress, campus) {
    return campus.walk.getLength() * campusTravel(progress) / (.73 * .435);
}

function followCampus(v, progress, bridge) {
    const { camera, campus, actor, character } = v;
    const p = time(progress, 0, endCampus);
    const forward = ease(p, .06, .94);
    const approach = ease(p, .60, 1);
    const target = point(2.12, 1.00, -.34).lerp(point(2.63, .72, .18), forward)
        .lerp(point(3.94, 1.12, -.77), approach * .92);
    const eye = point(8.84, 5.95, 12.97).lerp(point(4.66, 2.18, 5.06), forward)
        .lerp(point(4.28, 1.63, 1.62), approach * .93);
    const fit = (1.17 - .17 * forward) + Math.max(0, .94 / camera.aspect - 1) * (.77 - .66 * forward);
    const handoff = bridge.linked ? 1 - ease(bridge.progress, .47, 1) : 0;
    eye.add(point(-.65 * handoff, 1.08 * handoff, -.34 * handoff));
    cameraFrom(camera, eye, target, { fit: fit * (1 - .14 * handoff) });
    // Leave real space for the caption as the camera establishes the campus.
    if (stage.clientWidth > 850) camera.translateX(-1.18 * (1 - forward));

    const walking = campusTravel(progress);
    actor.position.copy(campus.walk.getPointAt(walking));
    const facing = campus.walk.getTangentAt(walking);
    actor.rotation.y = Math.atan2(facing.x, facing.z);
    actor.scale.setScalar(.435);
    character.seek(walkCycles(progress, campus) * v.walkDuration);
}

function followLab(v, progress) {
    const { camera, actor, character, lab, academic } = v;
    const arrival = ease(progress, endCampus, .424);
    const turn = ease(progress, .400, .546);
    const moveIn = ease(progress, .516, .607);
    const finish = ease(progress, .678, endLab);
    const closeFov = camera.aspect < 1 ? 54 : 42;
    const compact = viewfinder.offsetWidth < 600;
    const halfWidth = .264;
    const halfHeight = .145;
    const vertical = Math.tan(T.MathUtils.degToRad(closeFov / 2));
    const screenDistance = Math.max(halfHeight / (vertical * .70), halfWidth / (vertical * camera.aspect * (compact ? .83 : .79)));
    const onAxis = lab.screen.clone().add(point(0, .003, -screenDistance));
    const eye = point(5.64, 3.92, 5.76).lerp(point(2.36, 1.96, 2.62), arrival)
        .lerp(point(.67, 1.57, -.60), turn).lerp(onAxis, moveIn);
    eye.lerp(lab.screen.clone().add(point(0, .006, -screenDistance * .57)), finish);
    const target = point(.10, 1.06, .11).lerp(point(-.04, .99, .20), arrival).lerp(lab.screen, moveIn);
    const roomFit = 1 + Math.max(0, .94 / camera.aspect - 1) * .37 * (1 - moveIn);
    cameraFrom(camera, eye, target, { fit: roomFit, fov: mix(34, closeFov, moveIn) });
    if (camera.aspect < 1) camera.translateY(.68 * (1 - turn));
    actor.position.set(0, 0, 0);
    actor.rotation.y = 0;
    actor.scale.setScalar(1);
    // The lens is past Farah's shoulder during the straight-on reading view.
    actor.visible = moveIn < .58;
    character.seek(Math.max(0, progress - endCampus) * 33);
    academic.draw(ease(progress, .452, .617), compact);
}

function followBooks(v, progress, workProgress) {
    const { camera, actor, character, stack } = v;
    for (const [index, book] of stack.stacks.entries()) {
        const start = .704 + index * .027;
        const amount = ease(progress, start, start + .059);
        const remaining = 1 - amount;
        const side = index % 2 ? 1 : -1;
        book.object.visible = amount > .002;
        book.object.position.set(book.x + side * 2.12 * remaining,
            book.base + 1.07 * remaining, book.z - .41 * remaining);
        book.object.rotation.set(-.14 * remaining, book.yaw + side * .38 * remaining,
            -.19 * side * remaining);
    }

    const carried = ease(progress, .796, .855);
    actor.visible = carried > .001;
    actor.position.set(.06 + 1.33 * (1 - carried), stack.top - .480 * .89 + .76 * (1 - carried), .352);
    actor.rotation.y = -.13 - .18 * (1 - carried);
    actor.scale.setScalar(.89);
    character.seek(perchTime * ease(progress, .797, .849));

    const settle = ease(progress, endLab, .877);
    const exit = ease(workProgress, .24, .88);
    const eye = point(-3.45, 2.96, 4.48).lerp(point(-2.22, 2.54, 3.62), settle)
        .lerp(point(-1.60, 2.61, 2.58), exit * .76);
    const target = point(.12, .71, .08).lerp(point(.06, .88, .11), settle)
        .lerp(point(.38, .53, .27), exit);
    const fit = 1 + Math.max(0, .85 / camera.aspect - 1) * .68;
    cameraFrom(camera, eye, target, { fit });
}

let view;
let loading;
let ready = false;
let inside = false;
let failed = false;
let lastChapter;
let pending = 0;
let start = 0;
let length = 1;
let nav = 0;
let lastShadow = -Infinity;
let lastDrawn = "";
let lastRendered;
let actorReady = false;
let perchTime = 0;
let lastPerchFrame = 0;
let lastPerchScroll = -1;
const loadedChapters = new Set();
const loadingChapters = new Map();

function workExitDistance() {
    return Math.min(216, innerHeight * .26);
}

function setChapter(name, group, clip) {
    if (name === lastChapter) return;
    lastChapter = name;
    for (const candidate of [view.outside, view.interior, view.books]) candidate.visible = candidate === group;
    group.add(view.actor);
    view.actor.visible = true;
    view.cup.visible = name === "books";
    view.character.play(clip, true);
}

function drawChapter(name, progress, bridge, now, workProgress, showActor) {
    if (name === "campus") {
        setChapter(name, view.outside, "Walk");
        followCampus(view, progress, bridge);
        view.actor.visible = true;
    } else if (name === "lab") {
        setChapter(name, view.interior, "HeroDeskWork");
        followLab(view, progress);
    } else {
        setChapter(name, view.books, "EducationPerch");
        followBooks(view, progress, workProgress);
    }
    view.actor.visible &&= showActor;
    if (name !== lastDrawn || now - lastShadow >= 58) {
        view.renderer.shadowMap.needsUpdate = true;
        lastShadow = now;
    }
    lastDrawn = name;
    view.renderer.render(view.world, view.camera);
}

function loadChapter(name) {
    if (!view || loadingChapters.has(name)) return;
    const { loader, outside, interior, books } = view;
    const prepare = async () => {
        if (name === "campus") view.campus = await buildCampus(loader, outside);
        else if (name === "lab") {
            view.academic = makeAcademicScreen(years, invalidate);
            const chair = await loadPersonalObject(loader, "chair");
            view.lab = await buildLab(loader, interior, chair, view.academic);
        } else view.stack = await buildBooks(loader, books);
        loadedChapters.add(name);
        activate();
        invalidate();
    };
    loadingChapters.set(name, prepare().catch(fallBack));
}

function activate() {
    if (!actorReady || !loadedChapters.size || ready || failed) return;
    ready = true;
    section.dataset.scene = "ready";
    refreshConnection();
    measure();
}

function render(now) {
    pending = 0;
    if (motion.matches || document.hidden || failed || !inside) return;
    if (!loading && (scrollY > 16 || location.hash === "#about") &&
        scrollY >= start + nav - innerHeight * .92 && scrollY <= start + length + workExitDistance()) {
        loading = load();
    }
    if (!view) return;
    const progress = clamp((scrollY - start) / length, 0, 1);
    const chapter = progress < endCampus ? "campus" : progress < endLab ? "lab" : "books";
    loadChapter(chapter);
    if (progress >= .10 && progress < endCampus) loadChapter("lab");
    if (progress >= .49 && progress < endLab) loadChapter("books");
    const bridge = sampleHandoff(start + nav - scrollY);
    const distancePastEnd = Math.max(0, scrollY - start - length);
    const workProgress = progress > .82 ? sampleWorkHandoff() : 0;
    const visual = layoutMotion(progress, ready, bridge, workProgress, distancePastEnd);
    if (!ready || visual < .002) {
        lastRendered = undefined;
        lastPerchFrame = 0;
        if (workProgress >= .92) perchTime = 0;
        return;
    }

    if (progress < .797) perchTime = 0;
    const animatePerch = progress >= .827 && loadedChapters.has("books") && perchTime < 5.53;
    const frameKey = `${progress}/${bridge.progress}/${workProgress}/${loadedChapters.size}`;
    if (!animatePerch && frameKey === lastRendered) return;
    lastRendered = frameKey;
    if (animatePerch) {
        invalidate();
        if (lastPerchScroll === scrollY && now - lastPerchFrame < 31) return;
        if (lastPerchFrame) {
            const elapsed = Math.min(.09, (now - lastPerchFrame) / 1000);
            const scrollPose = 4.2 * ease(progress, .85, 1);
            const catchUp = Math.min(1.2 * elapsed, Math.max(0, scrollPose - perchTime));
            perchTime = Math.min(5.53, perchTime + elapsed + catchUp);
        }
        lastPerchScroll = scrollY;
        lastPerchFrame = now;
    } else lastPerchFrame = 0;

    const paint = (name, showActor = true) => drawChapter(name, progress, bridge, now, workProgress, showActor);
    if (progress > campusDissolve[0] && progress < campusDissolve[1] && loadedChapters.has("campus") && loadedChapters.has("lab")) {
        const blend = ease(progress, ...campusDissolve);
        view.dissolve.render(
            () => paint("campus", blend < campusActorHandoff),
            () => paint("lab", blend >= campusActorHandoff),
            blend, { lensReveal: true }
        );
    } else if (progress > booksDissolve[0] && progress < booksDissolve[1] && loadedChapters.has("lab") && loadedChapters.has("books")) {
        view.dissolve.render(() => paint("lab"), () => paint("books"), ease(progress, ...booksDissolve), { lensReveal: true });
    } else if (loadedChapters.has(chapter)) paint(chapter);
}

function invalidate() {
    if (!pending && inside && !motion.matches && !document.hidden && !failed) pending = requestAnimationFrame(render);
}

function measure() {
    lastRendered = undefined;
    nav = parseFloat(getComputedStyle(frame).top) || 0;
    const bounds = section.getBoundingClientRect();
    start = scrollY + bounds.top - nav;
    length = Math.max(section.offsetHeight - frame.offsetHeight, 1);
    view?.resize();
    invalidate();
}

function fallBack(error) {
    failed = true;
    ready = false;
    section.dataset.mode = "static";
    refreshConnection();
    view?.dissolve.dispose();
    view?.renderer.dispose();
    console.warn("The Education scenes could not load.", error);
}

async function load() {
    try {
        view = sceneViewer();
        const [character, cup] = await Promise.all([
            loadFarah(view.loader), loadPersonalObject(view.loader, "coffee")
        ]);
        if (failed) return;
        const actor = new T.Group();
        actor.add(character.model);
        character.coffeeSocket.add(cup);
        addShadows(actor);
        const walkDuration = character.animations.find(clip => clip.name === "Walk").duration;
        Object.assign(view, { actor, character, cup, walkDuration });
        actorReady = true;
        activate();
    } catch (error) {
        fallBack(error);
    }
}

function preference() {
    section.dataset.mode = motion.matches || failed ? "static" : "scroll";
    if (motion.matches) {
        lastPerchFrame = 0;
    }
    refreshConnection();
    measure();
}

const resize = new ResizeObserver(measure);
resize.observe(section);
resize.observe(stage);
resize.observe(viewfinder);
const visibility = new IntersectionObserver(([entry]) => {
    inside = entry.isIntersecting;
    if (inside) invalidate();
    else {
        lastPerchFrame = 0;
    }
}, { rootMargin: "280px 0px" });
visibility.observe(section);
window.addEventListener("scroll", invalidate, { passive: true });
document.addEventListener("visibilitychange", () => {
    lastPerchFrame = 0;
    if (!document.hidden) invalidate();
});
opening.addEventListener("openingconnection", invalidate);
window.addEventListener("resize", measure, { passive: true });
motion.addEventListener("change", preference);
document.fonts?.load('600 40px "DM Sans"').then(() => {
    view?.academic?.refresh();
    invalidate();
}, () => {});
canvas.addEventListener("webglcontextlost", fallBack);
preference();

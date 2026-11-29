import { sampleWorkHandoff } from "./education/handoff.js";
import { warmProject } from "./project-preload.js";

const root = document.documentElement;
const gallery = document.querySelector(".selected-work");
const frame = gallery.querySelector(".work-frame");
const stage = gallery.querySelector(".work-stage");
const details = gallery.querySelector(".work-details");
const text = gallery.querySelector(".work-text");
const controls = gallery.querySelector(".work-controls");
const previousButton = controls.querySelector(".work-previous");
const nextButton = controls.querySelector(".work-next");
const viewLink = gallery.querySelector(".work-view");
const screenLink = gallery.querySelector(".work-screen");
const stillLink = gallery.querySelector(".work-still");
const still = stillLink.querySelector("img");
const navbar = document.querySelector(".navbar");
const education = gallery.previousElementSibling?.querySelector(".education-world");
const archive = document.getElementById("experience");
const storageKey = "farah-work-return";
const motion = matchMedia("(prefers-reduced-motion: no-preference) and (min-height: 480px)");
const bridgeMotion = matchMedia("(prefers-reduced-motion: no-preference) and (min-height: 500px)");
const caseStudies = [
    { id: "masari", title: "MASARI", subtitle: "University Transportation System",
        description: "Making campus transportation simpler and more organized.",
        alt: "The MASARI bus, campus and students at a shuttle stop" },
    { id: "fixer", title: "Fixer.Co", subtitle: "Home Maintenance Platform",
        description: "Connecting everyday problems with reliable solutions.",
        alt: "A Fixer.Co technician and branded van outside a miniature house" },
    { id: "atc", title: "ATC", subtitle: "Wristband Customization App",
        description: "Bringing personalized designs to life.",
        alt: "Three customized ATC wristbands, including the band printed with Farah" },
    { id: "pixi", title: "PIXI", subtitle: "Interactive Educational Experience",
        description: "Exploring software engineering through interactive challenges.",
        alt: "PIXI wearing glasses beside interface pieces in the learning workshop" }
];

const clamp = value => Math.min(1, Math.max(0, value));
function ease(value, start, end) {
    const t = clamp((value - start) / (end - start));
    return t * t * (3 - 2 * t);
}

const photos = new Map();
let scene;
let loading;
let failed = false;
let nearby = false;
let active = 0;
let requested = 0;
let raf = 0;
let dirty = true;
let previousPaint = -Infinity;
let clock = 0;
let transitionBy = 0;
let textAnimation;
let projectStep = 0;
let finalHold = 0;
let exitLength = 0;
let arrowScroll;
let restoring = false;
let restorePlaced = false;
let warmTimer;
let warmingId;

function asset(id) {
    return new URL("./work/" + id + ".webp", import.meta.url).href;
}

function image(id) {
    if (photos.has(id)) return photos.get(id);
    const photo = new Image();
    photo.src = asset(id);
    const decoded = photo.decode().then(() => photo, error => {
        photos.delete(id);
        throw error;
    });
    photos.set(id, decoded);
    return decoded;
}

function linkFor(project) {
    return new URL("projects/" + project.id + "/", document.baseURI).href;
}

function changeProject(index, photo, animated) {
    active = index;
    const project = caseStudies[index];
    const number = String(index + 1).padStart(2, "0");
    gallery.dataset.project = project.id;
    gallery.querySelector(".work-chapter").textContent = number;
    gallery.querySelector(".work-name").textContent = project.title;
    gallery.querySelector(".work-subtitle").textContent = project.subtitle;
    gallery.querySelector(".work-description").textContent = project.description;
    gallery.querySelector(".work-count").textContent = number + " / 04";
    previousButton.setAttribute("aria-disabled", String(index === 0));
    nextButton.setAttribute("aria-disabled", String(index === caseStudies.length - 1));
    for (const link of [viewLink, stillLink, screenLink]) link.href = linkFor(project);
    for (const link of [screenLink, stillLink]) link.setAttribute("aria-label", "Open the " + project.title + " case study");
    still.src = asset(project.id);
    still.alt = project.alt;
    still.width = photo.naturalWidth;
    still.height = photo.naturalHeight;
    const now = performance.now();
    scene?.setImage(photo, now, !animated);
    transitionBy = now + (animated ? 202 : 0);
    textAnimation?.cancel();
    if (animated) textAnimation = text.animate([{ opacity: .58, translate: "0 4px" }, { opacity: 1, translate: "0 0" }],
        { duration: 185, easing: "ease-out" });
    invalidate();
}

function select(index, animated = motion.matches) {
    requested = Math.max(0, Math.min(index, caseStudies.length - 1));
    const option = requested;
    return image(caseStudies[option].id).then(photo => {
        if (option === requested && option !== active) changeProject(option, photo, animated);
    }, () => {});
}

async function mount() {
    try {
        for (const project of caseStudies) image(project.id).catch(() => {});
        const [{ makeLaptopScene }, cover] = await Promise.all([import("./work-preview.js"), image(caseStudies[requested].id)]);
        scene = await makeLaptopScene(stage, cover);
        const picked = active;
        scene.setImage(await image(caseStudies[picked].id), performance.now(), true);
        gallery.setAttribute("data-ready", "");
        resize();
    } catch (error) {
        fail(error);
    }
}

function fail(error) {
    console.warn("The Selected Work scene could not load.", error);
    failed = true;
    scene?.dispose();
    scene = null;
    gallery.removeAttribute("data-ready");
    gallery.removeAttribute("data-bridge");
    details.inert = controls.inert = false;
    gallery.dataset.mode = "static";
    finishReturn();
}

function scrollLength() {
    const full = gallery.offsetHeight - frame.offsetHeight;
    const sequence = projectStep * (caseStudies.length - 1) + finalHold;
    const end = Math.max(1, full - exitLength);
    return { intro: Math.max(1, end - sequence), end };
}

function progressOf(box) {
    if (gallery.dataset.mode !== "journey") return 1;
    return clamp((navbar.offsetHeight - box.top) / scrollLength().intro);
}

function syncProject(distance, intro, now) {
    if (!projectStep || document.documentElement.hasAttribute("data-curtain")) return;
    if (arrowScroll && now < arrowScroll.until && Math.abs(distance - arrowScroll.distance) > 2) return;
    arrowScroll = null;
    const index = Math.max(0, Math.min(caseStudies.length - 1, Math.round((distance - intro) / projectStep)));
    if (index !== requested) select(index);
}

function schedule() {
    if (!raf && nearby && scene && !document.hidden) raf = requestAnimationFrame(draw);
}

function invalidate() {
    dirty = true;
    schedule();
}

function warmAfterPause(id) {
    if (warmingId === id) return;
    warmingId = id;
    clearTimeout(warmTimer);
    warmProject();
    if (id) warmTimer = setTimeout(() => warmProject(id), 300);
}

function finishReturn() {
    if (!restoring || !restorePlaced) return;
    restoring = false;
    root.removeAttribute("data-work-restoring");
    root.setAttribute("data-work-ready", "");
    document.dispatchEvent(new Event("farah-route-ready"));
}

function draw(now) {
    raf = 0;
    if (!scene || !nearby || document.hidden) return;
    const box = gallery.getBoundingClientRect();
    const stageBox = frame.getBoundingClientRect();
    if (stageBox.bottom <= 0 || stageBox.top >= innerHeight) {
        warmAfterPause();
        previousPaint = -Infinity;
        return;
    }
    const progress = progressOf(box);
    const runway = scrollLength();
    const distance = navbar.offsetHeight - box.top;
    const bridge = exitLength ? clamp((distance - runway.end) / exitLength) : 0;
    syncProject(distance, runway.intro, now);
    const animation = motion.matches;
    const gap = Math.max(0, box.top - navbar.offsetHeight);
    const incoming = sampleWorkHandoff(gap);
    const followsEducation = education?.dataset.scene === "ready" && education.dataset.mode === "scroll";
    const entry = animation ? (followsEducation ? ease(incoming, .58, 1) : incoming) : 1;
    const breathing = animation && entry > .12 && progress < .91;
    const painting = breathing || transitionBy > now;
    if (!dirty && painting && now - previousPaint < 30) {
        schedule();
        return;
    }
    const elapsed = Number.isFinite(previousPaint) ? Math.min(.068, (now - previousPaint) / 1000) : 0;
    previousPaint = now;
    dirty = false;
    if (breathing) clock += elapsed;
    const reveal = ease(progress, .66, .94) * entry * (1 - ease(bridge, 0, .12));
    const pose = scene.render({ progress, entry, zoom: 0, elapsed, mood: clock, now, motion: breathing, bridge });
    const handedOff = exitLength && box.bottom - innerHeight <= 3;
    gallery.style.setProperty("--work-exit", handedOff ? "0" : "1");
    gallery.style.setProperty("--work-focus", ease(bridge, .82, .97).toFixed(3));
    gallery.style.setProperty("--work-enter", entry.toFixed(3));
    gallery.style.setProperty("--work-lift", animation && entry > 0 ? (-gap).toFixed(2) + "px" : "0px");
    gallery.style.setProperty("--work-copy", reveal.toFixed(3));
    gallery.style.setProperty("--work-copy-y", ((1 - reveal) * 16).toFixed(2) + "px");
    const linksVisible = reveal > .62 && !!pose;
    details.inert = controls.inert = !linksVisible;
    screenLink.toggleAttribute("data-active", linksVisible);
    screenLink.tabIndex = linksVisible ? 0 : -1;
    warmAfterPause(linksVisible ? caseStudies[active].id : undefined);
    if (pose) {
        const left = Math.min(...pose.points.map(point => point.x));
        const top = Math.min(...pose.points.map(point => point.y));
        const right = Math.max(...pose.points.map(point => point.x));
        const bottom = Math.max(...pose.points.map(point => point.y));
        Object.assign(screenLink.style, {
            left: left + "px", top: top + "px", width: (right - left) + "px", height: (bottom - top) + "px"
        });
        screenLink.style.clipPath = "polygon(" + pose.points.map(point =>
            (point.x - left).toFixed(1) + "px " + (point.y - top).toFixed(1) + "px").join(", ") + ")";
        let { controlX, controlY } = pose;
        if (stageBox.width < 700) {
            const linkBox = viewLink.getBoundingClientRect();
            controlX = stageBox.width * .93 - controls.offsetWidth / 2;
            controlY = linkBox.top - stageBox.top + (linkBox.height - controls.offsetHeight) / 2;
        }
        gallery.style.setProperty("--work-controls-x", controlX.toFixed(1) + "px");
        gallery.style.setProperty("--work-controls-y", controlY.toFixed(1) + "px");
    }
    if (pose || gallery.dataset.mode !== "journey") finishReturn();
    if (painting) schedule();
}

function jumpToGallery(restoreOffset, smooth = false, index = requested) {
    if (smooth) arrowScroll = {
        distance: scrollLength().intro + index * projectStep,
        until: performance.now() + 1050
    };
    return new Promise(resolve => requestAnimationFrame(() => {
        const box = gallery.getBoundingClientRect();
        const distance = gallery.dataset.mode === "journey" ? scrollLength().intro + index * projectStep : 0;
        const offset = restoreOffset ?? (distance - navbar.offsetHeight);
        if (smooth && arrowScroll) arrowScroll.distance = distance;
        if (!smooth) arrowScroll = null;
        window.scrollTo({ top: window.scrollY + box.top + offset, behavior: smooth ? "smooth" : "instant" });
        invalidate();
        resolve();
    }));
}

function resize() {
    const journey = gallery.dataset.mode === "journey";
    const height = frame.clientHeight + navbar.offsetHeight;
    projectStep = journey ? Math.round(Math.max(121, Math.min(184, height * .188))) : 0;
    finalHold = journey ? Math.round(projectStep * .57) : 0;
    exitLength = gallery.hasAttribute("data-bridge") ? Math.round(Math.max(282, Math.min(382, height * .44))) : 0;
    gallery.style.setProperty("--work-sequence", projectStep * (caseStudies.length - 1) + finalHold + "px");
    gallery.style.setProperty("--work-bridge", exitLength + "px");
    scene?.resize();
    invalidate();
}

function applyPreference() {
    gallery.dataset.mode = motion.matches && !failed ? "journey" : "static";
    gallery.toggleAttribute("data-bridge", bridgeMotion.matches && !failed && archive.dataset.mode === "scroll");
    resize();
}

function remember(event) {
    try {
        const saved = {
            path: location.pathname, id: caseStudies[active].id,
            offset: arrowScroll ? arrowScroll.distance - navbar.offsetHeight : -gallery.getBoundingClientRect().top,
            viewport: innerHeight,
            fromKeyboard: event.detail === 0
        };
        sessionStorage.setItem(storageKey, JSON.stringify(saved));
        history.replaceState({ ...history.state, farahWork: saved }, "", location.href);
    } catch { /* The links work without session storage. */ }
}

function restore() {
    const url = new URL(location.href);
    const fromCase = url.searchParams.get("back") === "work";
    const historyBack = performance.getEntriesByType("navigation")[0]?.type === "back_forward";
    let saved = historyBack ? history.state?.farahWork : undefined;
    if (!fromCase && !saved) return false;
    if (fromCase) {
        try { saved ??= JSON.parse(sessionStorage.getItem(storageKey)); }
        catch { /* The referring project is used when no selection was saved. */ }
        url.searchParams.delete("back");
    }
    const previousProject = saved?.path === url.pathname ? saved.id
        : /\/projects\/([^/]+)\//.exec(document.referrer)?.[1];
    const index = Math.max(0, caseStudies.findIndex(project => project.id === previousProject));
    const offset = saved?.path === url.pathname && saved.viewport === innerHeight ? saved.offset : undefined;
    history.replaceState({ ...history.state, farahWork: saved }, "", url);
    restoring = true;
    root.setAttribute("data-work-restoring", "");
    Promise.all([select(index, false), jumpToGallery(offset, false, index)]).then(() => {
        restorePlaced = true;
        if (failed || !motion.matches) finishReturn();
        else invalidate();
        if (saved?.fromKeyboard) requestAnimationFrame(() => viewLink.focus({ preventScroll: true }));
    });
    return true;
}

for (const link of [viewLink, stillLink, screenLink]) link.addEventListener("click", event => {
    if (!event.defaultPrevented && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
        remember(event);
        warmProject(caseStudies[active].id);
    }
});
for (const link of [viewLink, stillLink, screenLink]) {
    link.addEventListener("pointerenter", () => warmProject(caseStudies[active].id));
    link.addEventListener("focus", () => warmProject(caseStudies[active].id));
}
function stepProject(direction) {
    const next = requested + direction;
    if (next < 0 || next >= caseStudies.length) return;
    if (projectStep) jumpToGallery(undefined, true, next);
    select(next);
}
previousButton.addEventListener("click", () => stepProject(-1));
nextButton.addEventListener("click", () => stepProject(1));
for (const input of ["wheel", "touchstart"]) window.addEventListener(input, () => { arrowScroll = null; }, { passive: true });
window.addEventListener("keydown", event => {
    if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End"].includes(event.key)) arrowScroll = null;
});

new IntersectionObserver(([entry]) => {
    nearby = entry.isIntersecting;
    if (nearby && !loading && !failed) loading = mount();
    if (nearby) invalidate();
    else {
        cancelAnimationFrame(raf);
        raf = 0;
        previousPaint = -Infinity;
        warmAfterPause();
    }
}, { rootMargin: "300px 0px" }).observe(gallery);
new ResizeObserver(resize).observe(frame);
window.addEventListener("scroll", () => { if (nearby) invalidate(); }, { passive: true });
window.addEventListener("resize", resize, { passive: true });
document.addEventListener("visibilitychange", () => { previousPaint = -Infinity; invalidate(); });
stage.querySelector("canvas").addEventListener("webglcontextlost", event => fail(event));
motion.addEventListener("change", applyPreference);
bridgeMotion.addEventListener("change", applyPreference);
archive.addEventListener("farah-archive-mode", applyPreference);
document.querySelector('#portfolio-menu a[href="#projects"]')?.addEventListener("click", event => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (location.hash !== "#projects") history.pushState(history.state, "", "#projects");
    jumpToGallery();
});
window.addEventListener("pageshow", event => {
    if (!event.persisted) return;
    previousPaint = -Infinity;
    invalidate();
});
document.addEventListener("farah-route-timeout", finishReturn);

applyPreference();
if (!restore() && location.hash === "#projects" && performance.getEntriesByType("navigation")[0]?.type !== "back_forward") {
    jumpToGallery();
}

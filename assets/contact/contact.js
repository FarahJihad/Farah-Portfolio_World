import { currentCoffeeTime } from "../skills/skills.js";

const section = document.getElementById("contact");
const frame = section.querySelector(".contact-frame");
const heading = section.querySelector("h2");
const figure = section.querySelector(".contact-figure");
const canvas = figure.querySelector("canvas");
const panel = section.querySelector(".contact-copy");
const actions = section.querySelector(".contact-actions");
const colophon = section.querySelector(".contact-colophon");
const skills = document.getElementById("skills");
const skillsPortrait = skills.querySelector(".skills-portrait");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const motion = matchMedia("(prefers-reduced-motion: no-preference) and (min-height: 590px)");
const clamp = value => Math.max(0, Math.min(1, value));

function ease(value, start, end) {
    const progress = clamp((value - start) / (end - start));
    return progress * progress * (3 - 2 * progress);
}

let nearby = false;
let pending = 0;
let stage;
let loading;
let failed = false;
let lastRender;
let coffeeTime;
let typed = false;

function typeHeading() {
    if (typed) return;
    typed = true;
    if (reduced.matches) return;
    const content = heading.textContent.trim();
    const letters = document.createDocumentFragment();
    let index = 0;
    for (const word of content.split(" ")) {
        if (index) letters.append(" ");
        const group = document.createElement("span");
        group.className = "contact-word";
        group.setAttribute("aria-hidden", "true");
        for (const character of word) {
            const letter = document.createElement("span");
            letter.className = "contact-letter";
            letter.style.setProperty("--letter-delay", (index++ * 41) + "ms");
            letter.textContent = character;
            group.append(letter);
        }
        letters.append(group);
    }
    heading.setAttribute("aria-label", content);
    heading.replaceChildren(letters);
    section.dataset.heading = "typing";
}

function paint() {
    pending = 0;
    if (!nearby || document.hidden) return;
    const top = section.getBoundingClientRect().top;
    const bounds = frame.getBoundingClientRect();
    const visible = bounds.bottom > 0 && bounds.top < innerHeight;
    const animated = section.dataset.mode === "scroll";
    const travel = Math.max(1, section.offsetHeight - frame.offsetHeight);
    const progress = animated ? clamp(-top / travel) : 1;
    const intro = ease(progress, .34, .56);
    const links = ease(progress, .50, .67);
    const goodbye = ease(progress, .80, .97);
    frame.style.setProperty("--contact-intro", intro);
    frame.style.setProperty("--contact-actions", links);
    frame.style.setProperty("--contact-goodbye", goodbye);
    frame.style.setProperty("--contact-framing", ease(progress, .20, .65));
    frame.style.setProperty("--intro-rise", (1 - intro) * 10 + "px");
    frame.style.setProperty("--actions-rise", (1 - links) * 6 + "px");
    actions.toggleAttribute("data-pending", links < .6);
    colophon.toggleAttribute("data-pending", goodbye < .15);
    section.dataset.ambient = visible && animated && intro > .2 ? "on" : "off";
    if (visible && (!animated || intro > .54 || actions.contains(document.activeElement))) typeHeading();

    const drawing = Boolean(stage && visible && (!animated || top <= 0));
    if (drawing) {
        coffeeTime ??= currentCoffeeTime();
        const key = `${animated}/${progress}/${coffeeTime}`;
        if (key !== lastRender) {
            stage.render(progress, animated, coffeeTime);
            lastRender = key;
        }
    } else if (top > 0) {
        coffeeTime = undefined;
    }
    const takeOver = animated && top <= 0 && skills.dataset.mode === "scroll";
    frame.style.setProperty("--contact-canvas", drawing ? "visible" : "hidden");
    skills.style.setProperty("--skills-contact-portrait", takeOver && drawing ? 0 : 1);
    skills.style.setProperty("--skills-contact-copy", takeOver ? 1 - ease(progress, .015, .18) : 1);
}

function invalidate() {
    if (nearby && !pending && !document.hidden) pending = requestAnimationFrame(paint);
}

function resize() {
    if (stage && nearby) {
        stage.resize(figure, skillsPortrait, panel);
        lastRender = undefined;
    }
    invalidate();
}

function preference() {
    section.dataset.mode = !failed && motion.matches ? "scroll" : "static";
    invalidate();
}

function fallback(error) {
    if (error instanceof Error) console.warn("The Contact scene could not load.", error);
    failed = true;
    stage?.dispose();
    stage = null;
    preference();
}

async function mount() {
    try {
        const { createContactScene } = await import("./scene.js");
        stage = await createContactScene(canvas);
        resize();
    } catch (error) {
        fallback(error);
    }
}

function navigate(event) {
    if (event && event.type !== "focusin" && location.hash !== "#contact") return;
    if (event?.type === "focusin" && !event.target.matches("a")) return;
    if (section.dataset.mode !== "scroll") return;
    const progress = -section.getBoundingClientRect().top;
    const span = section.offsetHeight - frame.offsetHeight;
    if (event?.type === "focusin" && progress >= span * .62) return;
    requestAnimationFrame(() => {
        window.scrollTo({ top: scrollY + section.getBoundingClientRect().top + .79 * span, behavior: "instant" });
        invalidate();
    });
}

new IntersectionObserver(([entry]) => {
    nearby = entry.isIntersecting;
    if (nearby) {
        loading ??= mount();
        resize();
    } else {
        cancelAnimationFrame(pending);
        pending = 0;
        section.dataset.ambient = "off";
    }
}, { rootMargin: "160px 0px" }).observe(section);

const size = new ResizeObserver(resize);
size.observe(figure);
size.observe(skillsPortrait);
window.addEventListener("scroll", invalidate, { passive: true });
window.addEventListener("hashchange", navigate);
window.addEventListener("portfolio:navigate", navigate);
section.addEventListener("focusin", navigate);
motion.addEventListener("change", preference);
document.addEventListener("visibilitychange", () => {
    if (document.hidden) section.dataset.ambient = "off";
    else invalidate();
});
canvas.addEventListener("webglcontextlost", fallback);
preference();
if (location.hash === "#contact" && performance.getEntriesByType("navigation")[0]?.type !== "back_forward") navigate();

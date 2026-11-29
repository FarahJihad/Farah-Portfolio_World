const section = document.getElementById("skills");
const frame = section.querySelector(".skills-frame");
const portrait = section.querySelector(".skills-portrait");
const canvas = portrait.querySelector("canvas");
const rows = [...section.querySelectorAll(".skills-list li")];
const motion = matchMedia("(prefers-reduced-motion: no-preference) and (min-height: 510px)");
const clamp = value => Math.max(0, Math.min(value, 1));
const ease = value => value * value * (3 - 2 * value);

let near = false;
let pending = 0;
let loading;
let figure;
let clock = 0;
let lastPaint = 0;
let dirty = true;

export function currentCoffeeTime() {
    return motion.matches ? clock + .30 : .58;
}

function paint(now) {
    pending = 0;
    if (!near || document.hidden) return;
    const top = section.getBoundingClientRect().top;
    const animated = motion.matches;
    const span = Math.max(1, section.offsetHeight - frame.offsetHeight);
    if (dirty) {
        const heading = animated ? 1 - ease(clamp((top - .15 * innerHeight) / (.36 * innerHeight))) : 1;
        frame.style.setProperty("--skills-heading", heading.toFixed(3));
        const progress = clamp((-top + Math.min(88, innerHeight * .12)) / (span + Math.min(88, innerHeight * .12)));
        rows.forEach((row, i) => {
            const shown = animated ? ease(clamp((progress - i * .14) / .23)) : 1;
            row.style.setProperty("--skill-shown", shown.toFixed(3));
            row.style.setProperty("--skill-rise", (9 * (1 - shown)).toFixed(1) + "px");
        });
        dirty = false;
    }
    const bounds = portrait.getBoundingClientRect();
    const inView = figure && bounds.bottom > 36 && bounds.top < innerHeight &&
        section.style.getPropertyValue("--skills-contact-portrait") !== "0";
    if (!inView) {
        lastPaint = 0;
        return;
    }
    if (!lastPaint || now - lastPaint >= 30) {
        if (lastPaint && animated) clock += Math.min(.085, (now - lastPaint) / 1000);
        lastPaint = now;
        figure.render(clock, animated);
        frame.style.setProperty("--skills-figure", "1");
    }
    if (animated) pending = requestAnimationFrame(paint);
}

function invalidate() {
    dirty = true;
    if (near && !document.hidden && !pending) pending = requestAnimationFrame(paint);
}

function resize() {
    if (figure && near) figure.resize(portrait.clientWidth, portrait.clientHeight);
    lastPaint = 0;
    invalidate();
}

function preference() {
    section.dataset.mode = motion.matches ? "scroll" : "static";
    lastPaint = 0;
    invalidate();
}

async function mount() {
    try {
        const { createPortrait } = await import("./portrait.js");
        figure = await createPortrait(canvas);
        resize();
    } catch (error) {
        console.warn("The Skills portrait could not load.", error);
    }
}

new IntersectionObserver(([entry]) => {
    near = entry.isIntersecting;
    if (near) {
        loading ??= mount();
        resize();
    } else {
        cancelAnimationFrame(pending);
        pending = 0;
        lastPaint = 0;
    }
}, { rootMargin: "175px 0px" }).observe(section);
new ResizeObserver(resize).observe(portrait);
window.addEventListener("scroll", invalidate, { passive: true });
document.addEventListener("visibilitychange", () => {
    lastPaint = 0;
    invalidate();
});
motion.addEventListener("change", preference);
canvas.addEventListener("webglcontextlost", () => {
    figure?.dispose();
    figure = null;
    frame.style.removeProperty("--skills-figure");
});
preference();
if (location.hash === "#skills" && performance.getEntriesByType("navigation")[0]?.type === "navigate") {
    requestAnimationFrame(() => section.scrollIntoView({ behavior: "instant" }));
}

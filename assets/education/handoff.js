export const opening = document.querySelector(".world-opening");
const hero = opening.querySelector(".world-hero");
const education = opening.querySelector(".education-world");
const navbar = document.querySelector(".navbar");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const nextChapter = document.querySelector(".selected-work");
const clamp = value => Math.min(1, Math.max(0, value));
const smoother = t => t * t * t * (t * (t * 6 - 15) + 10);

export function refreshConnection() {
    const ready = !reducedMotion.matches && hero.dataset.scene === "ready" &&
        education.dataset.scene === "ready" && education.dataset.mode === "scroll";
    if (ready === opening.hasAttribute("data-connected")) return;
    opening.toggleAttribute("data-connected", ready);
    opening.dispatchEvent(new Event("openingconnection"));
}

export function sampleHandoff(top) {
    if (!opening.hasAttribute("data-connected")) return { linked: false, progress: 0, lift: 0 };
    const edge = top ?? education.getBoundingClientRect().top;
    const header = navbar.offsetHeight;
    const runway = Math.max(header + 1, innerHeight * .87);
    const progress = clamp((runway - edge) / (runway - header));
    const lift = Math.max(0, edge - header) * .94 * smoother(clamp((progress - .27) / (.64 - .27)));
    return { linked: true, progress, lift };
}

export function sampleWorkHandoff(gap = nextChapter.getBoundingClientRect().top - navbar.offsetHeight) {
    const t = clamp((gap - 10) / (Math.max(11, Math.min(205, innerHeight * .25)) - 10));
    return 1 - t * t * (3 - 2 * t);
}

import { MathUtils } from "three";

export const opening = document.querySelector(".world-opening");
const hero = opening.querySelector(".world-hero");
const education = opening.querySelector(".education-world");
const navbar = document.querySelector(".navbar");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const nextChapter = document.querySelector(".selected-work");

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
    const progress = MathUtils.clamp((runway - edge) / (runway - header), 0, 1);
    const lift = Math.max(0, edge - header) * .94 * MathUtils.smootherstep(progress, .27, .64);
    return { linked: true, progress, lift };
}

export function sampleWorkHandoff(gap = nextChapter.getBoundingClientRect().top - navbar.offsetHeight) {
    return 1 - MathUtils.smoothstep(gap, 10, Math.min(205, innerHeight * .25));
}

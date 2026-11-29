const menuButton = document.getElementById("menuBtn");
const menu = document.getElementById("portfolio-menu");
const navLinks = [...menu.querySelectorAll('a[href^="#"]')];
const sections = navLinks.map(link => document.getElementById(link.hash.slice(1)));

function markCurrentSection() {
    if (!sections.length) return;
    const readingLine = Math.min(150, innerHeight * .24);
    const work = document.getElementById("projects");
    const current = Math.max(0, sections.findLastIndex(section => {
        if (section.id === "experience" && work.hasAttribute("data-bridge")) {
            return work.getBoundingClientRect().bottom <= innerHeight + 3;
        }
        const threshold = section.id === "contact" && section.dataset.mode === "scroll" ? 0 : readingLine;
        return section.getBoundingClientRect().top <= threshold;
    }));
    for (const [index, link] of navLinks.entries()) {
        if (index === current) link.setAttribute("aria-current", "location");
        else link.removeAttribute("aria-current");
        link.toggleAttribute("data-completed", index < current);
        if (index < current) link.setAttribute("aria-describedby", "menu-completed");
        else link.removeAttribute("aria-describedby");
    }
}

function openLegacyProjectLink() {
    if (!sections.length) return;
    const priorProject = /^#(masari|fixer|atc|pixi)(?:-(demo|design))?$/.exec(location.hash);
    if (!priorProject) return;
    const [, name, destination] = priorProject;
    const anchor = destination ? location.hash : "";
    location.replace(new URL(`projects/${name}/${anchor}`, document.baseURI));
}
window.addEventListener("hashchange", openLegacyProjectLink);
openLegacyProjectLink();

menu.addEventListener("beforetoggle", event => {
    const opening = event.newState === "open";
    menuButton.setAttribute("aria-expanded", String(opening));
    menuButton.querySelector(".site-menu-text").textContent = opening ? "Close" : "Menu";
    if (opening) markCurrentSection();
});

let menuFrame = 0;
function queueProgress() {
    if (!menu.matches(":popover-open") || menuFrame) return;
    menuFrame = requestAnimationFrame(() => {
        menuFrame = 0;
        if (menu.matches(":popover-open")) markCurrentSection();
    });
}
window.addEventListener("scroll", queueProgress, { passive: true });
window.addEventListener("resize", queueProgress, { passive: true });

menu.addEventListener("click", event => {
    const link = event.target.closest("a[href]");
    if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    menu.hidePopover();
    if (!navLinks.includes(link)) return;
    const section = document.getElementById(link.hash.slice(1));
    if (link.hash === "#contact" && section.dataset.mode === "scroll") {
        event.preventDefault();
        if (location.hash !== link.hash) history.pushState(history.state, "", link.hash);
        window.dispatchEvent(new Event("portfolio:navigate"));
    }
    const target = section.querySelector("h1, h2") ?? section;
    target.setAttribute("tabindex", "-1");
    requestAnimationFrame(() => target.focus({ preventScroll: true }));
});

const motionPreference = window.matchMedia("(prefers-reduced-motion: no-preference)");

if (motionPreference.matches && "IntersectionObserver" in window) {
    document.body.classList.add("reveal-enabled");
    const revealObserver = new IntersectionObserver((entries) => {
        for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            entry.target.classList.add("show");
            revealObserver.unobserve(entry.target);
        }
    }, { threshold: 0.08 });

    document.querySelectorAll(".scroll-reveal, .scroll-reveal-left, .scroll-reveal-right, .scroll-reveal-scale")
        .forEach((element) => revealObserver.observe(element));
}

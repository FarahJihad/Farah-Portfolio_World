const scrolling = "(prefers-reduced-motion: no-preference)";
const home = document.getElementById("home");
const chapters = [
    ["about", () => import("./education/education.js"), "scroll", scrolling],
    ["projects", () => import("./work-gallery.js"), "journey", `${scrolling} and (min-height: 480px)`],
    ["experience", () => import("./experience/journey.js"), "scroll", `${scrolling} and (min-height: 550px)`],
    ["skills", () => import("./skills/skills.js"), "scroll", `${scrolling} and (min-height: 510px)`],
    ["contact", () => import("./contact/contact.js"), "scroll", `${scrolling} and (min-height: 590px)`]
].map(([id, load, layout, query]) => ({ section: document.getElementById(id), load, layout, media: matchMedia(query) }));
const project = chapters[1];
const archive = chapters[2];

// Reserve the same scroll space before the chapter modules arrive, including on deep links.
function reserveLayout() {
    for (const { section, media, layout, started } of chapters) {
        if (!started) section.dataset.mode = media.matches ? layout : "static";
    }
    if (!project.started) {
        const height = document.querySelector(".navbar").offsetHeight + project.section.querySelector(".work-frame").clientHeight;
        const step = project.media.matches ? Math.round(Math.max(121, Math.min(184, height * .188))) : 0;
        const bridge = archive.media.matches;
        project.section.toggleAttribute("data-bridge", bridge);
        project.section.style.setProperty("--work-sequence", `${step * 3 + Math.round(step * .57)}px`);
        project.section.style.setProperty("--work-bridge", `${bridge ? Math.round(Math.max(282, Math.min(382, height * .44))) : 0}px`);
    }
}

const bySection = new Map(chapters.map(chapter => [chapter.section, chapter]));
const approaching = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue;
        // The start of Education can intersect a tall screen even at the top of the homepage.
        if (target.id === "about" && scrollY < 16 && (!location.hash || location.hash === "#home")) continue;
        start(bySection.get(target));
    }
}, { rootMargin: "360px 0px" });

function start(chapter) {
    if (!chapter || chapter.started) return;
    chapter.started = true;
    approaching.unobserve(chapter.section);
    chapter.load().catch(error => {
        chapter.section.dataset.mode = "static";
        if (chapter === project) {
            chapter.section.removeAttribute("data-bridge");
            document.documentElement.removeAttribute("data-work-restoring");
        }
        console.warn(`The ${chapter.section.id} chapter could not start.`, error);
    });
}

function openRequestedChapter() {
    const returning = document.documentElement.hasAttribute("data-work-restoring");
    const requested = returning ? project.section : document.getElementById(location.hash.slice(1));
    start(bySection.get(requested));
}

reserveLayout();
for (const chapter of chapters) {
    chapter.media.addEventListener("change", reserveLayout);
    approaching.observe(chapter.section);
}
window.addEventListener("resize", reserveLayout, { passive: true });
window.addEventListener("hashchange", openRequestedChapter);
window.addEventListener("portfolio:navigate", openRequestedChapter);
openRequestedChapter();

const education = chapters[0];
function approachEducation() {
    if (education.started) {
        window.removeEventListener("scroll", approachEducation);
        return;
    }
    if (scrollY > 16 && education.section.getBoundingClientRect().top < innerHeight + 360) start(education);
}
window.addEventListener("scroll", approachEducation, { passive: true });

let heroStarted = false;
function startHero() {
    if (heroStarted) return;
    heroStarted = true;
    seeHero.disconnect();
    import("./farah/hero.js").catch(error => console.warn("The Hero scene could not start.", error));
}

const seeHero = new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting) startHero();
});
if (!location.hash || location.hash === "#home") {
    if (!project.started) startHero();
    else seeHero.observe(home.querySelector(".world-hero"));
} else seeHero.observe(home.querySelector(".world-hero"));

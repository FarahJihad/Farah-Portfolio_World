const section = document.getElementById("experience");
const frame = section.querySelector(".experience-frame");
const archive = section.querySelector(".experience-map");
const files = [...section.querySelectorAll(".experience-stops > li")];
const buttons = files.map(file => file.querySelector("button"));
const panel = section.querySelector(".experience-details");
const copy = panel.querySelector(".experience-detail-copy");
const close = panel.querySelector(".experience-dismiss");
const projects = document.getElementById("projects");
const navbar = document.querySelector(".site-controls");
const heading = section.querySelector(".experience-heading");
const motion = matchMedia("(prefers-reduced-motion: no-preference) and (min-height: 550px)");
const clamp = value => Math.min(1, Math.max(0,value));
const ease = (value, a, b) => {
    const p = clamp((value - a) / (b - a));
    return p * p * (3 - 2 * p);
};
let active = -1;
let pinned = -1;
let timer;
let frameId = 0;
const fileStarts = [.055, .150, .245, .340, .435];

function placeDetail() {
    if (active < 0) return;
    const file = files[active].getBoundingClientRect();
    const stage = frame.getBoundingClientRect();
    const title = heading.getBoundingClientRect();
    const narrow = stage.width <= 780;
    const gutter = panel.offsetWidth / 2 + 14;
    const earliest = narrow ? gutter : Math.min(stage.width - gutter, title.right - stage.left + gutter + 6);
    const center = Math.max(earliest, Math.min(stage.width - gutter, file.x + file.width / 2 - stage.x));
    const above = file.top - stage.top - (narrow ? 25 : 37);
    const floor = Math.max(navbar.offsetHeight - stage.top + 8, narrow ? title.bottom - stage.top + 13 : 12);
    panel.style.maxHeight = Math.max(77, above - floor) + "px";
    panel.style.setProperty("--detail-x", center + "px");
    panel.style.setProperty("--detail-top", Math.max(floor, above - panel.offsetHeight) + "px");
}

function show(index) {
    clearTimeout(timer);
    if (active === index) return;
    if (active >= 0) buttons[active].setAttribute("aria-expanded", "false");
    active = index;
    panel.hidden = index < 0;
    if (index < 0) return;
    copy.replaceChildren(files[index].querySelector("template").content.cloneNode(true));
    buttons[index].setAttribute("aria-expanded","true");
    placeDetail();
}

function dismiss(refocus = false) {
    const button = buttons[active];
    pinned = -1;
    if (refocus) button?.focus({ preventScroll: true });
    show(-1);
}

function deferHide() {
    clearTimeout(timer);
    timer = setTimeout(() => {
        if (!panel.matches(":hover, :focus-within") && !buttons[active]?.matches(":hover, :focus-visible")) show(pinned);
    }, 300);
}

buttons.forEach((button, index) => {
    button.addEventListener("pointerenter", event => { if (event.pointerType === "mouse") show(index); });
    button.addEventListener("pointerleave", deferHide);
    button.addEventListener("focusin", () => { if (button.matches(":focus-visible")) show(index); });
    button.addEventListener("focusout", deferHide);
    button.addEventListener("click", () => {
        if (pinned === index) dismiss();
        else { pinned = index; show(index); }
    });
});
panel.addEventListener("pointerenter", () => clearTimeout(timer));
panel.addEventListener("pointerleave", deferHide);
panel.addEventListener("focusout", deferHide);
close.addEventListener("click", () => dismiss(true));
document.addEventListener("pointerdown", event => {
    if (active >= 0 && !panel.contains(event.target) && !event.target.closest(".experience-stops button")) dismiss();
});
document.addEventListener("keydown", event => {
    if (event.key === "Escape" && active >= 0 && !document.querySelector("#portfolio-menu").matches(":popover-open")) dismiss(panel.contains(document.activeElement));
});

function draw() {
    frameId = 0;
    if (document.hidden) return;
    const rect = section.getBoundingClientRect();
    if (rect.bottom < -125 || rect.top > innerHeight + 125) {
        if (active >= 0) dismiss();
        return;
    }
    const scrolling = section.dataset.mode === "scroll";
    const path = Math.max(1,section.offsetHeight - frame.offsetHeight);
    const progress = scrolling ? clamp(-rect.top / path) : 1;
    const header = navbar.offsetHeight + 6;
    const overlap = scrolling && projects.hasAttribute("data-bridge");
    const workGap = overlap ? projects.getBoundingClientRect().bottom - innerHeight : -50;
    const arrival = overlap && workGap > 3 ? 0 : 1;
    const headingArrival = overlap ? 1 - ease(workGap, -44, 3) : 1;
    const retreat = scrolling ? ease(rect.bottom, innerHeight * .21, innerHeight * .68) : 1;
    const closing = scrolling ? ease(progress, .84, 1) : 0;
    const departing = closing > .075 || (scrolling && rect.bottom < frame.offsetHeight - 12);
    frame.style.setProperty("--experience-arrival", (arrival * retreat).toFixed(3));
    frame.style.setProperty("--experience-heading", (headingArrival * (1 - ease(closing, .22, 1))).toFixed(3));
    frame.style.setProperty("--experience-lift", overlap ? -Math.max(0, Math.min(rect.top, header + 15)) + "px" : "0px");
    archive.style.setProperty("--archive-match", (overlap ? ease(workGap, -68, 3) : 0).toFixed(3));
    archive.style.setProperty("--archive-open", (ease(progress, .015, .34) * (1 - closing)).toFixed(3));
    archive.style.setProperty("--archive-close", closing.toFixed(3));
    frame.toggleAttribute("data-waiting", arrival < .002);
    frame.inert = arrival < .60;
    files.forEach((file,i) => {
        const retract = scrolling ? 1 - ease(progress, .851 + (files.length - 1 - i) * .011, .940 + (files.length - 1 - i) * .011) : 1;
        const show = ease(progress,fileStarts[i],fileStarts[i] + .164) * retract;
        file.style.setProperty("--file-reveal",show.toFixed(3));
        buttons[i].inert = show < .34 || departing;
    });
    if (active >= 0) {
        if (frame.inert || buttons[active].inert) {
            if (panel.contains(document.activeElement)) document.activeElement.blur();
            dismiss();
        }
        else placeDetail();
    }
}

function invalidate() { if (!document.hidden && !frameId) frameId = requestAnimationFrame(draw); }
function preference() {
    section.dataset.mode = motion.matches ? "scroll" : "static";
    section.dispatchEvent(new Event("farah-archive-mode"));
    if (!motion.matches) frame.inert = false;
    invalidate();
}
function navigateToArchive() {
    if (location.hash !== "#experience" || !motion.matches) return;
    requestAnimationFrame(() => {
        const top = scrollY + section.getBoundingClientRect().top;
        window.scrollTo({ top: top + (section.offsetHeight - frame.offsetHeight) * .75, behavior:"instant" });
        invalidate();
    });
}
window.addEventListener("scroll",invalidate,{passive:true});
window.addEventListener("resize",invalidate,{passive:true});
window.addEventListener("hashchange",navigateToArchive);
document.addEventListener("visibilitychange",invalidate);
motion.addEventListener("change",preference);
preference();

if (performance.getEntriesByType("navigation")[0]?.type === "navigate") navigateToArchive();

const defaultBeats = [0, .16, .30, .44, .87];
const smooth = (value) => {
    const t = Math.min(1, Math.max(0, value));
    return t * t * (3 - 2 * t);
};

for (const gallery of document.querySelectorAll(".masari-screens")) {
    const buttons = [...gallery.querySelectorAll("[data-screenshot]")];
    const screenshots = [...gallery.querySelectorAll("[data-shot]")];
    for (const button of buttons) {
        button.addEventListener("click", () => {
            for (const option of buttons) option.setAttribute("aria-pressed", String(option === button));
            for (const image of screenshots) image.hidden = image.dataset.shot !== button.dataset.screenshot;
        });
    }
}

export function createProjectStory(project) {
    const chapters = [...project.querySelectorAll(".masari-chapter")];
    const beats = chapters.map((chapter, index) => Number(chapter.dataset.beat ?? defaultBeats[index]));
    const trip = chapters.findIndex((chapter) => chapter.classList.contains("masari-trip"));
    const showcase = chapters.length - 1;
    const features = [...project.querySelectorAll(".masari-trip li")];
    const featureStarts = features.map((item, index) =>
        Number(item.dataset.featureStart ?? (beats[trip] + (beats[trip + 1] - beats[trip]) * index / features.length)));
    const title = project.querySelector(".masari-intro :is(h1, h2)");
    const originalTitle = title.textContent.trim();
    const jump = project.querySelector(".masari-start");
    const demo = project.querySelector(".masari-links a");
    const world = project.querySelector(".project-world");
    title.setAttribute("aria-label", originalTitle);
    const letters = [...originalTitle].map((letter) => {
        const part = document.createElement("span");
        part.setAttribute("aria-hidden", "true");
        part.textContent = letter;
        return part;
    });
    title.replaceChildren(...letters);
    let active = -1;
    let feature = -1;
    let focusDemo = false;

    function goToDemo() {
        const start = project.getBoundingClientRect().top + window.scrollY;
        focusDemo = true;
        window.scrollTo({ top: start + (project.offsetHeight - world.offsetHeight) * .968, behavior: "instant" });
    }

    jump.addEventListener("click", (event) => {
        if (!project.classList.contains("masari-enhanced")) return;
        event.preventDefault();
        goToDemo();
    });

    return {
        demoHash: jump.hash,
        goToDemo,
        setMode(enabled, awaiting = false) {
            project.classList.toggle("masari-enhanced", enabled);
            project.classList.toggle("masari-awaiting", awaiting);
            if (!enabled) {
                for (const chapter of chapters) chapter.inert = false;
                active = -1;
            }
        },
        update(progress) {
            const current = beats.findLastIndex((start) => progress >= start);
            if (current !== active) {
                chapters.forEach((chapter, index) => {
                    chapter.classList.toggle("is-current", index === current);
                    chapter.inert = index !== current;
                });
                active = current;
                if (current === showcase && focusDemo) {
                    focusDemo = false;
                    window.requestAnimationFrame(() => demo.focus({ preventScroll: true }));
                }
            }
            const enter = current === 0 ? 1 : smooth((progress - beats[current]) / (current === showcase ? .04 : .028));
            const exit = current === showcase ? 1 : 1 - smooth((progress - beats[current + 1] + .023) / .023);
            const alpha = current === showcase ? Math.max(.06, enter) * exit : enter * exit;
            chapters[current].style.setProperty("--beat-opacity", alpha.toFixed(3));
            chapters[current].style.setProperty("--beat-shift", `${((1 - enter) * 16 - (1 - exit) * 9).toFixed(1)}px`);
            chapters[current].inert = alpha < .06;
            if (current === 0) {
                for (const [index, letter] of letters.entries()) {
                    const reveal = Math.min(1, Math.max(0, (progress - index * .008) / .079));
                    letter.style.setProperty("--letter-shift", `${(1 - reveal) * 13}px`);
                    letter.style.setProperty("--letter-opacity", .88 + reveal * .12);
                }
            }
            if (current === trip) {
                const next = featureStarts.findLastIndex((start) => progress >= start);
                if (next !== feature) {
                    features.forEach((item, index) => item.classList.toggle("is-feature", index === next));
                    feature = next;
                }
            }
        }
    };
}

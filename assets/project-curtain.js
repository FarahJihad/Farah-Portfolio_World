(() => {
    const root = document.documentElement;
    const motion = matchMedia("(prefers-reduced-motion: no-preference)");
    const routeKey = "farah-work-transition";
    const projectPath = /\/projects\/(?:masari|fixer|atc|pixi)(?:\/(?:index\.html)?)?$/;
    const route = url => url.pathname + url.search + url.hash;
    const casePage = projectPath.test(location.pathname);
    const returnToWork = new URLSearchParams(location.search).get("back") === "work";
    const historyReturn = performance.getEntriesByType("navigation")[0]?.type === "back_forward" && !!history.state?.farahWork;
    const coverTime = 255;
    const revealTime = 318;
    let curtain;
    let leaving = false;
    let waiting = false;
    let timeout;
    let cleanup;
    let indicator;

    function show(state) {
        root.dataset.curtain = "work";
        curtain = document.createElement("div");
        curtain.className = "project-curtain";
        curtain.dataset.state = state;
        curtain.setAttribute("aria-hidden", "true");
        for (let row = 0; row < 24; row++) {
            const strip = document.createElement("i");
            strip.style.setProperty("--cover-offset", (row * 4 + (row % 3) * 6) + "ms");
            strip.style.setProperty("--reveal-offset", (Math.abs(11.5 - row) * 7 + (row % 4) * 5) + "ms");
            curtain.append(strip);
        }
        const label = document.createElement("span");
        label.textContent = "WORK";
        curtain.append(label, document.createElement("b"));
        document.body.append(curtain);
    }

    function clear() {
        clearTimeout(timeout);
        clearTimeout(cleanup);
        clearTimeout(indicator);
        curtain?.remove();
        curtain = undefined;
        leaving = false;
        waiting = false;
        delete root.dataset.curtain;
        delete root.dataset.curtainPending;
    }

    function reveal() {
        if (!waiting || !curtain || leaving) return;
        waiting = false;
        clearTimeout(timeout);
        clearTimeout(indicator);
        const incoming = curtain;
        requestAnimationFrame(() => {
            if (incoming !== curtain) return;
            incoming.dataset.state = "reveal";
            cleanup = setTimeout(clear, revealTime);
        });
    }

    function checkReadiness() {
        if (!waiting) return;
        const ready = casePage ? /^(?:ready|fallback)$/.test(root.dataset.caseScene) : root.hasAttribute("data-work-ready");
        if (ready) reveal();
    }

    function arrive(waitForScene) {
        show("settled");
        delete root.dataset.curtainPending;
        waiting = true;
        if (!waitForScene) {
            reveal();
            return;
        }
        indicator = setTimeout(() => curtain?.setAttribute("data-waiting", ""), 950);
        timeout = setTimeout(() => {
            document.dispatchEvent(new Event("farah-route-timeout"));
            reveal();
        }, 4300);
        requestAnimationFrame(checkReadiness);
    }

    let transferred = false;
    try {
        const request = JSON.parse(sessionStorage.getItem(routeKey));
        sessionStorage.removeItem(routeKey);
        transferred = request?.url === route(location) && Date.now() - request.time < 15000;
    } catch { /* A direct visit needs no handoff state. */ }

    if (returnToWork || historyReturn) root.setAttribute("data-work-restoring", "");
    document.addEventListener("farah-route-ready", checkReadiness);

    if (motion.matches && (casePage || returnToWork || historyReturn || transferred)) {
        root.dataset.curtain = "work";
        root.dataset.curtainPending = "";
        document.addEventListener("DOMContentLoaded", () => arrive(casePage || returnToWork || historyReturn), { once: true });
    }

    document.addEventListener("click", event => {
        const link = event.target.closest(".work-view, .work-still, .work-screen, .case-pagination a, .case-return");
        if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const url = new URL(link.href);
        if (url.origin !== location.origin || route(url) === route(location)) return;
        if (!motion.matches) return;
        event.preventDefault();
        if (leaving) return;
        clear();
        leaving = true;
        show("cover");
        try { sessionStorage.setItem(routeKey, JSON.stringify({ time: Date.now(), url: route(url) })); }
        catch { /* The outgoing animation also works without storage. */ }
        setTimeout(() => location.assign(url), coverTime);
    });

    addEventListener("pageshow", event => {
        if (!event.persisted) return;
        clear();
        if (motion.matches && (casePage || history.state?.farahWork)) arrive(casePage);
    });
})();

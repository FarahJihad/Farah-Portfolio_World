const firstFrameAssets = {
    masari: ["masari/bus.glb", "masari/campus.glb"],
    fixer: ["fixer/house.glb"],
    pixi: ["pixi.glb"]
};

const warmed = new Set();
let pending;

export function warmProject(id) {
    if (pending?.id === id) return;
    pending?.request.abort();
    pending = undefined;
    const files = firstFrameAssets[id];
    const connection = navigator.connection;
    if (!files || connection?.saveData || /^(?:slow-)?2g$/.test(connection?.effectiveType)) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const request = new AbortController();
    pending = { id, request };
    for (const file of files) {
        if (warmed.has(file)) continue;
        const url = new URL(file, import.meta.url);
        fetch(url, { signal: request.signal, cache: "force-cache", priority: "low" })
            .then(response => response.ok ? response.arrayBuffer() : null)
            .then(bytes => { if (bytes) warmed.add(file); })
            .catch(() => {});
    }
}

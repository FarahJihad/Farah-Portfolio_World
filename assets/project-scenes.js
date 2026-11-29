import * as THREE from "three";
import { createProjectStory } from "./masari/story.js";
import { createProjectLoader } from "./project-loader.js";

const loaders = {
    masari: async (scene, loader) => (await import("./masari/scene.js")).loadMasariWorld(await loader(), scene),
    fixer: async (scene, loader) => (await import("./fixer/scene.js")).loadFixerWorld(await loader(), scene),
    atc: async (scene) => (await import("./atc/scene.js")).createAtcWorld(scene),
    pixi: async (scene, loader) => (await import("./pixi/scene.js")).loadPixiWorld(await loader(), scene)
};

function composeProjectFrame(camera, project, width, height, progress) {
    const tightShot = THREE.MathUtils.smoothstep(progress, .07, .30) *
        (1 - THREE.MathUtils.smoothstep(progress, .84, .97));
    const portrait = width <= 750;
    const captions = {
        masari: [.075, .090, .059],
        fixer: [.045, .100, .075],
        atc: [0, 0, .022],
        pixi: [.018, .047, .036]
    };
    const [base, close, lower] = captions[project];
    const x = portrait ? 0 : -(base + close * tightShot);
    const y = portrait ? -lower * (.62 + .38 * tightShot) : 0;
    camera.zoom = portrait ? 1 : 1 - .055 * tightShot;
    camera.setViewOffset(width, height, width * x, height * y, width, height);
}

function createRenderer() {
    try {
        const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" });
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.autoUpdate = false;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.12;
        renderer.setClearColor(0x000000, 0);
        return renderer;
    } catch {
        return null;
    }
}

function studioBackdrop() {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 256;
    const brush = canvas.getContext("2d");
    const gradient = brush.createLinearGradient(0, 0, 0, canvas.height);
    gradient.addColorStop(0, "#d8e1e5");
    gradient.addColorStop(.42, "#b5b7b3");
    gradient.addColorStop(.72, "#686e6e");
    gradient.addColorStop(1, "#737573");
    brush.fillStyle = gradient;
    brush.fillRect(0, 0, 512, 256);
    brush.fillStyle = "#fefaf1";
    brush.fillRect(48, 34, 124, 53);
    brush.fillStyle = "#eaf7fb";
    brush.fillRect(300, 32, 58, 101);
    const texture = new THREE.CanvasTexture(canvas);
    texture.mapping = THREE.EquirectangularReflectionMapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
}

function createLighting(scene, environment) {
    scene.environment = environment;
    scene.environmentIntensity = .77;
    const light = new THREE.DirectionalLight(0xfff4e5, 2.25);
    light.position.set(-3.5, 7.5, 5);
    light.castShadow = true;
    light.shadow.mapSize.set(1024, 1024);
    Object.assign(light.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: .1, far: 22 });
    light.shadow.normalBias = .019;
    const fill = new THREE.DirectionalLight(0xdbe9ef, .65);
    fill.position.set(3, 4, -4);
    scene.add(light, fill, new THREE.HemisphereLight(0xe9edf1, 0xa8a295, .95));
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), new THREE.ShadowMaterial({ opacity: .19 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -.151;
    floor.receiveShadow = true;
    scene.add(floor);
}

export function startProject() {
    const root = document.documentElement;
    const projects = document.querySelector(".case-experience");
    const stage = projects?.querySelector("[data-scene]");
    const loadWorld = loaders[stage?.dataset.scene];
    if (!loadWorld) return;
    const project = stage.closest(".project-card");
    const world = project.querySelector(".project-world");
    const story = createProjectStory(project);
    const motion = matchMedia("(prefers-reduced-motion: no-preference) and (min-height: 480px)");
    const initialDemo = location.hash === story.demoHash;
    let renderer;
    let scene;
    let camera;
    let model;
    let loading = false;
    let timedOut = false;
    let failed = false;
    let contextLost = false;
    let dirty = true;
    let progress = -1;
    let frame = 0;
    let dimensions = "";
    let lastShadow = -Infinity;

    function report(state) {
        if (root.dataset.caseScene === state) return;
        root.dataset.caseScene = state;
        if (state !== "loading") document.dispatchEvent(new Event("farah-route-ready"));
    }

    function immersive() {
        return motion.matches && renderer && !contextLost && !failed;
    }

    function applyMode() {
        const enabled = immersive();
        const hasLayout = !!enabled && (!!model || !timedOut);
        projects.classList.toggle("project-worlds", hasLayout);
        story.setMode(hasLayout && !!model, hasLayout && !model);
        if (enabled && !model && initialDemo) project.scrollIntoView({ behavior: "instant" });
        if (!hasLayout) {
            if (renderer) renderer.domElement.hidden = true;
            stage.classList.remove("scene-ready");
        }
        invalidate();
    }

    function draw(now) {
        frame = 0;
        if (!model || !immersive() || document.hidden) return;
        const width = stage.clientWidth;
        const height = stage.clientHeight;
        if (!width || !height) return;
        const stageBounds = stage.getBoundingClientRect();
        if (stageBounds.bottom <= 0 || stageBounds.top >= innerHeight) {
            if (root.dataset.caseScene === "loading") report("ready");
            return;
        }
        const path = Math.max(1, project.offsetHeight - world.offsetHeight);
        const next = THREE.MathUtils.clamp(-project.getBoundingClientRect().top / path, 0, 1);
        if (!dirty && next === progress) return;
        if (dirty || Math.abs(next - progress) > .024 || now - lastShadow >= 57) {
            renderer.shadowMap.needsUpdate = true;
            lastShadow = now;
        }
        dirty = false;
        progress = next;
        const resolution = Math.min(devicePixelRatio, 1.35, Math.sqrt(1280000 / (width * height)));
        const size = `${width}:${height}:${resolution}`;
        if (size !== dimensions) {
            dimensions = size;
            renderer.setPixelRatio(resolution);
            renderer.setSize(width, height, false);
        }
        story.update(progress);
        model.animate(progress);
        model.frame(camera, width, height, progress);
        composeProjectFrame(camera, project.id, width, height, progress);
        renderer.render(scene, camera);
        stage.classList.add("scene-ready");
        renderer.domElement.hidden = false;
        report("ready");
    }

    function schedule() {
        if (!frame && model && immersive() && !document.hidden) frame = requestAnimationFrame(draw);
    }

    function invalidate() {
        dirty = true;
        schedule();
    }

    function showFallback() {
        timedOut = true;
        applyMode();
        report("fallback");
    }

    function attachRenderer() {
        renderer = createRenderer();
        if (!renderer) return false;
        const canvas = renderer.domElement;
        canvas.className = "project-canvas";
        canvas.hidden = true;
        stage.append(canvas);
        dimensions = "";
        contextLost = false;
        canvas.addEventListener("webglcontextlost", event => {
            if (renderer?.domElement !== canvas) return;
            event.preventDefault();
            contextLost = true;
            showFallback();
        });
        canvas.addEventListener("webglcontextrestored", () => {
            if (renderer?.domElement !== canvas) return;
            contextLost = false;
            applyMode();
        });
        return true;
    }

    async function prepare() {
        if (loading || failed || !motion.matches) return;
        if (!renderer && !attachRenderer()) {
            failed = true;
            showFallback();
            return;
        }
        loading = true;
        scene = new THREE.Scene();
        createLighting(scene, studioBackdrop());
        camera = new THREE.PerspectiveCamera(34, 1, .04, 80);
        applyMode();
        let resources;
        try {
            model = await loadWorld(scene, async () => {
                resources = await createProjectLoader(renderer);
                return resources.loader;
            });
            if (model.finishLoading) {
                const streaming = resources;
                resources = undefined;
                model.finishLoading.then(invalidate, error => {
                    console.warn(`Some ${project.id} details could not load.`, error);
                }).finally(() => streaming.dispose());
            }
            // Keep the reader's position if they began reading the fallback during a slow connection.
            if (timedOut && scrollY > 80 && !initialDemo) failed = true;
            applyMode();
            if (initialDemo && location.hash === story.demoHash && immersive()) story.goToDemo();
        } catch (error) {
            failed = true;
            showFallback();
            console.warn(`The ${project.id} scene could not load.`, error);
        } finally {
            resources?.dispose();
            loading = false;
        }
    }

    function releaseRenderer() {
        if (!renderer) return;
        const previous = renderer;
        renderer = undefined;
        previous.domElement.remove();
        previous.dispose();
        previous.forceContextLoss();
    }

    document.addEventListener("farah-route-timeout", () => { if (!model) showFallback(); });
    new ResizeObserver(invalidate).observe(stage);
    window.addEventListener("scroll", schedule, { passive: true });
    document.addEventListener("visibilitychange", schedule);
    window.addEventListener("resize", invalidate, { passive: true });
    motion.addEventListener("change", () => {
        if (motion.matches && !model) prepare();
        else if (motion.matches && model && !renderer && !attachRenderer()) showFallback();
        applyMode();
        if (!motion.matches) report("fallback");
    });
    window.addEventListener("pagehide", event => {
        cancelAnimationFrame(frame);
        frame = 0;
        if (!event.persisted || model) releaseRenderer();
    });
    window.addEventListener("pageshow", event => {
        if (!event.persisted || !model || failed || !motion.matches) return;
        report("loading");
        if (!renderer && !attachRenderer()) showFallback();
        else applyMode();
    });
    document.fonts?.ready.then(invalidate);

    if (motion.matches) {
        report("loading");
        prepare();
        setTimeout(() => { if (!model && !failed) showFallback(); }, 4300);
    } else showFallback();
}

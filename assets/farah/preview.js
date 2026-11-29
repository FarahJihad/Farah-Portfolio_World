import {
    ACESFilmicToneMapping, AmbientLight, CanvasTexture, DirectionalLight, Group, HemisphereLight,
    MathUtils, Mesh, MeshBasicMaterial, PCFSoftShadowMap, PerspectiveCamera, PlaneGeometry, Scene,
    SRGBColorSpace, WebGLRenderer
} from "three";
import { loadFarah, loadPersonalObject, makeFarahLoader, personalObjects } from "./character.js";

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

function makeContactShadow() {
    const surface = document.createElement("canvas");
    surface.width = surface.height = 128;
    const context = surface.getContext("2d");
    const gradient = context.createRadialGradient(64, 64, 1, 64, 64, 64);
    gradient.addColorStop(0, "rgba(34, 57, 86, .42)");
    gradient.addColorStop(.36, "rgba(49, 75, 106, .25)");
    gradient.addColorStop(1, "rgba(49, 75, 106, 0)");
    context.fillStyle = gradient;
    context.fillRect(0, 0, 128, 128);
    const texture = new CanvasTexture(surface);
    texture.colorSpace = SRGBColorSpace;
    const shadow = new Mesh(new PlaneGeometry(2, 2), new MeshBasicMaterial({
        map: texture, transparent: true, depthWrite: false
    }));
    shadow.rotation.x = -Math.PI / 2;
    return shadow;
}

function makeViewer(stage, status) {
    const canvas = stage.querySelector("canvas");
    const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
    renderer.setClearColor(0, 0);
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.09;
    const characterStage = stage.hasAttribute("data-preview-stage");
    renderer.shadowMap.enabled = characterStage;
    renderer.shadowMap.type = PCFSoftShadowMap;
    const world = new Scene();
    const camera = new PerspectiveCamera(30, 1, .04, 45);
    const turntable = new Group();
    const shadow = makeContactShadow();
    world.add(turntable, shadow, new HemisphereLight(0xf0f5ff, 0xc4b5ab, 1.92), new AmbientLight(0xffefe3, .34));
    const key = new DirectionalLight(0xfff6ed, 2.1);
    const rim = new DirectionalLight(0xe2edff, 1.55);
    key.position.set(-2.6, 3.3, 4.6);
    rim.position.set(3, 2.2, -4);
    key.castShadow = characterStage;
    key.shadow.mapSize.set(1536, 1536);
    key.shadow.normalBias = .004;
    key.shadow.bias = -.00018;
    Object.assign(key.shadow.camera, { left: -1.45, right: 1.45, top: 2.05,
        bottom: -1.15, near: .5, far: 11 });
    key.shadow.camera.updateProjectionMatrix();
    world.add(key, rim);
    let framing = { center: .85, distance: 3.9, elevation: .13, side: 0, depth: 0 };
    const current = { ...framing };
    let rotation = .16;
    let desiredRotation = rotation;
    let previous = 0;
    let raf = 0;
    let visible = false;
    let animate;
    let pointer;

    function draw(now) {
        raf = 0;
        const elapsed = previous ? Math.min((now - previous) / 1000, .085) : 0;
        previous = now;
        const moving = animate?.(elapsed);
        const amount = reducedMotion ? 1 : .16;
        for (const key of Object.keys(current)) current[key] = MathUtils.lerp(current[key], framing[key], amount);
        rotation = MathUtils.lerp(rotation, desiredRotation, amount);
        const { center, distance, elevation, side, depth } = current;
        camera.position.set(side + Math.sin(rotation) * distance, center + elevation * distance, depth + Math.cos(rotation) * distance);
        camera.lookAt(side, center, depth);
        renderer.render(world, camera);
        const settling = Math.abs(center - framing.center) + Math.abs(distance - framing.distance)
            + Math.abs(elevation - framing.elevation) + Math.abs(side - framing.side)
            + Math.abs(depth - framing.depth) + Math.abs(rotation - desiredRotation) > .002;
        if (visible && !reducedMotion && (moving || settling)) invalidate();
    }

    function invalidate() {
        if (!raf) raf = requestAnimationFrame(draw);
    }

    new ResizeObserver(() => {
        if (!stage.clientWidth || !stage.clientHeight) return;
        camera.aspect = stage.clientWidth / stage.clientHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(stage.clientWidth, stage.clientHeight, false);
        invalidate();
    }).observe(stage);
    new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        previous = 0;
        if (visible) invalidate();
    }).observe(stage);

    canvas.addEventListener("pointerdown", event => {
        pointer = event.clientX;
        canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener("pointermove", event => {
        if (pointer === undefined) return;
        rotation -= (event.clientX - pointer) * .009;
        desiredRotation = rotation;
        pointer = event.clientX;
        invalidate();
    });
    canvas.addEventListener("lostpointercapture", () => { pointer = undefined; });
    canvas.addEventListener("keydown", event => {
        if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
        event.preventDefault();
        desiredRotation += event.key === "ArrowLeft" ? -.19 : .19;
        invalidate();
    });

    return {
        turntable, shadow,
        loader: makeFarahLoader(renderer),
        frame(target, angle) {
            framing = { side: 0, depth: 0, ...target };
            if (angle !== undefined) {
                const change = angle - rotation;
                desiredRotation = rotation + Math.atan2(Math.sin(change), Math.cos(change));
            }
            if (!animate) {
                Object.assign(current, framing);
                rotation = desiredRotation;
            }
            invalidate();
        },
        animate(update) { animate = update; invalidate(); },
        state(value, message = "") {
            stage.dataset.state = value;
            status.textContent = message;
            invalidate();
        }
    };
}

function press(button, group) {
    group.forEach(item => item.setAttribute("aria-pressed", String(item === button)));
}

async function characterPreview() {
    const stage = document.querySelector("[data-preview-stage]");
    const status = document.querySelector("[data-preview-status]");
    let viewer;
    try {
        viewer = makeViewer(stage, status);
        const character = await loadFarah(viewer.loader, { reducedMotion });
        viewer.turntable.add(character.model);
        character.model.traverse(node => {
            if (!node.isMesh) return;
            const opaque = [node.material].flat().every(material => !material.transparent);
            node.castShadow = opaque;
            node.receiveShadow = opaque;
        });
        const views = [...document.querySelectorAll("[data-view]")];
        const motions = [...document.querySelectorAll("[data-motion]")];
        const pause = document.querySelector("[data-pause]");
        const stageProps = new Group();
        viewer.turntable.add(stageProps);
        const props = new Map();
        let lastView = "body";
        let lastMotion = "Stand";
        let paused = reducedMotion;
        let request = 0;
        viewer.shadow.position.z = -.018;
        viewer.shadow.scale.set(.32, .25, 1);

        function frame(angle) {
            stage.dataset.view = lastView;
            const work = lastMotion === "Work";
            const coffee = lastMotion === "Coffee";
            viewer.shadow.position.z = work ? .015 : -.018;
            viewer.shadow.scale.set(work ? .48 : .34, work ? .39 : .25, 1);
            if (lastView === "portrait") {
                viewer.frame({ center: work ? 1.025 : 1.455, distance: coffee ? 1.78 : 1.34, elevation: .055, depth: work ? .075 : 0 }, angle);
            } else if (work) {
                viewer.frame({ center: .63, distance: 3.13, elevation: .15, depth: .08 }, angle);
            } else {
                viewer.frame({ center: .86, distance: 3.77, elevation: .055 }, angle);
            }
        }

        function getProp(id) {
            if (!props.has(id)) {
                props.set(id, loadPersonalObject(viewer.loader, id).then(item => {
                    item.traverse(node => {
                        if (!node.isMesh) return;
                        node.castShadow = true;
                        node.receiveShadow = true;
                        if (node.material.name === "laptop_lod1") {
                            node.material.metalness = .36;
                            node.material.roughness = .55;
                        }
                    });
                    return item;
                }).catch(error => {
                    props.delete(id);
                    throw error;
                }));
            }
            return props.get(id);
        }

        async function selectMotion(button) {
            const motion = button.dataset.motion;
            const generation = ++request;
            const wanted = motion === "Work" ? ["chair", "laptop"] : motion === "Coffee" ? ["coffee"] : [];
            try {
                if (wanted.some(id => !props.has(id))) viewer.state("loading", "Loading the scene objects…");
                const objects = await Promise.all(wanted.map(getProp));
                if (generation !== request) return;
                stageProps.clear();
                character.coffeeSocket.clear();
                if (motion === "Work") {
                    const [chair, laptop] = objects;
                    chair.position.set(.004, 0, -.237);
                    laptop.position.set(.010, .575, .165);
                    laptop.rotation.set(0, Math.PI + .019, 0);
                    stageProps.add(chair, laptop);
                } else if (motion === "Coffee") {
                    character.coffeeSocket.add(objects[0]);
                }
                const cut = motion === "Work" || lastMotion === "Work" || motion === "Coffee";
                lastMotion = motion;
                press(button, motions);
                character.play(motion, cut);
                frame({ Stand: .16, Wave: -.06, Work: .55, Coffee: -.20, Walk: .56 }[motion]);
                viewer.state("ready");
            } catch (error) {
                if (generation === request) viewer.state("ready", "The scene objects couldn’t load. Try again.");
                console.error(error);
            }
        }

        frame();
        viewer.state("ready");
        for (const button of views) {
            button.disabled = false;
            button.addEventListener("click", () => {
                lastView = button.dataset.view;
                press(button, views);
                frame();
            });
        }
        for (const button of motions) {
            button.disabled = false;
            button.addEventListener("click", () => void selectMotion(button));
        }
        pause.disabled = reducedMotion;
        pause.addEventListener("click", () => {
            paused = !paused;
            character.setPaused(paused);
            pause.textContent = paused ? "Play" : "Pause";
            stage.dataset.playback = paused ? "paused" : "playing";
            frame();
        });
        viewer.animate(character.update);
    } catch (error) {
        console.error(error);
        if (viewer) viewer.state("error", "The character couldn’t load. Reload the page to try again.");
        else {
            stage.dataset.state = "error";
            status.textContent = "3D preview requires WebGL.";
        }
    }
}

function objectPreview() {
    const list = document.querySelector("[data-object-list]");
    const figure = document.querySelector("[data-object-figure]");
    const stage = document.querySelector("[data-object-stage]");
    const status = document.querySelector("[data-object-status]");
    let viewer;
    let sequence = 0;
    const buttons = [];
    const cache = new Map();

    for (const [id, [label]] of Object.entries(personalObjects)) {
        if (["chair", "desk"].includes(id)) continue;
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = label;
        button.setAttribute("aria-pressed", "false");
        buttons.push(button);
        list.append(button);
        button.addEventListener("click", async () => {
            const request = ++sequence;
            figure.hidden = false;
            try {
                viewer ??= makeViewer(stage, status);
                viewer.state("loading", `Loading ${label.toLowerCase()}…`);
                if (!cache.has(id)) cache.set(id, await loadPersonalObject(viewer.loader, id));
                if (request !== sequence) return;
                press(button, buttons);
                const model = cache.get(id);
                const { x, y, z } = model.userData.size;
                const radius = Math.max(x, y, z);
                viewer.turntable.clear();
                viewer.turntable.add(model);
                viewer.shadow.scale.set(Math.max(.05, x * .78), Math.max(.05, z * .78), 1);
                viewer.frame({ center: y * .47, distance: Math.max(.3, radius * 3.25), elevation: .51 }, .48);
                viewer.state("ready");
            } catch (error) {
                if (request !== sequence) return;
                stage.dataset.state = "error";
                status.textContent = "This model couldn’t load. Select an object to try again.";
                console.error(error);
            }
        });
    }
}

void characterPreview();
objectPreview();

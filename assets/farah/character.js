import {
    AnimationMixer, Box3, Color, Group, LoopOnce, LoopRepeat, MathUtils, Vector3
} from "three";
import { GLTFLoader } from "../vendor/loaders/GLTFLoader.js";
import { KTX2Loader } from "../vendor/loaders/KTX2Loader.js";
import { MeshoptDecoder } from "../vendor/libs/meshopt_decoder.module.js";
import { mergeGeometries } from "../vendor/utils/BufferGeometryUtils.js";
import { projectTranscoder } from "../project-loader.js";
import { clone as cloneRig } from "../masari/SkeletonUtils.js";

const assetURL = (path) => new URL(path, import.meta.url).href;
export const personalObjects = {
    laptop: ["Laptop", "laptop.glb", .34],
    coffee: ["Coffee cup", "enamel-coffee-cup.glb", .105],
    sketchbook: ["Sketchbook", "sketchbook.glb", .30],
    pencil: ["Drawing pencil", "pencil.glb", .17],
    books: ["University books", "lying-book-stack.glb", .28],
    backpack: ["Backpack", "campus-daypack.glb", .49],
    headphones: ["Headphones", "over-ear-headphones.glb", .20],
    tablet: ["Design tablet", "tablet-computer.glb", .235],
    chair: ["Chair", "dining-chair.glb", .9],
    desk: ["Desk", "writing-table.glb", 1.08]
};

// Remap the finish while retaining the base texture's grain, normal maps and roughness.
const finishes = {
    laptop: { laptop_lod1: [0x5e7189, 0xc9d1dc, .84] },
    coffee: { crockery_1: [0x456689, 0xc8dbe8, .9] },
    sketchbook: { "Warm ivory satin cabinet enamel": [0x547799, 0xc6dbea, .83] },
    books: { books_stack_1: [0x3b5676, 0xccdceb, .57] },
    headphones: { headphones_lod1: [0x263e5a, 0xa0b8d0, .8] },
    backpack: {
        "Woven neutral fabric": [0x365273, 0x9cbbd5, .86],
        "Muted sage satin cabinet enamel": [0x53749a, 0xb2cae0, .91],
        "Charcoal fine-textured powdercoat": [0x263b56, 0x8aa4bd, .73]
    },
    chair: { dining_chair_1: [0x88796c, 0xeee1d0, .57] },
    desk: { long_table_1: [0x8e8178, 0xe7ddd3, .62] }
};

function refineFinish(material, [shadow, light, intensity]) {
    material.onBeforeCompile = (shader) => {
        shader.uniforms.finishShadow = { value: new Color(shadow) };
        shader.uniforms.finishLight = { value: new Color(light) };
        shader.uniforms.finishIntensity = { value: intensity };
        shader.fragmentShader = `
            uniform vec3 finishShadow;
            uniform vec3 finishLight;
            uniform float finishIntensity;
        ${shader.fragmentShader}`.replace("#include <map_fragment>", `
            #include <map_fragment>
            float lightness = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
            vec3 finish = mix(finishShadow, finishLight, sqrt(clamp(lightness, 0.0, 1.0)));
            diffuseColor.rgb = mix(diffuseColor.rgb, finish, finishIntensity);
        `);
    };
    material.customProgramCacheKey = () => "farah-object-finish";
}

export function makeFarahLoader(renderer) {
    return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(projectTranscoder(renderer, KTX2Loader));
}

const personalObjectCache = new Map();

async function preparePersonalObject(loader, id, definition) {
    const [displayName, filename, meterSize] = definition;
    const { scene } = await loader.loadAsync(assetURL(`props/${filename}`));
    const recolored = new Set();
    scene.traverse(node => {
        if (!node.isMesh) return;
        for (const material of [node.material].flat()) {
            const finish = finishes[id]?.[material.name];
            if (!finish || recolored.has(material)) continue;
            refineFinish(material, finish);
            recolored.add(material);
        }
    });
    const bounds = new Box3().setFromObject(scene);
    const center = bounds.getCenter(new Vector3());
    const size = bounds.getSize(new Vector3());
    const scale = meterSize / Math.max(size.x, size.y, size.z);
    scene.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);
    scene.scale.multiplyScalar(scale);
    const root = new Group();
    root.name = displayName;
    root.add(scene);
    root.userData.size = size.multiplyScalar(scale);
    return root;
}

export async function loadPersonalObject(loader, id, definition = personalObjects[id]) {
    const key = JSON.stringify([id, ...definition]);
    if (!personalObjectCache.has(key)) {
        personalObjectCache.set(key, preparePersonalObject(loader, id, definition).catch(error => {
            personalObjectCache.delete(key);
            throw error;
        }));
    }
    const template = await personalObjectCache.get(key);
    const prop = template.clone(true);
    const materials = new Map();
    function copy(material) {
        if (!materials.has(material)) {
            const clone = material.clone();
            clone.onBeforeCompile = material.onBeforeCompile;
            clone.customProgramCacheKey = material.customProgramCacheKey;
            materials.set(material, clone);
        }
        return materials.get(material);
    }
    prop.traverse(node => {
        if (node.isMesh) node.material = Array.isArray(node.material) ? node.material.map(copy) : copy(node.material);
    });
    return prop;
}

let sharedRig;

function batchOutfit(model) {
    const batches = new Map();
    model.traverse(mesh => {
        if (!mesh.isSkinnedMesh || !mesh.material.name?.startsWith("Farah • ") || mesh.material.transparent) return;
        const batch = batches.get(mesh.material);
        if (batch) batch.push(mesh);
        else batches.set(mesh.material, [mesh]);
    });
    for (const [first, ...parts] of batches.values()) {
        if (!parts.length || !parts.every(mesh => mesh.parent === first.parent && mesh.skeleton === first.skeleton &&
            mesh.matrix.equals(first.matrix) && mesh.bindMatrix.equals(first.bindMatrix))) continue;
        const geometry = mergeGeometries([first.geometry, ...parts.map(mesh => mesh.geometry)]);
        if (!geometry) continue;
        first.geometry = geometry;
        for (const mesh of parts) mesh.removeFromParent();
    }
}

async function prepareRig(loader) {
    const { scene: model, animations } = await loader.loadAsync(assetURL("farah-runtime.glb"))
        .catch(() => loader.loadAsync(assetURL("farah-motion.glb")));
    model.updateMatrixWorld(true);
    batchOutfit(model);
    model.position.y -= new Box3().setFromObject(model, true).min.y;
    const finished = new Set();
    model.traverse(node => {
        if (node.isSkinnedMesh) node.frustumCulled = false;
        if (!node.isMesh) return;
        for (const material of [node.material].flat()) {
            if (finished.has(material) || !/^Std_(Cornea|Eye_Occlusion|Tearline)_/.test(material.name)) continue;
            finished.add(material);
            if (material.name.startsWith("Std_Cornea")) {
                material.roughness = .39;
                material.clearcoat = .22;
                material.clearcoatRoughness = .24;
                material.specularIntensity = .24;
            } else {
                material.roughness = .76;
                material.opacity *= material.name.startsWith("Std_Eye_Occlusion") ? .78 : .84;
            }
        }
    });
    return { model, animations };
}

export async function loadFarah(loader, { reducedMotion = false } = {}) {
    sharedRig ??= prepareRig(loader).catch(error => {
        sharedRig = undefined;
        throw error;
    });
    const prepared = await sharedRig;
    const model = cloneRig(prepared.model);
    const { animations } = prepared;
    const mixer = new AnimationMixer(model);
    const clips = Object.fromEntries(animations.map(clip => [clip.name, clip]));
    const still = { Stand: .8, Wave: 1.64, Work: 1.48, Coffee: 2.53, Walk: .34, HeroDeskWork: .33 };
    let paused = reducedMotion;
    let selected;
    let fading;
    let blend = 0;

    function play(name, cut = false, { once = false } = {}) {
        const next = mixer.clipAction(clips[name]);
        const previous = selected;
        if (fading && fading !== previous) fading.stop();
        if (cut || paused) mixer.stopAllAction();
        next.clampWhenFinished = once;
        selected = next.reset().setLoop(once ? LoopOnce : LoopRepeat, once ? 1 : Infinity).play();
        fading = null;
        blend = 0;
        if (previous && previous !== next && !cut && !paused) {
            fading = previous;
            blend = .35;
            next.crossFadeFrom(previous, blend);
        }
        if (paused) next.time = still[name] ?? 0;
        mixer.update(0);
    }
    function update(elapsed) {
        if (paused) return false;
        mixer.update(elapsed);
        if (fading && (blend -= elapsed) <= 0) {
            fading.stop();
            fading = null;
        }
        return true;
    }
    function seek(seconds) {
        selected.time = MathUtils.euclideanModulo(seconds, selected.getClip().duration);
        mixer.update(0);
    }
    play("Stand", true);
    return { model, animations, coffeeSocket: model.getObjectByName("FarahCoffee"), play, update, seek,
        setPaused(value) { paused = value; } };
}

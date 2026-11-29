import * as T from "three";
import { loadFarah, loadPersonalObject, makeFarahLoader } from "../farah/character.js";
import { readFarahClip } from "../farah/read-clip.js";
import { contactShadow } from "../experience/landscape.js";

const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);

export async function createPortrait(canvas) {
    const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "low-power" });
    renderer.setClearColor(0,0);
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    const world = new T.Scene();
    const camera = new T.PerspectiveCamera(32,1,.03,25);
    const key = new T.DirectionalLight(0xfff2e6,2.21);
    key.position.set(-3.8,6.5,5.6);
    const sky = new T.DirectionalLight(0xc4dfff,1.13);
    sky.position.set(3.6,3,-3);
    world.add(key,sky,new T.HemisphereLight(0xf3f9ff,0xb7b8c0,1.78));
    const shadow = contactShadow(1.35,.76,.34);
    shadow.position.set(.035,-.004,.06);
    world.add(shadow);
    const loader = makeFarahLoader(renderer);
    let farah, clip, cup;
    try {
        [farah, cup, clip] = await Promise.all([
            loadFarah(loader), loadPersonalObject(loader, "coffee"),
            readFarahClip(new URL("./farah-coffee.bin", import.meta.url), "SkillsCoffee").catch(() => null)
        ]);
    } catch (error) {
        renderer.dispose();
        throw error;
    }
    const mixer = new T.AnimationMixer(farah.model);
    clip ??= farah.animations.find(action => action.name === "Coffee");
    const action = mixer.clipAction(clip).play();
    farah.coffeeSocket.add(cup);
    world.add(farah.model);
    const look = v(.01,.815,.025);
    farah.model.rotation.y = -.10;
    let narrow = false;
    return {
        resize(width,height) {
            camera.aspect = width / Math.max(height,1);
            narrow = width < 330;
            camera.updateProjectionMatrix();
            renderer.setPixelRatio(Math.min(devicePixelRatio,1.30,Math.sqrt(760000 / Math.max(1,width * height))));
            renderer.setSize(width,height,false);
        },
        render(clock, animated) {
            action.time = animated ? (clock + .30) % clip.duration : .58;
            mixer.update(0);
            const distance = Math.max(1, .405 / camera.aspect);
            camera.position.set(narrow ? .14 : .29, narrow ? 1.10 : 1.22, 3.32 * distance);
            camera.lookAt(look);
            renderer.render(world,camera);
        },
        dispose() { renderer.dispose(); }
    };
}

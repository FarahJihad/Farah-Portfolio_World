import * as T from "three";
import { loadFarah, loadPersonalObject, makeFarahLoader } from "../farah/character.js";
import { readFarahClip } from "../farah/read-clip.js";
import { contactShadow } from "../experience/landscape.js";
import { addCloudAccents } from "../experience/atmosphere.js";

const { smoothstep, lerp } = T.MathUtils;
const holdingArm = /^(?:FarahCoffee\.|CC_Base_R_(?:Clavicle|Upperarm|Forearm|Hand|Index|Mid|Ring|Pinky|Thumb))/;

export async function createContactScene(canvas) {
    const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "low-power" });
    renderer.setClearColor(0, 0);
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    const world = new T.Scene();
    const camera = new T.PerspectiveCamera(32, 1, .03, 25);
    const key = new T.DirectionalLight(0xfff2e6, 2.21);
    key.position.set(-3.8, 6.5, 5.6);
    const rim = new T.DirectionalLight(0xc4dfff, 1.13);
    rim.position.set(3.6, 3, -3);
    world.add(key, rim, new T.HemisphereLight(0xf3f9ff, 0xb7b8c0, 1.78));
    const shadow = contactShadow(1.35, .76, .34);
    world.add(shadow);
    const clouds = addCloudAccents(world, [[-.64, .26, -.36, 1.11, .29, .53], [.75, .17, .29, 1.04, .25, .39]]);

    const loader = makeFarahLoader(renderer);
    let farah, coffee, farewell, cup;
    try {
        [farah, coffee, farewell, cup] = await Promise.all([
            loadFarah(loader),
            readFarahClip(new URL("../skills/farah-coffee.bin", import.meta.url), "SkillsCoffee"),
            readFarahClip(new URL("./farah-farewell.bin", import.meta.url), "ContactFarewell"),
            loadPersonalObject(loader, "coffee")
        ]);
    } catch (error) {
        renderer.dispose();
        throw error;
    }

    const actor = farah.model;
    const mixer = new T.AnimationMixer(actor);
    const coffeePose = mixer.clipAction(coffee).play();
    const story = mixer.clipAction(new T.AnimationClip("Contact walk and farewell", farewell.duration,
        farewell.tracks.filter(track => !holdingArm.test(track.name)))).play();
    const carry = mixer.clipAction(new T.AnimationClip("Carry cup", coffee.duration,
        coffee.tracks.filter(track => holdingArm.test(track.name)))).play();
    farah.coffeeSocket.add(cup);
    world.add(actor);

    let width = 1;
    let height = 1;
    let compact = false;
    let startX = 0;
    let startY = 0;
    let startZ = 3.32;
    let startCameraX = .29;
    let startCameraY = 1.22;
    let endX = -.28;
    let endY = .01;

    function pose(progress, initialCoffeeTime) {
        const t = initialCoffeeTime % coffee.duration;
        const inSip = t >= .94 && t < 4.73;
        const finish = inSip ? 4.73 : t;
        const blend = smoothstep(progress, .112, .23);
        coffeePose.time = lerp(t, finish, smoothstep(progress, 0, .123));
        carry.time = finish;
        story.time = Math.min(farewell.duration - .002, farewell.duration * progress);
        coffeePose.setEffectiveWeight(1 - blend);
        carry.setEffectiveWeight(blend);
        story.setEffectiveWeight(blend);
        mixer.update(0);
    }

    return {
        resize(figure, source, panel) {
            width = Math.max(1, figure.clientWidth);
            height = Math.max(1, figure.clientHeight);
            const sourceWidth = source.clientWidth;
            const sourceHeight = Math.max(1, source.clientHeight);
            compact = matchMedia("(max-width: 780px)").matches;
            startX = (source.offsetLeft + sourceWidth / 2) / width - .5;
            startY = (source.offsetTop - figure.offsetTop + sourceHeight / 2) / height - .5;
            startZ = 3.32 * Math.max(1, .405 / (sourceWidth / sourceHeight)) * height / sourceHeight;
            startCameraX = sourceWidth < 330 ? .14 : .29;
            startCameraY = sourceWidth < 330 ? 1.10 : 1.22;
            endX = compact ? -.20 : -Math.min(.38, (panel.offsetWidth * .5 + Math.min(139, width * .132)) / width);
            endY = compact ? -.188 : .037;
            camera.aspect = width / height;
            camera.updateProjectionMatrix();
            renderer.setPixelRatio(Math.min(devicePixelRatio, compact ? 1.24 : 1.30, Math.sqrt(840000 / (width * height))));
            renderer.setSize(width, height, false);
        },
        render(progress, animated, initialCoffeeTime) {
            const p = animated ? progress : .997;
            const crossing = smoothstep(p, .155, .735);
            const turn = smoothstep(p, .13, .27) * (1 - smoothstep(p, .64, .76));
            const behind = smoothstep(p, .27, .52) * (1 - smoothstep(p, .60, .77));
            const finalTurn = smoothstep(p, .86, .99);
            const lift = compact ? smoothstep(p, .20, .65) : crossing;
            const finishDistance = compact ? Math.max(7.15, 2.68 / camera.aspect)
                : 3.86 + .93 * (1 - smoothstep(width, 780, 1100));
            const distance = lerp(startZ, finishDistance, lift);
            camera.position.set(lerp(startCameraX, .12, crossing), lerp(startCameraY, 1.12, crossing), distance);
            camera.lookAt(.01, .815, .025);
            const actorMove = (endX - startX) * 2 * Math.tan(T.MathUtils.degToRad(camera.fov * .5)) * camera.aspect * distance;
            const settling = smoothstep(p, .11, .23);
            actor.position.set(actorMove * crossing, -.05 * settling - .044 * turn, -.28 * behind);
            actor.rotation.y = -.10 - 1.12 * turn + .20 * finalTurn;
            camera.setViewOffset(width, height, -width * startX, -height * lerp(startY, endY, lift), width, height);
            pose(p, initialCoffeeTime);
            shadow.position.set(.035 + actor.position.x, -.004, .015 + actor.position.z);
            clouds(.17 * smoothstep(p, .35, .62), 1);
            renderer.render(world, camera);
        },
        dispose() {
            mixer.stopAllAction();
            mixer.uncacheRoot(actor);
            renderer.dispose();
        }
    };
}

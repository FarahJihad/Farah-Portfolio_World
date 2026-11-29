import * as T from "three";
import { loadFarah, makeFarahLoader } from "../farah/character.js";
import { addLandscape, contactShadow, pavement, trail } from "./landscape.js";
import { addStations, stationTimes } from "./stations.js";
import { addCloudAccents } from "./atmosphere.js";

export const stopTimes = stationTimes;
const point = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const ease = T.MathUtils.smoothstep;
const scale = .80;
const pace = normalize => .037 + normalize * .928;

function boundsFor(mesh) {
    const { min, max } = new T.Box3().setFromObject(mesh);
    return [min.x, max.x].flatMap(x => [min.y, max.y].flatMap(y => [min.z, max.z].map(z => point(x, y, z))));
}

export async function createJourney(canvas) {
    const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "low-power" });
    renderer.setClearColor(0, 0);
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.03;
    const world = new T.Scene();
    const camera = new T.OrthographicCamera(-4, 4, 3, -3, .1, 100);
    const sun = new T.DirectionalLight(0xffedda, 2.15);
    const bounce = new T.DirectionalLight(0xd3e8ff, .92);
    sun.position.set(-4, 8, 6);
    bounce.position.set(5, 4, -7);
    world.add(sun, bounce, new T.HemisphereLight(0xf3f9fd, 0xabab98, 1.54));
    const actor = new T.Group();
    actor.scale.setScalar(scale);
    const feet = contactShadow(.71, .54, .44);
    world.add(feet, actor);
    const loader = makeFarahLoader(renderer);
    let farah;
    try {
        farah = await loadFarah(loader);
    } catch (error) {
        renderer.dispose();
        throw error;
    }
    const revealPath = addLandscape(world);
    const stations = addStations(world);
    const clouds = addCloudAccents(world, [
        [-3.72,.38,.38,2.72,.68,.67], [-1.66,.42,-1.57,2.38,.63,.77], [.97,.32,1.63,2.57,.63,.47],
        [3.87,.35,-2.04,2.35,.66,.37]
    ]);
    actor.add(farah.model);
    world.updateMatrixWorld(true);
    let corners;
    const mixer = new T.AnimationMixer(farah.model);
    const walk = mixer.clipAction(farah.animations.find(clip => clip.name === "Walk")).play();
    const stand = mixer.clipAction(farah.animations.find(clip => clip.name === "Stand")).play();
    const facing = point();
    const projected = point();
    const look = point();
    const eye = point();
    const p = point();
    const length = trail.getLength();
    let width = 1;
    let height = 1;
    let compact = false;

    function project(worldPoint) {
        projected.copy(worldPoint).project(camera);
        return { x: (projected.x * .5 + .5) * width, y: (-projected.y * .5 + .5) * height };
    }

    return {
        resize(nextWidth, nextHeight) {
            width = Math.max(nextWidth, 1);
            height = Math.max(nextHeight, 1);
            compact = matchMedia("(max-width: 780px)").matches;
            for (const { sculpture, yaw } of stations) sculpture.rotation.y = yaw + (compact ? -.59 : .09);
            world.updateMatrixWorld(true);
            corners = stations.map(({ props }) => boundsFor(props));
            const aspect = width / height;
            const horizontal = compact ? Math.max(3.06, aspect * 3.94) : Math.max(5.86, aspect * 3.32);
            camera.left = -horizontal;
            camera.right = horizontal;
            camera.top = horizontal / aspect;
            camera.bottom = -camera.top;
            camera.updateProjectionMatrix();
            renderer.setPixelRatio(Math.min(devicePixelRatio, compact ? 1.24 : 1.42, Math.sqrt(1110000 / (width * height))));
            renderer.setSize(width, height, false);
        },
        render(progress, animated, arrival = 1) {
            const normalized = animated ? progress : .27;
            const travel = pace(normalized);
            const walkWeight = animated ? (.72 + .28 * ease(progress, 0, .043)) * (1 - ease(progress, .96, 1)) : 0;
            walk.time = (.14 + length * (travel - .037) / (.60 * scale) * 1.16) % walk.getClip().duration;
            stand.time = .80;
            walk.setEffectiveWeight(walkWeight);
            stand.setEffectiveWeight(1 - walkWeight);
            mixer.update(0);
            trail.getPointAt(travel, actor.position);
            trail.getTangentAt(travel, facing);
            actor.position.y = pavement - .007;
            actor.rotation.y = Math.atan2(facing.x, facing.z) - (1 - walkWeight) * .17;
            actor.visible = feet.visible = arrival > .73;
            feet.position.set(actor.position.x + .025, pavement + .005, actor.position.z);
            const pan = animated ? progress - .5 : 0;
            const glide = arrival < 1 ? 1 - arrival : 0;
            look.set((compact ? -.08 : -.18 + pan * .50) - glide * .46,
                compact ? .19 : .21, compact ? .04 : 0);
            eye.set(compact ? -10.55 + .60 * pan : .65 + 1.45 * pan, compact ? 10.6 : 9.45, compact ? 7.6 : 12);
            camera.position.copy(eye).add(look);
            camera.lookAt(look);
            revealPath(animated ? ease(arrival, .10, .88) : 1);
            clouds(.22 + .53 * (1 - ease(progress, .04, .53)) + .35 * ease(progress,.80,1), .28 + progress * .70);
            renderer.render(world, camera);
            const character = project(p.copy(actor.position).add(point(0, .86, 0)));
            const stops = stations.map(({ base }, i) => {
                const hull = corners[i].map(project);
                const left = Math.min(...hull.map(p => p.x)), right = Math.max(...hull.map(p => p.x));
                const top = Math.min(...hull.map(p => p.y)), bottom = Math.max(...hull.map(p => p.y));
                const center = project(base);
                const trailX = project(trail.getPointAt(stationTimes[i], p)).x;
                return { centerX: center.x, top, left, right, bottom,
                    labelShift: compact ? Math.sign(center.x - trailX) * 27 : 0 };
            });
            return { stops, character };
        },
        dispose() { renderer.dispose(); }
    };
}

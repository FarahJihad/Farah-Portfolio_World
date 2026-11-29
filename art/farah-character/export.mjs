import { writeFile } from "node:fs/promises";
import { createCanvas, Canvas, ImageData } from "@napi-rs/canvas";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { Scene, Group } from "three";
import { sculptCharacter } from "./sculpt.mjs";
import { buildRig, bakeCharacterMotions } from "./rig.mjs";

// The browser exporter uses the same canvas and Blob APIs during an offline build.
globalThis.HTMLCanvasElement = Canvas;
globalThis.ImageData = ImageData;
globalThis.document = { createElement: () => createCanvas(1, 1) };
globalThis.FileReader = class {
    readAsArrayBuffer(blob) {
        blob.arrayBuffer().then(buffer => setImmediate(() => {
            this.result = buffer;
            this.onloadend?.();
        }));
    }
};

const scene = new Scene();
const root = new Group();
root.name = "Farah";
scene.add(root);
const rig = buildRig(root);
const face = sculptCharacter(root, rig, createCanvas);
const animations = bakeCharacterMotions(rig, face);
const glb = await new GLTFExporter().parseAsync(scene, {
    binary: true,
    animations,
    maxTextureSize: 1024,
    onlyVisible: true
});
await writeFile(process.argv[2], Buffer.from(glb));

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { authorMotions } from "./motions.mjs";

const source = new URL("../../assets/", import.meta.url);
const assets = existsSync(new URL("vendor/three.module.js", source)) ? source : new URL("../../dist/assets/", import.meta.url);
const T = await import(new URL("vendor/three.module.js", assets).href);
const { workspace } = await import(new URL("farah/hero-layout.mjs", assets).href);
const { lap, departureLaptop } = await import(new URL("work/layout.mjs", assets).href);
const bytes = readFileSync(new URL("farah/farah-tailored.glb", assets));
const rig = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)));
const buffer = (array) => Buffer.from(array.buffer, array.byteOffset, array.byteLength);
const contact = process.argv.includes("--contact");
const departure = process.argv.includes("--departure");
const coffee = process.argv.includes("--skills-coffee");
const only = contact ? "ContactFarewell" : departure ? "WorkDeparture" : coffee ? "SkillsCoffee" : undefined;
const motions = authorMotions(T, rig, .129, workspace, { ...lap, departureLaptop }, only);
const files = {
    WorkSit: "work/farah-sitting.bin",
    WorkDeparture: "work/farah-departure.bin",
    SkillsPortrait: "skills/farah-portrait.bin",
    SkillsCoffee: "skills/farah-coffee.bin",
    ContactFarewell: "contact/farah-farewell.bin"
};
for (const motion of motions) {
    const tracks = motion.tracks.filter(({ target }) => motion.name === "SkillsCoffee" || rig.nodes[target.node].name !== "FarahCoffee").map(({ target, values }) => ({
        name: T.PropertyBinding.sanitizeNodeName(rig.nodes[target.node].name),
        size: target.path === "rotation" ? 4 : 3,
        values
    }));
    tracks.push({ name: "Object_9", size: 1, values: motion.expression });
    const length = motion.times.length;
    const description = Buffer.from(JSON.stringify({ length, tracks: tracks.map(({ name, size }) => ({ name, size })) }));
    const header = Buffer.alloc(4 + Math.ceil(description.length / 4) * 4);
    header.writeUInt32LE(description.length);
    description.copy(header, 4);
    writeFileSync(new URL(files[motion.name], assets),
        Buffer.concat([header, buffer(motion.times), ...tracks.map(({ values }) => buffer(values))]));
}

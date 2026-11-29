import { access, cp, lstat, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("../", import.meta.url)));
const output = join(root, "dist");
const authorAssets = new Set([
    "assets/farah/farah-tailored.glb", "assets/farah/farah-stylized.glb",
    "assets/farah/preview.css", "assets/farah/preview.js"
]);
const production = path => !authorAssets.has(relative(root, path).split(sep).join("/"));
const pages = [
    "index.html", "assets/3d-credits.html", "projects/masari/index.html",
    "projects/fixer/index.html", "projects/atc/index.html", "projects/pixi/index.html"
];

function inside(parent, child) {
    return child === parent || child.startsWith(parent + sep);
}

if (!inside(root, output) || output === root) throw new Error("Invalid output path.");
const existing = await lstat(output).catch(error => {
    if (error.code !== "ENOENT") throw error;
});
if (existing && (!existing.isDirectory() || existing.isSymbolicLink())) throw new Error("dist must be a directory.");
if (existing) await rm(output, { recursive: true });
await mkdir(output);
await Promise.all(["index.html", "style.css", "script.js", "assets", "projects"].map(name =>
    cp(join(root, name), join(output, name), { recursive: true, filter: production })));
await writeFile(join(output, ".nojekyll"), "");

const siteUrl = new URL("https://example.test/Farah-Portfolio_World/");
for (const page of pages) {
    const markup = await readFile(join(output, page), "utf8");
    for (const [, target] of markup.matchAll(/\b(?:href|src)="([^"]+)"/g)) {
        const url = new URL(target, new URL(page, siteUrl));
        if (url.origin !== siteUrl.origin) continue;
        if (!url.pathname.startsWith(siteUrl.pathname)) throw new Error(`Unscoped path in ${page}: ${target}`);
        let file = url.pathname.slice(siteUrl.pathname.length);
        if (!file || file.endsWith("/")) file += "index.html";
        await access(join(output, decodeURIComponent(file))).catch(() => {
            throw new Error(`Missing asset or page in ${page}: ${target}`);
        });
    }
}
console.log("Built dist/ and verified the homepage, four case-study routes, and asset credits.");

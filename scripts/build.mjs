import { access, cp, lstat, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { join, posix, relative, resolve, sep } from "node:path";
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
const immutable = new Set();

// Preserve the original cascade while avoiding a separate render-blocking request for every chapter.
async function bundleStyles(page, markup) {
    const tags = [...markup.matchAll(/<link rel="stylesheet" href="([^"\n]+)">/g)];
    if (tags.length < 2) return markup;
    const sheets = await Promise.all(tags.map(async ([, href]) => {
        const path = posix.normalize(posix.join(posix.dirname(page), href));
        const css = await readFile(join(output, path), "utf8");
        return css.replace(/url\(\s*(["']?)([^"'()]+)\1\s*\)/g, (match, quote, source) => {
            if (/^(?:[a-z]+:|\/|#)/i.test(source)) return match;
            return `url("${posix.relative("assets", posix.join(posix.dirname(path), source.trim()))}")`;
        });
    }));
    const content = sheets.join("\n");
    const revision = createHash("sha256").update(content).digest("hex").slice(0, 12);
    const name = `assets/${page === "index.html" ? "home" : "case"}.${revision}.css`;
    immutable.add(name);
    await writeFile(join(output, name), content);
    const path = posix.relative(posix.dirname(page), name);
    const combined = markup.replace(tags[0][0], `<link rel="stylesheet" href="${path}">`);
    return tags.slice(1).reduce((html, [tag]) => html.replace(tag, ""), combined);
}

const siteUrl = new URL("https://example.test/Farah-Portfolio_World/");
for (const page of pages) {
    const original = await readFile(join(output, page), "utf8");
    const markup = await bundleStyles(page, original);
    if (markup !== original) await writeFile(join(output, page), markup);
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

// Cloudflare uses this file for browser caching. GitHub Pages retains its CDN cache policy.
await writeFile(join(output, "_headers"), [
    "/assets/*.glb\n  Cache-Control: public, max-age=3600",
    "/assets/farah/fonts/*\n  Cache-Control: public, max-age=3600",
    ...[...immutable].map(path => `/${path}\n  Cache-Control: public, max-age=31536000, immutable`),
    ""
].join("\n\n"));
console.log("Built dist/ and verified the homepage, four case-study routes, and asset credits.");

import { createServer } from "node:http";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const { values } = parseArgs({ options: {
    production: { type: "boolean" },
    base: { type: "string", default: "/" },
    port: { type: "string", default: "4242" }
} });
const root = resolve(fileURLToPath(new URL(values.production ? "../dist/" : "../", import.meta.url)));
const base = new URL(values.base, "http://127.0.0.1").pathname.replace(/\/?$/, "/");
const types = {
    ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".mjs": "text/javascript",
    ".json": "application/json", ".txt": "text/plain", ".svg": "image/svg+xml", ".png": "image/png",
    ".webp": "image/webp", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".woff2": "font/woff2",
    ".wasm": "application/wasm", ".glb": "model/gltf-binary"
};

createServer(async (request, response) => {
    if (!["GET", "HEAD"].includes(request.method)) {
        response.writeHead(405, { Allow: "GET, HEAD" }).end();
        return;
    }
    try {
        const url = new URL(request.url, "http://127.0.0.1");
        if (!url.pathname.startsWith(base)) throw new Error("Outside the site base.");
        const path = decodeURIComponent(url.pathname.slice(base.length));
        if (path && !/^(?:index\.html|style\.css|script\.js|farah-preview\.html|(?:assets|projects)(?:\/|$))/.test(path)) {
            throw new Error("Outside the public source.");
        }
        let file = resolve(root, path);
        if (file !== root && !file.startsWith(root + sep)) throw new Error("Outside the site folder.");
        let info = await stat(file);
        if (info.isDirectory()) {
            if (!url.pathname.endsWith("/")) {
                response.writeHead(308, { Location: url.pathname + "/" + url.search }).end();
                return;
            }
            file = join(file, "index.html");
            info = await stat(file);
        }
        if (!info.isFile()) throw new Error("Not a file.");
        response.writeHead(200, {
            "Content-Type": types[extname(file)] ?? "application/octet-stream",
            "Content-Length": info.size,
            "Cache-Control": "no-cache"
        });
        if (request.method === "HEAD") response.end();
        else createReadStream(file).pipe(response);
    } catch {
        response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("Page or asset missing.");
    }
}).listen(Number(values.port), "127.0.0.1", () =>
    console.log(`Portfolio preview at http://127.0.0.1:${values.port}${base}`));

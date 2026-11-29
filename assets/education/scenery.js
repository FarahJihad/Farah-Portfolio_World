import * as T from "three";

export const ease = T.MathUtils.smoothstep;
export const point = (x, y, z) => new T.Vector3(x, y, z);
const source = filename => new URL(filename, import.meta.url).href;
const finish = (color, roughness = .82) => new T.MeshStandardMaterial({ color, roughness });

function surface(width, height, painter) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    painter(canvas.getContext("2d"), width, height);
    const texture = new T.CanvasTexture(canvas);
    texture.colorSpace = T.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
}

function mesh(parent, geometry, material, x = 0, y = 0, z = 0) {
    const item = new T.Mesh(geometry, material);
    item.position.set(x, y, z);
    item.castShadow = !material.transparent;
    item.receiveShadow = true;
    parent.add(item);
    return item;
}

function box(parent, dims, material, x, y, z) {
    return mesh(parent, new T.BoxGeometry(...dims), material, x, y, z);
}

export function addShadows(object) {
    object.traverse(node => {
        if (!node.isMesh || node.userData.unlit) return;
        const translucent = [node.material].flat().some(mat => mat.transparent || mat.alphaTest > 0);
        node.castShadow = !translucent;
        node.receiveShadow = true;
    });
}

function model(loader, path) {
    return loader.loadAsync(source(path)).then(gltf => gltf.scene);
}

function put(parent, item, x, y, z, scale = 1, yaw = 0) {
    const node = item.clone(true);
    node.position.set(x, y, z);
    node.scale.setScalar(scale);
    node.rotation.y = yaw;
    parent.add(node);
    return node;
}

function softFloor(parent, { x = 0, z = 0, width, depth, y = 0, color = 0xe5e3db }) {
    const alphaMap = surface(256, 256, (ctx) => {
        const gradient = ctx.createRadialGradient(128, 128, 30, 128, 128, 127);
        gradient.addColorStop(0, "#fff");
        gradient.addColorStop(.56, "#fff");
        gradient.addColorStop(.82, "#777");
        gradient.addColorStop(1, "#000");
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, 256, 256);
    });
    alphaMap.colorSpace = T.NoColorSpace;
    const floor = mesh(parent, new T.PlaneGeometry(width, depth),
        new T.MeshStandardMaterial({ color, alphaMap, transparent: true, depthWrite: false, roughness: .95 }),
        x, y, z);
    floor.rotation.x = -Math.PI / 2;
    floor.castShadow = false;
    return floor;
}

function groundWash(parent, x, z, width, depth, strength) {
    const map = surface(128, 128, (ctx) => {
        const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
        gradient.addColorStop(0, `rgba(49, 72, 100, ${strength})`);
        gradient.addColorStop(.56, `rgba(56, 84, 112, ${strength * .55})`);
        gradient.addColorStop(1, "rgba(56, 84, 112, 0)");
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, 128, 128);
    });
    const plane = mesh(parent, new T.PlaneGeometry(width, depth),
        new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }), x, -.012, z);
    plane.rotation.x = -Math.PI / 2;
}

function paving() {
    const map = surface(256, 256, (ctx, w, h) => {
        ctx.fillStyle = "#aaa8a0";
        ctx.fillRect(0, 0, w, h);
        for (let row = 0; row < 4; row++) {
            for (let col = -1; col < 5; col++) {
                const base = [226, 221, 211, 218, 223, 215][(row * 7 + col + 6) % 6];
                ctx.fillStyle = `rgb(${base},${base - 5},${base - 13})`;
                ctx.fillRect(col * 64 + (row % 2) * 32, row * 64, 63.3, 63.3);
            }
        }
        let seed = 527;
        for (let i = 0; i < 4500; i++) {
            seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
            ctx.fillStyle = i % 3 ? "#ffffff26" : "#584c422c";
            ctx.fillRect((seed >>> 24) % 256, (seed >>> 15) % 256, 1, 1);
        }
    });
    map.wrapS = map.wrapT = T.RepeatWrapping;
    return map;
}

function stonePath(parent, map, width, depth, x, z, angle = 0) {
    const tile = map.clone();
    tile.repeat.set(width * .95, depth * .95);
    const path = mesh(parent, new T.PlaneGeometry(width, depth),
        new T.MeshStandardMaterial({ map: tile, roughness: .86 }), x, .048, z);
    path.rotation.set(-Math.PI / 2, 0, angle);
    path.castShadow = false;
}

function campusSign(parent) {
    const map = surface(1280, 370, (ctx, w, h) => {
        ctx.fillStyle = "#dfeaf0";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "#678da7";
        ctx.fillRect(0, 0, 21, h);
        ctx.fillStyle = "#21465d";
        ctx.textBaseline = "middle";
        ctx.textAlign = "center";
        ctx.font = "bold 105px Arial";
        ctx.fillText("جامعة جدة", w / 2, 126);
        ctx.font = '650 77px "DM Sans", Arial';
        ctx.fillText("University of Jeddah", w / 2, 254);
    });
    const marker = new T.Group();
    marker.position.set(2.06, .047, .80);
    marker.rotation.y = .06;
    parent.add(marker);
    box(marker, [1.54, .144, .23], finish(0xbbbaaf), 0, .071, 0);
    box(marker, [1.45, .418, .114], finish(0x8ca6b2), 0, .358, 0);
    const sign = mesh(marker, new T.PlaneGeometry(1.393, .401),
        new T.MeshBasicMaterial({ map, toneMapped: false }), 0, .362, .0585);
    sign.userData.unlit = true;
    sign.castShadow = false;
}

export async function buildCampus(loader, parent) {
    const [campus, palm, tree] = await Promise.all([
        model(loader, "campus-hall.glb"), model(loader, "../masari/palm.glb"), model(loader, "../masari/tree.glb")
    ]);
    const hall = put(parent, campus, 2.08, .036, -3.28, .325);
    hall.traverse(node => {
        if (!node.isMesh) return;
        const name = node.material.name;
        if (/fence|asphalt|court_blue|white_line/.test(name)) node.visible = false;
        if (/orange_paint|accent_school/.test(name)) {
            node.material = node.material.clone();
            node.material.map = null;
            node.material.color.set(name === "orange_paint" ? 0x8d9eae : 0x6e879b);
        }
    });
    // The adjacent wing borrows the same stone and window details from the main hall.
    const wing = campus.getObjectByName("classrooms").clone(true);
    const shell = new T.Group();
    shell.add(wing);
    wing.position.set(0, 4.14, 0);
    put(parent, shell, -3.59, .036, -2.27, .201, Math.PI * .5);

    softFloor(parent, { x: 1.06, z: -.48, width: 22, depth: 16, y: .006, color: 0xdeddd0 });
    const tiles = paving();
    stonePath(parent, tiles, 1.74, 6.18, .68, 2.23, -.97);
    stonePath(parent, tiles, 8.95, 1.79, 1.22, .08);
    for (const [x, z, scale, yaw] of [[-2.68, 1.25, .165, .5], [2.73, 1.15, .186, -.7], [4.27, .70, .158, 1.2]]) {
        put(parent, palm, x, .043, z, scale, yaw);
    }
    for (const [x, z, scale, yaw] of [[-2.73, 2.85, .34, .6], [3.72, 2.10, .32, 2.2], [5.07, -.35, .33, -.2]]) {
        put(parent, tree, x, .045, z, scale, yaw).getObjectByName("apples_lod2")?.removeFromParent();
    }
    const planter = finish(0xb8b1a6);
    const fill = finish(0x919c78);
    for (const [x, z] of [[-2.6, 1.79], [3.00, .30]]) {
        box(parent, [.96, .121, .68], planter, x, .068, z);
        box(parent, [.83, .018, .553], fill, x, .129, z);
    }
    campusSign(parent);
    addShadows(parent);
    const walk = new T.CatmullRomCurve3([
        point(-1.88, .048, 3.94), point(-.41, .048, 3.10), point(1.11, .048, 2.10),
        point(2.59, .048, 1.31), point(3.66, .048, .53), point(3.91, .048, -.43)
    ]);
    return { walk };
}

function trimFaces(object, include) {
    object.updateWorldMatrix(true, true);
    object.traverse(piece => {
        if (!piece.isMesh) return;
        const geometry = piece.geometry.clone();
        const positions = geometry.getAttribute("position");
        const index = geometry.getIndex();
        const length = index?.count ?? positions.count;
        const centre = point(0, 0, 0);
        const corner = point(0, 0, 0);
        const keep = [];
        for (let i = 0; i < length; i += 3) {
            const face = index ? [index.getX(i), index.getX(i + 1), index.getX(i + 2)] : [i, i + 1, i + 2];
            centre.set(0, 0, 0);
            for (const vertex of face) centre.add(corner.fromBufferAttribute(positions, vertex).applyMatrix4(piece.matrixWorld));
            centre.multiplyScalar(1 / 3);
            if (include(centre)) keep.push(...face);
        }
        geometry.setIndex(keep);
        piece.geometry = geometry;
    });
}

function screenUV(screen) {
    const geometry = screen.geometry.clone();
    const position = geometry.getAttribute("position");
    const bounds = new T.Box3().setFromBufferAttribute(position);
    const size = bounds.getSize(point(0, 0, 0));
    const coordinates = [];
    for (let i = 0; i < position.count; i++) {
        coordinates.push((position.getX(i) - bounds.min.x) / size.x,
            (position.getY(i) - bounds.min.y) / size.y);
    }
    geometry.setAttribute("uv", new T.Float32BufferAttribute(coordinates, 2));
    screen.geometry = geometry;
}

export async function buildLab(loader, parent, chair, academic) {
    const [room, workstation] = await Promise.all([
        model(loader, "laboratory.glb"), model(loader, "workstation.glb")
    ]);
    const deskMaterial = workstation.getObjectByName("office-desk_mesh").material;
    deskMaterial.color.multiply(new T.Color(0xeaf1fb));
    deskMaterial.roughness = .81;
    chair.traverse(node => {
        if (!node.isMesh) return;
        for (const material of [node.material].flat()) {
            material.roughness = .86;
            material.metalness = 0;
        }
    });
    for (const name of ["bags_bin", "ceiling", "chairs", "desks", "door", "wall_front"]) {
        room.getObjectByName(name)?.removeFromParent();
    }
    trimFaces(room.getObjectByName("shell"), p => p.y < .115 || p.z < -3.65 || p.x < -3.67);
    const shelves = room.getObjectByName("shelves");
    shelves.rotation.y = Math.PI / 2;
    shelves.position.x = 1.18;
    shelves.position.z = -3.58;
    room.scale.set(.70, .83, .69);
    room.position.set(0, -.012, -.11);
    parent.add(room);

    const screenMat = new T.MeshBasicMaterial({ map: academic.texture, toneMapped: false });
    // Reversed desk axis. The authored keycaps land within Farah's original typing reach.
    const studentDesk = workstation.clone(true);
    // The source meshes the lamp and workstation together. Keep the monitor's
    // rear housing and remove the lamp shade that projects over the display.
    trimFaces(studentDesk.getObjectByName("office-desk_mesh"), p =>
        p.y < .742 || (Math.abs(p.x) <= .304 && (p.y < .824 || p.z < -.15)));
    const activeDesk = put(parent, studentDesk, -.1085, .002, .345, 1, Math.PI);
    const activeScreen = activeDesk.getObjectByName("screen");
    screenUV(activeScreen);
    activeScreen.material = screenMat;
    activeScreen.userData.unlit = true;

    put(parent, chair, .004, 0, -.237);
    const extraMonitor = new T.MeshBasicMaterial({ color: 0x455975, toneMapped: false });
    for (const [x, z] of [[-1.65, .50], [1.52, -.65], [-.76, -1.68]]) {
        const desk = put(parent, workstation, x, .002, z, .92, Math.PI);
        const screen = desk.getObjectByName("screen");
        screen.material = extraMonitor;
        screen.userData.unlit = true;
        put(parent, chair, x + .13, .003, z - .65, .93);
    }
    addShadows(parent);
    parent.updateWorldMatrix(true, true);
    const center = activeScreen.getWorldPosition(point(0, 0, 0));
    return { screen: center };
}

function normalizeBook(parts, width, height, depth, coat) {
    const holder = new T.Group();
    for (const part of parts) {
        const element = part.clone(true);
        if (/cover|spine/.test(part.name)) {
            element.material = element.material.clone();
            element.material.color.set(coat);
            element.material.map = null;
            element.material.roughness = .81;
        }
        holder.add(element);
    }
    const body = new T.Group();
    body.add(holder);
    holder.rotation.y = Math.PI / 2;
    const bounds = new T.Box3().setFromObject(holder);
    const size = bounds.getSize(point(0, 0, 0));
    const center = bounds.getCenter(point(0, 0, 0));
    holder.position.set(-center.x, -bounds.min.y, -center.z);
    body.scale.set(width / size.x, height / size.y, depth / size.z);
    const group = new T.Group();
    group.add(body);
    return group;
}

function dressSpine(parent, title, width, height, depth, dark) {
    const texture = surface(1024, 196, (ctx) => {
        const ink = dark ? "#e4d9bb" : "#334e65";
        ctx.fillStyle = ink;
        ctx.globalAlpha = .48;
        ctx.fillRect(48, 24, 928, 2);
        ctx.fillRect(48, 172, 928, 2);
        ctx.fillRect(84, 33, 3, 130);
        ctx.fillRect(935, 33, 3, 130);
        ctx.globalAlpha = 1;
        ctx.font = '550 51px "DM Sans", Arial';
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(title, 512, 102);
    });
    const stamped = mesh(parent, new T.PlaneGeometry(width * .91, height * .70),
        new T.MeshStandardMaterial({ map: texture, transparent: true, roughness: .88, depthWrite: false }),
        0, height * .50, depth * .5 + .0012);
    stamped.castShadow = false;
}

export async function buildBooks(loader, parent) {
    const volume = await model(loader, "textbooks.glb");
    const sets = ["Lower", "Middle", "Upper"].map(prefix =>
        volume.getObjectsByProperty("isMesh", true).filter(mesh => mesh.name.startsWith(prefix)));
    const specs = [
        [.02, .00, 1.96, .245, 1.16, .035, 0x4f6680, "Foundations", true],
        [-.05, .024, 1.85, .207, 1.09, -.081, 0x829db3, "Design", false],
        [.05, -.008, 1.73, .226, 1.03, .092, 0x627c91, "Development", true],
        [.01, .030, 1.61, .173, .97, -.036, 0xc5d4e0, "Software Engineering", false]
    ];
    let top = .005;
    const stacks = specs.map(([x, z, width, height, depth, yaw, color, title, dark], i) => {
        const object = normalizeBook(sets[i % sets.length], width, height, depth, color);
        dressSpine(object, title, width, height, depth, dark);
        parent.add(object);
        const base = top;
        top += height;
        return { object, x, z, base, yaw };
    });
    groundWash(parent, .05, .07, 3.48, 2.70, .26);
    addShadows(parent);
    return { stacks, top };
}

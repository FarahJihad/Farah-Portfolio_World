import * as T from "three";

const v = (x, y, z) => new T.Vector3(x, y, z);
export const trail = new T.CatmullRomCurve3([
    v(-5, 0, 1.12), v(-3.82, 0, 1.37), v(-2.62, 0, .93), v(-1.28, 0, .57),
    v(.04, 0, .67), v(1.29, 0, -.06), v(2.60, 0, -.14), v(3.66, 0, -.66), v(4.99, 0, -1.19)
]);
export const pavement = .052;

function surfaceTexture(size, draw) {
    const tile = Object.assign(document.createElement("canvas"), { width: size, height: size });
    draw(tile.getContext("2d"));
    const texture = new T.CanvasTexture(tile);
    texture.colorSpace = T.SRGBColorSpace;
    return texture;
}

function stoneTexture(warm) {
    const texture = surfaceTexture(320, ink => {
        const tones = warm ? ["#b8a18a", "#c1aa8f", "#c4af96", "#c8b39a", "#bba48d"] :
            ["#dce4e9", "#dfe6e9", "#d8e0e5", "#e3e8ea", "#dae1e6"];
        for (let row = 0; row < 10; row++) {
            ink.fillStyle = tones[(row * 3) % tones.length];
            ink.fillRect(0, row * 32, 320, 32);
            ink.fillStyle = warm ? "#6a51403b" : "#9baab925";
            ink.fillRect(0, row * 32, 320, 1);
        }
        for (let i = 0; i < 4300; i++) {
            ink.fillStyle = i % 3 ? "#526a7d0a" : "#ffffff23";
            ink.fillRect((i * 17.29) % 320, (i * 53.13) % 320, 1 + i % 2, 1);
        }
    });
    texture.wrapS = texture.wrapT = T.RepeatWrapping;
    texture.anisotropy = 4;
    return texture;
}

function ribbon(curve, radius, lengthRepeat, height, offset) {
    const points = [], uvs = [], indices = [];
    const samples = lengthRepeat > 2 ? 126 : 45;
    for (let i = 0; i <= samples; i++) {
        const q = i / samples;
        const p = curve.getPointAt(q);
        const f = curve.getTangentAt(q);
        const taper = Math.pow(Math.sin(Math.PI * q), .32);
        const left = (.62 + .38 * taper) * (radius + offset);
        const right = (.62 + .38 * taper) * (-radius + offset);
        points.push(p.x + left * f.z, height, p.z - left * f.x, p.x + right * f.z, height, p.z - right * f.x);
        uvs.push(0, q * lengthRepeat, 1, q * lengthRepeat);
        const a = i * 2;
        if (i < samples) indices.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position", new T.Float32BufferAttribute(points, 3));
    geometry.setAttribute("uv", new T.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return geometry;
}

export function makePaving(curve, radius, lengthRepeat, height = pavement, warm = false) {
    const finish = new T.MeshStandardMaterial({ map: stoneTexture(warm), roughness: .88, side: T.DoubleSide });
    return new T.Mesh(ribbon(curve, radius, lengthRepeat, height, 0), finish);
}

function ground() {
    const positions = [], colors = [], indices = [];
    const rings = 18, slices = 88;
    const ashBlue = new T.Color(0xafc3ce);
    const silver = new T.Color(0xc8d7d6);
    const rim = new T.Color(0xe0eaf0);
    const tint = new T.Color();
    for (let j = 0; j <= rings; j++) {
        const ratio = j / rings;
        for (let i = 0; i <= slices; i++) {
            const angle = i / slices * Math.PI * 2;
            const variation = 1 + .070 * Math.sin(angle * 3 + .3) + .067 * Math.cos(angle * 5);
            const x = Math.cos(angle) * ratio * variation * 6.08;
            const z = Math.sin(angle) * ratio * variation * 2.63 - .20 * x;
            const y = -.014 + Math.cos(x * 1.1 + z * 1.4) * .028 * ratio - .13 * Math.pow(ratio, 6);
            positions.push(x, y, z);
            tint.copy(ashBlue).lerp(silver, .36 + .29 * Math.sin(x + z * 1.4)).lerp(rim, T.MathUtils.smoothstep(ratio, .73, 1));
            colors.push(tint.r, tint.g, tint.b, .94 * (1 - T.MathUtils.smoothstep(ratio, .70, 1)));
            const p = j * (slices + 1) + i;
            if (j < rings && i < slices) indices.push(p, p + 1, p + slices + 1, p + 1, p + slices + 2, p + slices + 1);
        }
    }
    const mesh = new T.BufferGeometry();
    mesh.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
    mesh.setAttribute("color", new T.Float32BufferAttribute(colors, 4));
    mesh.setIndex(indices);
    mesh.computeVertexNormals();
    return new T.Mesh(mesh, new T.MeshStandardMaterial({ roughness: 1, transparent: true, vertexColors: true, side: T.DoubleSide }));
}

export function contactShadow(width, height, strength) {
    const map = surfaceTexture(96, ink => {
        const falloff = ink.createRadialGradient(48, 48, 2, 48, 48, 47);
        falloff.addColorStop(0, "rgba(36,55,75," + strength + ")");
        falloff.addColorStop(.53, "rgba(57,78,101," + strength * .43 + ")");
        falloff.addColorStop(1, "rgba(57,78,101,0)");
        ink.fillStyle = falloff;
        ink.fillRect(0, 0, 96, 96);
    });
    const mesh = new T.Mesh(new T.PlaneGeometry(width, height),
        new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.renderOrder = 2;
    return mesh;
}

function contour(offset, start, length) {
    const points = [];
    for (let i = 0; i <= 66; i++) {
        const t = start + i / 66 * length;
        const p = trail.getPointAt(t), f = trail.getTangentAt(t);
        const shift = offset * (.72 + .28 * Math.sin(t * Math.PI)) + .05 * Math.sin(t * 11);
        points.push(v(p.x - f.z * shift, .02, p.z + f.x * shift));
    }
    return new T.Line(new T.BufferGeometry().setFromPoints(points),
        new T.LineBasicMaterial({ color: offset < 0 ? 0x8ca9bd : 0xa1b5c4, opacity: .31, transparent: true }));
}

export function addLandscape(world) {
    const edge = new T.MeshStandardMaterial({ color: 0x9a816f, roughness: .78, side: T.DoubleSide });
    const path = new T.Group();
    path.add(makePaving(trail, .56, 3.2, pavement, true),
        new T.Mesh(ribbon(trail, .60, 3.2, pavement - .012, 0), edge));
    const bevel = new T.MeshStandardMaterial({ color: 0xd5c4ae, roughness: .61, side: T.DoubleSide });
    for (const offset of [-.485, .485]) {
        path.add(new T.Mesh(ribbon(trail, .013, 3.2, pavement + .002, offset), bevel));
    }
    for (const [offset, start, length] of [[-1.18,.04,.655],[-1.35,.07,.572],[1.27,.31,.65],[1.44,.34,.584]]) {
        world.add(contour(offset, start, length));
    }
    world.add(ground(), path);
    const materials = new Set(path.children.map(mesh => mesh.material));
    return (opacity) => {
        for (const material of materials) {
            const faded = opacity < .995;
            if (material.transparent !== faded) {
                material.transparent = faded;
                material.depthWrite = !faded;
                material.needsUpdate = true;
            }
            material.opacity = opacity;
        }
    };
}

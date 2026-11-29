import * as T from "three";

function cloudTexture() {
    const tile = Object.assign(document.createElement("canvas"), { width: 256, height: 120 });
    const ink = tile.getContext("2d");
    const lobes = [
        [53, 72, 40, .56], [94, 58, 51, .85], [133, 45, 46, .88],
        [168, 67, 46, .72], [204, 73, 37, .54], [126, 77, 39, .58]
    ];
    for (const [x, y, radius, opacity] of lobes) {
        const bloom = ink.createRadialGradient(x, y - radius * .16, 3, x, y, radius);
        bloom.addColorStop(0, "rgba(252,254,255," + opacity + ")");
        bloom.addColorStop(.43, "rgba(243,249,254," + opacity * .81 + ")");
        bloom.addColorStop(.72, "rgba(220,234,246," + opacity * .28 + ")");
        bloom.addColorStop(1, "rgba(212,229,243,0)");
        ink.fillStyle = bloom;
        ink.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    }
    const texture = new T.CanvasTexture(tile);
    texture.colorSpace = T.SRGBColorSpace;
    return texture;
}

export function addCloudAccents(world, locations) {
    const map = cloudTexture();
    const clouds = locations.map(([x, y, z, width, height, strength]) => {
        const material = new T.SpriteMaterial({ map, depthWrite: false, transparent: true, toneMapped: false });
        const cloud = new T.Sprite(material);
        cloud.scale.set(width, height, 1);
        cloud.position.set(x, y, z);
        cloud.visible = false;
        world.add(cloud);
        return { cloud, x, y, strength };
    });
    return (amount, progress) => {
        for (const [i, { cloud, x, y, strength }] of clouds.entries()) {
            cloud.visible = amount > .008;
            cloud.material.opacity = amount * strength;
            cloud.position.x = x + (.27 + i * .10) * progress * (i % 2 ? 1 : -1);
            cloud.position.y = y + .072 * progress;
        }
    };
}

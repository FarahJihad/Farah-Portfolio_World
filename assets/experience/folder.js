import * as T from "three";
import { folder } from "../work/layout.mjs";

function coverShape(width, height, tab = false) {
    const x = width / 2;
    const y = height / 2;
    const r = .011;
    const top = tab ? y - .026 : y;
    const shape = new T.Shape();
    shape.moveTo(-x + r, -y);
    shape.lineTo(x - r, -y);
    shape.quadraticCurveTo(x, -y, x, -y + r);
    shape.lineTo(x, top - r);
    shape.quadraticCurveTo(x, top, x - r, top);
    if (tab) {
        shape.lineTo(-x + width * .39, top);
        shape.bezierCurveTo(-x + width * .34, top, -x + width * .33, y, -x + width * .28, y);
        shape.lineTo(-x + r, y);
    } else shape.lineTo(-x + r, top);
    shape.quadraticCurveTo(-x, y, -x, y - r);
    shape.lineTo(-x, -y + r);
    shape.quadraticCurveTo(-x, -y, -x + r, -y);
    return shape;
}

function pocketInk() {
    const canvas = Object.assign(document.createElement("canvas"), { width: 768, height: 470 });
    const ink = canvas.getContext("2d");
    const bookcloth = ink.createLinearGradient(30, 0, 730, 510);
    bookcloth.addColorStop(0, "#43759d");
    bookcloth.addColorStop(1, "#274e76");
    ink.fillStyle = bookcloth;
    ink.fillRect(0, 0, canvas.width, canvas.height);
    ink.fillStyle = "#cfe9ff0e";
    for (let x = 0; x < canvas.width; x += 4) ink.fillRect(x, 0, 1, canvas.height);
    function setType() {
        ink.fillStyle = bookcloth;
        ink.fillRect(22, 317, 724, 130);
        ink.textBaseline = "middle";
        ink.fillStyle = "#f2f7fb";
        ink.font = '600 45px "DM Sans", system-ui, sans-serif';
        ink.fillText("Experience archive", 44, 373);
        ink.fillStyle = "#d5e4f3";
        ink.font = '550 24px "Pixelify Sans", monospace';
        ink.textAlign = "right";
        ink.fillText("2024–2026", 725, 423);
        ink.textAlign = "left";
    }
    setType();
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    document.fonts?.ready.then(() => { setType(); map.needsUpdate = true; });
    return map;
}

export function makeArchiveFolder() {
    const { width, height, depth } = folder;
    const object = new T.Group();
    const board = (shape, thickness, color, x, y, z, parent = object) => {
        const mesh = new T.Mesh(new T.ExtrudeGeometry(shape, {
            depth: thickness, bevelEnabled: true, bevelSize: .0016, bevelThickness: .0014, bevelSegments: 2, curveSegments: 6
        }), new T.MeshStandardMaterial({ color, roughness: .79 }));
        mesh.position.set(x, y, z);
        parent.add(mesh);
    };
    board(coverShape(width, height, true), .0025, 0x789dbb, 0, 0, -depth / 2);
    for (let i = 0; i < 4; i++) {
        board(coverShape(width - .019 - i * .001, height - .031), .0018,
            i % 2 ? 0xebece7 : 0xf5f4ea, .0025, -.003 + i * .001, -.005 + i * .0026);
    }
    const coverHeight = height - .038;
    const coverZ = depth / 2;
    const cover = new T.Group();
    const hingeY = -.017 - coverHeight / 2;
    cover.position.set(0, hingeY, coverZ);
    object.add(cover);
    board(coverShape(width, coverHeight), .0026, 0x355d84, 0, coverHeight / 2, 0, cover);
    const plane = new T.ShapeGeometry(coverShape(width, coverHeight), 12);
    const uv = plane.getAttribute("uv");
    const positions = plane.getAttribute("position");
    for (let i = 0; i < positions.count; i++) {
        uv.setXY(i, positions.getX(i) / width + .5, positions.getY(i) / coverHeight + .5);
    }
    const print = new T.Mesh(plane, new T.MeshBasicMaterial({ map: pocketInk(), toneMapped: false }));
    print.position.set(0, coverHeight / 2, .0042);
    cover.add(print);
    object.rotation.order = "YXZ";
    return { object, open(amount) { cover.rotation.x = 1.14 * amount; } };
}

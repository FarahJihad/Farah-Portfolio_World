import * as THREE from "three";

const { lerp, smoothstep: ease } = THREE.MathUtils;
const pi = Math.PI;
const radiusX = 1.28;
const radiusZ = .87;
const halfWidth = .205;
const halfDepth = .036;
const blank = new THREE.Color("#aebfc7");
const blue = new THREE.Color("#397486");
const navy = new THREE.Color("#173f59");

function fabricTexture() {
    const tile = document.createElement("canvas");
    tile.width = tile.height = 128;
    const ink = tile.getContext("2d");
    ink.fillStyle = "#797979";
    ink.fillRect(0, 0, 128, 128);
    for (let row = 0; row < 32; row++) {
        for (let col = 0; col < 32; col++) {
            ink.fillStyle = ((row + col) % 2) ? "#a4a4a4" : "#494949";
            ink.fillRect(col * 4, row * 4, 3.2, 2.8);
        }
    }
    const texture = new THREE.CanvasTexture(tile);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(18, 2);
    texture.anisotropy = 4;
    return texture;
}

function bandPoint(theta, offset, height) {
    // A slightly oval loop with its ends gathered into the rear clasp.
    const tension = .025 * Math.cos(3 * theta + .5);
    return [(radiusX + offset + tension) * Math.sin(theta),
        height + .041 * Math.sin(theta - .25), (radiusZ + offset) * Math.cos(theta)];
}

function ribbon(section, start, end, segments = 120) {
    const xyz = [];
    const uv = [];
    const faces = [];
    const count = section.length;
    for (let i = 0; i <= segments; i++) {
        for (const [j, [offset, height]] of section.entries()) {
            xyz.push(...bandPoint(lerp(start, end, i / segments), offset, height));
            uv.push(i / segments, j / (count - 1));
            if (i === segments || j === count - 1) continue;
            const a = i * count + j;
            faces.push(a, a + count, a + 1, a + count, a + count + 1, a + 1);
        }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(xyz, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geometry.setIndex(faces);
    geometry.computeVertexNormals();
    return geometry;
}

function bandProfile() {
    const profile = [];
    const bevel = .021;
    for (const [i, [x, y]] of [[1, 1], [-1, 1], [-1, -1], [1, -1]].entries()) {
        for (let corner = 0; corner <= 5; corner++) {
            const angle = (i + corner / 5) * pi / 2;
            profile.push([x * (halfDepth - bevel) + Math.cos(angle) * bevel,
                y * (halfWidth - bevel) + Math.sin(angle) * bevel]);
        }
    }
    profile.unshift(profile.pop());
    profile.push(profile[0]);
    return profile;
}

function clasp() {
    const contour = new THREE.Shape();
    const w = .205, h = .215, r = .065;
    contour.moveTo(-w + r, -h);
    contour.lineTo(w - r, -h);
    contour.quadraticCurveTo(w, -h, w, -h + r);
    contour.lineTo(w, h - r);
    contour.quadraticCurveTo(w, h, w - r, h);
    contour.lineTo(-w + r, h);
    contour.quadraticCurveTo(-w, h, -w, h - r);
    contour.lineTo(-w, -h + r);
    contour.quadraticCurveTo(-w, -h, -w + r, -h);
    const shell = new THREE.Mesh(new THREE.ExtrudeGeometry(contour, {
        depth: .105, bevelEnabled: true, bevelSegments: 3, bevelThickness: .019, bevelSize: .017, steps: 1
    }), new THREE.MeshStandardMaterial({ color: "#293945", roughness: .34, metalness: .38 }));
    shell.position.set(0, .007, -radiusZ - .07);
    shell.castShadow = true;
    const bridge = new THREE.Group();
    bridge.add(shell);
    const pinMaterial = new THREE.MeshStandardMaterial({ color: "#9aaab2", metalness: .63, roughness: .36 });
    for (const x of [-.108, .108]) {
        const pin = new THREE.Mesh(new THREE.CylinderGeometry(.022, .022, .014, 16), pinMaterial);
        pin.rotation.x = pi / 2;
        pin.position.set(x, .036, -radiusZ - .085);
        bridge.add(pin);
    }
    return bridge;
}

function makePrint(geometry, label, note, inkColor) {
    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = 256;
    const ink = canvas.getContext("2d");
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    const surface = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
        map: texture, roughness: .82, transparent: true, alphaTest: .055, depthWrite: false
    }));
    let letters = -1;
    let detailStep = -1;

    function show(length, printed = 0) {
        const step = Math.round(printed * 24);
        if (length === letters && step === detailStep) return;
        letters = length;
        detailStep = step;
        ink.clearRect(0, 0, canvas.width, canvas.height);
        ink.fillStyle = inkColor;
        if (step > 0) {
            ink.save();
            ink.beginPath();
            ink.rect(0, 0, canvas.width * step / 24, canvas.height);
            ink.clip();
            ink.textAlign = "center";
            ink.globalAlpha = .68;
            for (const y of [32, 222]) {
                ink.fillRect(60, y, 904, 3);
                for (let x = 61; x <= 964; x += 30) {
                    ink.beginPath();
                    ink.moveTo(x, y - 5);
                    ink.lineTo(x + 5, y + 1);
                    ink.lineTo(x, y + 7);
                    ink.lineTo(x - 5, y + 1);
                    ink.fill();
                }
            }
            ink.font = "700 27px sans-serif";
            ink.letterSpacing = "6px";
            ink.fillText(note, 512, 186);
            ink.restore();
        }
        ink.font = "600 102px Georgia, serif";
        ink.textAlign = "left";
        ink.fillText(label.slice(0, length), (1024 - ink.measureText(label).width) / 2, 134, 610);
        texture.needsUpdate = true;
    }

    return { surface, show };
}

function band(world, geometry, printedFace, bump, color, label, note, inkColor) {
    const group = new THREE.Group();
    const textile = new THREE.MeshPhysicalMaterial({ color, bumpMap: bump, bumpScale: .032, roughness: .83,
        sheen: .96, sheenColor: "#b3c8cf", sheenRoughness: .92, side: THREE.DoubleSide });
    const fabric = new THREE.Mesh(geometry, textile);
    fabric.castShadow = true;
    fabric.receiveShadow = true;
    const print = makePrint(printedFace, label, note, inkColor);
    group.add(fabric, clasp(), print.surface);
    world.add(group);
    return { group, textile, print };
}

function productShadows(world) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 96;
    const ink = canvas.getContext("2d");
    const blur = ink.createRadialGradient(48, 48, 4, 48, 48, 47);
    blur.addColorStop(0, "#283e5066");
    blur.addColorStop(.55, "#283e502f");
    blur.addColorStop(1, "#283e5000");
    ink.fillStyle = blur;
    ink.fillRect(0, 0, 96, 96);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const geometry = new THREE.PlaneGeometry(4.6, 3.5);
    return Array.from({ length: 3 }, () => {
        const shadow = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
        shadow.rotation.x = -pi / 2;
        world.add(shadow);
        return shadow;
    });
}

export function createAtcWorld(world) {
    const geometry = ribbon(bandProfile(), -pi + .15, pi - .15);
    const printedFace = ribbon([[halfDepth + .002, -halfWidth + .015], [halfDepth + .002, halfWidth - .015]], -.91, .91, 72);
    const bump = fabricTexture();
    const hero = band(world, geometry, printedFace, bump, blank, "Farah", "CELEBRATION", "#f3f8fb");
    const hajj = band(world, geometry, printedFace, bump, "#286158", "Hajj", "PILGRIM WRISTBAND", "#ecf3d9");
    const event = band(world, geometry, printedFace, bump, "#d3b779", "Guest", "EVENT EDITION", "#263a46");
    hajj.print.show(4, 1);
    event.print.show(5, 1);
    const bands = [hero, hajj, event];
    const shadows = productShadows(world);
    for (const light of world.children) {
        if (light.isDirectionalLight && light.castShadow) light.shadow.intensity = .46;
    }
    const bounce = new THREE.DirectionalLight("#e0eef6", 1.1);
    bounce.position.set(3, 2, -4);
    world.add(bounce);

    return {
        frame(camera, width, height, progress) {
            const aspect = width / height;
            const portrait = width < 690;
            const reveal = ease(progress, .72, .9);
            const distance = lerp(6.4, 7.55, reveal);
            const centerX = portrait ? 0 : -1.17;
            const centerY = portrait ? 1.48 : .94;
            camera.aspect = aspect;
            camera.fov = portrait ? 42 : 35;
            const fit = portrait ? Math.max(1, lerp(.54, .685, reveal) / aspect) : 1;
            camera.position.set(centerX + .36, centerY + 2.17, distance * fit);
            camera.lookAt(centerX, centerY, 0);
            camera.updateProjectionMatrix();
        },
        animate(progress, incoming = 1) {
            const opening = ease(progress, 0, .29);
            const chosen = ease(progress, .39, .50);
            const dyed = ease(progress, .485, .565);
            const letters = Math.floor(5.99 * ease(progress, .547, .646));
            const finish = ease(progress, .72, .90);
            const details = ease(progress, .64, .717);
            hero.textile.color.copy(blank).lerp(blue, chosen).lerp(navy, dyed);
            hero.print.show(letters, details);
            hero.group.scale.y = lerp(.85, 1.04, chosen);
            hero.group.position.set(lerp(.41, .16, finish), .71 + .19 * Math.sin(opening * pi) - .19 * (1 - incoming), lerp(.11, .33, finish));
            hero.group.rotation.set(lerp(.13, -.10, chosen) + .10 * finish,
                lerp(-.58, .36, opening) - .50 * chosen + .1 * finish, lerp(-.18, .09, opening) - .2 * (1 - incoming));

            hajj.group.visible = progress > .725;
            hajj.group.position.set(lerp(3.68, .99, finish), lerp(.28, 1.25, finish), lerp(-2.0, -1.25, finish));
            hajj.group.rotation.set(.06, lerp(-1.13, .12, finish), -.13);
            hajj.group.scale.setScalar(lerp(.56, .76, finish));
            hajj.print.surface.material.opacity = ease(progress, .755, .839);
            const third = ease(progress, .755, .91);
            event.group.visible = progress > .755;
            event.group.position.set(lerp(-3.2, -.65, third), lerp(.45, .34, third), lerp(-1.95, 1.27, third));
            event.group.rotation.set(.04, lerp(1.3, -.31, third), .14);
            event.group.scale.setScalar(lerp(.48, .69, third));
            event.print.surface.material.opacity = ease(progress, .78, .878);
            for (const [i, { group }] of bands.entries()) {
                const shadow = shadows[i];
                shadow.visible = group.visible;
                shadow.position.set(group.position.x, -.15 + i * .002, group.position.z);
                shadow.scale.setScalar(group.scale.x);
                shadow.material.opacity = i === 0 ? .61 : .43 * finish;
            }
        }
    };
}

export function createAtcPreview(world) {
    const subject = new THREE.Group();
    const geometry = ribbon(bandProfile(), -pi + .15, pi - .15);
    const face = ribbon([[halfDepth + .002, -halfWidth + .015], [halfDepth + .002, halfWidth - .015]], -.91, .91, 72);
    const bump = fabricTexture();
    const choices = [
        band(subject, geometry, face, bump, "#397486", "Farah", "CELEBRATION", "#f3f8fb"),
        band(subject, geometry, face, bump, "#286158", "Hajj", "PILGRIM WRISTBAND", "#ecf3d9"),
        band(subject, geometry, face, bump, "#d3b779", "Guest", "EVENT EDITION", "#263a46")
    ];
    const denim = new THREE.Color("#32657d");
    choices[0].group.position.set(.13, .61, .35);
    choices[1].group.position.set(.79, .43, -.88);
    choices[1].group.scale.setScalar(.69);
    choices[2].group.position.set(-.78, .23, .72);
    choices[2].group.scale.setScalar(.63);
    choices[1].print.show(4, 1);
    choices[2].print.show(5, 1);
    world.add(subject);
    return {
        subject, angle: [.30, .65, 1.81],
        animate(seconds) {
            const cycle = seconds % 5.7;
            const wave = Math.sin(seconds * .79);
            choices[0].textile.color.copy(blue).lerp(denim, .5 + .5 * Math.sin(seconds * .57));
            choices[0].print.show(5, .72 + .28 * ease(cycle, .08, 1.7));
            choices[0].group.rotation.set(.13 + .07 * wave, -.23 + .38 * wave, -.09);
            choices[1].group.rotation.set(.18, .25 + .19 * Math.sin(seconds * .70 + .7), .11);
            choices[2].group.rotation.set(.07, -.30 + .24 * Math.sin(seconds * .62 + 1.5), -.14);
        }
    };
}

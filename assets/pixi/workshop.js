import * as THREE from "three";

const { lerp, smoothstep: ease } = THREE.MathUtils;
export const material = (color, options = {}) => new THREE.MeshStandardMaterial({ color, roughness: .67, ...options });

export function block(parent, width, height, depth, radius, surface, x = 0, y = 0, z = 0) {
    const shape = new THREE.Shape();
    const a = width / 2, b = height / 2;
    shape.moveTo(-a + radius, -b);
    shape.lineTo(a - radius, -b);
    shape.quadraticCurveTo(a, -b, a, -b + radius);
    shape.lineTo(a, b - radius);
    shape.quadraticCurveTo(a, b, a - radius, b);
    shape.lineTo(-a + radius, b);
    shape.quadraticCurveTo(-a, b, -a, b - radius);
    shape.lineTo(-a, -b + radius);
    shape.quadraticCurveTo(-a, -b, -a + radius, -b);
    const bevel = Math.min(depth * .27, radius * .34);
    const solid = new THREE.ExtrudeGeometry(shape, {
        depth: depth - 2 * bevel, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 5
    });
    solid.translate(0, 0, -depth / 2 + bevel);
    const part = new THREE.Mesh(solid, surface);
    part.position.set(x, y, z);
    part.castShadow = true;
    parent.add(part);
    return part;
}

export function artwork(width, height, draw) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    draw(canvas.getContext("2d"), width, height);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
}

function picture(parent, width, height, map, x, y, z) {
    const art = new THREE.Mesh(new THREE.PlaneGeometry(width, height),
        new THREE.MeshBasicMaterial({ map, transparent: true, toneMapped: false, depthWrite: false }));
    art.position.set(x, y, z);
    parent.add(art);
    return art;
}

function skylight(ctx, w, h, evening) {
    const horizon = ctx.createLinearGradient(0, 0, 0, h);
    horizon.addColorStop(0, evening ? "#c9a2cf" : "#adced6");
    horizon.addColorStop(1, evening ? "#f7ceb0" : "#f7e8cb");
    ctx.fillStyle = horizon;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#fff0b8";
    ctx.beginPath();
    ctx.arc(w * .74, h * .44, h * .10, 0, Math.PI * 2);
    ctx.fill();
    for (const [rise, color] of [[.72, evening ? "#b99bcf" : "#abc7ad"], [.85, evening ? "#a88dbc" : "#98b8a2"]]) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(0, rise * h);
        ctx.bezierCurveTo(w * .22, (rise - .24) * h, w * .43, (rise + .16) * h, w, (rise - .065) * h);
        ctx.lineTo(w, h);
        ctx.lineTo(0, h);
        ctx.fill();
    }
}

function welcomeSet(world) {
    const set = new THREE.Group();
    world.add(set);
    const arch = new THREE.Shape();
    arch.moveTo(-.72, -.8);
    arch.lineTo(.72, -.8);
    arch.lineTo(.72, .25);
    arch.absarc(0, .25, .72, 0, Math.PI, false);
    arch.lineTo(-.72, -.8);
    const outline = new THREE.Mesh(new THREE.ExtrudeGeometry(arch, {
        depth: .11, bevelSegments: 3, bevelSize: .035, bevelThickness: .035, curveSegments: 24
    }), material("#e1c7ba"));
    const window = new THREE.Group();
    window.position.set(1.55, 1.45, -.93);
    window.rotation.y = -.21;
    window.add(outline);
    const glass = artwork(320, 420, (ctx, w, h) => {
        ctx.beginPath();
        ctx.roundRect(0, 0, w, h, [w * .48, w * .48, 0, 0]);
        ctx.clip();
        skylight(ctx, w, h, false);
    });
    picture(window, 1.30, 1.64, glass, 0, .04, .155);
    const wood = material("#f8e7d8");
    block(window, .052, 1.61, .075, .02, wood, 0, .02, .17);
    block(window, 1.31, .049, .077, .02, wood, 0, -.13, .17);
    block(window, 1.59, .073, .22, .03, wood, 0, -.83, .16);
    set.add(window);

    const velvet = material("#dbc5e9", { roughness: .98 });
    const rug = new THREE.Mesh(new THREE.CylinderGeometry(1.34, 1.36, .046, 84), velvet);
    rug.scale.z = .73;
    rug.position.set(.55, -.023, .29);
    rug.receiveShadow = true;
    set.add(rug);
    const hem = new THREE.Mesh(new THREE.TorusGeometry(1.27, .009, 8, 80), material("#f0e2f4"));
    hem.rotation.x = -Math.PI / 2;
    hem.scale.y = .73;
    hem.position.set(.55, .004, .29);
    set.add(hem);
    return set;
}

function sketch(world) {
    const journal = new THREE.Group();
    const paper = material("#fbefd9"), covering = material("#a47abc"), rings = material("#b59983", { metalness: .48, roughness: .38 });
    block(journal, 1.18, .91, .104, .055, covering);
    block(journal, 1.11, .84, .057, .047, paper, 0, .003, .057);
    const page = artwork(512, 400, (ctx, w, h) => {
        ctx.fillStyle = "#fff7e9";
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = "#ded2d3";
        ctx.lineWidth = 2;
        for (let y = 75; y < h - 26; y += 39) {
            ctx.beginPath(); ctx.moveTo(64, y); ctx.lineTo(w - 27, y); ctx.stroke();
        }
        ctx.fillStyle = "#71527e";
        ctx.font = "600 47px Georgia";
        ctx.fillText("Ideas", 67, 65);
        ctx.lineCap = "round";
        ctx.strokeStyle = "#ab8abd";
        ctx.lineWidth = 7;
        for (const [y, length] of [[155, 134], [232, 233], [309, 176]]) {
            ctx.beginPath(); ctx.moveTo(116, y); ctx.lineTo(116 + length, y); ctx.stroke();
        }
    });
    picture(journal, 1.04, .78, page, .018, 0, .09);
    for (let y = -.31; y < .39; y += .107) {
        const loop = new THREE.Mesh(new THREE.TorusGeometry(.048, .009, 6, 14), rings);
        loop.rotation.x = Math.PI / 2;
        loop.position.set(-.527, y, .069);
        journal.add(loop);
    }
    journal.position.set(1.27, .70, .59);
    journal.rotation.set(-.35, -.23, .12);
    world.add(journal);
    return journal;
}

function designBoard(world) {
    const board = new THREE.Group();
    board.position.set(1.06, .96, .25);
    board.rotation.y = -.13;
    world.add(board);
    const shell = new THREE.Group();
    const enamel = material("#e1cce8"), paper = material("#fff5eb");
    block(shell, 1.88, 1.50, .12, .11, enamel);
    block(shell, 1.78, 1.38, .036, .087, paper, 0, 0, .074);
    const chrome = picture(shell, 1.70, .22, artwork(640, 82, (ctx) => {
        ctx.fillStyle = "#dfc7e7"; ctx.roundRect(0, 0, 640, 82, 28); ctx.fill();
        for (const [i, color] of ["#a378bf", "#d69bb8", "#f5d88f"].entries()) {
            ctx.fillStyle = color; ctx.beginPath(); ctx.arc(40 + i * 29, 41, 8, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = "#4d315d"; ctx.font = "600 34px Georgia"; ctx.fillText("PIXI’s World", 153, 54);
    }), 0, .55, .098);
    chrome.renderOrder = 2;
    board.add(shell);

    const panels = [
        { at: [-.44, -.11, .147], from: [-.51, .25, .18], turn: -.53, size: [.76, .76], color: "#dbc5e9",
            draw(ctx, w, h) { skylight(ctx, w, h, false); } },
        { at: [.43, .17, .147], from: [.56, .43, .28], turn: .32, size: [.66, .21], color: "#e0c7e9",
            draw(ctx) { for (const [i, c] of ["#a578c4", "#dda4bd", "#aed3bd"].entries()) { ctx.fillStyle = c; ctx.beginPath();ctx.arc(65 + i * 95, 70, 29, 0, Math.PI * 2);ctx.fill(); } } },
        { at: [.43, -.12, .147], from: [-.34, -.42, .35], turn: .42, size: [.66, .20], color: "#f0d3df",
            draw(ctx, w, h) { ctx.fillStyle = "#b580ab";ctx.roundRect(26, 45, w - 52, 47, 18);ctx.fill(); } },
        { at: [.43, -.40, .147], from: [.62, -.30, .17], turn: -.24, size: [.66, .20], color: "#b99bd6",
            draw(ctx, w) { ctx.strokeStyle = "#ffefd1";ctx.lineWidth = 9;ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(63, 70); ctx.lineTo(w - 63, 70);ctx.stroke(); } }
    ];
    for (const panel of panels) {
        panel.group = new THREE.Group();
        block(panel.group, ...panel.size, .063, .048, material(panel.color));
        const isWindow = panel.size[1] > .4;
        if (isWindow) {
            const [width, height] = panel.size;
            picture(panel.group, width * .93, height * .93, artwork(336, 336, (ctx, w, h) => {
                ctx.beginPath();ctx.roundRect(0, 0, w, h, 19);ctx.clip();panel.draw(ctx, w, h);
            }), 0, 0, .037);
            panel.evening = picture(panel.group, width * .93, height * .93, artwork(336, 336, (ctx, w, h) => {
                ctx.beginPath();ctx.roundRect(0, 0, w, h, 19);ctx.clip();skylight(ctx, w, h, true);
            }), 0, 0, .039);
        } else {
            picture(panel.group, panel.size[0], panel.size[1], artwork(320, 140, panel.draw), 0, 0, .036);
        }
        board.add(panel.group);
    }
    return (p) => {
        const arrival = ease(p, .266, .334);
        const leave = ease(p, .568, .648);
        const assembled = ease(p, .459, .528);
        board.visible = arrival > .001 && leave < .999;
        board.scale.setScalar(Math.max(.01, arrival * (1 - leave * .49)));
        board.position.y = .93 + .23 * (1 - arrival) + leave * .73;
        shell.visible = assembled > .001;
        shell.scale.setScalar(Math.max(.02, assembled));
        for (const [i, panel] of panels.entries()) {
            const align = ease(p, .345 + i * .016, .447 + i * .012);
            panel.group.position.set(...panel.from.map((value, axis) => lerp(value, panel.at[axis], align)));
            panel.group.rotation.z = panel.turn * (1 - align);
            if (panel.evening) panel.evening.material.opacity = ease(p, .51, .56);
        }
    };
}

export function workshop(world) {
    const room = welcomeSet(world);
    const book = sketch(world);
    const interfaceAt = designBoard(world);
    const thought = picture(world, .58, .58, artwork(144, 144, (ctx) => {
        ctx.fillStyle = "#794e8e";
        ctx.font = "600 98px Georgia";
        ctx.textAlign = "center";
        ctx.fillText("?", 72, 108);
    }), -.10, 1.63, .44);
    const notes = ["#d2b9e3", "#a7c8b5", "#ecd093"].map((color, index) => {
        const note = new THREE.Group();
        block(note, .22, .18, .032, .05, material(color));
        const shade = material("#fff6e5");
        for (const k of [0, 1]) block(note, .115 - k * .03, .012, .004, .005, shade, -.015,
            .03 - k * .057, .019);
        note.position.set(.83 + index * .29, 1.24 + Math.sin(index * 1.28) * .13, .35 - index * .064);
        note.rotation.z = .16 - index * .13;
        world.add(note);
        return note;
    });
    return (p) => {
        const leaving = ease(p, .115, .305);
        room.visible = leaving < .999;
        room.position.set(leaving * 1.2, -leaving * .11, -leaving * .87);
        room.scale.setScalar(1 - .71 * leaving);
        const ponder = ease(p, .142, .208) * (1 - ease(p, .271, .34));
        book.visible = ponder > .001;
        book.scale.setScalar(Math.max(.02, ponder));
        book.position.y = .67 + .07 * Math.sin(p * 24);
        thought.visible = ponder > .001;
        thought.material.opacity = ponder * .82;
        thought.position.set(.11, 1.7 + .08 * Math.sin(p * 40), .38);
        thought.rotation.z = .11 * Math.sin(p * 31);
        for (const [index, note] of notes.entries()) {
            const appear = ease(p, .181 + index * .011, .22 + index * .01) * (1 - ease(p, .267, .328));
            note.visible = appear > .001;
            note.scale.setScalar(Math.max(.02, appear));
            note.position.y = 1.18 + Math.sin(index * 1.28) * .13 + .14 * appear;
        }
        interfaceAt(p);
    };
}

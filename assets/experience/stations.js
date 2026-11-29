import * as T from "three";
import { trail, contactShadow } from "./landscape.js";

const v = (x, y, z) => new T.Vector3(x, y, z);
const ceramic = (color, metalness = .045) => new T.MeshStandardMaterial({ color, roughness: .43, metalness });

function roundedRect(width, height, radius) {
    const x = -width / 2, y = -height / 2;
    const q = new T.Shape();
    q.moveTo(x + radius, y);
    q.lineTo(-x - radius, y);
    q.quadraticCurveTo(-x, y, -x, y + radius);
    q.lineTo(-x, -y - radius);
    q.quadraticCurveTo(-x, -y, -x - radius, -y);
    q.lineTo(x + radius, -y);
    q.quadraticCurveTo(x, -y, x, -y - radius);
    q.lineTo(x, y + radius);
    q.quadraticCurveTo(x, y, x + radius, y);
    q.closePath();
    return q;
}

function relief(group, shape, color, z, depth, bevel) {
    const sculpture = new T.Mesh(
        new T.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel,
            bevelSegments: 3, curveSegments: 14 }),
        ceramic(color)
    );
    sculpture.position.z = z;
    group.add(sculpture);
    return sculpture;
}

function lineShape(a, b, radius) {
    const group = new T.Shape();
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const angle = Math.atan2(dy, dx);
    const normalX = Math.cos(angle + Math.PI / 2), normalY = Math.sin(angle + Math.PI / 2);
    group.moveTo(a[0] + radius * normalX, a[1] + radius * normalY);
    group.lineTo(b[0] + radius * normalX, b[1] + radius * normalY);
    group.absarc(b[0], b[1], radius, angle + Math.PI / 2, angle - Math.PI / 2, true);
    group.lineTo(a[0] - radius * normalX, a[1] - radius * normalY);
    group.absarc(a[0], a[1], radius, angle - Math.PI / 2, angle + Math.PI / 2, true);
    group.closePath();
    return group;
}

function disc(x, y, radius) {
    const outline = new T.Shape();
    outline.absarc(x, y, radius, 0, Math.PI * 2, false);
    return outline;
}

function traced(ox, oy, scale, draw) {
    const shape = new T.Shape();
    const x = value => (value - ox) * scale;
    const y = value => (oy - value) * scale;
    draw({
        start(a, b) { shape.moveTo(x(a), y(b)); },
        line(a, b) { shape.lineTo(x(a), y(b)); },
        bend(a,b,c,d,e,f) { shape.bezierCurveTo(x(a),y(b),x(c),y(d),x(e),y(f)); }
    });
    shape.closePath();
    return shape;
}

// The chapter uses the four-color Google Developer Groups chevron.
function gdg(group) {
    const wedges = [
        [[-.118,.167],[-.296,.036],0xd36457], [[-.294,-.036],[-.118,-.167],0x5889d2],
        [[.118,.167],[.298,.036],0x4b9c77], [[.296,-.036],[.118,-.167],0xd6a743]
    ];
    for (const [a, b, color] of wedges) relief(group, lineShape(a, b, .047), color, .058, .062, .009);
}

// The stepped purple Tuwaiq Clubs emblem as used by the university club network.
function tuwaiq(group) {
    const mountain = traced(200, 200, .00257, ({ start, line, bend }) => {
        start(68, 290); line(68,245); bend(68,238,70,233,77,227);
        line(141,174); bend(148,169,151,163,151,152); line(151,118);
        bend(151,111,157,106,164,106); line(200,106); bend(208,106,212,111,212,119);
        line(212,151); bend(212,161,216,166,225,166); line(259,166);
        bend(268,166,272,172,272,181); line(272,211); bend(272,222,278,227,289,227);
        line(320,227); bend(328,227,332,232,332,239); line(332,274);
        bend(332,282,327,287,319,287); line(284,287); bend(277,287,272,282,272,274);
        line(272,240); bend(272,231,268,227,258,227); line(225,227);
        bend(216,227,211,222,211,213); line(211,179); bend(211,170,206,166,198,166);
        line(163,166); bend(156,166,151,172,151,180); line(151,223);
        bend(151,230,150,233,144,239); line(81,292); bend(75,298,68,295,68,290);
    });
    relief(group, mountain, 0x614596, .060, .075, .010);
}

// The Bashoush avatar brings three figures into its sweeping smile.
function bashoush(group) {
    const main = traced(198, 163, .00312, ({ start, line, bend }) => {
        start(104,150); bend(133,173,171,147,205,125); bend(248,96,285,121,293,157);
        bend(307,201,269,258,207,261); bend(245,246,270,217,272,184);
        bend(275,156,252,151,225,156); bend(193,162,178,182,145,177);
        bend(130,175,114,167,104,157); line(118,156); line(104,150);
    });
    const people = traced(198, 163, .00312, ({ start, line, bend }) => {
        start(112,188); bend(125,191,140,194,154,190); line(154,213);
        bend(153,232,161,236,175,232); bend(188,228,194,217,194,202);
        line(194,190); bend(206,186,214,181,226,173); line(224,204);
        bend(224,220,229,230,242,231); bend(223,238,203,238,197,222);
        bend(176,243,129,244,119,223); bend(116,214,116,202,112,188);
    });
    const mint = 0xe0efe3;
    relief(group, main, mint, .055, .065, .008);
    relief(group, people, mint, .055, .065, .007);
    for (const [x, y, diameter] of [[130,123,18],[176,103,19],[226,86,19]]) {
        relief(group, disc((x-198)*.00312,(163-y)*.00312,diameter*.00312), mint, .053, .062, .007);
    }
}

function design(group) {
    // Trace the four interlocking arrows in the portfolio's ATC project artwork.
    const corner = [[132,304],[189,304],[247,362],[247,304],[322,304],[322,493],[132,493],[132,417],[191,417],[132,359]];
    const center = 333;
    const makeArrow = (scaleX, scaleY) => traced(333,503,.00122, ({ start, line }) => {
        corner.forEach(([x,y],i) => {
            const a = center + (x - center) * scaleX;
            const b = 503 + (y - 503) * scaleY;
            if (i) line(a,b);
            else start(a,b);
        });
    });
    for (const [x,y,color] of [[1,1,0x394049],[-1,1,0x315eaa],[1,-1,0x315eaa],[-1,-1,0x394049]]) {
        relief(group, makeArrow(x,y),color,.058,.060,.006);
    }
}

function award(group) {
    // Raised lettering and accents from the organizer's teal, white and magenta lockup.
    const glyphs = {
        E: [[[.94,1],[.08,1],[.08,0],[.96,0]],[[.08,.52],[.78,.52]]],
        M: [[[.05,0],[.05,1],[.51,.43],[.96,1],[.96,0]]],
        P: [[[.08,0],[.08,1],[.72,1],[.96,.86],[.96,.66],[.71,.52],[.08,.52]]],
        O: [[[.25,0],[.12,.11],[.06,.31],[.06,.72],[.14,.91],[.32,1],[.69,1],
            [.86,.90],[.95,.68],[.95,.31],[.86,.10],[.69,0],[.25,0]]],
        W: [[[.04,1],[.26,0],[.51,.63],[.75,0],[.97,1]]],
        R: [[[.08,0],[.08,1],[.71,1],[.96,.85],[.96,.69],[.72,.52],[.08,.52]],[[.49,.52],[.95,0]]]
    };
    function word(string, y, w, h, gap, color) {
        const left = -(string.length * w + (string.length-1) * gap) / 2;
        for (const [i, letter] of [...string].entries()) {
            const offset = left + i * (w + gap);
            for (const line of glyphs[letter]) {
                for (let n = 1; n < line.length; n++) {
                    const coord = ([x,v]) => [offset + w*x, y + h*v];
                    relief(group, lineShape(coord(line[n-1]),coord(line[n]), h * .082),color,.061,.026,.0016);
                }
            }
        }
    }
    word("EMPOWER",.025,.087,.121,.021,0xf2f4f2);
    word("ME",-.176,.145,.138,.041,0xdb80ab);
    relief(group,lineShape([-.118,.207],[-.062,.232],.008),0x7cc8c5,.061,.030,.002);
    relief(group,lineShape([.127,.208],[.193,.237],.009),0xd986b1,.061,.030,.002);
    relief(group,lineShape([.152,.181],[.211,.185],.007),0xd986b1,.061,.030,.002);
}

const emblems = [
    { draw: design, face: 0xebf0f3, rim: 0x90a7bb, size: .82 },
    { draw: award, face: 0x325d63, rim: 0x88acac, size: .89 },
    { draw: gdg, face: 0xf0f4f5, rim: 0xa5b9cc, size: 1.03 },
    { draw: tuwaiq, face: 0xeeeaf4, rim: 0xab9acb, size: 1.04 },
    { draw: bashoush, face: 0x598677, rim: 0x8eb3a7, size: 1.03 }
];
export const stationTimes = [.11,.29,.49,.68,.86];

export function addStations(world) {
    return stationTimes.map((position,i) => {
        const path = trail.getPointAt(position), tangent = trail.getTangentAt(position);
        const side = i % 2 ? -1 : 1;
        const distance = i < 2 ? 1.03 : 1.13;
        const base = v(path.x - tangent.z * side * distance, .016, path.z + tangent.x * side * distance);
        const props = new T.Group();
        props.position.copy(base);
        const { draw, size, face, rim } = emblems[i];
        const sculpture = new T.Group();
        sculpture.position.y = .106 + .355 * size;
        sculpture.rotation.y = [-.08,-.13,.06,-.06,.09][i];
        sculpture.rotation.x = -.22;
        sculpture.scale.setScalar(size);
        const body = roundedRect(.92, .655, .112);
        relief(sculpture, body, rim, -.066, .103, .029);
        relief(sculpture, roundedRect(.873, .614, .101), face, .021, .026, .012);
        draw(sculpture);
        const pedestal = new T.Mesh(new T.CylinderGeometry(.35, .39, .076, 48), ceramic(0xc2d2df));
        pedestal.scale.z = .74;
        pedestal.position.y = .036;
        const top = new T.Mesh(new T.CylinderGeometry(.299,.325,.024,48),ceramic(0xe3eaf2));
        top.scale.z = .76;
        top.position.y = .082;
        props.add(pedestal,top,sculpture);
        const shade = contactShadow(1.4, .96,.27);
        shade.position.set(base.x + .062,.028,base.z - .029);
        world.add(shade,props);
        return { props, base, sculpture, yaw: sculpture.rotation.y };
    });
}

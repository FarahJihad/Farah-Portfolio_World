import * as T from "three";

const { PI, sin, cos, sqrt } = Math;
const { clamp, lerp, smoothstep } = T.MathUtils;
const V = (x, y, z) => new T.Vector3(x, y, z);
const Q = () => new T.Quaternion();
const down = V(0, -1, 0);

export function buildRig(root) {
    const bones = [];
    function bone(name, parent, position) {
        const child = new T.Bone();
        child.name = name;
        child.position.fromArray(position);
        parent.add(child);
        bones.push(child);
        return child;
    }
    const hip = bone("Hips", root, [0, .600, 0]);
    const spine = bone("Spine", hip, [0, .166, 0]);
    const chest = bone("Chest", spine, [0, .162, 0]);
    const head = bone("Head", chest, [0, .147, .010]);
    const sides = [-1, 1].map(sign => {
        const label = sign < 0 ? "Right" : "Left";
        const arm = bone(`${label}Shoulder`, chest, [sign * .168, .018, -.002]);
        const elbow = bone(`${label}Elbow`, arm, [sign * .079, -.165, .002]);
        const wrist = bone(`${label}Hand`, elbow, [sign * .028, -.173, .024]);
        const fingers = [-.028, -.009, .011, .030].map((x, index) =>
            bone(`${label}Finger${index + 1}`, wrist, [sign * x, -.061, .005]));
        const thigh = bone(`${label}Hip`, hip, [sign * .089, -.024, 0]);
        const knee = bone(`${label}Knee`, thigh, [sign * .009, -.290, .017]);
        const ankle = bone(`${label}Ankle`, knee, [sign * .009, -.324, -.012]);
        return { label, sign, arm, elbow, wrist, fingers, thigh, knee, ankle };
    });
    const cup = new T.Group();
    cup.name = "CoffeeSocket";
    sides[0].wrist.add(cup);
    return { root, hip, spine, chest, head, sides, bones, cup };
}

function localDirection(bone, direction) {
    return direction.applyQuaternion(bone.parent.getWorldQuaternion(Q()).invert());
}

function aim(bone, child, direction) {
    bone.quaternion.setFromUnitVectors(child.position.clone().normalize(), localDirection(bone, direction.normalize()));
}

function limbs(start, joint, end, target, pole) {
    const anchor = start.getWorldPosition(V());
    const vector = target.clone().sub(anchor);
    const a = joint.position.length();
    const b = end.position.length();
    const distance = clamp(vector.length(), Math.abs(a - b) + .001, a + b - .001);
    const axis = vector.normalize();
    const reach = axis.clone().multiplyScalar(distance).add(anchor);
    const projected = (a * a + distance * distance - b * b) / (2 * distance);
    const bend = pole.clone().sub(axis.clone().multiplyScalar(pole.dot(axis))).normalize();
    const middle = anchor.clone().addScaledVector(axis, projected)
        .addScaledVector(bend, sqrt(Math.max(0, a * a - projected * projected)));
    aim(start, joint, middle.clone().sub(anchor));
    aim(joint, end, reach.sub(middle));
}

function worldRotation(bone, quaternion) {
    bone.quaternion.copy(bone.parent.getWorldQuaternion(Q()).invert().multiply(quaternion));
}

function handDirection(hand, direction, roll = 0) {
    const axis = direction.normalize();
    const orientation = Q().setFromUnitVectors(down, axis);
    if (roll) orientation.premultiply(Q().setFromAxisAngle(axis, roll));
    worldRotation(hand, orientation);
}

function sneakerAngle(ankle, x, y, z) {
    worldRotation(ankle, Q().setFromEuler(new T.Euler(x, y, z, "YXZ")));
}

function fingerPose(side, curve, point = false) {
    for (const [index, finger] of side.fingers.entries()) {
        finger.rotation.x = point && index === 0 ? -.07 : curve(index);
    }
}

export const motionDurations = {
    Idle: 4.3,
    Seated: 4.3,
    Type: 3.2,
    Coffee: 5,
    Wave: 3.7,
    Walk: 1.36,
    Point: 4,
    Smile: 3.5
};

function makePose(rig, face) {
    const neutralHip = rig.hip.position.clone();
    const neutralMouth = face.mouth.position.clone();
    const counter = rig.sides[0];
    return (name, t) => {
        const duration = motionDurations[name];
        const turn = t / duration * PI * 2;
        const seated = ["Seated", "Type"].includes(name);
        const typing = name === "Type";
        const walking = name === "Walk";
        const coffee = name === "Coffee";
        const waving = name === "Wave";
        const pointing = name === "Point";
        const smiling = name === "Smile";
        const act = smoothstep(t, .18, .84) * (1 - smoothstep(t, duration - .9, duration - .12));
        const sip = coffee ? smoothstep(t, .63, 1.75) * (1 - smoothstep(t, 3.32, 4.25)) : 0;

        for (const bone of rig.bones) bone.quaternion.identity();
        rig.hip.position.copy(neutralHip);
        rig.hip.position.y += seated ? -.396 + .003 * sin(turn) : walking ? .038 + .018 * cos(2 * turn) : .064 + .005 * sin(turn);
        rig.hip.position.x = walking ? .019 * sin(turn) : seated ? 0 : .008 * cos(turn);
        rig.hip.position.z = seated ? -.027 : 0;
        rig.hip.rotation.y = walking ? .105 * sin(turn) : .027 * sin(turn);
        rig.spine.rotation.x = seated ? .084 + .014 * sin(turn) : walking ? .06 : .016;
        rig.chest.rotation.y = walking ? -.2 * sin(turn) : .025 * sin(turn + .5);
        rig.chest.rotation.x = coffee ? -.055 * sip : -.012;
        rig.head.rotation.set(seated ? .15 + .020 * sin(turn) : coffee ? -.145 * sip : .020 * sin(turn),
            waving ? -.08 * act : pointing ? -.25 * act : .06 * sin(turn),
            (smiling ? .12 * act : waving ? .09 * act : .034 * cos(turn)), "YXZ");

        for (const side of rig.sides) {
            const { sign } = side;
            const phase = turn + (sign === -1 ? PI : 0);
            if (seated) {
                const footY = sign < 0 ? .049 : .073;
                limbs(side.thigh, side.knee, side.ankle, V(-sign * .097, footY, .305 + sign * .030),
                    V(sign, .10, .62));
                sneakerAngle(side.ankle, sign < 0 ? -.12 : -.25, -sign * 1.11, sign * .28);
            } else if (walking) {
                const swing = Math.max(0, sin(phase));
                limbs(side.thigh, side.knee, side.ankle, V(sign * .092, .029 + swing ** 1.3 * .082,
                    .156 * cos(phase)), V(sign * .08, 0, 1));
                sneakerAngle(side.ankle, -.22 * sin(phase) - .14 * cos(phase), sign * .11, sign * .035);
            } else {
                limbs(side.thigh, side.knee, side.ankle, V(sign * .105, .029, sign < 0 ? .007 : -.013), V(sign * .12, 0, 1));
                sneakerAngle(side.ankle, 0, sign * .115, 0);
            }
        }

        for (const side of rig.sides) {
            const { sign } = side;
            const right = side === counter;
            let key = V(sign * .246, .652 + .008 * sin(turn + sign), .045 + .009 * cos(turn + sign));
            let direction = V(-sign * .15, -1, .10);
            let pole = V(sign, -.1, -.55);
            let roll = sign * -.14;
            let curl = () => -.30;
            let pointingHand = false;
            if (seated) {
                const touch = typing ? sin(t * 15 + sign * 1.4) * .0035 : .010;
                key = V(sign * .111, .280 + touch, .195 + .007 * sin(turn + sign));
                direction = V(-sign * .08, -.12, 1);
                pole = V(sign, -.68, -.10);
                roll = sign * .12;
                curl = (finger) => -.31 - (typing ? .26 * Math.max(0, sin(t * 18 + finger * 1.7 + sign * 2)) : 0);
            }
            if (walking) key.z = -.127 * cos(turn + (sign < 0 ? PI : 0));
            if (waving && right) {
                key.lerp(V(-.337 + .014 * sin(t * 11), 1.177 + .009 * sin(t * 9), .129), act);
                direction.lerp(V(-.11 + .37 * sin(t * 11) * act, 1, .1), act);
                pole = V(-1, -.81, -.04);
                roll = -.13;
                curl = () => -.06 * act - .25 * (1 - act);
            }
            if (pointing && right) {
                const along = .45 + .55 * sin(t * 3);
                key.lerp(V(-.438, 1.065 + .057 * along, .086 - .037 * along), act);
                direction.lerp(V(-1, .39 + .21 * along, .12), act);
                pole = V(0, -.8, 1);
                pointingHand = act > .33;
                curl = () => -1.05 * act;
            }
            if (coffee && right) {
                key.set(lerp(-.195, -.074, sip), lerp(.809, 1.183, sip), lerp(.212, .222, sip));
                direction.set(.19 + .33 * sip, -.38, .82);
                pole = V(-1, -.84, .20);
                roll = -.21;
                curl = () => -.85;
            }
            limbs(side.arm, side.elbow, side.wrist, key, pole);
            handDirection(side.wrist, direction, roll);
            fingerPose(side, curl, pointingHand);
        }

        const cup = counter.wrist.getWorldPosition(V());
        if (coffee) {
            cup.add(V(lerp(.036, .039, sip), lerp(-.040, .018, sip), lerp(.048, .031, sip)));
            rig.cup.position.copy(counter.wrist.worldToLocal(cup));
            worldRotation(rig.cup, Q().setFromEuler(new T.Euler(-.51 * sip, -.63, .13 * sip)));
        }

        const blinkAt = smiling ? 1.54 : coffee ? 2.23 : seated ? 1.49 : 2.74;
        const phase = t - blinkAt;
        const blink = Math.exp(-(phase * phase) / .003);
        for (const { pivot, brow } of face.eyes) {
            pivot.scale.y = 1 - .94 * blink;
            brow.position.y = (smiling ? .009 * act : waving ? .006 * act : .002 * sin(turn)) - .003 * blink;
        }
        const grin = (smiling ? .20 : waving ? .15 : .035) * act;
        face.mouth.scale.set(1 + grin, 1 + grin * .28, 1);
        face.mouth.position.copy(neutralMouth);
        face.mouth.position.z += grin * .010;
    };
}

export function bakeCharacterMotions(rig, face) {
    const animated = [...rig.bones, rig.cup, face.mouth, ...face.eyes.flatMap(({ pivot, brow }) => [pivot, brow])];
    const bindings = animated.flatMap(node => {
        if (node.isBone) return [node === rig.hip ? [node, "position"] : null, [node, "quaternion"]].filter(Boolean);
        if (node === rig.cup) return [[node, "position"], [node, "quaternion"]];
        if (node === face.mouth) return [[node, "position"], [node, "scale"]];
        return [[node, node.name.startsWith("Blink") ? "scale" : "position"]];
    });
    const pose = makePose(rig, face);
    const clips = [];
    for (const [name, span] of Object.entries(motionDurations)) {
        const count = Math.round(span * 30);
        const stamps = Float32Array.from({ length: count + 1 }, (_, index) => span * index / count);
        const frames = bindings.map(() => []);
        for (const time of stamps) {
            pose(name, time);
            for (const [index, [node, prop]] of bindings.entries()) frames[index].push(...node[prop].toArray());
        }
        const tracks = bindings.map(([node, prop], index) => {
            const Keyframes = prop === "quaternion" ? T.QuaternionKeyframeTrack : T.VectorKeyframeTrack;
            return new Keyframes(`${node.name}.${prop}`, stamps, frames[index]);
        });
        clips.push(new T.AnimationClip(name, span, tracks).optimize());
    }
    pose("Idle", 0);
    return clips;
}

const motions = [
    { name: "Stand", seconds: 5.6 },
    { name: "Wave", seconds: 4.6 },
    { name: "Work", seconds: 6.4 },
    { name: "Coffee", seconds: 6.2 },
    { name: "Walk", seconds: 1.16 }
];

export function authorMotions(T, gltf, floor, workspace, workLayout, only) {
    const { clamp, lerp, smoothstep } = T.MathUtils;
    const { sin, cos, PI, sqrt } = Math;
    const tau = PI * 2;
    const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
    const q = () => new T.Quaternion();
    const rig = new T.Group();
    rig.position.y = -floor;
    const nodes = gltf.nodes.map((node, index) => {
        const object = new T.Object3D();
        object.name = node.name;
        object.userData.index = index;
        if (node.matrix) new T.Matrix4().fromArray(node.matrix).decompose(object.position, object.quaternion, object.scale);
        else {
            object.position.fromArray(node.translation ?? [0, 0, 0]);
            object.quaternion.fromArray(node.rotation ?? [0, 0, 0, 1]);
            object.scale.fromArray(node.scale ?? [1, 1, 1]);
        }
        return object;
    });
    gltf.nodes.forEach((node, i) => node.children?.forEach(child => nodes[i].add(nodes[child])));
    gltf.scenes[0].nodes.forEach(node => rig.add(nodes[node]));
    rig.updateMatrixWorld(true);
    const get = (label) => {
        const item = nodes.find(node => new RegExp(`^CC_Base_${label}_0\\d+$`).test(node.name));
        if (!item) throw new Error(`Required motion joint missing: ${label}`);
        return item;
    };
    const hip = get("Hip");
    const hipsControl = hip.parent;
    const waist = get("Waist");
    const spine = get("Spine01");
    const chest = get("Spine02");
    const neck = get("NeckTwist01");
    const head = get("Head");
    const eyes = ["L", "R"].map(side => get(`${side}_Eye`));
    // The imported corneas point slightly outward in their rest pose.
    const eyeAxes = eyes.map((eye, index) => v(index ? -.0207 : .0201, .0011, 1).normalize()
        .applyQuaternion(eye.getWorldQuaternion(q()).invert()));
    // Each direction runs from its eye joint to the center of the cornea's iris UV.
    const portraitIrisAxes = [v(.06216, -.99807, -.00016), v(-.06273, -.99803, -.00018)];
    const hipHeight = hip.getWorldPosition(v());
    const lipAnchor = head.worldToLocal(v(0, 1.549, .044));
    const rotates = [hip, waist, spine, chest, neck, head, ...eyes];
    const sides = ["L", "R"].map((side, id) => {
        const sign = id ? -1 : 1;
        const part = (name) => get(`${side}_${name}`);
        const hand = part("Hand");
        const fingers = ["Index", "Mid", "Ring", "Pinky", "Thumb"].map(label =>
            [1, 2].map(segment => part(`${label}${segment}`)));
        const outward = fingers[0][0].getWorldPosition(v()).sub(fingers[3][0].getWorldPosition(v()));
        const forward = fingers[1][0].getWorldPosition(v()).sub(hand.getWorldPosition(v())).normalize();
        const palm = forward.clone().cross(outward).normalize();
        if (palm.y > 0) palm.negate();
        const palmBasis = basis(forward, palm);
        const handBasis = hand.getWorldQuaternion(q()).invert().multiply(palmBasis);
        const fingerAxis = forward.clone().cross(palm).normalize();
        const digits = fingers.map(points => points.map(joint => ({
            joint,
            axis: fingerAxis.clone().applyQuaternion(joint.getWorldQuaternion(q()).invert())
        })));
        const shoulder = part("Clavicle");
        const upper = part("Upperarm");
        const lower = part("Forearm");
        const thigh = part("Thigh");
        const calf = part("Calf");
        const ankle = part("Foot");
        const toe = part("ToeBase");
        rotates.push(shoulder, upper, lower, hand, thigh, calf, ankle, toe, ...fingers.flat());
        const fingertips = ["Index", "Mid", "Ring", "Pinky", "Thumb"].map(label => part(`${label}3`));
        return { sign, shoulder, upper, lower, hand, thigh, calf, ankle, toe, handBasis, digits, fingertips,
            ankleRest: ankle.getWorldPosition(v()), ankleRotation: ankle.getWorldQuaternion(q()) };
    });
    const right = sides[1];
    const socket = new T.Object3D();
    socket.name = "FarahCoffee";
    socket.userData.index = nodes.length;
    const worldScale = right.hand.getWorldScale(v());
    socket.scale.set(1 / worldScale.x, 1 / worldScale.y, 1 / worldScale.z);
    right.hand.add(socket);
    gltf.nodes[right.hand.userData.index].children.push(socket.userData.index);
    gltf.nodes.push({ name: socket.name, scale: socket.scale.toArray() });
    const rest = new Map(rotates.map(node => [node, node.quaternion.clone()]));
    const restHips = hipsControl.position.clone();
    const tracks = [...rotates.map(node => [node, "quaternion"]), [hipsControl, "position"], [socket, "position"], [socket, "quaternion"]];

    function basis(direction, normal) {
        const forward = direction.clone().normalize();
        const z = normal.clone().addScaledVector(forward, -normal.dot(forward)).normalize();
        const x = forward.clone().cross(z);
        return q().setFromRotationMatrix(new T.Matrix4().makeBasis(x, forward, z));
    }
    function orient(node, worldRotation) {
        node.quaternion.copy(node.parent.getWorldQuaternion(q()).invert().multiply(worldRotation));
    }
    function worldTilt(node, x, y, z) {
        const turn = q().setFromEuler(new T.Euler(x, y, z, "YXZ"));
        orient(node, turn.multiply(node.getWorldQuaternion(q())));
    }
    function focusEyes(distance) {
        const positions = eyes.map(eye => eye.getWorldPosition(v()));
        const rotations = eyes.map(eye => eye.getWorldQuaternion(q()));
        const forwards = eyeAxes.map((axis, index) => axis.clone().applyQuaternion(rotations[index]));
        const center = positions[0].clone().lerp(positions[1], .5);
        const direction = forwards[0].clone().add(forwards[1]).normalize();
        const target = center.addScaledVector(direction, distance);
        for (const [index, eye] of eyes.entries()) {
            const aim = target.clone().sub(positions[index]).normalize();
            orient(eye, q().setFromUnitVectors(forwards[index], aim).multiply(rotations[index]));
        }
    }
    function portraitGaze(direction, distance = 5.2) {
        const center = eyes[0].getWorldPosition(v()).lerp(eyes[1].getWorldPosition(v()), .5);
        const gaze = center.addScaledVector(direction.normalize(), distance);
        for (const [index, eye] of eyes.entries()) {
            const rotation = eye.getWorldQuaternion(q());
            const forward = portraitIrisAxes[index].clone().applyQuaternion(rotation).normalize();
            const target = gaze.clone().sub(eye.getWorldPosition(v())).normalize();
            orient(eye, q().setFromUnitVectors(forward, target).multiply(rotation));
        }
    }
    function aim(node, child, direction) {
        const original = child.getWorldPosition(v()).sub(node.getWorldPosition(v())).normalize();
        const active = q().setFromUnitVectors(original, direction.normalize()).multiply(node.getWorldQuaternion(q()));
        orient(node, active);
    }
    function solve(start, middle, end, target, pole) {
        const base = start.getWorldPosition(v());
        const origin = middle.getWorldPosition(v());
        const a = origin.distanceTo(base);
        const b = end.getWorldPosition(v()).distanceTo(origin);
        const ray = target.clone().sub(base);
        const distance = clamp(ray.length(), Math.abs(a - b) + .002, a + b - .002);
        const axis = ray.normalize();
        const projection = (a * a + distance * distance - b * b) / (2 * distance);
        const radial = sqrt(Math.max(0, a * a - projection * projection));
        const bend = pole.clone().addScaledVector(axis, -pole.dot(axis)).normalize();
        const junction = base.clone().addScaledVector(axis, projection).addScaledVector(bend, radial);
        const tip = base.clone().addScaledVector(axis, distance);
        aim(start, middle, junction.clone().sub(base));
        aim(middle, end, tip.sub(junction));
    }
    function placeHip(x, y, z) {
        hipsControl.position.copy(hipsControl.parent.worldToLocal(hipHeight.clone().add(v(x, y, z))));
    }
    function handPose(side, direction, palm, curl, pulse = 0, time = 0, squeeze = 0) {
        orient(side.hand, basis(direction, palm).multiply(side.handBasis.clone().invert()));
        for (const [index, digit] of side.digits.entries()) {
            const thumb = index === 4;
            const tap = pulse * Math.max(0, sin(time * tau * (3.1 + index * .19) + index * 1.71 + side.sign));
            const bend = thumb ? curl * .27 + squeeze * .18 : curl * (.78 + index * .14) + tap;
            for (const [segment, { joint, axis }] of digit.entries()) {
                joint.quaternion.multiply(q().setFromAxisAngle(axis, bend * (segment ? .76 : 1)));
            }
        }
    }
    function footPose(side, yaw, pitch, toe) {
        const delta = q().setFromEuler(new T.Euler(pitch, yaw, 0, "YXZ"));
        orient(side.ankle, delta.multiply(side.ankleRotation));
        if (toe) worldTilt(side.toe, toe, 0, 0);
    }
    function gait(phase) {
        const support = .60;
        if (phase < support) {
            const p = phase / support;
            const roll = -.14 * (1 - smoothstep(p, 0, .26)) + .31 * smoothstep(p, .72, 1);
            return { z: lerp(.177, -.183, p), lift: .016 * (absRoll(roll)), pitch: roll };
        }
        const flight = (phase - support) / (1 - support);
        return {
            z: lerp(-.183, .177, smoothstep(flight, 0, 1)),
            lift: .006 + .074 * sin(PI * flight),
            pitch: lerp(.31, -.14, smoothstep(flight, 0, 1))
        };
    }
    function absRoll(roll) {
        return Math.abs(roll) / .31;
    }

    function setFinger(digit, bend) {
        for (const [segment, { joint, axis }] of digit.entries()) {
            joint.quaternion.copy(rest.get(joint)).multiply(q().setFromAxisAngle(axis, bend * (segment ? .76 : 1)));
        }
    }

    function holdEnamelCup(side, cup, orientation, wristFrame, strength) {
        const contacts = [v(.032, .052, .037), v(.031, .039, .039), v(.036, .065, .044)];
        for (const [slot, index] of [0, 1, 4].entries()) {
            const [base, knuckle] = side.digits[index].map(({ joint }) => joint);
            const relaxedBase = base.quaternion.clone();
            const relaxedKnuckle = knuckle.quaternion.clone();
            const contact = contacts[slot].applyQuaternion(orientation).add(cup);
            const elbow = (index === 4 ? v(-.24, .95, -.32) : v(.71, -.20, .61)).applyQuaternion(wristFrame);
            solve(base, knuckle, side.fingertips[index], contact, elbow);
            base.quaternion.copy(relaxedBase.slerp(base.quaternion, strength));
            knuckle.quaternion.copy(relaxedKnuckle.slerp(knuckle.quaternion, strength));
        }
    }

    function holdStandingCup(side, cup, orientation) {
        // The handle is oblique to the asset axes. Use its radial and lateral
        // directions so the grip and the cup rotate together during the sip.
        const radial = v(.5, 0, .8660254).applyQuaternion(orientation);
        const lateral = v(.8660254, 0, -.5).applyQuaternion(orientation);
        const up = v(0, 1, 0).applyQuaternion(orientation);
        const point = (radius, height, offset) => cup.clone().addScaledVector(radial, radius)
            .addScaledVector(up, height).addScaledVector(lateral, offset);
        const direction = lateral.clone().addScaledVector(radial, -.28);
        solve(side.upper, side.lower, side.hand, point(.088, .044, -.072), v(-.61, -.98, -.19));
        handPose(side, direction, radial.clone().negate(), 1.04);

        const contacts = [
            [.046, .052, -.010], [.043, .042, -.011],
            [.047, .032, -.010], [.058, .019, -.003], [.050, .065, .008]
        ];
        for (const [index, [radius, height, offset]] of contacts.entries()) {
            const [base, knuckle] = side.digits[index].map(({ joint }) => joint);
            const fingerBend = index === 4 ? radial.clone().addScaledVector(up, .16)
                : lateral.clone().addScaledVector(radial, .12);
            solve(base, knuckle, side.fingertips[index], point(radius, height, offset), fingerBend);
        }
    }

    function keyBend(digit, tip, height) {
        let minimum = -.06;
        let maximum = .88;
        for (let sample = 0; sample < 8; sample++) {
            const bend = (minimum + maximum) * .5;
            setFinger(digit, bend);
            const last = tip.getWorldPosition(v());
            const knuckle = digit[1].joint.getWorldPosition(v());
            const nail = last.y + .72 * (last.y - knuckle.y);
            if (nail > height) minimum = bend;
            else maximum = bend;
        }
        return (minimum + maximum) * .5;
    }

    function deskPose(time, intro) {
        const phase = time * tau / workspace.workDuration;
        const breath = sin(phase);
        const shift = sin(phase * 2 + .8);
        const beat = (start, full, release, end) => intro ? smoothstep(time, start, full) * (1 - smoothstep(time, release, end)) : 0;
        const reach = beat(1.12, 2.02, 4.53, 5.14);
        const grip = beat(1.71, 2.02, 4.53, 4.80);
        const lift = beat(2.04, 3.07, 3.68, 4.52);
        const sip = beat(2.77, 3.17, 3.58, 4.03);
        const notice = beat(4.54, 5.57, 7.42, 8.78);
        const wave = beat(5.27, 6.02, 7.13, 8.27);
        const greeting = wave * sin(tau * 1.36 * (time - 5.91));

        placeHip(.009 + .006 * shift - .008 * reach, .523 - hipHeight.y + .003 * breath, -.151 + .004 * breath);
        worldTilt(hip, -.039, .019 - .018 * reach, -.025 + .009 * shift);
        worldTilt(waist, .061 + .013 * reach - .022 * notice, .015 - .034 * reach, .010);
        worldTilt(spine, .068 + .009 * breath - .043 * notice, -.020 - .035 * reach, .018 + .026 * reach);
        worldTilt(chest, .029 + .013 * breath - .034 * notice, -.014 - .047 * reach - .052 * notice,
            .010 + .036 * reach - .018 * wave);
        worldTilt(neck, .018 - .016 * notice, -.006 - .032 * reach, -.014);
        worldTilt(head, .100 + .021 * reach - .165 * notice - .095 * sip,
            -.036 - .134 * reach + .113 * sip - .192 * notice, -.024 + .056 * wave + .026 * reach);
        for (const eye of eyes) {
            const screenScan = .012 * sin(phase + .35) * (1 - Math.max(notice, reach));
            worldTilt(eye, .078 * (1 - notice) + .013 * sip - .012 * notice,
                screenScan - .054 * reach + .027 * notice, 0);
        }
        focusEyes(lerp(.82 - .18 * reach, 2.65, notice));

        const cupRest = v(workspace.cup.x, workspace.desktopY, workspace.cup.z);
        const cupUpright = q().setFromAxisAngle(v(0, 1), workspace.cup.yaw);
        const cupAngle = q().setFromEuler(new T.Euler(-.32 * sip, workspace.cup.yaw + .34 * lift, .064 * sip, "XYZ"));
        const rim = v(0, .078, -.012).applyQuaternion(cupAngle);
        const mouth = head.localToWorld(lipAnchor.clone()).add(v(.005, -.012, .027));
        const cup = cupRest.clone().lerp(mouth.sub(rim), lift);
        cup.y += .105 * lift * (1 - lift);
        cup.z += .085 * lift * (1 - lift);
        const gripFrame = cupAngle.clone().multiply(cupUpright.clone().invert());
        const gripDirection = v(.93, -.11, .35).normalize().applyQuaternion(gripFrame);
        const gripPalm = v(.29, -.26, -.92).applyQuaternion(gripFrame);
        // The enamel mug's handle curves out toward local +X and +Z.
        const handle = v(.033, .046, .049).applyQuaternion(cupAngle).add(cup);
        const gripWrist = handle.clone().addScaledVector(gripDirection, -.073);
        const keySurface = workspace.desktopY + workspace.laptop.keyHeight;

        for (const side of sides) {
            const { sign } = side;
            const drinks = sign < 0;
            const ankle = side.ankleRest.clone();
            ankle.x = sign * .117;
            ankle.z = .330 + sign * .055;
            solve(side.thigh, side.calf, side.ankle, ankle, v(sign * .34, .20, 1));
            footPose(side, sign * .15, 0, 0);

            worldTilt(side.shoulder, .027 + .021 * breath + (drinks ? .036 * reach : 0),
                sign * .029, -sign * .073 - (drinks ? .027 * wave : 0));
            const wrist = v(workspace.laptop.x + sign * .096 + .004 * sin(2 * phase + sign),
                keySurface + .033 + .002 * sin(phase + sign),
                workspace.laptop.z - .145 + .005 * sin(phase * 2 + sign));
            const direction = v(-sign * .135, -.085, 1);
            const palm = v(sign * .105, -1, -.055);
            const pole = v(sign * .50, -1, -.53);
            const typing = (1 - .74 * notice) * (drinks ? 1 - Math.max(reach, wave) : 1 - .65 * sip);

            if (drinks) {
                gripWrist.y += .082 * reach * (1 - reach) * (1 - lift);
                wrist.lerp(gripWrist, reach);
                direction.lerp(gripDirection, reach);
                palm.lerp(gripPalm, reach);
                pole.lerp(v(-.88, -.76, -.16), reach);
                wrist.lerp(v(-.311 - .027 * greeting, 1.056 + .021 * greeting,
                    .098 + .015 * sin(phase)), wave);
                direction.lerp(v(-.18 - .30 * greeting, 1, .09), wave);
                palm.lerp(v(-.30, -.065, .91), wave);
                pole.lerp(v(-.88, -.93, .23), wave);
            }
            solve(side.upper, side.lower, side.hand, wrist, pole);
            orient(side.hand, basis(direction, palm).multiply(side.handBasis.clone().invert()));

            const working = drinks ? 1 - Math.max(reach, wave) : 1;
            const keyWeight = smoothstep(working, .74, 1);
            for (const [index, digit] of side.digits.entries()) {
                const tap = Math.max(0, sin(phase * [12, 15, 11, 8, 6][index] + index * 1.58 + sign)) ** 4 * typing;
                const thumb = index === 4;
                const target = keySurface + .006 + (thumb ? .018 : .014) * (1 - tap);
                const loose = thumb ? .11 : .23;
                const curled = drinks ? lerp(lerp(loose, thumb ? .42 : 1.08 - .15 * index, grip), .060, wave) : loose;
                const atKeys = keyWeight > 0 ? keyBend(digit, side.fingertips[index], target) : curled;
                setFinger(digit, lerp(curled, atKeys, keyWeight));
            }
            if (drinks && grip > 0) holdEnamelCup(side, cup, cupAngle, gripFrame, grip);
        }
        socket.position.copy(right.hand.worldToLocal(cup));
        orient(socket, cupAngle);
        return .28 + .41 * wave + .12 * notice - .11 * sip;
    }

    function educationPerch(time, duration) {
        const rhythm = tau * time / duration;
        const sip = smoothstep(time, .82, 2.12) * (1 - smoothstep(time, 2.75, 4.32));
        const breath = sin(rhythm);
        const easeBack = sin(rhythm + .42);
        placeHip(.018 + .006 * easeBack, .523 - hipHeight.y + .004 * breath, -.105);
        worldTilt(hip, -.029, -.059, .035);
        worldTilt(waist, .043, .016, -.013);
        worldTilt(spine, .045 + .017 * breath, .015 - .026 * sip, .013);
        worldTilt(chest, .017 - .031 * sip, -.024, .047 - .026 * sip);
        worldTilt(neck, .010, -.007, -.021);
        worldTilt(head, .073 - .133 * sip + .020 * breath, -.115 + .116 * sip, -.044 + .032 * sip);
        for (const eye of eyes) worldTilt(eye, .034 + .029 * sip + .011 * breath, -.023 + .049 * sip, 0);
        focusEyes(lerp(1.85, .62, sip));

        const yaw = -1.85;
        const cupAngle = q().setFromEuler(new T.Euler(-.32 * sip, yaw + .33 * sip, .045 * sip));
        const twist = cupAngle.clone().multiply(q().setFromAxisAngle(v(0, 1), -yaw));
        const cup = v(-.225, .749 + .012 * breath, .222);
        const mouth = head.localToWorld(lipAnchor.clone()).add(v(.005, -.010, .027));
        cup.lerp(mouth.sub(v(0, .078, -.012).applyQuaternion(cupAngle)), sip);
        cup.z += .067 * sip * (1 - sip);
        const handle = v(.033, .046, .049).applyQuaternion(cupAngle).add(cup);
        const holding = v(.93, -.11, .35).normalize().applyQuaternion(twist);

        for (const side of sides) {
            const { sign } = side;
            const ankle = side.ankleRest.clone();
            ankle.set(sign * (.106 + .014 * Math.max(0, sign)), .018 + .009 * sin(rhythm + sign),
                .267 + .061 * sign + .015 * sin(rhythm + sign));
            solve(side.thigh, side.calf, side.ankle, ankle, v(sign * .22, .24, 1));
            footPose(side, sign * .15, .11 + .028 * sin(rhythm + sign), 0);
            worldTilt(side.shoulder, .036, sign * .021, -sign * .081);
            if (sign < 0) {
                solve(side.upper, side.lower, side.hand, handle.clone().addScaledVector(holding, -.073), v(-.84, -.92, -.12));
                handPose(side, holding, v(.29, -.26, -.92).applyQuaternion(twist), .94, 0, time, 1);
                holdEnamelCup(side, cup, cupAngle, twist, 1);
            } else {
                solve(side.upper, side.lower, side.hand, v(.201, .628 + .007 * breath, .155), v(.83, -.86, -.40));
                handPose(side, v(-.24, -.54, .86), v(.10, -.95, -.23), .25 + .035 * easeBack);
            }
        }
        socket.position.copy(right.hand.worldToLocal(cup));
        orient(socket, cupAngle);
        return .42 + .10 * breath - .16 * sip;
    }

    function workSit(time, duration) {
        const rhythm = time / duration * tau;
        const inhale = sin(rhythm);
        const thinking = smoothstep(time, 1.45, 2.08) * (1 - smoothstep(time, 2.40, 3.12));
        placeHip(.003, .259 - hipHeight.y + .003 * inhale, -.154);
        worldTilt(hip, -.060, -.025, .0);
        worldTilt(waist, .108, 0, -.012);
        worldTilt(spine, .103 - .032 * thinking, -.024, .012);
        worldTilt(chest, .041 + .017 * inhale, .014, -.016);
        worldTilt(neck, .047 - .048 * thinking, -.020, .011);
        worldTilt(head, .152 - .129 * thinking, -.021 - .096 * thinking, -.024 + .063 * thinking);
        for (const eye of eyes) worldTilt(eye, .076 * (1 - thinking), -.042 * thinking, 0);
        focusEyes(lerp(.58, 1.72, thinking));

        const keys = workLayout.y + workLayout.keyHeight;
        for (const side of sides) {
            const { sign } = side;
            const ankle = v(-sign * .145, .087 + sign * .019, .237 + sign * .039);
            solve(side.thigh, side.calf, side.ankle, ankle, v(sign * 1, .029, .61));
            footPose(side, -sign * .95, .027 + sign * .045, 0);

            worldTilt(side.shoulder, .024, sign * .048, -sign * .072);
            const wrist = v(sign * (.115 + .004 * sin(rhythm + sign)) + workLayout.x,
                keys + .029 + .002 * sin(rhythm * 2 + sign), workLayout.z - .15);
            solve(side.upper, side.lower, side.hand, wrist, v(sign * .61, -.90, -.24));
            handPose(side, v(-sign * .109, -.06, 1), v(sign * .07, -1, -.05), .13);
            for (const [index, digit] of side.digits.entries()) {
                const taps = [11, 16, 9, 7, 5][index];
                const tap = Math.max(0, sin(rhythm * taps + index * 1.69 + sign)) ** 4 * (1 - .82 * thinking);
                const height = keys + .005 + (index === 4 ? .016 : .012) * (1 - tap);
                setFinger(digit, keyBend(digit, side.fingertips[index], height));
            }
        }
        return .31 + .16 * thinking + .035 * inhale;
    }

    function workDeparture(time, duration) {
        const p = time / duration;
        const lean = smoothstep(p, .19, .56) * (1 - smoothstep(p, .63, .82));
        const touch = smoothstep(p, .06, .20);
        const carry = smoothstep(p, .36, .47);
        const glance = smoothstep(p, .63, .87);
        const laptop = workLayout.departureLaptop(p, smoothstep);
        placeHip(.003 - .019 * lean, .259 - hipHeight.y, -.154 + .029 * lean);
        worldTilt(hip, -.060 + .073 * lean, -.025, .043 * lean);
        worldTilt(waist, .108 + .023 * lean, 0, -.012);
        worldTilt(spine, .103 + .054 * lean, -.024, .012 + .081 * lean);
        worldTilt(chest, .041 + .045 * lean, .014 + .088 * glance, -.016 + .036 * lean);
        worldTilt(neck, .047, -.02 + .14 * glance, .011);
        worldTilt(head, .152 + .032 * lean + .095 * glance, -.021 + .40 * glance, -.024 - .043 * glance);
        portraitGaze(v(-.035 + .55 * glance, -.29 - .28 * glance, 1), 2.5);

        for (const side of sides) {
            const { sign } = side;
            const release = sign > 0 ? smoothstep(p, .47, .67) : smoothstep(p, .63, .77);
            const ankle = v(-sign * .145, .087 + sign * .019, .237 + sign * .039);
            solve(side.thigh, side.calf, side.ankle, ankle, v(sign, .029, .61));
            footPose(side, -sign * .95, .027 + sign * .045, 0);
            worldTilt(side.shoulder, .024, sign * .048, -sign * .072);
            const wrist = v(workLayout.x + sign * .115, workLayout.y + workLayout.keyHeight + .029, workLayout.z - .15);
            const support = v(laptop.x + (sign < 0 ? .043 : .163), laptop.y + .052, laptop.z - .081);
            if (sign < 0) {
                const lidAngle = PI + laptop.lid;
                const lidEdge = v(laptop.x - .100, laptop.y + .047 + .213 * sin(lidAngle),
                    laptop.z + .070 - .196 * cos(lidAngle));
                wrist.lerp(lidEdge.lerp(support, carry), touch);
            } else {
                wrist.lerp(support, carry);
            }
            wrist.lerp(v(sign * .247, .275, .188 + sign * .015), release);
            const direction = v(-sign * .109, -.06, 1).lerp(v(-.24, -.15, 1), carry)
                .lerp(v(-sign * .53, -.34, .84), release);
            const palm = v(sign * .07, -1, -.05).lerp(v(sign * .26, -.96, -.15), release);
            solve(side.upper, side.lower, side.hand, wrist, v(sign * .64, -.9, -.22));
            handPose(side, direction, palm, .13 + .22 * carry * (1 - release) + .10 * release);
        }
        return .31 + .07 * glance;
    }

    function skillsPortrait(time, duration) {
        const p = time / duration;
        const study = smoothstep(p,.11,.41) * (1 - smoothstep(p,.69,.98));
        const turn = smoothstep(p, 0, .86);
        const breath = sin(tau * p - .4);
        const settle = smoothstep(p, .05, .68);
        placeHip(.026 + .013 * settle, -.023 + .003 * breath, .013);
        worldTilt(hip, -.018, .024, -.043 - .013 * settle);
        worldTilt(waist, .025 + .009 * breath, -.019, .019);
        worldTilt(spine, .009, -.022, .018);
        worldTilt(chest, -.021 + .006 * breath, .024 + .043 * turn, .006);
        worldTilt(neck, -.012, .012 + .026 * turn - .075 * study, -.015);
        worldTilt(head, .012 + .014 * settle + .135 * study, .008 + .089 * turn - .18 * study, -.030 + .016 * settle);

        // Give both eyes the same distant point in space, with a small amount of convergence.
        portraitGaze(v(.064 + .131 * turn - .48 * study, -.047 + .004 * breath - .24 * study, 1));
        for (const side of sides) {
            const { sign } = side;
            const ankle = side.ankleRest.clone();
            ankle.x = sign * (sign < 0 ? .113 : .093);
            ankle.z = sign < 0 ? .068 : -.034;
            solve(side.thigh, side.calf, side.ankle, ankle, v(sign * .12, 0, 1));
            footPose(side, sign * .131, 0, 0);
            worldTilt(side.shoulder, .011 * breath, sign * .021, -sign * .061);
            const wrist = v(sign * .256 + .020 * settle,
                .929 + sign * .017 + .005 * breath, .014 - sign * .013 + .006 * settle);
            solve(side.upper, side.lower, side.hand, wrist, v(sign * .73, -.52, -.57));
            handPose(side, v(-sign * .08, -1, .19 + sign * .036), v(-sign, -.065, .24), .29 + .035 * breath);
        }
        return .56 + .11 * settle;
    }

    function contactFarewell(time, duration) {
        const p = time / duration;
        const beat = (start, full, release, end) => smoothstep(p, start, full) * (1 - smoothstep(p, release, end));
        const strideHeight = beat(.147, .267, .627, .755);
        const steps = (time - 1.40) / 1.13;
        const rhythm = steps * tau;
        const lookAtLink = smoothstep(p, .865, .957);
        const point = beat(.872, .945, .991, 1.045);
        const wave = beat(.700, .769, .837, .905);
        const greeting = wave * sin(tau * 2.35 * (time - 7.28));
        const breath = sin(time * 2.05);

        placeHip(lerp(.031, .017 * sin(rhythm), strideHeight),
            -.025 + .004 * breath + strideHeight * (.039 - .010 * cos(rhythm * 2)), .015);
        worldTilt(hip, -.015 + .025 * strideHeight, .039 + .078 * strideHeight * sin(rhythm), -.043);
        worldTilt(waist, .025, -.020, .020 - .020 * point);
        worldTilt(spine, .011, .040 * lookAtLink - .072 * strideHeight * sin(rhythm), .018);
        worldTilt(chest, -.023 + .009 * breath, .029 + .111 * lookAtLink, .006 + .031 * wave);
        worldTilt(neck, .011, .070 * lookAtLink, -.014);
        worldTilt(head, .015 + .085 * lookAtLink,
            .040 + .207 * lookAtLink - .054 * wave, -.030 + .034 * point - .024 * wave);
        const focus = lookAtLink;
        portraitGaze(v(lerp(.08, .53, focus), lerp(-.047, -.21, focus), 1));

        for (const side of sides) {
            const { sign } = side;
            const phase = ((steps + (sign < 0 ? .5 : 0)) % 1 + 1) % 1;
            const stride = gait(phase);
            const ankle = side.ankleRest.clone();
            ankle.x = sign * lerp(.104, .081, strideHeight);
            ankle.z = lerp(sign < 0 ? .054 : -.024, stride.z * .67, strideHeight);
            ankle.y += stride.lift * strideHeight;
            solve(side.thigh, side.calf, side.ankle, ankle, v(sign * .12, 0, 1));
            footPose(side, sign * .129, stride.pitch * strideHeight, -.065 * strideHeight * smoothstep(stride.pitch, .15, .29));

            worldTilt(side.shoulder, .011 * breath, sign * .021, -sign * .074);
            const wrist = v(sign * .249 + .011, .925 + sign * .016 + .010 * breath,
                .017 - .112 * strideHeight * cos(tau * phase));
            const direction = v(-sign * .08, -1, .17 + .27 * strideHeight * cos(tau * phase));
            const palm = v(-sign, -.065, .24);
            const elbow = v(sign * .73, -.52, -.57);
            let curl = .27;
            if (sign > 0) {
                wrist.lerp(v(.320 + .032 * greeting, 1.407 + .015 * greeting, .159), wave);
                direction.lerp(v(.16 + .36 * greeting, 1, .08), wave);
                palm.lerp(v(.16, -.07, .94), wave);
                elbow.lerp(v(.88, -.86, .09), wave);
                curl = lerp(curl, .067, wave);
                wrist.lerp(v(.435, 1.173, .164), point);
                direction.lerp(v(.93, .16, .24), point);
                palm.lerp(v(-.14, .95, .19), point);
                elbow.lerp(v(.44, -.96, -.23), point);
                curl = lerp(curl, .22, point);
            }
            solve(side.upper, side.lower, side.hand, wrist, elbow);
            handPose(side, direction, palm, curl);
        }
        return .51 + .20 * wave + .11 * lookAtLink;
    }

    function pose(name, time, duration) {
        for (const [node, base] of rest) node.quaternion.copy(base);
        hipsControl.position.copy(restHips);
        socket.position.set(0, 0, 0);
        socket.quaternion.identity();
        if (name === "WorkSit") return workSit(time, duration);
        if (name === "WorkDeparture") return workDeparture(time, duration);
        if (name === "SkillsPortrait") return skillsPortrait(time, duration);
        if (name === "ContactFarewell") return contactFarewell(time, duration);
        if (name === "HeroIntro" || name === "HeroDeskWork") return deskPose(time, name === "HeroIntro");
        if (name === "EducationPerch") return educationPerch(time, duration);
        const cycle = time / duration;
        const rhythm = cycle * tau;
        const wave = name === "Wave";
        const work = name === "Work";
        const skillsCoffee = name === "SkillsCoffee";
        const coffee = name === "Coffee" || skillsCoffee;
        const walk = name === "Walk";
        const beat = (start, full, release, end) => smoothstep(time, start, full) * (1 - smoothstep(time, release, end));
        const gesture = wave ? beat(.25, 1.08, 3.04, 4.21) : 0;
        const greeting = gesture * sin(tau * 1.55 * (time - .93));
        const sip = coffee ? beat(.95, 2.02, 3.37, 4.72) : 0;
        const attention = work ? beat(3.86, 4.48, 5.15, 5.79) : 0;
        const inhale = sin(rhythm);
        const sway = sin(rhythm * .5) ** 2;

        placeHip(
            work ? .009 + .011 * sway : walk ? .021 * cos(rhythm) : .027 + .012 * inhale - .015 * gesture,
            work ? .521 - hipHeight.y + .004 * inhale : walk ? -.029 - .010 * cos(rhythm * 2) : -.015 + .004 * inhale,
            work ? -.147 + .009 * sway : walk ? -.019 : .012 + .009 * sway
        );
        worldTilt(hip, work ? -.036 : walk ? .031 : -.008,
            walk ? .112 * sin(rhythm) : .043 + .053 * gesture, work ? -.026 : walk ? -.034 * cos(rhythm) : -.055 + .039 * gesture);
        worldTilt(waist, work ? .070 : .028, .018, work ? .009 : .025);
        worldTilt(spine, work ? .080 - attention * .028 : walk ? .042 : .024 + .016 * inhale, walk ? -.075 * sin(rhythm) : -.024, .024);
        worldTilt(chest, work ? .038 - .032 * attention : -.023 + .009 * inhale - .045 * sip,
            walk ? -.116 * sin(rhythm) : -.025 - .053 * gesture, work ? .006 : .028 - gesture * .05);
        worldTilt(neck, work ? .028 : -.018, walk ? .043 * sin(rhythm) : -.013, -.018);
        worldTilt(head, work ? .115 - .16 * attention : -.017 + .025 * inhale - .076 * sip,
            work ? -.057 + .12 * attention : .051 * inhale - .064 * gesture,
            work ? -.032 * attention : .042 * gesture - .03 * sway);
        for (const eye of eyes) worldTilt(eye, work ? .035 * (1 - attention) : 0, work ? -.034 + .028 * attention : .027 * inhale, 0);
        if (skillsCoffee) portraitGaze(v(-.09 - .16 * sip, -.036 - .052 * sip, 1));
        const cupAngle = q().setFromEuler(new T.Euler((skillsCoffee ? -.36 : -.43) * sip + .012 * inhale,
            skillsCoffee ? -1.85 + .08 * sip : -.66 + .14 * sip, .036 * sip));
        const cupRest = skillsCoffee ? v(-.154, 1.104 + .006 * inhale, .281) : v(-.203, 1.024, .177);
        const cupAtMouth = head.localToWorld(lipAnchor.clone())
            .add(skillsCoffee ? v(.002, .008, -.002) : v(.010, -.004, .038))
            .sub((skillsCoffee ? v(-.036, .081, .001) : v(.008, .072, -.004)).applyQuaternion(cupAngle));
        const cup = cupRest.lerp(cupAtMouth, sip);
        if (skillsCoffee) cup.z += .12 * sip * (1 - sip);

        for (const side of sides) {
            const { sign } = side;
            const limbPhase = (cycle + (sign < 0 ? .5 : 0)) % 1;
            const stride = walk ? gait(limbPhase) : null;
            const ankle = side.ankleRest.clone();
            ankle.x = sign * (work ? .121 : walk ? .086 : .098);
            ankle.z = work ? .331 + sign * .040 : walk ? stride.z : sign > 0 ? .030 : -.086;
            if (stride) ankle.y += stride.lift;
            solve(side.thigh, side.calf, side.ankle, ankle, v(sign * (work ? .38 : .12), work ? .20 : -.04, 1));
            footPose(side, sign * (work ? .17 : .095), stride?.pitch ?? 0, stride ? -.09 * smoothstep(stride.pitch, .15, .28) : 0);

            const shoulderDrop = work ? .077 : .108;
            worldTilt(side.shoulder, work ? .04 : 0, work ? sign * .038 : 0, -sign * shoulderDrop + (wave && sign < 0 ? -.05 * gesture : 0));
            if (skillsCoffee && sign < 0) {
                holdStandingCup(side, cup, cupAngle);
                continue;
            }
            const shoulder = side.upper.getWorldPosition(v());
            const wrist = v(sign * .211 + .012 * sway, .926 + .008 * inhale + sign * .010, -.066 + sign * .014);
            let direction = v(-sign * .10, -1, .115);
            let palm = v(-sign, -.03, -.10);
            let pole = v(sign * .39, -.12, -.92);
            let curl = .20 + .027 * sin(rhythm + sign);
            let pulse = 0;
            if (walk) {
                wrist.x = sign * .224;
                wrist.y = .946 + .021 * cos(rhythm * 2);
                wrist.z = -.053 - .143 * cos(tau * limbPhase);
                direction = v(-sign * .10, -1, .095 + .26 * cos(tau * limbPhase));
            }
            if (work) {
                const typing = (1 - attention * .79) * (.72 + .21 * sin(rhythm * 2));
                wrist.set(sign * .100 + .004 * sin(rhythm + sign),
                    .606 + .0035 * typing * sin(tau * 3.8 * time + sign), .095 + .007 * sin(rhythm));
                direction = v(-sign * .13, -.081, 1);
                palm = v(sign * .095, -1, -.09);
                pole = v(sign * .81, -.89, -.08);
                curl = .096;
                pulse = .32 * typing;
            }
            if (wave && sign < 0) {
                const raise = v(-.308 - .019 * greeting, 1.489 + gesture * .035 + .018 * greeting, .160 + .012 * sin(rhythm));
                wrist.lerp(raise, gesture);
                direction.lerp(v(-.17 - .33 * greeting, 1, .04 + .06 * greeting), gesture);
                palm.lerp(v(.06, -.10, 1), gesture);
                pole = v(-1, -.86, .15);
                curl = lerp(curl, .044 + .045 * sin(rhythm + .7), gesture);
            }
            if (coffee && sign < 0) {
                direction = v(.90, -.048 + .09 * sip, .37).normalize();
                palm = v(.37, -.34, -.88);
                wrist.copy(cup).add(v(-.036, .038, -.003).applyQuaternion(cupAngle)).addScaledVector(direction, -.074);
                pole = v(-.76, -1, .18);
                curl = .97;
            }
            if (work && shoulder.distanceTo(wrist) > .49) wrist.y += .018;
            solve(side.upper, side.lower, side.hand, wrist, pole);
            handPose(side, direction, palm, curl, pulse, time, coffee && sign < 0 ? 1 : 0);
        }
        if (coffee) {
            socket.position.copy(right.hand.worldToLocal(cup.clone()));
            orient(socket, cupAngle);
        }
        return work ? .25 + .13 * attention
            : skillsCoffee ? .49 - .13 * sip : coffee ? .24 - .11 * sip : .31 + .40 * gesture + .05 * sway;
    }

    const durations = { ContactFarewell: 9.5, WorkDeparture: 3.7, SkillsCoffee: 7.8 };
    const definitions = only ? [{ name: only, seconds: durations[only] }] : workLayout ? [{ name: "WorkSit", seconds: workLayout.duration },
        { name: "WorkDeparture", seconds: durations.WorkDeparture }, { name: "SkillsPortrait", seconds: 1.8 }] : [...motions, { name: "HeroIntro", seconds: workspace.introDuration },
        { name: "HeroDeskWork", seconds: workspace.workDuration }, { name: "EducationPerch", seconds: 5.6 }
    ];
    return definitions.map(({ name, seconds }) => {
        const sampleRate = name.startsWith("Hero") || ["EducationPerch", "ContactFarewell", "SkillsCoffee", "WorkDeparture"].includes(name) ? 36 : 25;
        const sampleCount = Math.round(seconds * sampleRate);
        const times = Float32Array.from({ length: sampleCount + 1 }, (_, i) => seconds * i / sampleCount);
        const curves = tracks.map(() => []);
        const expression = [];
        for (const time of times) {
            expression.push(pose(name, time, seconds));
            tracks.forEach(([node, attribute], i) => curves[i].push(...node[attribute].toArray()));
        }
        return { name, times, expression: new Float32Array(expression), tracks: tracks.map(([node, property], i) => ({
            target: { node: node.userData.index, path: property === "position" ? "translation" : "rotation" },
            values: new Float32Array(curves[i])
        })) };
    });
}

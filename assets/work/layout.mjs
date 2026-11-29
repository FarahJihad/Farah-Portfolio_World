export const lap = {
    x: .012,
    y: .281,
    z: .282,
    width: .423,
    keyHeight: .016,
    duration: 5.25
};

export const folder = { width: .38, height: .256, depth: .018, x: .565, y: .016, z: .102 };

export function departureLaptop(progress, blend) {
    const close = blend(progress, .19, .43);
    const setDown = blend(progress, .37, .65);
    return {
        x: lap.x - .53 * setDown,
        y: lap.y * (1 - setDown) + .015 * setDown,
        z: lap.z + .165 * setDown,
        lid: (-2.479862 + 2.465 * close)
    };
}

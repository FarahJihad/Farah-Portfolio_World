import * as T from "three";

const clips = new Map();

export function readFarahClip(url, name) {
    const key = url.href ?? String(url);
    if (!clips.has(key)) {
        clips.set(key, decodeClip(url, name).catch(error => {
            clips.delete(key);
            throw error;
        }));
    }
    return clips.get(key);
}

async function decodeClip(url, name) {
    const response = await fetch(url);
    if (!response.ok) throw new Error("Farah’s pose could not be loaded.");
    const bytes = await response.arrayBuffer();
    const headerBytes = new DataView(bytes).getUint32(0, true);
    const { length, tracks } = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, headerBytes)));
    let cursor = 4 + Math.ceil(headerBytes / 4) * 4;
    const times = new Float32Array(bytes, cursor, length);
    cursor += times.byteLength;
    const keys = tracks.map(({ name, size }) => {
        const values = new Float32Array(bytes, cursor, length * size);
        cursor += values.byteLength;
        if (size === 4) return new T.QuaternionKeyframeTrack(name + ".quaternion", times, values);
        if (size === 3) return new T.VectorKeyframeTrack(name + ".position", times, values);
        return new T.NumberKeyframeTrack(name + ".morphTargetInfluences[0]", times, values);
    });
    return new T.AnimationClip(name, -1, keys);
}

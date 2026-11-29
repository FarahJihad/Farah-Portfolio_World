let transcoder;

export function projectTranscoder(renderer, KTX2Loader) {
    if (!transcoder) {
        transcoder = new KTX2Loader()
            .setTranscoderPath(new URL("./vendor/basis/", import.meta.url).href)
            .setWorkerLimit(2).detectSupport(renderer);
        function disposeAfterNavigation(event) {
            if (event.persisted) return;
            transcoder.dispose();
            window.removeEventListener("pagehide", disposeAfterNavigation);
        }
        window.addEventListener("pagehide", disposeAfterNavigation);
    }
    return transcoder;
}

export async function createProjectLoader(renderer) {
    const [{ GLTFLoader }, { KTX2Loader }, { MeshoptDecoder }] = await Promise.all([
        import("./vendor/loaders/GLTFLoader.js"),
        import("./vendor/loaders/KTX2Loader.js"),
        import("./vendor/libs/meshopt_decoder.module.js")
    ]);
    const textures = new KTX2Loader()
        .setTranscoderPath(new URL("./vendor/basis/", import.meta.url).href)
        .setWorkerLimit(2).detectSupport(renderer);
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(textures);
    return { loader, dispose: () => textures.dispose() };
}

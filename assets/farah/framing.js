// Compose inside the viewfinder, then render the full stage beyond it.
export function frameStage(camera, stage, viewfinder) {
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    if (!width || !height || !viewfinder.offsetWidth || !viewfinder.offsetHeight) return null;
    camera.setViewOffset(viewfinder.offsetWidth, viewfinder.offsetHeight,
        -viewfinder.offsetLeft, -viewfinder.offsetTop, width, height);
    return { width, height };
}

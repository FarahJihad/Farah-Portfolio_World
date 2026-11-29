import {
    HalfFloatType, Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial,
    UnsignedByteType, Vector2, WebGLRenderTarget
} from "three";

export function makeDissolve(renderer) {
    const type = renderer.extensions.has("EXT_color_buffer_float") ? HalfFloatType : UnsignedByteType;
    const outgoing = new WebGLRenderTarget(1, 1, { type });
    const incoming = new WebGLRenderTarget(1, 1, { type });
    const viewport = new Vector2();
    const material = new ShaderMaterial({
        uniforms: {
            outgoing: { value: outgoing.texture },
            incoming: { value: incoming.texture },
            amount: { value: 0 },
            lensReveal: { value: false }
        },
        transparent: true,
        premultipliedAlpha: true,
        depthTest: false,
        depthWrite: false,
        vertexShader: `
            varying vec2 imageUV;
            void main() {
                imageUV = uv;
                gl_Position = vec4(position.xy, 0.0, 1.0);
            }
        `,
        fragmentShader: `
            uniform sampler2D outgoing;
            uniform sampler2D incoming;
            uniform float amount;
            uniform bool lensReveal;
            varying vec2 imageUV;

            void main() {
                float blend = amount;
                if (lensReveal) {
                    float distanceToFocus = length((imageUV - vec2(0.68, 0.42)) * vec2(1.0, 0.92));
                    float radius = mix(-0.14, 1.0, amount);
                    blend = 1.0 - smoothstep(radius - 0.10, radius + 0.10, distanceToFocus);
                }
                vec4 result = mix(texture2D(outgoing, imageUV), texture2D(incoming, imageUV), blend);
                gl_FragColor = vec4(result.rgb / max(result.a, 0.0001), result.a);
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
                #include <premultiplied_alpha_fragment>
            }
        `
    });
    const scene = new Scene();
    const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 2);
    const quad = new Mesh(new PlaneGeometry(2, 2), material);
    quad.frustumCulled = false;
    scene.add(quad);

    return {
        render(from, to, amount, { lensReveal = false } = {}) {
            renderer.getDrawingBufferSize(viewport);
            const fit = Math.min(1, 1300 / Math.max(viewport.x, viewport.y));
            const width = Math.max(1, Math.round(viewport.x * fit));
            const height = Math.max(1, Math.round(viewport.y * fit));
            outgoing.setSize(width, height);
            incoming.setSize(width, height);
            try {
                renderer.setRenderTarget(outgoing);
                from();
                renderer.setRenderTarget(incoming);
                to();
            } finally {
                renderer.setRenderTarget(null);
            }
            material.uniforms.amount.value = amount;
            material.uniforms.lensReveal.value = lensReveal;
            renderer.render(scene, camera);
        },
        dispose() {
            outgoing.dispose();
            incoming.dispose();
            material.dispose();
            quad.geometry.dispose();
        }
    };
}

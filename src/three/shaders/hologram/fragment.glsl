#include ../includes/avatar-progress/fragment.glsl;

varying vec3 vNormal;
varying vec3 vWorldPos;
varying vec3 vPosition;

uniform vec3 uColor;
uniform float uTime;

void main() {
    vec3 normal = normalize(vNormal);

    if (!gl_FrontFacing)
        normal *= -1.0;

    float progress = 1.0 - getProgress();
    if (progress < 0.002) discard;

    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float ndv = clamp(dot(viewDir, normal), 0.0, 1.0);
    float fresnel = pow(1.0 - ndv, 2.2);

    // Subtle liquid caustic shimmer inside cryo fluid
    float caustic = 0.5 + 0.5 * sin(vWorldPos.y * 8.0 + vWorldPos.x * 6.0 - uTime * 1.4)
                        * cos(vWorldPos.z * 7.0 - vWorldPos.y * 5.0 + uTime * 0.9);

    // Top & bottom cryo LED rim illumination on the suspended stasis form
    float topLight = smoothstep(0.15, 0.95, normal.y) * 0.45;
    float bottomLight = smoothstep(0.15, 0.95, -normal.y) * 0.35;

    // Pearlescent ice-white core blending into electric cryo-cyan rim (matching bio-stasis pod suit)
    vec3 iceWhite = vec3(0.84, 0.96, 1.0);
    vec3 deepCyan = vec3(0.06, 0.56, 0.95);
    vec3 col = mix(deepCyan, uColor, 0.55);
    col = mix(col, iceWhite, clamp(fresnel * 0.72 + topLight * 0.6, 0.0, 1.0));

    // Luminous intensity: solid pearlescent core + bright glowing rim + subtle liquid shimmer
    float bodyGlow = 0.24 + topLight * 0.45 + bottomLight * 0.35 + caustic * 0.10;
    float holographic = bodyGlow + fresnel * 1.15;

    if (!gl_FrontFacing)
        holographic *= 0.25;

    gl_FragColor = vec4(col, min(holographic * progress, 0.96));
}

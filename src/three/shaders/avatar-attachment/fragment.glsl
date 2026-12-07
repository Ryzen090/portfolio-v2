#include ../includes/avatar-progress/fragment.glsl;
#include ../includes/about-ambient.glsl;

uniform sampler2D uMatcap;

varying vec3 vViewPosition;
varying vec3 vNormal;
varying float vShade;

void main() {
    float progress = getProgress();
    if (progress < 0.005) discard;

    vec3 viewDir = normalize(vViewPosition);
    vec3 n = normalize(vNormal);

    vec3 x = normalize(vec3(viewDir.z, 0.0, -viewDir.x));
    vec3 y = cross(viewDir, x);
    vec2 uv = vec2(dot(x, n), dot(y, n)) * 0.495 + 0.5;

    vec3 matcapColor = texture2D(uMatcap, uv).rgb * vShade;
    matcapColor = applyAmbient(matcapColor);

    gl_FragColor = vec4(matcapColor, progress);
}

#include ../includes/avatar-progress/fragment.glsl;
#include ../includes/about-ambient.glsl;

uniform sampler2D uHeadTexture;
uniform sampler2D uSkinMatcap;
uniform sampler2D uHairMatcap;

varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vViewPosition;
varying float vHeadPart;

void main() {
    float progress = getProgress();
    if (progress < 0.005) discard;

    vec3 viewDir = normalize(vViewPosition);
    vec3 n = normalize(vNormal);

    vec3 x = normalize(vec3(viewDir.z, 0.0, -viewDir.x));
    vec3 y = cross(viewDir, x);
    vec2 matcapUv = vec2(dot(x, n), dot(y, n)) * 0.495 + 0.5;

    vec3 origTex = texture2D(uHeadTexture, vUv).rgb;
    float origLuma = dot(origTex, vec3(0.299, 0.587, 0.114));

    // Fair porcelain warm peach skin with subtle baked AO preserved from original head texture (inner ears / chin)
    float skinAo = clamp(origLuma / 0.72, 0.80, 1.03);
    vec3 skinColor = texture2D(uSkinMatcap, matcapUv).rgb * skinAo;

    // Deep jet-black inner hair base cap beneath the sculpted 3D wavy hair locks
    vec3 hairColor = texture2D(uHairMatcap, matcapUv).rgb * 0.78;

    float hairMask = smoothstep(0.35, 0.65, vHeadPart);
    vec3 finalColor = mix(skinColor, hairColor, hairMask);

    gl_FragColor = vec4(applyAmbient(finalColor), progress);
}

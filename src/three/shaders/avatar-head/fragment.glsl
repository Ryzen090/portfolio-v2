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
    if (!gl_FrontFacing) n = -n;

    vec3 x = normalize(vec3(viewDir.z, 0.0, -viewDir.x));
    vec3 y = cross(viewDir, x);
    vec2 matcapUv = vec2(dot(x, n), dot(y, n)) * 0.495 + 0.5;

    vec3 origTex = texture2D(uHeadTexture, vUv).rgb;
    float origLuma = dot(origTex, vec3(0.299, 0.587, 0.114));

    // Only apply subtle baked AO inside the ear hollows (never darken the forehead/temple border where original hair shadow lived)
    float isEarUv = step(0.54, vUv.x) * (1.0 - step(0.24, vUv.y)) + step(0.34, vUv.x) * (1.0 - step(0.58, vUv.x)) * step(0.76, vUv.y);
    float earAo = mix(1.0, clamp(origLuma / 0.72, 0.86, 1.02), clamp(isEarUv, 0.0, 1.0));
    vec3 skinColor = texture2D(uSkinMatcap, matcapUv).rgb * earAo;

    // Deep jet-black inner hair base cap beneath the sculpted 3D wavy hair locks
    vec3 hairColor = texture2D(uHairMatcap, matcapUv).rgb * 0.78;

    float hairMask = smoothstep(0.35, 0.65, vHeadPart);
    vec3 finalColor = mix(skinColor, hairColor, hairMask);

    gl_FragColor = vec4(applyAmbient(finalColor), progress);
}

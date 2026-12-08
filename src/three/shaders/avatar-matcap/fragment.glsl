#include ../includes/avatar-progress/fragment.glsl;
#include ../includes/about-ambient.glsl;

uniform sampler2D uMatcapJacket;
uniform sampler2D uMatcapShirt;
uniform sampler2D uMatcapPants;
uniform sampler2D uMatcapShoes;
uniform sampler2D uMatcapSkin;

varying vec3 vViewPosition;
varying vec3 vNormal;
varying vec4 vMatWeights;
varying float vIsTorso;
varying vec3 vTorsoLocalPos;
varying float vWristCoord;
varying float vShade;

void main() {
    float progress = getProgress();
    if (progress < 0.005) discard;

    vec3 viewDir = normalize(vViewPosition);
    vec3 n = normalize(vNormal);
    if (!gl_FrontFacing) n = -n;

    vec3 x = normalize(vec3(viewDir.z, 0.0, -viewDir.x));
    vec3 y = cross(viewDir, x);
    vec2 uv = vec2(dot(x, n), dot(y, n)) * 0.495 + 0.5;

    vec3 jacketCol = texture2D(uMatcapJacket, uv).rgb;
    vec3 shirtCol = texture2D(uMatcapShirt, uv).rgb;
    vec3 pantsCol = texture2D(uMatcapPants, uv).rgb;
    vec3 shoesCol = texture2D(uMatcapShoes, uv).rgb;
    vec3 skinCol = texture2D(uMatcapSkin, uv).rgb;

    // One-hot material blending (x=jacket, y=pants, z=shoes, w=skin) -> zero intermediate band artifacts!
    vec4 w = max(vMatWeights, 0.0);
    float wSum = max(w.x + w.y + w.z + w.w, 0.0001);
    w /= wSum;
    vec3 matcapColor = jacketCol * w.x + pantsCol * w.y + shoesCol * w.z + skinCol * w.w;

    // Crisp sleeve-to-hand wrist cuff on arms (vWristCoord > -5.0 only on arm/hand vertices)
    if (vWristCoord > -5.0) {
        float handMask = smoothstep(0.455, 0.485, vWristCoord);
        // Subtle dark bomber elastic cuff right before the hand
        float cuffBand = smoothstep(0.37, 0.43, vWristCoord) * (1.0 - handMask);
        vec3 sleeveCol = jacketCol * (1.0 - cuffBand * 0.16);
        matcapColor = mix(sleeveCol, skinCol, handMask);
    }

    // Crisp open-front black bomber jacket over white crew-neck inner tee on torso
    if (vIsTorso > 0.5) {
        float tx = vTorsoLocalPos.x - 0.015;
        float ty = vTorsoLocalPos.y;
        float tz = vTorsoLocalPos.z;

        // Only open on the front chest (+Z)
        float frontMask = smoothstep(0.02, 0.11, tz);
        // Opening slightly wider near collarbone, gently straight down to waist
        float halfOpen = mix(0.135, 0.158, clamp((ty + 0.95) / 1.10, 0.0, 1.0));
        float distFromCenter = abs(tx);

        // White inner crew-neck t-shirt mask
        float shirtMask = (1.0 - smoothstep(halfOpen - 0.010, halfOpen + 0.008, distFromCenter)) * frontMask;

        // Subtle crew-neck rib seam right at top of white inner shirt
        float crewRib = exp(-pow((ty - 0.095) * 42.0, 2.0)) * shirtMask;
        vec3 innerShirt = shirtCol * (1.0 - crewRib * 0.07);

        // Sleek subtle silver-gray metallic zipper edge along left & right jacket placket
        float zipDist = abs(distFromCenter - (halfOpen + 0.013));
        float zipMask = (1.0 - smoothstep(0.004, 0.012, zipDist)) * frontMask * step(-0.96, ty) * step(ty, 0.09);

        // Subtle dark bomber elastic hem along jacket bottom
        float hemBand = smoothstep(-0.84, -0.94, ty) * (1.0 - shirtMask);
        vec3 styledJacket = jacketCol * (1.0 - hemBand * 0.14);

        // Subtle slanted bomber jacket side pockets on lower front
        float pocketX = smoothstep(0.22, 0.27, distFromCenter) * (1.0 - smoothstep(0.37, 0.42, distFromCenter));
        float pocketY = exp(-pow((ty + 0.65 - (distFromCenter - 0.25) * 0.55) * 38.0, 2.0));
        styledJacket *= (1.0 - pocketX * pocketY * frontMask * 0.24);

        matcapColor = mix(styledJacket, innerShirt, shirtMask);
        matcapColor = mix(matcapColor, vec3(0.58, 0.60, 0.64), zipMask * 0.85);
    }

    matcapColor *= vShade;
    matcapColor = applyAmbient(matcapColor);

    gl_FragColor = vec4(matcapColor, progress);
}

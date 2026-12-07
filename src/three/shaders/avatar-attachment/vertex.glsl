#include ../includes/avatar-progress/vertex.glsl;

attribute float aShade;

varying vec3 vNormal;
varying vec3 vViewPosition;
varying float vShade;

void main() {
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    vViewPosition = mvPosition.xyz;
    vNormal = normalize(normalMatrix * normal);
    vShade = aShade;

    vModelProgress = getModelProgress(position);
}

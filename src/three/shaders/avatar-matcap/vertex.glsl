#include <skinning_pars_vertex>
#include ../includes/avatar-progress/vertex.glsl;

attribute vec4 aMatWeights;
attribute float aIsTorso;
attribute vec3 aTorsoLocalPos;
attribute float aWristCoord;
attribute float aShade;

varying vec3 vNormal;
varying vec3 vViewPosition;
varying vec4 vMatWeights;
varying float vIsTorso;
varying vec3 vTorsoLocalPos;
varying float vWristCoord;
varying float vShade;

void main() {
    #include <skinbase_vertex>
    #include <begin_vertex>
    #include <skinning_vertex>

    #include <project_vertex>

    vec4 skinnedNormal = vec4(0.0);
    skinnedNormal += boneMatX * vec4(normal, 0.0) * skinWeight.x;
    skinnedNormal += boneMatY * vec4(normal, 0.0) * skinWeight.y;
    skinnedNormal += boneMatZ * vec4(normal, 0.0) * skinWeight.z;
    skinnedNormal += boneMatW * vec4(normal, 0.0) * skinWeight.w;

    vec4 viewPosition = modelViewMatrix * vec4(transformed, 1.0);
    vViewPosition = viewPosition.xyz;
    vNormal = normalize(normalMatrix * skinnedNormal.xyz);

    vMatWeights = aMatWeights;
    vIsTorso = aIsTorso;
    vTorsoLocalPos = aTorsoLocalPos;
    vWristCoord = aWristCoord;
    vShade = aShade;

    vModelProgress = getModelProgress(transformed);
}

import { Color, ShaderMaterial, DoubleSide, AdditiveBlending } from "three";

import vertexShader from "../../shaders/hologram/vertex.glsl";
import fragmentShader from "../../shaders/hologram/fragment.glsl";

let material: ShaderMaterial | null = null;

export const uniforms = {
  uTime: { value: 0 },
  uColor: { value: new Color("rgb(48, 228, 255)") },
  uProgress: { value: 0 },

  // New hologram effects
  uGlowStrength: { value: 1.6 },
  uScanlineStrength: { value: 0.35 },
  uFlickerStrength: { value: 0.035 },
};

const getMaterial = () => {
  if (material) return material;

  material = new ShaderMaterial({
    vertexShader,
    fragmentShader,

    transparent: true,
    depthWrite: false,
    depthTest: true,

    blending: AdditiveBlending,
    side: DoubleSide,

    uniforms,

    toneMapped: false,
  });

  return material;
};

export { getMaterial };

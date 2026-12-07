import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  LinearSRGBColorSpace,
  Mesh,
  ShaderMaterial,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import vertexShader from "../../shaders/avatar-attachment/vertex.glsl";
import fragmentShader from "../../shaders/avatar-attachment/fragment.glsl";
import { resources } from "../../../utils/resources";

// Builds a crisp folded black shirt/bomber jacket collar in spine2Bone local space.
// Neck verified at: X -0.117..0.150, Y 0.139..0.213, Z -0.182..0.081 (+Z is front chest)
function buildCollarGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];

  const cx = 0.015;
  const cz = -0.045;
  const steps = 40;
  // Angle 0 = front (+Z). Leave clean front opening for the white crew-neck inner tee!
  const startAngle = (32 * Math.PI) / 180;
  const endAngle = Math.PI * 2 - startAngle;

  // Cross-section profile of folded jacket shirt collar: [radialOffset, yOffset, shade]
  const profile: [number, number, number][] = [
    [0.145, 0.055, 0.65], // inner neck base
    [0.172, 0.205, 0.86], // top inner neck stand
    [0.212, 0.218, 1.05], // folded collar crest
    [0.315, 0.118, 0.99], // wide folded collar wing tip
    [0.320, 0.082, 0.86], // outer edge thickness
    [0.240, 0.068, 0.72], // underside tuck
    [0.155, 0.050, 0.62], // back to base
  ];

  const pLen = profile.length;
  const positions: number[] = [];
  const shades: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const angle = startAngle + u * (endAngle - startAngle);
    const sinA = Math.sin(angle);
    const cosA = Math.cos(angle);

    const frontFactor = Math.max(0, cosA);
    // Pointed folded shirt-collar tips resting cleanly on upper chest beside the white tee
    const flare = 1 + frontFactor * 0.36;
    const tipDrop = frontFactor * 0.075;
    const tipForward = frontFactor * 0.065;

    for (let j = 0; j < pLen; j++) {
      const [baseR, baseY, baseShade] = profile[j]!;
      const isWing = j === 3 || j === 4 ? 1 : 0;
      const r = baseR * (1 + isWing * (flare - 1));
      const y = baseY - isWing * tipDrop + (1 - frontFactor) * 0.012;
      const zShift = isWing * tipForward;

      const x = cx + sinA * r;
      const z = cz + cosA * r + zShift;

      positions.push(x, y, z);
      shades.push(baseShade);
    }
  }

  for (let i = 0; i < steps; i++) {
    for (let j = 0; j < pLen; j++) {
      const nj = (j + 1) % pLen;
      const a = i * pLen + j;
      const b = i * pLen + nj;
      const c = (i + 1) * pLen + j;
      const d = (i + 1) * pLen + nj;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  for (const endIdx of [0, steps]) {
    const base = endIdx * pLen;
    for (let j = 1; j < pLen - 1; j++) {
      if (endIdx === 0) {
        indices.push(base, base + j + 1, base + j);
      } else {
        indices.push(base, base + j, base + j + 1);
      }
    }
  }

  const collarGeo = new BufferGeometry();
  collarGeo.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  collarGeo.setAttribute("aShade", new BufferAttribute(new Float32Array(shades), 1));
  collarGeo.setIndex(indices);
  collarGeo.computeVertexNormals();
  parts.push(collarGeo.toNonIndexed());

  return mergeGeometries(parts, false);
}

export function createJacketCollarMesh(sharedUniforms: {
  uProgress: { value: number };
  uAmbientStrength: { value: number };
}): Mesh {
  const geometry = buildCollarGeometry();
  const jacketMatcap = resources.items["matcap-jacket"];
  jacketMatcap.colorSpace = LinearSRGBColorSpace;
  jacketMatcap.generateMipmaps = false;

  const material = new ShaderMaterial({
    vertexShader,
    fragmentShader,
    transparent: true,
    depthTest: true,
    depthWrite: true,
    side: DoubleSide,
    uniforms: {
      uMatcap: { value: jacketMatcap },
      ...sharedUniforms,
    },
  });

  const collarMesh = new Mesh(geometry, material);
  collarMesh.name = "chibi-jacket-collar";
  collarMesh.frustumCulled = false;
  collarMesh.renderOrder = 24;
  return collarMesh;
}

import {
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  DoubleSide,
  LinearSRGBColorSpace,
  Mesh,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import vertexShader from "../../shaders/avatar-attachment/vertex.glsl";
import fragmentShader from "../../shaders/avatar-attachment/fragment.glsl";
import { resources } from "../../../utils/resources";

type LockSpec = {
  points: [number, number, number][];
  width: number;
  thickness: number;
  segments?: number;
  radial?: number;
  twist?: number;
  rootTaper?: number;
  tipSharpness?: number;
  shadeBias?: number;
};

// Head center in headBone local space (verified against avatar.glb)
// Head sphere: X -0.60..0.59, Y -0.27..0.69, Z -0.26..0.47 (+Z is front face)
// Viewer's LEFT = -X, Viewer's RIGHT = +X
const HEAD_CENTER = new Vector3(0, 0.30, -0.04);

function createHairLock(spec: LockSpec): BufferGeometry {
  const {
    points,
    width,
    thickness,
    segments = 18,
    radial = 10,
    twist = 0,
    rootTaper = 0.72,
    tipSharpness = 1.15,
    shadeBias = 0,
  } = spec;

  const curvePoints = points.map(([x, y, z]) => new Vector3(x, y, z));
  const curve = new CatmullRomCurve3(curvePoints, false, "catmullrom", 0.5);

  const positions: number[] = [];
  const shades: number[] = [];
  const indices: number[] = [];

  const ringCount = segments + 1;
  const cols = radial;

  const tangent = new Vector3();
  const radialOut = new Vector3();
  const sideAxis = new Vector3();
  const outAxis = new Vector3();
  const pt = new Vector3();

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    curve.getPoint(t, pt);
    curve.getTangent(t, tangent).normalize();

    radialOut.subVectors(pt, HEAD_CENTER);
    if (radialOut.lengthSq() < 1e-5) radialOut.set(0, 1, 0);
    radialOut.normalize();

    sideAxis.crossVectors(tangent, radialOut);
    if (sideAxis.lengthSq() < 1e-4) {
      sideAxis.crossVectors(tangent, new Vector3(1, 0, 0));
    }
    sideAxis.normalize();
    outAxis.crossVectors(sideAxis, tangent).normalize();

    const angTwist = twist * t;
    const cosT = Math.cos(angTwist);
    const sinT = Math.sin(angTwist);
    const sAxis = sideAxis.clone().multiplyScalar(cosT).addScaledVector(outAxis, sinT);
    const oAxis = outAxis.clone().multiplyScalar(cosT).addScaledVector(sideAxis, -sinT);

    // Smooth sculpted Pixar ribbon taper: plush body tapering gracefully to soft groomed tip
    const rootScale = rootTaper + (1 - rootTaper) * Math.sin(Math.min(1, t * 2.2) * (Math.PI / 2));
    const tipScale = Math.pow(Math.max(0.015, 1 - Math.pow(t, 1.85)), tipSharpness);
    const profile = rootScale * tipScale;

    const w = width * profile;
    const th = thickness * profile;

    for (let j = 0; j < cols; j++) {
      const phi = (j / cols) * Math.PI * 2;
      const c = Math.cos(phi);
      const s = Math.sin(phi);

      const ridge = s > 0 ? 1 + 0.14 * Math.pow(s, 2) : 0.78;
      const vx = pt.x + sAxis.x * (c * w) + oAxis.x * (s * th * ridge);
      const vy = pt.y + sAxis.y * (c * w) + oAxis.y * (s * th * ridge);
      const vz = pt.z + sAxis.z * (c * w) + oAxis.z * (s * th * ridge);
      positions.push(vx, vy, vz);

      const outerBoost = s > 0 ? 0.16 * s : -0.18 * -s;
      const lengthShade = 0.80 + 0.22 * Math.sin(t * Math.PI * 0.85);
      const shade = Math.min(1.18, Math.max(0.58, lengthShade + outerBoost + shadeBias));
      shades.push(shade);
    }
  }

  for (let i = 0; i < ringCount - 1; i++) {
    for (let j = 0; j < cols; j++) {
      const nextJ = (j + 1) % cols;
      const a = i * cols + j;
      const b = i * cols + nextJ;
      const c = (i + 1) * cols + j;
      const d = (i + 1) * cols + nextJ;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geom = new BufferGeometry();
  geom.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  geom.setAttribute("aShade", new BufferAttribute(new Float32Array(shades), 1));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

// Smooth volumetric scalp dome carved high and open across the entire forehead
// so the clean swept-back Pixar hairline frames the forehead & eyebrows naturally.
function createScalpVolumeDome(): BufferGeometry {
  const geo = new SphereGeometry(0.64, 36, 24);
  const pos = geo.attributes.position as BufferAttribute;
  const count = pos.count;
  const shades = new Float32Array(count);
  const v = new Vector3();

  for (let i = 0; i < count; i++) {
    v.fromBufferAttribute(pos, i);
    const dir = v.clone().normalize();

    // Slightly fuller asymmetric lift on viewer's left (-X) for the wavy quiff
    let sx = dir.x < 0 ? 1.08 : 1.02;
    let sy = 1.03;
    let sz = 1.02;

    // Carve open the entire forehead & face cleanly (+Z, below hairline)
    if (dir.z > 0.05 && dir.y < 0.70) {
      const zMask = Math.max(0, Math.min(1, (dir.z - 0.05) / 0.58));
      const yMask = Math.max(0, Math.min(1, (0.70 - dir.y) / 0.82));
      const faceMask = zMask * yMask;
      sz *= 1 - faceMask * 0.42;
      sx *= 1 - faceMask * 0.08;
      v.y += faceMask * 0.14;
    }

    // Keep ears cleanly uncovered without exposing bare skin patches above/behind ears
    if (Math.abs(dir.x) > 0.76 && dir.y < -0.12 && dir.z > -0.14 && dir.z < 0.22) {
      sx *= 0.94;
    }

    // Tuck lower nape cleanly so nothing peeks out below chin while sealing behind ears
    if (dir.y < -0.48) {
      const lowMask = Math.min(1, (-0.48 - dir.y) / 0.42);
      sx *= 1 - lowMask * 0.14;
      sz *= 1 - lowMask * 0.12;
    }

    const wave =
      Math.sin(dir.x * 5.5 + dir.z * 4.0) * 0.018 +
      Math.cos(dir.y * 6.0 - dir.z * 4.5) * 0.015;

    const px = v.x * sx - 0.02 + dir.x * wave;
    const py = v.y * sy + 0.46 + dir.y * wave;
    const pz = v.z * sz - 0.12 + dir.z * wave;

    pos.setXYZ(i, px, py, pz);
    shades[i] = Math.min(1.02, Math.max(0.64, 0.72 + (dir.y * 0.5 + 0.5) * 0.25));
  }

  geo.setAttribute("aShade", new BufferAttribute(shades, 1));
  geo.deleteAttribute("uv");
  geo.computeVertexNormals();
  return geo.toNonIndexed();
}

function buildFluffyHairGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  parts.push(createScalpVolumeDome());

  const addLock = (spec: LockSpec) => {
    parts.push(createHairLock(spec).toNonIndexed());
  };

  // =========================================================================
  // LAYER 1: SIGNATURE SWEPT-UP SIDE-PARTED WAVY QUIFF (Viewer's LEFT = -X)
  // Part sits slightly right of center (X ~ +0.06..+0.10). Thick sculpted S-waves
  // lift cleanly off the open forehead and sweep up & over toward -X!
  // =========================================================================

  // Hero front-left sweeping pompadour / wave crest rising from the part
  addLock({
    points: [
      [0.08, 0.68, 0.36],
      [-0.04, 0.88, 0.46],
      [-0.28, 0.99, 0.34],
      [-0.56, 0.88, 0.12],
      [-0.74, 0.76, -0.06],
    ],
    width: 0.21,
    thickness: 0.115,
    twist: 0.18,
    rootTaper: 0.62,
    shadeBias: 0.10,
  });

  // High lush secondary wave right behind the front crest (creates thick layered Pixar volume!)
  addLock({
    points: [
      [0.10, 0.78, 0.24],
      [-0.08, 1.04, 0.28],
      [-0.38, 1.08, 0.14],
      [-0.68, 0.92, -0.04],
      [-0.84, 0.78, -0.14],
    ],
    width: 0.22,
    thickness: 0.115,
    twist: 0.22,
    shadeBias: 0.11,
  });

  // Top-crown sweeping wave arching highest on the viewer's left
  addLock({
    points: [
      [0.14, 0.86, 0.10],
      [-0.06, 1.12, 0.08],
      [-0.36, 1.12, -0.08],
      [-0.64, 0.94, -0.24],
      [-0.78, 0.74, -0.34],
    ],
    width: 0.22,
    thickness: 0.11,
    twist: 0.14,
    shadeBias: 0.10,
  });

  // Lower-front hairline roll lifting cleanly above the left eyebrow
  addLock({
    points: [
      [0.06, 0.65, 0.40],
      [-0.14, 0.76, 0.46],
      [-0.40, 0.74, 0.36],
      [-0.64, 0.56, 0.14],
      [-0.66, 0.36, 0.02],
    ],
    width: 0.17,
    thickness: 0.088,
    twist: 0.12,
    shadeBias: 0.06,
  });

  // Signature delicate curved comma-strand sweeping gently across upper-left corner of forehead!
  addLock({
    points: [
      [0.02, 0.74, 0.43],
      [-0.12, 0.73, 0.48],
      [-0.22, 0.61, 0.49],
      [-0.25, 0.49, 0.48],
    ],
    width: 0.065,
    thickness: 0.032,
    twist: -0.15,
    rootTaper: 0.55,
    tipSharpness: 1.4,
    shadeBias: 0.07,
  });

  // Subtle companion wisp framing the viewer's left temple
  addLock({
    points: [
      [-0.12, 0.80, 0.40],
      [-0.34, 0.74, 0.38],
      [-0.48, 0.58, 0.34],
      [-0.50, 0.44, 0.31],
    ],
    width: 0.095,
    thickness: 0.048,
    tipSharpness: 1.35,
    shadeBias: 0.05,
  });

  // Playful feathery outward wing flick on upper-left silhouette (just like the reference image!)
  addLock({
    points: [
      [-0.26, 0.94, 0.16],
      [-0.54, 0.86, 0.10],
      [-0.78, 0.76, 0.02],
      [-0.90, 0.74, -0.04],
    ],
    width: 0.12,
    thickness: 0.058,
    tipSharpness: 1.5,
    shadeBias: 0.10,
  });

  // Left-side groomed layered waves tapering neatly down toward ear & sideburn
  addLock({
    points: [
      [-0.26, 0.92, -0.02],
      [-0.56, 0.76, 0.02],
      [-0.72, 0.52, -0.02],
      [-0.64, 0.28, -0.04],
    ],
    width: 0.185,
    thickness: 0.092,
    shadeBias: 0.04,
  });

  addLock({
    points: [
      [-0.34, 0.72, 0.18],
      [-0.51, 0.52, 0.22],
      [-0.54, 0.32, 0.16],
      [-0.49, 0.16, 0.12],
    ],
    width: 0.115,
    thickness: 0.058,
    shadeBias: 0.01,
  });

  // =========================================================================
  // LAYER 2: CLEAN SWEPT-BACK RIGHT SIDE (Viewer's RIGHT = +X)
  // Sweeps cleanly up and away from the part (+X), sleeker than the left quiff,
  // with a subtle upper-right feathered wave flick and neat sideburn taper!
  // =========================================================================

  // Primary right-of-part sweeping front wave curving cleanly away from the open forehead
  addLock({
    points: [
      [0.06, 0.66, 0.40],
      [0.24, 0.77, 0.43],
      [0.46, 0.76, 0.30],
      [0.64, 0.64, 0.10],
      [0.66, 0.46, -0.04],
    ],
    width: 0.19,
    thickness: 0.098,
    twist: -0.18,
    rootTaper: 0.64,
    shadeBias: 0.08,
  });

  // Upper right-crown sweeping S-wave
  addLock({
    points: [
      [0.10, 0.80, 0.22],
      [0.32, 0.96, 0.22],
      [0.56, 0.92, 0.08],
      [0.72, 0.74, -0.10],
      [0.70, 0.52, -0.22],
    ],
    width: 0.195,
    thickness: 0.098,
    twist: -0.16,
    shadeBias: 0.09,
  });

  // High crown bridge wave keeping top silhouette full & cohesive
  addLock({
    points: [
      [0.06, 0.90, 0.04],
      [0.30, 1.02, 0.00],
      [0.54, 0.92, -0.14],
      [0.68, 0.70, -0.28],
    ],
    width: 0.20,
    thickness: 0.098,
    shadeBias: 0.08,
  });

  // Subtle right temple feathered flick flowing smoothly into the right wave silhouette
  addLock({
    points: [
      [0.26, 0.86, 0.14],
      [0.48, 0.80, 0.10],
      [0.64, 0.70, 0.02],
      [0.71, 0.62, -0.06],
    ],
    width: 0.135,
    thickness: 0.065,
    tipSharpness: 1.3,
    shadeBias: 0.08,
  });

  // Clean swept-back right temple & side layers above ear
  addLock({
    points: [
      [0.24, 0.76, 0.26],
      [0.48, 0.68, 0.24],
      [0.61, 0.50, 0.12],
      [0.59, 0.28, 0.02],
    ],
    width: 0.165,
    thickness: 0.082,
    shadeBias: 0.04,
  });

  // Clean right sideburn taper snug against temple right in front of the ear
  addLock({
    points: [
      [0.34, 0.66, 0.22],
      [0.51, 0.48, 0.22],
      [0.54, 0.30, 0.15],
      [0.50, 0.16, 0.11],
    ],
    width: 0.12,
    thickness: 0.062,
    shadeBias: 0.01,
  });

  // =========================================================================
  // LAYER 3: GROOMED SIDE-BACK & LAYERED WAVY BACK HAIR (Hero Desk view!)
  // Smooth flowing S-waves sweeping neatly back from the crown to the nape.
  // =========================================================================

  // Lower side-back behind both ears (symmetric, seals cleanly behind ear-bottom into nape)
  for (const sgn of [-1, 1]) {
    addLock({
      points: [
        [sgn * 0.38, 0.70, -0.14],
        [sgn * 0.62, 0.46, -0.20],
        [sgn * 0.60, 0.20, -0.22],
        [sgn * 0.46, -0.02, -0.22],
      ],
      width: 0.19,
      thickness: 0.092,
      shadeBias: 0.0,
    });
  }

  // Sweeping crown-to-back glossy waves (6 columns across back of head)
  const backAngles = [-0.88, -0.54, -0.20, 0.16, 0.52, 0.86];
  backAngles.forEach((ang, idx) => {
    const s = Math.sin(ang);
    const c = Math.cos(ang);
    const sway = (idx % 2 === 0 ? 1 : -1) * 0.065;

    // Upper-back groomed wave
    addLock({
      points: [
        [s * 0.22 - 0.04, 1.00, -0.12 - c * 0.20],
        [s * 0.50 + sway * 0.4, 0.88, -0.14 - c * 0.54],
        [s * 0.62 + sway, 0.58, -0.10 - c * 0.66],
        [s * 0.56 + sway * 0.4, 0.28, -0.08 - c * 0.64],
      ],
      width: 0.205,
      thickness: 0.096,
      twist: sway * 1.2,
      shadeBias: 0.06,
    });

    // Lower-back neat tapered wave into nape
    addLock({
      points: [
        [s * 0.46, 0.64, -0.10 - c * 0.54],
        [s * 0.58 - sway * 0.5, 0.34, -0.10 - c * 0.66],
        [s * 0.50 - sway * 0.2, 0.08, -0.08 - c * 0.60],
        [s * 0.36, -0.12, -0.06 - c * 0.48],
      ],
      width: 0.185,
      thickness: 0.086,
      twist: -sway * 1.0,
      shadeBias: -0.01,
    });
  });

  // Back-crown center sweeping volume waves
  addLock({
    points: [
      [-0.04, 1.04, -0.04],
      [-0.14, 1.12, -0.32],
      [-0.18, 0.92, -0.58],
      [-0.10, 0.64, -0.71],
    ],
    width: 0.195,
    thickness: 0.095,
    shadeBias: 0.09,
  });

  addLock({
    points: [
      [0.06, 1.01, -0.08],
      [0.16, 1.08, -0.34],
      [0.24, 0.88, -0.58],
      [0.18, 0.60, -0.70],
    ],
    width: 0.195,
    thickness: 0.095,
    shadeBias: 0.08,
  });

  // Clean tapered nape locks
  for (const xPos of [-0.24, -0.08, 0.08, 0.24]) {
    addLock({
      points: [
        [xPos, 0.24, -0.56],
        [xPos * 1.02, 0.04, -0.57],
        [xPos * 0.92, -0.09, -0.52],
        [xPos * 0.80, -0.18, -0.45],
      ],
      width: 0.12,
      thickness: 0.056,
      tipSharpness: 1.4,
      shadeBias: -0.04,
    });
  }

  return mergeGeometries(parts, false);
}

export function createFluffyHairMesh(sharedUniforms: {
  uProgress: { value: number };
  uAmbientStrength: { value: number };
}): Mesh {
  const geometry = buildFluffyHairGeometry();
  const hairMatcap = resources.items["matcap-hair"];
  hairMatcap.colorSpace = LinearSRGBColorSpace;
  hairMatcap.generateMipmaps = false;

  const material = new ShaderMaterial({
    vertexShader,
    fragmentShader,
    transparent: true,
    depthTest: true,
    depthWrite: true,
    side: DoubleSide,
    uniforms: {
      uMatcap: { value: hairMatcap },
      ...sharedUniforms,
    },
  });

  const hairMesh = new Mesh(geometry, material);
  hairMesh.name = "chibi-fluffy-hair";
  hairMesh.frustumCulled = false;
  hairMesh.renderOrder = 26;
  return hairMesh;
}

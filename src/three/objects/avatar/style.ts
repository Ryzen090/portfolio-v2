import { BufferAttribute, Matrix4, SkinnedMesh, Vector3 } from "three";

const HAND_BONES = new Set([
  "leftHandBone",
  "leftHandIndex1Bone",
  "leftHandIndex2Bone",
  "rightHandBone",
  "bone-right-hand",
  "rightHandIndex2Bone",
]);

const ARM_SLEEVE_BONES = new Set([
  "leftShoulderBone",
  "leftArmBone",
  "leftForeArmBone",
  "rightShoulder",
  "rightarmBone",
  "rightForearmBone",
]);

const FOOT_BONES = new Set([
  "leftFootBone",
  "leftToeBaseBone",
  "rightFootBone",
  "rightToeBaseBone",
]);

const LEG_BONES = new Set([
  "leftUpLegBone",
  "leftLegBone",
  "rightUpLegBone",
  "rightLegBone",
]);

function getDominantBoneName(mesh: SkinnedMesh, vertexIndex: number): string {
  const skinIndex = mesh.geometry.attributes.skinIndex as BufferAttribute;
  const skinWeight = mesh.geometry.attributes.skinWeight as BufferAttribute;
  const bones = mesh.skeleton.bones;

  let bestBone = 0;
  let bestWeight = -1;
  for (let k = 0; k < 4; k++) {
    const w = skinWeight.getComponent(vertexIndex, k);
    if (w > bestWeight) {
      bestWeight = w;
      bestBone = skinIndex.getComponent(vertexIndex, k);
    }
  }
  return bones[bestBone]?.name ?? "";
}

function getBoneInverseMatrix(mesh: SkinnedMesh, boneName: string): Matrix4 {
  const idx = mesh.skeleton.bones.findIndex((b) => b.name === boneName);
  if (idx >= 0 && mesh.skeleton.boneInverses[idx]) {
    return mesh.skeleton.boneInverses[idx]!.clone();
  }
  return new Matrix4();
}

/**
 * Prepares the `head` SkinnedMesh:
 * - Classifies each vertex as skin (0.0: face sphere + ears) or original inner hair cap (1.0)
 * - Pulls the original smooth brown-parted hair vertices cleanly inside the skull/new hair volume
 *   so the original asymmetric brow swoop and lower jaw chunks never poke through our fluffy black hair.
 */
export function styleHeadMesh(mesh: SkinnedMesh): void {
  const geo = mesh.geometry.clone();
  mesh.geometry = geo;

  const pos = geo.attributes.position as BufferAttribute;
  const uv = geo.attributes.uv as BufferAttribute;
  const idx = geo.index;
  const count = pos.count;

  // Classify head connected components cleanly via union-find so zero hair/skin boundary verts overlap
  const parent = new Int32Array(count);
  for (let i = 0; i < count; i++) parent[i] = i;
  const find = (x: number) => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]!]!;
      x = parent[x]!;
    }
    return x;
  };
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[ra] = rb;
  };
  if (idx) {
    for (let t = 0; t < idx.count; t += 3) {
      union(idx.getX(t), idx.getX(t + 1));
      union(idx.getX(t + 1), idx.getX(t + 2));
    }
  }

  // Compute average UV per connected component to identify skin (face sphere + ears) vs hair shells
  const compStats = new Map<number, { count: number; uSum: number; vSum: number }>();
  for (let i = 0; i < count; i++) {
    const r = find(i);
    let st = compStats.get(r);
    if (!st) {
      st = { count: 0, uSum: 0, vSum: 0 };
      compStats.set(r, st);
    }
    st.count++;
    st.uSum += uv.getX(i);
    st.vSum += uv.getY(i);
  }

  const skinComponents = new Set<number>();
  for (const [r, st] of compStats.entries()) {
    const avgU = st.uSum / st.count;
    const avgV = st.vSum / st.count;
    // Face sphere (~393 verts, avgU ~0.28, avgV ~0.25), Right ear (~172 verts, avgU ~0.66, avgV ~0.08),
    // Left ear (~181 verts, avgU ~0.45, avgV ~0.92). Hair shells all have >= 540 verts.
    const isSkinComp =
      st.count < 450 &&
      ((avgU < 0.50 && avgV < 0.45) ||
        (avgU > 0.58 && avgU < 0.75 && avgV < 0.20) ||
        (avgU > 0.36 && avgU < 0.55 && avgV > 0.80));
    if (isSkinComp) skinComponents.add(r);
  }

  const headIBM = getBoneInverseMatrix(mesh, "headBone");
  const headPart = new Float32Array(count);

  const v = new Vector3();
  const local = new Vector3();
  const invHeadIBM = headIBM.clone().invert();
  const skullCenter = new Vector3(0, 0.25, -0.05);

  for (let i = 0; i < count; i++) {
    if (skinComponents.has(find(i))) {
      headPart[i] = 0.0;
    } else {
      headPart[i] = 1.0;

      // Tuck original smooth hair shell deeply inside the new fluffy hair volume
      v.fromBufferAttribute(pos, i);
      local.copy(v).applyMatrix4(headIBM);

      const dir = local.clone().sub(skullCenter);
      dir.multiplyScalar(0.70);
      if (local.z > 0.02) {
        dir.z *= 0.55;
      }
      if (local.y < 0.05) {
        dir.y *= 0.50;
      }
      local.copy(skullCenter).add(dir);

      v.copy(local).applyMatrix4(invHeadIBM);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
  }

  geo.setAttribute("aHeadPart", new BufferAttribute(headPart, 1));
  pos.needsUpdate = true;
  geo.computeVertexNormals();
}

/**
 * Prepares all skinned body meshes (`black`, `gray`, `skin`, `white`) with:
 * - One-hot material weights aMatWeights = (jacket, pants, shoes, skin)
 * - Clean wrist cuff coordinate aWristCoord on arm/hand vertices
 * - Subtle bomber jacket sleeve & relaxed wide-leg white trouser sculpting
 */
export function styleBodyMesh(mesh: SkinnedMesh): void {
  const geo = mesh.geometry.clone();
  mesh.geometry = geo;

  const pos = geo.attributes.position as BufferAttribute;
  const norm = geo.attributes.normal as BufferAttribute;
  const count = pos.count;

  const spine2IBM = getBoneInverseMatrix(mesh, "spine2Bone");
  const leftForeIBM = getBoneInverseMatrix(mesh, "leftForeArmBone");
  const rightForeIBM = getBoneInverseMatrix(mesh, "rightForearmBone");

  const matWeights = new Float32Array(count * 4);
  const isTorso = new Float32Array(count);
  const torsoLocalPos = new Float32Array(count * 3);
  const wristCoord = new Float32Array(count);
  const shade = new Float32Array(count);

  const v = new Vector3();
  const n = new Vector3();
  const localSpine = new Vector3();
  const localArm = new Vector3();

  for (let i = 0; i < count; i++) {
    v.fromBufferAttribute(pos, i);
    n.fromBufferAttribute(norm, i).normalize();
    localSpine.copy(v).applyMatrix4(spine2IBM);

    torsoLocalPos[i * 3] = localSpine.x;
    torsoLocalPos[i * 3 + 1] = localSpine.y;
    torsoLocalPos[i * 3 + 2] = localSpine.z;

    const boneName = getDominantBoneName(mesh, i);
    let wJ = 0, wP = 0, wSh = 0, wSk = 0;
    let torsoFlag = 0;
    let wristVal = -10.0;
    let inflate = 0;
    let vShade = 1.0;

    if (mesh.name === "black") {
      // Original black pants -> off-white relaxed wide-leg trousers
      wP = 1;
      const legProgress = Math.max(0, Math.min(1, (-localSpine.y - 0.95) / 1.35));
      inflate = 0.018 + legProgress * 0.042;
      vShade = 0.98 + 0.02 * (1 - legProgress);
    } else if (mesh.name === "white") {
      if (LEG_BONES.has(boneName) && localSpine.y > -2.55) {
        // Upper white sock collar -> blend smoothly into the draped wide-leg cream trousers
        wP = 1;
        inflate = 0.022;
        vShade = 0.965;
      } else {
        // Sneaker soles, laces, and shoe collar -> crisp bright white chunky sneakers
        wSh = 1;
        vShade = localSpine.y < -2.74 ? 0.93 : 1.0;
      }
    } else if (mesh.name === "gray") {
      if (FOOT_BONES.has(boneName) || localSpine.y < -2.35) {
        // Shoe uppers -> bright white sneakers
        wSh = 1;
        vShade = 1.0;
      } else if (boneName === "leftLegBone" || boneName === "rightLegBone" || localSpine.y < -1.5) {
        // Pants cuffs -> off-white wide-leg trousers
        wP = 1;
        inflate = 0.044;
        vShade = 0.97;
      } else {
        // Torso, hip band, and upper sleeves -> black bomber jacket (with shader front white tee)
        wJ = 1;
        const isArm = ARM_SLEEVE_BONES.has(boneName) && Math.abs(localSpine.x) > 0.42;
        torsoFlag = isArm ? 0 : 1;
        inflate = isArm ? 0.020 : 0.018;
        vShade = 1.0;
      }
    } else if (mesh.name === "skin") {
      if (boneName === "spine2Bone") {
        // Neck remains fair porcelain skin
        wSk = 1;
        vShade = 0.96;
      } else if (LEG_BONES.has(boneName) || FOOT_BONES.has(boneName)) {
        // Bare ankles -> extended off-white relaxed trouser legs meeting the white sneakers cleanly!
        wP = 1;
        inflate = 0.072;
        vShade = 0.965;
      } else if (ARM_SLEEVE_BONES.has(boneName) || HAND_BONES.has(boneName)) {
        // Continuous arm+hand mesh: use exact local forearm Y for razor-sharp bomber wrist cuff!
        const isLeft = boneName.startsWith("left");
        const armIBM = isLeft ? leftForeIBM : rightForeIBM;
        localArm.copy(v).applyMatrix4(armIBM);
        wristVal = localArm.y;

        if (HAND_BONES.has(boneName) || localArm.y > 0.47) {
          wSk = 1;
          inflate = 0;
        } else {
          wJ = 1;
          // Smoothly match upper bomber sleeve width (~+0.052 near elbow), tapering at ribbed wrist cuff
          const elbowToWrist = Math.max(0, Math.min(1, (localArm.y + 0.16) / 0.62));
          const cuffTaper = Math.max(0, Math.min(1, (localArm.y - 0.34) / 0.13));
          inflate = (0.056 - elbowToWrist * 0.012) * (1 - cuffTaper * 0.48);
        }
      } else {
        wSk = 1;
      }
    }

    if (inflate > 0) {
      v.addScaledVector(n, inflate);
      pos.setXYZ(i, v.x, v.y, v.z);
    }

    matWeights[i * 4] = wJ;
    matWeights[i * 4 + 1] = wP;
    matWeights[i * 4 + 2] = wSh;
    matWeights[i * 4 + 3] = wSk;
    isTorso[i] = torsoFlag;
    wristCoord[i] = wristVal;
    shade[i] = vShade;
  }

  geo.setAttribute("aMatWeights", new BufferAttribute(matWeights, 4));
  geo.setAttribute("aIsTorso", new BufferAttribute(isTorso, 1));
  geo.setAttribute("aTorsoLocalPos", new BufferAttribute(torsoLocalPos, 3));
  geo.setAttribute("aWristCoord", new BufferAttribute(wristCoord, 1));
  geo.setAttribute("aShade", new BufferAttribute(shade, 1));

  pos.needsUpdate = true;
  geo.computeVertexNormals();
}

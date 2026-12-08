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
    // Left ear (~181 verts, avgU ~0.45, avgV ~0.92), plus tiny ear-edge patches (<20 verts).
    // Hair shells all have >= 540 verts.
    const isSkinComp =
      st.count < 20 ||
      (st.count < 450 &&
        ((avgU < 0.50 && avgV < 0.45) ||
          (avgU > 0.58 && avgU < 0.75 && avgV < 0.20) ||
          (avgU > 0.36 && avgU < 0.55 && avgV > 0.80)));
    if (isSkinComp) skinComponents.add(r);
  }

  const headIBM = getBoneInverseMatrix(mesh, "headBone");
  const invHeadIBM = headIBM.clone().invert();
  const skullCenter = new Vector3(0, 0.25, -0.05);
  const faceCenter = new Vector3(0, 0.20, -0.02);

  // Identify the main face-sphere component (~393 verts) so we can stitch its single open 97-vertex boundary loop
  // directly into a smooth, closed cranium sharing the EXACT same vertices, normals, skinning, and shader!
  let faceRoot = -1;
  for (const [r, st] of compStats.entries()) {
    if (skinComponents.has(r) && st.count > 250 && st.count < 450) {
      faceRoot = r;
      break;
    }
  }

  // Trace directed boundary edges of the face sphere before mutating geometry
  const loopVerts: number[] = [];
  if (idx && faceRoot >= 0) {
    const edgeLists = new Map<string, [number, number][]>();
    for (let t = 0; t < idx.count; t += 3) {
      const a = idx.getX(t);
      const b = idx.getX(t + 1);
      const c = idx.getX(t + 2);
      if (find(a) !== faceRoot) continue;
      const triEdges: [number, number][] = [
        [a, b],
        [b, c],
        [c, a],
      ];
      for (const [u, w] of triEdges) {
        const key = u < w ? `${u},${w}` : `${w},${u}`;
        let list = edgeLists.get(key);
        if (!list) {
          list = [];
          edgeLists.set(key, list);
        }
        list.push([u, w]);
      }
    }

    const nextMap = new Map<number, number[]>();
    let startVert = -1;
    for (const list of edgeLists.values()) {
      if (list.length === 1) {
        const [u, w] = list[0]!;
        if (startVert < 0) startVert = u;
        let arr = nextMap.get(u);
        if (!arr) {
          arr = [];
          nextMap.set(u, arr);
        }
        arr.push(w);
      }
    }

    if (startVert >= 0) {
      const visitedEdges = new Set<string>();
      let cur = startVert;
      for (let guard = 0; guard < count; guard++) {
        const nxts = nextMap.get(cur);
        const nxt = nxts?.find((cand) => !visitedEdges.has(`${cur}->${cand}`));
        if (nxt === undefined) break;
        visitedEdges.add(`${cur}->${nxt}`);
        loopVerts.push(cur);
        cur = nxt;
        if (cur === startVert) break;
      }
    }
  }

  // Extrude 4 smooth spherical rings from the face-sphere boundary loop to a closed rear-skull pole
  const ringFracs = [0.22, 0.46, 0.70, 0.88];
  const loopLen = loopVerts.length;
  const extraVerts = loopLen >= 3 ? loopLen * ringFracs.length + 1 : 0;
  const newCount = count + extraVerts;

  const oldPos = pos;
  const oldUv = uv;
  const oldSkinIdx = geo.attributes.skinIndex as BufferAttribute;
  const oldSkinWgt = geo.attributes.skinWeight as BufferAttribute;

  const newPosArr = new Float32Array(newCount * 3);
  const newUvArr = new Float32Array(newCount * 2);
  const newSkinIdxArr = new Uint16Array(newCount * 4);
  const newSkinWgtArr = new Float32Array(newCount * 4);
  const headPart = new Float32Array(newCount);

  const v = new Vector3();
  const local = new Vector3();

  for (let i = 0; i < count; i++) {
    v.fromBufferAttribute(oldPos, i);
    if (skinComponents.has(find(i))) {
      headPart[i] = 0.0;
    } else {
      headPart[i] = 1.0;

      // Tuck original smooth hair shell deeply inside the new sculpted hair volume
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
    }

    newPosArr[i * 3] = v.x;
    newPosArr[i * 3 + 1] = v.y;
    newPosArr[i * 3 + 2] = v.z;
    newUvArr[i * 2] = oldUv.getX(i);
    newUvArr[i * 2 + 1] = oldUv.getY(i);
    for (let k = 0; k < 4; k++) {
      newSkinIdxArr[i * 4 + k] = oldSkinIdx.getComponent(i, k);
      newSkinWgtArr[i * 4 + k] = oldSkinWgt.getComponent(i, k);
    }
  }

  const newIndices: number[] = [];
  if (idx) {
    for (let t = 0; t < idx.count; t++) {
      newIndices.push(idx.getX(t));
    }
  }

  if (extraVerts > 0) {
    const poleLocal = new Vector3(0, 0.24, -0.45);
    const poleDir = poleLocal.clone().sub(faceCenter).normalize();
    const poleRadius = poleLocal.distanceTo(faceCenter);
    const headBoneIdx = Math.max(0, mesh.skeleton.bones.findIndex((b) => b.name === "headBone"));

    const slerpDir = (d0: Vector3, d1: Vector3, t: number, out: Vector3) => {
      const dot = Math.max(-1, Math.min(1, d0.dot(d1)));
      const omega = Math.acos(dot);
      if (omega < 1e-4) {
        out.copy(d0).lerp(d1, t).normalize();
      } else {
        const sinO = Math.sin(omega);
        const s0 = Math.sin((1 - t) * omega) / sinO;
        const s1 = Math.sin(t * omega) / sinO;
        out.set(d0.x * s0 + d1.x * s1, d0.y * s0 + d1.y * s1, d0.z * s0 + d1.z * s1).normalize();
      }
      return out;
    };

    const dir0 = new Vector3();
    const dirT = new Vector3();
    const ptLocal = new Vector3();

    // Generate concentric closing rings smoothly curving from the exact face boundary to the rear skull pole
    for (let r = 0; r < ringFracs.length; r++) {
      const t = ringFracs[r]!;
      const radBlend = Math.pow(t, 1.45);
      for (let j = 0; j < loopLen; j++) {
        const bVert = loopVerts[j]!;
        v.set(newPosArr[bVert * 3]!, newPosArr[bVert * 3 + 1]!, newPosArr[bVert * 3 + 2]!);
        local.copy(v).applyMatrix4(headIBM);

        dir0.subVectors(local, faceCenter);
        const r0 = Math.max(0.30, dir0.length());
        dir0.normalize();

        slerpDir(dir0, poleDir, t, dirT);

        // Keep temples & upper forehead flush with the cheek curvature, smoothly tucking behind ears into hair dome
        let radius = r0 + (poleRadius - r0) * radBlend;
        // Slightly tuck upper sides above ears so skin stays inside the dark hair scalp dome
        if (Math.abs(dirT.x) > 0.55 && dirT.y > 0.20 && dirT.z < 0.20) {
          radius -= 0.032 * Math.min(1, (Math.abs(dirT.x) - 0.55) / 0.35);
        }

        ptLocal.copy(faceCenter).addScaledVector(dirT, radius);
        v.copy(ptLocal).applyMatrix4(invHeadIBM);

        const vi = count + r * loopLen + j;
        newPosArr[vi * 3] = v.x;
        newPosArr[vi * 3 + 1] = v.y;
        newPosArr[vi * 3 + 2] = v.z;
        // Center-face UV (clean non-ear skin)
        newUvArr[vi * 2] = 0.28;
        newUvArr[vi * 2 + 1] = 0.25;
        headPart[vi] = 0.0;
        for (let k = 0; k < 4; k++) {
          newSkinIdxArr[vi * 4 + k] = oldSkinIdx.getComponent(bVert, k);
          newSkinWgtArr[vi * 4 + k] = oldSkinWgt.getComponent(bVert, k);
        }
      }
    }

    // Final closed back-of-skull pole vertex
    const poleIdx = count + ringFracs.length * loopLen;
    v.copy(poleLocal).applyMatrix4(invHeadIBM);
    newPosArr[poleIdx * 3] = v.x;
    newPosArr[poleIdx * 3 + 1] = v.y;
    newPosArr[poleIdx * 3 + 2] = v.z;
    newUvArr[poleIdx * 2] = 0.28;
    newUvArr[poleIdx * 2 + 1] = 0.25;
    headPart[poleIdx] = 0.0;
    newSkinIdxArr[poleIdx * 4] = headBoneIdx;
    newSkinWgtArr[poleIdx * 4] = 1.0;

    // Relax newly extruded ring positions with 3 gentle Laplacian passes along each ring so concave ear-corner notches never pinch
    const ringCount = ringFracs.length;
    const tmpPos = new Float32Array(newPosArr.length);
    for (let pass = 0; pass < 3; pass++) {
      tmpPos.set(newPosArr);
      for (let r = 0; r < ringCount; r++) {
        for (let j = 0; j < loopLen; j++) {
          const prevJ = (j - 1 + loopLen) % loopLen;
          const nextJ = (j + 1) % loopLen;
          const curIdx = count + r * loopLen + j;
          const pIdx = count + r * loopLen + prevJ;
          const nIdx = count + r * loopLen + nextJ;
          const inIdx = r === 0 ? loopVerts[j]! : count + (r - 1) * loopLen + j;
          const outIdx = r === ringCount - 1 ? poleIdx : count + (r + 1) * loopLen + j;

          for (let c = 0; c < 3; c++) {
            const avg =
              (tmpPos[pIdx * 3 + c]! +
                tmpPos[nIdx * 3 + c]! +
                tmpPos[inIdx * 3 + c]! * 0.5 +
                tmpPos[outIdx * 3 + c]! * 0.5) /
              3.0;
            newPosArr[curIdx * 3 + c] = tmpPos[curIdx * 3 + c]! * 0.45 + avg * 0.55;
          }
        }
      }
    }

    // Determine guaranteed outward winding by checking the first stitched quad's normal against faceCenter
    let flipWinding = false;
    {
      const pA = new Vector3(
        newPosArr[loopVerts[0]! * 3]!,
        newPosArr[loopVerts[0]! * 3 + 1]!,
        newPosArr[loopVerts[0]! * 3 + 2]!,
      ).applyMatrix4(headIBM);
      const pB = new Vector3(
        newPosArr[loopVerts[1]! * 3]!,
        newPosArr[loopVerts[1]! * 3 + 1]!,
        newPosArr[loopVerts[1]! * 3 + 2]!,
      ).applyMatrix4(headIBM);
      const pC = new Vector3(
        newPosArr[count * 3]!,
        newPosArr[count * 3 + 1]!,
        newPosArr[count * 3 + 2]!,
      ).applyMatrix4(headIBM);
      const triN = new Vector3().subVectors(pA, pB).cross(new Vector3().subVectors(pC, pB));
      const triOut = new Vector3().add(pA).add(pB).add(pC).multiplyScalar(1 / 3).sub(faceCenter);
      if (triN.dot(triOut) < 0) flipWinding = true;
    }

    // Stitch quad strips between adjacent rings with guaranteed outward winding
    for (let r = 0; r < ringFracs.length; r++) {
      for (let j = 0; j < loopLen; j++) {
        const nj = (j + 1) % loopLen;
        const u0 = r === 0 ? loopVerts[j]! : count + (r - 1) * loopLen + j;
        const v0 = r === 0 ? loopVerts[nj]! : count + (r - 1) * loopLen + nj;
        const u1 = count + r * loopLen + j;
        const v1 = count + r * loopLen + nj;
        if (flipWinding) {
          newIndices.push(u0, v0, u1);
          newIndices.push(v0, v1, u1);
        } else {
          newIndices.push(v0, u0, u1);
          newIndices.push(v0, u1, v1);
        }
      }
    }

    // Close the final cap around the rear-skull pole
    const lastRingBase = count + (ringFracs.length - 1) * loopLen;
    for (let j = 0; j < loopLen; j++) {
      const nj = (j + 1) % loopLen;
      if (flipWinding) {
        newIndices.push(lastRingBase + j, lastRingBase + nj, poleIdx);
      } else {
        newIndices.push(lastRingBase + nj, lastRingBase + j, poleIdx);
      }
    }
  }

  geo.setAttribute("position", new BufferAttribute(newPosArr, 3));
  geo.setAttribute("uv", new BufferAttribute(newUvArr, 2));
  geo.setAttribute("skinIndex", new BufferAttribute(newSkinIdxArr, 4));
  geo.setAttribute("skinWeight", new BufferAttribute(newSkinWgtArr, 4));
  geo.setAttribute("aHeadPart", new BufferAttribute(headPart, 1));
  geo.setIndex(newIndices);
  geo.deleteAttribute("normal");
  geo.computeVertexNormals();

  // Gently blend shading normals on the boundary loop and stitched rings toward the smooth spherical cranium normal
  // so concave temple/ear corners shade butter-smooth with zero highlight crease.
  if (extraVerts > 0) {
    const outNorm = geo.attributes.normal as BufferAttribute;
    const nLocal = new Vector3();
    const radLocal = new Vector3();
    const smoothTargets = new Set<number>(loopVerts);
    for (let vi = count; vi < newCount; vi++) smoothTargets.add(vi);

    for (const vi of smoothTargets) {
      v.set(newPosArr[vi * 3]!, newPosArr[vi * 3 + 1]!, newPosArr[vi * 3 + 2]!);
      local.copy(v).applyMatrix4(headIBM);
      nLocal.fromBufferAttribute(outNorm, vi).transformDirection(headIBM).normalize();
      radLocal.set(local.x, (local.y - 0.20) * 1.08, local.z + 0.02).normalize();
      const weight = vi >= count ? 0.72 : 0.55;
      nLocal.lerp(radLocal, weight).normalize();
      nLocal.transformDirection(invHeadIBM).normalize();
      outNorm.setXYZ(vi, nLocal.x, nLocal.y, nLocal.z);
    }
    outNorm.needsUpdate = true;
  }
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
  const invSpine2IBM = spine2IBM.clone().invert();
  const leftForeIBM = getBoneInverseMatrix(mesh, "leftForeArmBone");
  const invLeftForeIBM = leftForeIBM.clone().invert();
  const rightForeIBM = getBoneInverseMatrix(mesh, "rightForearmBone");
  const invRightForeIBM = rightForeIBM.clone().invert();

  const matWeights = new Float32Array(count * 4);
  const isTorso = new Float32Array(count);
  const torsoLocalPos = new Float32Array(count * 3);
  const wristCoord = new Float32Array(count);
  const shade = new Float32Array(count);
  const perVertInflate = new Float32Array(count);
  const perVertInflateZ = new Float32Array(count);
  const perVertAxialShift = new Float32Array(count);
  // Radial inflation axis mode per vertex: 0 = full 3D normal, 1 = spine XZ horizontal, 2 = left forearm radial, 3 = right forearm radial
  const inflateMode = new Uint8Array(count);

  const v = new Vector3();
  const n = new Vector3();
  const localSpine = new Vector3();
  const localArm = new Vector3();

  // Pass 1: Group coincident vertices across UV seams & hard-edge sub-components (e.g. jacket hem & pants cuffs)
  // so every shared 3D vertex moves by the EXACT same welded normal & inflate vector — preventing any mesh cracks.
  const posGroups = new Map<string, number[]>();
  const vertGroupKey = new Array<string>(count);
  for (let i = 0; i < count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    const key = `${Math.round(px * 2000)},${Math.round(py * 2000)},${Math.round(pz * 2000)}`;
    vertGroupKey[i] = key;
    let list = posGroups.get(key);
    if (!list) {
      list = [];
      posGroups.set(key, list);
    }
    list.push(i);
  }

  // Pass 2: Classify material weights, shader attributes, and desired inflation per vertex
  for (let i = 0; i < count; i++) {
    v.fromBufferAttribute(pos, i);
    localSpine.copy(v).applyMatrix4(spine2IBM);

    torsoLocalPos[i * 3] = localSpine.x;
    torsoLocalPos[i * 3 + 1] = localSpine.y;
    torsoLocalPos[i * 3 + 2] = localSpine.z;

    const boneName = getDominantBoneName(mesh, i);
    let wJ = 0, wP = 0, wSh = 0, wSk = 0;
    let torsoFlag = 0;
    let wristVal = -10.0;
    let inflate = 0;
    let inflateZ = -1;
    let axialShift = 0;
    let mode = 0;
    let vShade = 1.0;

    if (mesh.name === "black") {
      // Original black pants -> continuous off-white relaxed straight-leg trousers (radius ~0.248 at cuff)
      wP = 1;
      const legProgress = Math.max(0, Math.min(1, (-localSpine.y - 0.95) / 1.15));
      inflate = 0.016 + legProgress * 0.024;
      mode = 1;
      vShade = 0.99;
    } else if (mesh.name === "white") {
      if (LEG_BONES.has(boneName)) {
        // Upper white sock collar -> continuous trouser hem draping cleanly into white sneakers (matches ~0.244 radius)
        wP = 1;
        inflate = 0.062;
        inflateZ = 0.042;
        mode = 1;
        vShade = 0.99;
      } else {
        // Sneaker soles, laces, and shoe collar -> crisp bright white chunky sneakers
        wSh = 1;
        vShade = localSpine.y < -2.74 ? 0.94 : 1.0;
      }
    } else if (mesh.name === "gray") {
      if (FOOT_BONES.has(boneName) || localSpine.y < -2.35) {
        // Shoe uppers -> bright white sneakers
        wSh = 1;
        vShade = 1.0;
      } else if (boneName === "leftLegBone" || boneName === "rightLegBone" || localSpine.y < -1.5) {
        // Pants cuffs -> seamlessly match black leg & skin ankle at ~0.248 radius (zero stair-step!)
        wP = 1;
        inflate = 0.032;
        mode = 1;
        vShade = 0.99;
      } else {
        // Torso, hip band, and upper sleeves -> sleek black bomber jacket (with shader front white tee)
        wJ = 1;
        const isArm = ARM_SLEEVE_BONES.has(boneName) && Math.abs(localSpine.x) > 0.42;
        torsoFlag = isArm ? 0 : 1;
        inflate = isArm ? 0.008 : 0.016;
        mode = !isArm && localSpine.y < -0.55 ? 1 : 0;
        vShade = 1.0;
      }
    } else if (mesh.name === "skin") {
      if (boneName === "spine2Bone") {
        // Neck remains fair porcelain skin
        wSk = 1;
        vShade = 0.97;
      } else if (LEG_BONES.has(boneName) || FOOT_BONES.has(boneName)) {
        // Bare ankles -> match gray cuff & white sock continuously at ~0.245 radius (zero stair-step!)
        wP = 1;
        inflate = 0.094;
        inflateZ = 0.074;
        // Tuck top edge of ankle cleanly inside the cuff above it so zero 1px horizontal slit can appear
        if (localSpine.y > -2.23) {
          axialShift = 0.032;
        }
        mode = 1;
        vShade = 0.99;
      } else if (ARM_SLEEVE_BONES.has(boneName) || HAND_BONES.has(boneName)) {
        // Continuous arm+hand mesh: smoothly match upper bomber sleeve radius (~0.199) at elbow, tapering to ribbed wrist cuff!
        const isLeft = boneName.startsWith("left");
        const armIBM = isLeft ? leftForeIBM : rightForeIBM;
        localArm.copy(v).applyMatrix4(armIBM);
        wristVal = localArm.y;

        if (HAND_BONES.has(boneName) || localArm.y > 0.47) {
          wSk = 1;
          inflate = 0;
        } else {
          wJ = 1;
          const elbowToWrist = Math.max(0, Math.min(1, (localArm.y + 0.16) / 0.62));
          const cuffTaper = Math.max(0, Math.min(1, (localArm.y - 0.34) / 0.13));
          const elbowRimMask = Math.max(0, Math.min(1, (-0.08 - localArm.y) / 0.10));
          inflate = (0.060 - elbowToWrist * 0.012) * (1 - cuffTaper * 0.46) * (1 - elbowRimMask * 0.06);
          // Tuck elbow rim cleanly inside the upper bomber sleeve capsule so no elbow slit ever opens
          axialShift = -0.050 * elbowRimMask;
          mode = isLeft ? 2 : 3;
        }
      } else {
        wSk = 1;
      }
    }

    perVertInflate[i] = inflate;
    perVertInflateZ[i] = inflateZ >= 0 ? inflateZ : inflate;
    perVertAxialShift[i] = axialShift;
    inflateMode[i] = mode;

    matWeights[i * 4] = wJ;
    matWeights[i * 4 + 1] = wP;
    matWeights[i * 4 + 2] = wSh;
    matWeights[i * 4 + 3] = wSk;
    isTorso[i] = torsoFlag;
    wristCoord[i] = wristVal;
    shade[i] = vShade;
  }

  // Pass 3: Apply identical welded displacement per unique 3D position group so hard seams stay 100% watertight
  const weldN = new Vector3();
  const dirLocal = new Vector3();
  const dispVec = new Vector3();
  const axialVec = new Vector3();
  for (const group of posGroups.values()) {
    let avgInflateX = 0;
    let avgInflateZ = 0;
    let avgAxialShift = 0;
    let groupMode = 0;
    weldN.set(0, 0, 0);

    for (let k = 0; k < group.length; k++) {
      const idx = group[k]!;
      avgInflateX += perVertInflate[idx]!;
      avgInflateZ += perVertInflateZ[idx]!;
      avgAxialShift += perVertAxialShift[idx]!;
      if (inflateMode[idx]! > groupMode) groupMode = inflateMode[idx]!;
      n.fromBufferAttribute(norm, idx);
      if (n.lengthSq() > 1e-8) {
        n.normalize();
        weldN.add(n);
      }
    }
    avgInflateX /= group.length;
    avgInflateZ /= group.length;
    avgAxialShift /= group.length;
    if ((avgInflateX <= 1e-6 && avgInflateZ <= 1e-6 && Math.abs(avgAxialShift) <= 1e-6) || weldN.lengthSq() < 1e-8) {
      continue;
    }
    weldN.normalize();

    dispVec.set(0, 0, 0);
    axialVec.set(0, 0, 0);
    if (groupMode === 1) {
      // Project welded normal into horizontal XZ plane in spine2Bone space (supporting anisotropic X/Z trouser matching)
      if (Math.abs(avgAxialShift) > 1e-6) {
        axialVec.set(0, 1, 0).transformDirection(invSpine2IBM).multiplyScalar(avgAxialShift);
      }
      dirLocal.copy(weldN).transformDirection(spine2IBM);
      dirLocal.y = 0;
      if (dirLocal.lengthSq() >= 0.04) {
        dirLocal.normalize();
        dirLocal.x *= avgInflateX;
        dirLocal.z *= avgInflateZ;
        dispVec.copy(dirLocal).transformDirection(invSpine2IBM).multiplyScalar(dirLocal.length());
      }
    } else if (groupMode === 2 || groupMode === 3) {
      // Project welded normal radially around the forearm bone axis (local Y) so elbow/wrist seams stay sealed
      const armIBM = groupMode === 2 ? leftForeIBM : rightForeIBM;
      const invArmIBM = groupMode === 2 ? invLeftForeIBM : invRightForeIBM;
      if (Math.abs(avgAxialShift) > 1e-6) {
        axialVec.set(0, 1, 0).transformDirection(invArmIBM).multiplyScalar(avgAxialShift);
      }
      dirLocal.copy(weldN).transformDirection(armIBM);
      dirLocal.y = 0;
      if (dirLocal.lengthSq() >= 0.04 && avgInflateX > 1e-6) {
        dirLocal.normalize();
        dispVec.copy(dirLocal).transformDirection(invArmIBM).multiplyScalar(avgInflateX);
      }
    } else if (avgInflateX > 1e-6) {
      dispVec.copy(weldN).multiplyScalar(avgInflateX);
    }

    for (let k = 0; k < group.length; k++) {
      const idx = group[k]!;
      v.fromBufferAttribute(pos, idx);
      v.add(dispVec);
      v.add(axialVec);
      pos.setXYZ(idx, v.x, v.y, v.z);
    }
  }

  geo.setAttribute("aMatWeights", new BufferAttribute(matWeights, 4));
  geo.setAttribute("aIsTorso", new BufferAttribute(isTorso, 1));
  geo.setAttribute("aTorsoLocalPos", new BufferAttribute(torsoLocalPos, 3));
  geo.setAttribute("aWristCoord", new BufferAttribute(wristCoord, 1));
  geo.setAttribute("aShade", new BufferAttribute(shade, 1));

  pos.needsUpdate = true;
  geo.computeVertexNormals();

  // Pass 4: Smooth shading normals across coincident hard-seam vertices (jacket hem & trouser cuffs)
  // AND flatten vertical bevel normals on lower trouser cuff/ankle/sock segments so the leg shades as one continuous trouser!
  const outNorm = geo.attributes.normal as BufferAttribute;
  for (const group of posGroups.values()) {
    const firstIdx = group[0]!;
    const isPants = matWeights[firstIdx * 4 + 1]! > 0.5;
    if (group.length > 1 && matWeights[firstIdx * 4 + 2]! <= 0.5) {
      weldN.set(0, 0, 0);
      for (let k = 0; k < group.length; k++) {
        n.fromBufferAttribute(outNorm, group[k]!);
        if (n.lengthSq() > 1e-8) weldN.add(n.normalize());
      }
      if (weldN.lengthSq() > 1e-8) {
        weldN.normalize();
        for (let k = 0; k < group.length; k++) {
          outNorm.setXYZ(group[k]!, weldN.x, weldN.y, weldN.z);
        }
      }
    }
    if (isPants && (mesh.name === "gray" || mesh.name === "skin" || mesh.name === "white")) {
      for (let k = 0; k < group.length; k++) {
        const idx = group[k]!;
        n.fromBufferAttribute(outNorm, idx).transformDirection(spine2IBM);
        n.y *= 0.12;
        if (n.lengthSq() > 1e-4) {
          n.normalize().transformDirection(invSpine2IBM).normalize();
          outNorm.setXYZ(idx, n.x, n.y, n.z);
        }
      }
    }
  }
  outNorm.needsUpdate = true;
}

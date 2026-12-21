import {
  BoxGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Shape,
  SphereGeometry,
  TubeGeometry,
  Vector3,
} from "three";

/** Creates a rounded-rectangle 2D shape centered at (0, 0). */
const createRoundedRectShape = (w: number, h: number, r: number): Shape => {
  const hw = w / 2;
  const hh = h / 2;
  const rad = Math.min(r, hw, hh);
  const s = new Shape();
  s.moveTo(-hw + rad, -hh);
  s.lineTo(hw - rad, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + rad);
  s.lineTo(hw, hh - rad);
  s.quadraticCurveTo(hw, hh, hw - rad, hh);
  s.lineTo(-hw + rad, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - rad);
  s.lineTo(-hw, -hh + rad);
  s.quadraticCurveTo(-hw, -hh, -hw + rad, -hh);
  s.closePath();
  return s;
};

/** Helper to create a smooth red piping tube along 3D points. */
const createPipingTube = (points: Vector3[], radius: number, mat: MeshStandardMaterial, closed = false): Mesh => {
  const curve = new CatmullRomCurve3(points, closed);
  return new Mesh(new TubeGeometry(curve, points.length * 6, radius, 8, closed), mat);
};

/**
 * Builds a Large Black & Red Racing Gaming Chair matching the uploaded reference photo:
 * - Sculpted wide bucket backrest with arched central cutout below the headrest
 * - Flush red shoulder & hip wing accents + continuous red piping seams
 * - Contoured bowtie headrest pillow & strapped cylindrical lumbar pillow
 * - Thick plush bucket seat with dual red racing stripes & upper/lower red piping
 * - Retractable footrest on twin chrome rails + twin under-seat adjustment levers
 * - Broad curved C-arch padded armrests + 5-star red-inlay base with red-hub casters
 */
export const createExecutiveChair = (): Group => {
  const root = new Group();
  root.name = "racing-gaming-chair";

  // Keep seat surface height aligned with the seated avatar while scaling the chair large & bold
  const chair = new Group();
  chair.position.set(0.7, -0.02, -0.64);
  chair.rotation.y = -1.326;
  root.add(chair);

  // Materials
  const blackLeatherMat = new MeshStandardMaterial({
    color: 0x16181e,
    roughness: 0.42,
    metalness: 0.04,
  });

  const blackSoftMat = new MeshStandardMaterial({
    color: 0x1c1f27,
    roughness: 0.48,
    metalness: 0.03,
  });

  const redLeatherMat = new MeshStandardMaterial({
    color: 0xd91c28,
    roughness: 0.38,
    metalness: 0.04,
  });

  const matteNylonMat = new MeshStandardMaterial({
    color: 0x101217,
    roughness: 0.56,
    metalness: 0.08,
  });

  const chromeMat = new MeshStandardMaterial({
    color: 0xd8e1eb,
    roughness: 0.22,
    metalness: 0.42,
  });

  // -------------------------------------------------------------------------
  // 1. Wide 5-Star Black Base with Flush Red Top Strips & Red-Hub Casters
  // -------------------------------------------------------------------------
  const baseGroup = new Group();
  baseGroup.position.set(0, 0.055, 0);
  chair.add(baseGroup);

  const hub = new Mesh(new CylinderGeometry(0.105, 0.125, 0.14, 24), matteNylonMat);
  hub.position.y = 0.15;
  baseGroup.add(hub);

  const legProfile = new Shape();
  legProfile.moveTo(0.06, 0.2);
  legProfile.quadraticCurveTo(0.35, 0.19, 0.66, 0.115);
  legProfile.lineTo(0.66, 0.065);
  legProfile.quadraticCurveTo(0.35, 0.12, 0.06, 0.11);
  legProfile.closePath();

  const legGeo = new ExtrudeGeometry(legProfile, {
    depth: 0.075,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  legGeo.translate(0, 0, -0.0375);

  const casterY = 0.055;
  for (let i = 0; i < 5; i++) {
    const angle = (i * Math.PI * 2) / 5;
    const armHolder = new Group();
    armHolder.rotation.y = angle;

    // Leg extends along +Z via rotation.y = -PI/2 from +X extrude
    const legMesh = new Mesh(legGeo, matteNylonMat);
    legMesh.rotation.y = -Math.PI / 2;
    armHolder.add(legMesh);

    // Flush red top accent inlay near the outer leg end
    const redInlay = new Mesh(new BoxGeometry(0.056, 0.016, 0.2), redLeatherMat);
    redInlay.position.set(0, 0.144, 0.5);
    redInlay.rotation.x = 0.21;
    armHolder.add(redInlay);

    // Caster fork & chunky dual wheels with visible red spoked hubs
    const fork = new Mesh(new CylinderGeometry(0.022, 0.026, 0.055, 12), matteNylonMat);
    fork.position.set(0, 0.082, 0.63);
    armHolder.add(fork);

    for (const wx of [-0.022, 0.022]) {
      const tire = new Mesh(new CylinderGeometry(0.056, 0.056, 0.026, 20), matteNylonMat);
      tire.rotation.z = Math.PI / 2;
      tire.position.set(wx, casterY, 0.63);
      armHolder.add(tire);

      const redHub = new Mesh(new CylinderGeometry(0.038, 0.038, 0.03, 18), redLeatherMat);
      redHub.rotation.z = Math.PI / 2;
      redHub.position.set(wx, casterY, 0.63);
      armHolder.add(redHub);
    }

    baseGroup.add(armHolder);
  }

  // Pneumatic cylinder + telescoping shroud + mechanism + twin recline/height levers
  const shroud = new Mesh(new CylinderGeometry(0.064, 0.078, 0.38, 20), matteNylonMat);
  shroud.position.y = 0.38;
  baseGroup.add(shroud);

  const pistonInner = new Mesh(new CylinderGeometry(0.042, 0.042, 0.34, 20), matteNylonMat);
  pistonInner.position.y = 0.64;
  baseGroup.add(pistonInner);

  const mechBox = new Mesh(new BoxGeometry(0.38, 0.09, 0.42), matteNylonMat);
  mechBox.position.set(0, 0.78, -0.02);
  chair.add(mechBox);

  // Twin black angled levers under seat side
  for (let l = 0; l < 2; l++) {
    const leverRod = new Mesh(new CylinderGeometry(0.011, 0.011, 0.25, 8), matteNylonMat);
    leverRod.rotation.z = Math.PI / 2 - 0.28 - l * 0.24;
    leverRod.position.set(-0.28, 0.74 - l * 0.045, 0.08 - l * 0.09);
    chair.add(leverRod);

    const paddle = new Mesh(new BoxGeometry(0.085, 0.026, 0.048), matteNylonMat);
    paddle.position.set(-0.39, 0.7 - l * 0.065, 0.08 - l * 0.09);
    paddle.rotation.z = -0.28 - l * 0.24;
    chair.add(paddle);
  }

  // -------------------------------------------------------------------------
  // 2. Retractable Footrest Cushion on Twin Chrome Slide Rails
  // -------------------------------------------------------------------------
  const footrestGroup = new Group();
  footrestGroup.position.set(0, 0.71, 0.44);
  chair.add(footrestGroup);

  for (const sx of [-0.26, 0.26]) {
    const rail = new Mesh(new CylinderGeometry(0.015, 0.015, 0.42, 12), chromeMat);
    rail.rotation.x = Math.PI / 2;
    rail.position.set(sx, 0.036, -0.18);
    footrestGroup.add(rail);
  }

  const footrestGeo = new ExtrudeGeometry(createRoundedRectShape(0.68, 0.28, 0.055), {
    depth: 0.075,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.02,
    bevelSegments: 3,
  });
  footrestGeo.rotateX(Math.PI / 2);
  const footrestPad = new Mesh(footrestGeo, blackLeatherMat);
  footrestGroup.add(footrestPad);

  const footrestPiping = new Mesh(new BoxGeometry(0.71, 0.014, 0.31), redLeatherMat);
  footrestPiping.position.y = -0.072;
  footrestGroup.add(footrestPiping);

  // -------------------------------------------------------------------------
  // 3. Large Plush Bucket Seat with Red Racing Stripes & Red Piping
  // -------------------------------------------------------------------------
  const seatGroup = new Group();
  seatGroup.position.set(0, 0.89, 0.06);
  chair.add(seatGroup);

  const seatW = 1.18;
  const seatD = 0.96;
  const seatGeo = new ExtrudeGeometry(createRoundedRectShape(seatW, seatD, 0.14), {
    depth: 0.16,
    bevelEnabled: true,
    bevelThickness: 0.038,
    bevelSize: 0.032,
    bevelSegments: 4,
    curveSegments: 16,
  });
  seatGeo.rotateX(Math.PI / 2);
  const seatBase = new Mesh(seatGeo, blackLeatherMat);
  seatBase.position.y = 0.08;
  seatGroup.add(seatBase);

  // Crisp red piping loops around upper & lower seat perimeter
  for (const py of [0.086, -0.078]) {
    const pipingGeo = new ExtrudeGeometry(createRoundedRectShape(seatW + 0.055, seatD + 0.055, 0.15), {
      depth: 0.014,
      bevelEnabled: false,
      curveSegments: 16,
    });
    pipingGeo.rotateX(Math.PI / 2);
    const piping = new Mesh(pipingGeo, redLeatherMat);
    piping.position.y = py;
    seatGroup.add(piping);
  }

  // Dual bold red racing stripes across top cushion & wrapping over front waterfall edge
  for (const sx of [-0.3, 0.3]) {
    const topStripe = new Mesh(new BoxGeometry(0.15, 0.026, seatD - 0.01), redLeatherMat);
    topStripe.position.set(sx, 0.11, 0.005);
    seatGroup.add(topStripe);

    const frontEdgeStripe = new Mesh(new CylinderGeometry(0.032, 0.032, 0.15, 12), redLeatherMat);
    frontEdgeStripe.rotation.z = Math.PI / 2;
    frontEdgeStripe.position.set(sx, 0.092, seatD / 2 + 0.01);
    seatGroup.add(frontEdgeStripe);

    const frontFaceStripe = new Mesh(new BoxGeometry(0.15, 0.17, 0.03), redLeatherMat);
    frontFaceStripe.position.set(sx, 0.008, seatD / 2 + 0.022);
    seatGroup.add(frontFaceStripe);
  }

  // -------------------------------------------------------------------------
  // 4. Curved C-Arch Linkage Armrests with Thick Padded Black Cushions
  // -------------------------------------------------------------------------
  const armArchShape = new Shape();
  armArchShape.moveTo(-0.04, 0);
  armArchShape.lineTo(0.06, 0);
  armArchShape.quadraticCurveTo(0.08, 0.24, 0.12, 0.44);
  armArchShape.quadraticCurveTo(-0.06, 0.48, -0.38, 0.42);
  armArchShape.lineTo(-0.38, 0.35);
  armArchShape.quadraticCurveTo(-0.1, 0.39, 0.01, 0.36);
  armArchShape.quadraticCurveTo(-0.02, 0.18, -0.04, 0);
  armArchShape.closePath();

  const armArchGeo = new ExtrudeGeometry(armArchShape, {
    depth: 0.06,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.01,
    bevelSegments: 2,
    curveSegments: 14,
  });
  armArchGeo.translate(0, 0, -0.03);

  for (const side of [-1, 1]) {
    // Structural C-arch running from seat side up to arm pad and back into backrest
    const arch = new Mesh(armArchGeo, matteNylonMat);
    arch.position.set(side * 0.63, 0.88, -0.04);
    arch.rotation.y = -Math.PI / 2;
    chair.add(arch);

    // Thick plush padded black PU arm cushion on top
    const armPadGeo = new ExtrudeGeometry(createRoundedRectShape(0.16, 0.47, 0.062), {
      depth: 0.05,
      bevelEnabled: true,
      bevelThickness: 0.022,
      bevelSize: 0.019,
      bevelSegments: 4,
    });
    armPadGeo.rotateX(Math.PI / 2);
    const armPad = new Mesh(armPadGeo, blackSoftMat);
    armPad.position.set(side * 0.64, 1.375, -0.08);
    chair.add(armPad);
  }

  // -------------------------------------------------------------------------
  // 5. Large Sculpted Racing Backrest (Continuous Bucket Frame + Cutout Window)
  // -------------------------------------------------------------------------
  const backGroup = new Group();
  backGroup.position.set(0, 0.94, -0.4);
  backGroup.rotation.x = -0.11;
  chair.add(backGroup);

  const spineBracket = new Mesh(new BoxGeometry(0.22, 0.36, 0.07), matteNylonMat);
  spineBracket.position.set(0, 0.1, -0.07);
  backGroup.add(spineBracket);

  // Outer continuous bucket backrest silhouette with centered arched cutout hole!
  const outerBackShape = new Shape();
  outerBackShape.moveTo(-0.56, 0.02);
  outerBackShape.quadraticCurveTo(-0.6, 0.36, -0.51, 0.68); // hip -> waist
  outerBackShape.quadraticCurveTo(-0.69, 1.04, -0.56, 1.34); // wide shoulder flare
  outerBackShape.quadraticCurveTo(-0.4, 1.62, -0.25, 1.76); // neck taper
  outerBackShape.quadraticCurveTo(0, 1.85, 0.25, 1.76); // rounded headrest top
  outerBackShape.quadraticCurveTo(0.4, 1.62, 0.56, 1.34);
  outerBackShape.quadraticCurveTo(0.69, 1.04, 0.51, 0.68);
  outerBackShape.quadraticCurveTo(0.6, 0.36, 0.56, 0.02);
  outerBackShape.closePath();

  // Arched trapezoid cutout window below the headrest (matching photo!)
  const cutoutHole = new Shape();
  cutoutHole.moveTo(-0.21, 1.14);
  cutoutHole.quadraticCurveTo(-0.27, 1.28, -0.19, 1.36);
  cutoutHole.quadraticCurveTo(0, 1.4, 0.19, 1.36);
  cutoutHole.quadraticCurveTo(0.27, 1.28, 0.21, 1.14);
  cutoutHole.quadraticCurveTo(0, 1.18, -0.21, 1.14);
  cutoutHole.closePath();
  outerBackShape.holes.push(cutoutHole);

  const backBodyGeo = new ExtrudeGeometry(outerBackShape, {
    depth: 0.135,
    bevelEnabled: true,
    bevelThickness: 0.032,
    bevelSize: 0.026,
    bevelSegments: 4,
    curveSegments: 16,
  });
  backBodyGeo.translate(0, 0, -0.0675);
  const backBody = new Mesh(backBodyGeo, blackLeatherMat);
  backGroup.add(backBody);

  // Center raised cushioned backrest pad below the cutout (black center + red top/side trim)
  const centerPadShape = new Shape();
  centerPadShape.moveTo(-0.27, 0.04);
  centerPadShape.lineTo(0.27, 0.04);
  centerPadShape.lineTo(0.23, 1.06);
  centerPadShape.quadraticCurveTo(0, 1.14, -0.23, 1.06);
  centerPadShape.closePath();

  const centerPadGeo = new ExtrudeGeometry(centerPadShape, {
    depth: 0.055,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.016,
    bevelSegments: 3,
    curveSegments: 12,
  });
  centerPadGeo.translate(0, 0, 0.043);
  const centerPad = new Mesh(centerPadGeo, blackSoftMat);
  backGroup.add(centerPad);

  // Red upper crest & flanking red stripes on the center pad (matching photo!)
  const centerRedTop = new Mesh(new BoxGeometry(0.36, 0.075, 0.032), redLeatherMat);
  centerRedTop.position.set(0, 1.045, 0.096);
  backGroup.add(centerRedTop);

  for (const sx of [-1, 1]) {
    const sideRedStrip = new Mesh(new BoxGeometry(0.068, 0.92, 0.03), redLeatherMat);
    sideRedStrip.position.set(sx * 0.24, 0.56, 0.093);
    sideRedStrip.rotation.z = sx * 0.048;
    backGroup.add(sideRedStrip);
  }

  // Horizontal stitched panel seam across center pad
  const seamIndent = new Mesh(new BoxGeometry(0.38, 0.014, 0.012), matteNylonMat);
  seamIndent.position.set(0, 0.72, 0.116);
  backGroup.add(seamIndent);

  // Flush sculpted red shoulder & hip inlay patches + diagonal red piping seams on both wings
  for (const side of [-1, 1]) {
    // Upper shoulder red patch
    const shoulderPatchShape = new Shape();
    shoulderPatchShape.moveTo(side * 0.42, 1.02);
    shoulderPatchShape.quadraticCurveTo(side * 0.63, 1.12, side * 0.55, 1.32);
    shoulderPatchShape.quadraticCurveTo(side * 0.44, 1.36, side * 0.38, 1.18);
    shoulderPatchShape.closePath();

    const shoulderPatchGeo = new ExtrudeGeometry(shoulderPatchShape, {
      depth: 0.035,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.008,
      bevelSegments: 2,
    });
    const shoulderPatch = new Mesh(shoulderPatchGeo, redLeatherMat);
    shoulderPatch.position.z = 0.07;
    backGroup.add(shoulderPatch);

    // Lower hip red patch
    const hipPatchShape = new Shape();
    hipPatchShape.moveTo(side * 0.4, 0.12);
    hipPatchShape.lineTo(side * 0.56, 0.12);
    hipPatchShape.quadraticCurveTo(side * 0.59, 0.34, side * 0.51, 0.54);
    hipPatchShape.quadraticCurveTo(side * 0.42, 0.42, side * 0.4, 0.12);
    hipPatchShape.closePath();

    const hipPatchGeo = new ExtrudeGeometry(hipPatchShape, {
      depth: 0.035,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.008,
      bevelSegments: 2,
    });
    const hipPatch = new Mesh(hipPatchGeo, redLeatherMat);
    hipPatch.position.z = 0.07;
    backGroup.add(hipPatch);

    // Diagonal inner bolster red piping seam
    const seamPiping = createPipingTube(
      [
        new Vector3(side * 0.28, 0.12, 0.1),
        new Vector3(side * 0.4, 0.58, 0.102),
        new Vector3(side * 0.54, 0.86, 0.1),
        new Vector3(side * 0.38, 1.12, 0.1),
      ],
      0.0085,
      redLeatherMat,
    );
    backGroup.add(seamPiping);
  }

  // Continuous outer red piping tracing the headrest & upper shoulder silhouette
  const outerPiping = createPipingTube(
    [
      new Vector3(-0.55, 0.12, 0.078),
      new Vector3(-0.51, 0.68, 0.078),
      new Vector3(-0.62, 1.14, 0.078),
      new Vector3(-0.39, 1.62, 0.078),
      new Vector3(0, 1.815, 0.078),
      new Vector3(0.39, 1.62, 0.078),
      new Vector3(0.62, 1.14, 0.078),
      new Vector3(0.51, 0.68, 0.078),
      new Vector3(0.55, 0.12, 0.078),
    ],
    0.009,
    redLeatherMat,
  );
  backGroup.add(outerPiping);

  // -------------------------------------------------------------------------
  // 6. Bowtie Headrest Pillow & Large Strapped Lumbar Bolster Pillow
  // -------------------------------------------------------------------------
  const headPillow = new Group();
  headPillow.position.set(0, 1.56, 0.142);
  backGroup.add(headPillow);

  const hpRedCenter = new Mesh(new SphereGeometry(0.18, 20, 16), redLeatherMat);
  hpRedCenter.scale.set(1.44, 0.77, 0.45);
  headPillow.add(hpRedCenter);

  for (const sx of [-1, 1]) {
    const hpWing = new Mesh(new SphereGeometry(0.16, 18, 14), blackLeatherMat);
    hpWing.scale.set(0.96, 0.91, 0.46);
    hpWing.position.set(sx * 0.24, 0, -0.01);
    hpWing.rotation.z = sx * 0.16;
    headPillow.add(hpWing);
  }

  const headStrap = new Mesh(new BoxGeometry(0.65, 0.043, 0.18), matteNylonMat);
  headStrap.position.set(0, 0, -0.11);
  headPillow.add(headStrap);

  // Large Lumbar Support Pillow sitting cleanly above seat cushion
  const lumbarPillow = new Group();
  lumbarPillow.position.set(0, 0.27, 0.18);
  backGroup.add(lumbarPillow);

  const lpCenter = new Mesh(new CylinderGeometry(0.126, 0.126, 0.3, 20), redLeatherMat);
  lpCenter.rotation.z = Math.PI / 2;
  lpCenter.scale.set(1, 1, 0.68);
  lumbarPillow.add(lpCenter);

  for (const sx of [-1, 1]) {
    const lpEnd = new Mesh(new CylinderGeometry(0.126, 0.116, 0.2, 20), blackLeatherMat);
    lpEnd.rotation.z = Math.PI / 2;
    lpEnd.scale.set(1, 1, 0.68);
    lpEnd.position.x = sx * 0.25;
    lumbarPillow.add(lpEnd);
  }

  // Dual vertical black elastic straps running up from lumbar pillow into cutout
  for (const sx of [-0.175, 0.175]) {
    const strap = new Mesh(new BoxGeometry(0.037, 0.92, 0.014), matteNylonMat);
    strap.position.set(sx, 0.72, 0.116);
    strap.rotation.x = 0.05;
    strap.rotation.z = -sx * 0.21;
    backGroup.add(strap);
  }

  return root;
};

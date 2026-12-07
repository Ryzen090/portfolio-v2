import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  ShaderMaterial,
  Shape,
  ShapeGeometry,
  SphereGeometry,
} from "three";
import gsap from "gsap";
import { renderTarget } from "../../core/renderTarget";
import { sceneWeights, sceneWeightsInOut } from "../../../animations/scenes";
import { lab } from ".";

// ---------------------------------------------------------------------------
// Module state
// ---------------------------------------------------------------------------
let roomGroup: Group | null = null;
let shaderMats: ShaderMaterial[] = [];
let basicMats: MeshBasicMaterial[] = [];
let submarineGroup: Group | null = null;
let sharkGroup: Group | null = null;
let sharkTailGroup: Group | null = null;

const FLOOR_Y = -0.52;
const BACK_Z = -5.2;

// ---------------------------------------------------------------------------
// Shaders: Clean Sci-Fi Laboratory Concept Art Materials + Underwater Ocean Panorama
// ---------------------------------------------------------------------------
const createBaySteelMaterial = (
  baseHex: string,
  highlightHex: string,
  shadowHex: string,
  oceanRimStr = 0.45,
  seamStrength = 0.09,
): ShaderMaterial => {
  const m = new ShaderMaterial({
    transparent: false,
    uniforms: {
      uBase: { value: new Color(baseHex) },
      uHighlight: { value: new Color(highlightHex) },
      uShadow: { value: new Color(shadowHex) },
      uFogColor: { value: new Color("#152c46") },
      uOceanRimStr: { value: oceanRimStr },
      uSeamStrength: { value: seamStrength },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vWorldPos;
      varying vec3 vViewPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormal = normalize(mat3(modelMatrix) * normal);
        vec4 mv = viewMatrix * wp;
        vViewPos = mv.xyz;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vWorldPos;
      varying vec3 vViewPos;

      uniform vec3 uBase;
      uniform vec3 uHighlight;
      uniform vec3 uShadow;
      uniform vec3 uFogColor;
      uniform float uOceanRimStr;
      uniform float uSeamStrength;
      uniform float uTime;

      void main() {
        vec3 N = normalize(vNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);

        // Soft studio overhead lab lighting + cool cyan ocean backlight through observation window
        vec3 oceanDir = normalize(vec3(0.0, 0.35, -0.94));
        vec3 topDir = normalize(vec3(0.22, 0.90, 0.38));

        float wrapKey = smoothstep(-0.55, 1.0, dot(N, topDir));
        float ndlOcean = clamp(dot(N, -oceanDir) * 0.65 + 0.35, 0.0, 1.0);
        float fresnel = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.5);

        // Subtle clean architectural panel lines
        float seamX = smoothstep(0.975, 0.996, abs(sin(vWorldPos.x * 1.15)));
        float seamY = smoothstep(0.975, 0.996, abs(sin(vWorldPos.y * 1.35)));
        float seam = max(seamX, seamY) * uSeamStrength;

        vec3 col = mix(uShadow, uBase, 0.35 + wrapKey * 0.65);

        // Subtle underwater caustic bounce on clean-room surfaces
        float caustic = 0.94 + 0.06 * sin(uTime * 1.4 + vWorldPos.x * 1.1 + vWorldPos.y * 0.8);
        vec3 oceanLight = vec3(0.28, 0.78, 0.98) * (fresnel * uOceanRimStr + ndlOcean * 0.14) * caustic;

        vec3 H = normalize(topDir + V);
        float spec = pow(clamp(dot(N, H), 0.0, 1.0), 28.0) * 0.24;

        col = col * (1.0 - seam) + oceanLight + uHighlight * spec;

        float depth = length(vViewPos);
        float fog = smoothstep(13.0, 29.0, depth);
        col = mix(col, uFogColor, fog * 0.45);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  shaderMats.push(m);
  return m;
};

/** Deep underwater ocean vista shader with sunlit rippled surface & slanting god-rays! */
const createOceanPanoramaMaterial = (): ShaderMaterial => {
  const m = new ShaderMaterial({
    transparent: false,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform float uTime;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      void main() {
        vec2 uv = vUv;

        // Deep abyssal teal-blue to sunlit ocean turquoise gradient
        vec3 abyssal = vec3(0.03, 0.14, 0.25);
        vec3 midOcean = vec3(0.07, 0.34, 0.54);
        vec3 upperWater = vec3(0.15, 0.56, 0.78);
        vec3 surfaceBright = vec3(0.45, 0.84, 0.96);

        vec3 col = mix(abyssal, midOcean, smoothstep(0.0, 0.55, uv.y));
        col = mix(col, upperWater, smoothstep(0.48, 0.88, uv.y));

        // Rippling bright sunlit ocean surface at the very top of the window
        float waveSurface = sin(uv.x * 24.0 + uTime * 1.4) * 0.015 + cos(uv.x * 42.0 - uTime * 1.9) * 0.008;
        float surfaceMask = smoothstep(0.84 + waveSurface, 0.99, uv.y);
        float causticNet = pow(0.5 + 0.5 * sin(uv.x * 36.0 + uTime * 1.2) * cos(uv.y * 55.0 - uTime * 0.9), 2.0);
        col = mix(col, surfaceBright, surfaceMask * (0.55 + 0.45 * causticNet));

        // Iconic diagonal slanting underwater sun god-rays streaming down from top!
        float slant = uv.x * 1.35 + uv.y * 0.52;
        float ray1 = pow(0.5 + 0.5 * sin(slant * 11.0 + uTime * 0.32), 4.0);
        float ray2 = pow(0.5 + 0.5 * sin(slant * 19.0 - uTime * 0.22 + 1.8), 5.0);
        float ray3 = pow(0.5 + 0.5 * sin((uv.x * 1.1 - uv.y * 0.45) * 9.0 + uTime * 0.18), 4.0);
        float rays = (ray1 * 0.55 + ray2 * 0.35 + ray3 * 0.25) * smoothstep(0.08, 0.92, uv.y);
        col += vec3(0.24, 0.68, 0.88) * rays * 0.38;

        // Subtle drifting deep-sea plankton / tiny distant bubbles
        vec2 grid = uv * vec2(26.0, 16.0);
        grid.y -= uTime * 0.25;
        vec2 cell = floor(grid);
        vec2 local = fract(grid) - 0.5;
        float rnd = hash(cell);
        if (rnd > 0.78) {
          float d = length(local - (vec2(hash(cell + 1.3), hash(cell + 2.7)) - 0.5) * 0.5);
          float dotB = 1.0 - smoothstep(0.03, 0.11, d);
          col += vec3(0.55, 0.88, 1.0) * dotB * 0.28 * smoothstep(0.1, 0.9, uv.y);
        }

        // Soft glass edge vignette around window border
        float edgeX = smoothstep(0.0, 0.08, uv.x) * smoothstep(1.0, 0.92, uv.x);
        float edgeY = smoothstep(0.0, 0.10, uv.y) * smoothstep(1.0, 0.94, uv.y);
        col *= 0.72 + 0.28 * (edgeX * edgeY);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  shaderMats.push(m);
  return m;
};

const makeBasic = (hex: number, opacity = 1.0, additive = false): MeshBasicMaterial => {
  const m = new MeshBasicMaterial({
    color: hex,
    transparent: opacity < 1 || additive,
    opacity,
    blending: additive ? AdditiveBlending : undefined,
    depthWrite: !additive,
    side: DoubleSide,
  });
  basicMats.push(m);
  return m;
};

// ---------------------------------------------------------------------------
// 3D Underwater Observatory Bay Builders
// ---------------------------------------------------------------------------

/** Huge chamfered octagonal underwater observation window + animated ocean scene outside! */
const buildUnderwaterObservatoryWall = (
  wallSteel: ShaderMaterial,
  darkSteel: ShaderMaterial,
  trimSteel: ShaderMaterial,
): Group => {
  const g = new Group();
  g.name = "underwater-observatory-wall";

  // 1. Animated Deep Ocean Panorama Backdrop Plane behind the window
  const oceanPlane = new Mesh(new PlaneGeometry(16.5, 8.2), createOceanPanoramaMaterial());
  oceanPlane.position.set(0, 3.2, BACK_Z - 2.4);
  g.add(oceanPlane);

  // 2. Layered Underwater Abyssal City Towers & Reef Silhouettes (left & right outside window!)
  const silhouetteFar = makeBasic(0x0c3c5c);
  const silhouetteMid = makeBasic(0x092f4a);
  const windowGlowCyan = makeBasic(0x6ae8ff, 0.9, true);
  const windowGlowWarm = makeBasic(0xffd074, 0.9, true);

  // Right underwater spire / deep-sea research tower (iconic silhouette on right side of image!)
  const spireX = 4.35;
  const spireZ = BACK_Z - 1.5;
  const spireBase = new Mesh(new CylinderGeometry(0.95, 1.35, 2.2, 16), silhouetteMid);
  spireBase.position.set(spireX, 0.8, spireZ);
  g.add(spireBase);
  const spireMid = new Mesh(new CylinderGeometry(0.55, 0.88, 1.5, 16), silhouetteMid);
  spireMid.position.set(spireX, 2.55, spireZ);
  g.add(spireMid);
  const spireNeedle = new Mesh(new CylinderGeometry(0.08, 0.32, 1.8, 12), silhouetteFar);
  spireNeedle.position.set(spireX, 4.15, spireZ);
  g.add(spireNeedle);

  // Glowing portholes on the underwater spire
  for (const [py, px] of [
    [1.3, -0.35],
    [1.3, 0.15],
    [1.3, 0.55],
    [2.5, -0.18],
    [2.5, 0.22],
  ] as const) {
    const port = new Mesh(new PlaneGeometry(0.16, 0.1), windowGlowCyan);
    port.position.set(spireX + px, py, spireZ + 0.92);
    g.add(port);
  }

  // Left underwater outpost tower & layered rocky reef ledges
  const leftOutpostX = -4.55;
  const leftOutpostZ = BACK_Z - 1.6;
  const lTower = new Mesh(new CylinderGeometry(0.82, 0.92, 3.2, 14), silhouetteMid);
  lTower.position.set(leftOutpostX, 2.1, leftOutpostZ);
  g.add(lTower);
  const lPlatform = new Mesh(new CylinderGeometry(1.42, 1.25, 0.35, 16), silhouetteMid);
  lPlatform.position.set(leftOutpostX + 0.25, 3.4, leftOutpostZ);
  g.add(lPlatform);
  for (const px of [-0.28, 0.18]) {
    const port = new Mesh(new PlaneGeometry(0.15, 0.09), windowGlowWarm);
    port.position.set(leftOutpostX + px, 2.95, leftOutpostZ + 0.86);
    g.add(port);
  }

  // Underwater coral / rocky seabed mounds across bottom of the window
  for (const [rx, ry, rr] of [
    [-4.8, 0.3, 1.3],
    [-3.2, 0.1, 1.0],
    [-1.4, -0.1, 0.85],
    [1.8, 0.0, 0.95],
    [3.6, 0.25, 1.25],
    [5.2, 0.45, 1.4],
  ] as const) {
    const rock = new Mesh(new SphereGeometry(rr, 10, 8), silhouetteFar);
    rock.scale.set(1.2, 0.85, 0.6);
    rock.position.set(rx, ry, BACK_Z - 1.9);
    g.add(rock);
  }

  // 3. ANIMATED MINI UNDERWATER RESEARCH SUBMARINE cruising across upper-right ocean!
  submarineGroup = new Group();
  const subHullMat = makeBasic(0x133854);
  const subTrimMat = makeBasic(0x225a7e);
  const subHull = new Mesh(new SphereGeometry(0.42, 16, 12), subHullMat);
  subHull.scale.set(1.45, 0.85, 0.85);
  submarineGroup.add(subHull);

  const subTower = new Mesh(new BoxGeometry(0.32, 0.26, 0.24), subTrimMat);
  subTower.position.set(0.08, 0.32, 0);
  submarineGroup.add(subTower);

  // Glowing bright cyan front observation dome on submarine
  const subDome = new Mesh(new SphereGeometry(0.24, 14, 10), makeBasic(0x78f4ff));
  subDome.position.set(-0.46, 0.02, 0.08);
  submarineGroup.add(subDome);

  // Twin warm-yellow headlights & glowing rear thruster
  for (const lx of [-0.36, -0.14]) {
    const light = new Mesh(new CircleGeometry(0.07, 10), windowGlowWarm);
    light.position.set(lx, -0.24, 0.32);
    submarineGroup.add(light);
  }
  const thruster = new Mesh(new CircleGeometry(0.09, 10), windowGlowCyan);
  thruster.position.set(0.66, -0.02, 0.05);
  submarineGroup.add(thruster);

  submarineGroup.position.set(1.9, 4.15, BACK_Z - 1.25);
  g.add(submarineGroup);

  // 4. Animated Big Shark patrolling across the deep ocean window!
  const sharkDarkMat = makeBasic(0x092a42);
  const sharkBellyMat = makeBasic(0x14496b);
  const sharkAccentMat = makeBasic(0x3bc8ee, 0.7, true);

  sharkGroup = new Group();
  sharkGroup.name = "ocean-big-shark";

  const body = new Mesh(new SphereGeometry(0.42, 20, 14), sharkDarkMat);
  body.scale.set(2.65, 0.86, 0.72);
  sharkGroup.add(body);

  const belly = new Mesh(new SphereGeometry(0.38, 16, 12), sharkBellyMat);
  belly.scale.set(2.3, 0.58, 0.64);
  belly.position.set(0.06, -0.1, 0);
  sharkGroup.add(belly);

  const snout = new Mesh(new ConeGeometry(0.28, 0.78, 14), sharkDarkMat);
  snout.rotation.z = -Math.PI / 2;
  snout.scale.set(0.85, 1, 0.72);
  snout.position.set(1.12, -0.02, 0);
  sharkGroup.add(snout);

  // Tall iconic dorsal fin
  const dorsalShape = new Shape();
  dorsalShape.moveTo(-0.34, 0);
  dorsalShape.quadraticCurveTo(-0.08, 0.44, -0.16, 0.76);
  dorsalShape.quadraticCurveTo(0.18, 0.46, 0.34, 0);
  dorsalShape.closePath();
  const dorsalGeo = new ExtrudeGeometry(dorsalShape, { depth: 0.05, bevelEnabled: false });
  dorsalGeo.translate(0, 0, -0.025);
  const dorsalFin = new Mesh(dorsalGeo, sharkDarkMat);
  dorsalFin.position.set(0.02, 0.28, 0);
  sharkGroup.add(dorsalFin);

  // Secondary small rear dorsal fin
  const dorsal2 = new Mesh(dorsalGeo, sharkDarkMat);
  dorsal2.scale.set(0.36, 0.34, 0.8);
  dorsal2.position.set(-0.78, 0.16, 0);
  sharkGroup.add(dorsal2);

  // Swept pectoral fins (left & right)
  const pecShape = new Shape();
  pecShape.moveTo(0.18, 0);
  pecShape.quadraticCurveTo(-0.15, -0.35, -0.42, -0.58);
  pecShape.quadraticCurveTo(-0.05, -0.25, -0.12, 0);
  pecShape.closePath();
  const pecGeo = new ExtrudeGeometry(pecShape, { depth: 0.04, bevelEnabled: false });
  pecGeo.translate(0, 0, -0.02);

  for (const s of [-1, 1]) {
    const pec = new Mesh(pecGeo, sharkDarkMat);
    pec.position.set(0.32, -0.16, s * 0.22);
    pec.rotation.x = -s * 0.85;
    sharkGroup.add(pec);
  }

  // Subtle gill slits & eye glint on window-facing side
  for (let i = 0; i < 3; i++) {
    const gill = new Mesh(new PlaneGeometry(0.022, 0.16), sharkAccentMat);
    gill.position.set(0.46 - i * 0.08, -0.01, 0.29);
    gill.rotation.z = -0.18;
    sharkGroup.add(gill);
  }
  const eye = new Mesh(new CircleGeometry(0.032, 10), sharkAccentMat);
  eye.position.set(0.92, 0.05, 0.155);
  sharkGroup.add(eye);

  // Articulated tail peduncle + crescent caudal fin
  sharkTailGroup = new Group();
  sharkTailGroup.position.set(-0.96, 0, 0);

  const peduncle = new Mesh(new ConeGeometry(0.22, 0.82, 12), sharkDarkMat);
  peduncle.rotation.z = Math.PI / 2;
  peduncle.scale.set(0.85, 1, 0.65);
  peduncle.position.set(-0.34, 0, 0);
  sharkTailGroup.add(peduncle);

  const tailShape = new Shape();
  tailShape.moveTo(0.14, 0.06);
  tailShape.quadraticCurveTo(-0.14, 0.42, -0.46, 0.68);
  tailShape.quadraticCurveTo(-0.22, 0.22, -0.16, 0);
  tailShape.quadraticCurveTo(-0.22, -0.2, -0.36, -0.46);
  tailShape.quadraticCurveTo(-0.08, -0.24, 0.14, -0.06);
  tailShape.closePath();
  const tailGeo = new ExtrudeGeometry(tailShape, { depth: 0.045, bevelEnabled: false });
  tailGeo.translate(0, 0, -0.0225);
  const caudalFin = new Mesh(tailGeo, sharkDarkMat);
  caudalFin.position.set(-0.68, 0, 0);
  sharkTailGroup.add(caudalFin);

  sharkGroup.add(sharkTailGroup);
  sharkGroup.scale.setScalar(1.18);
  sharkGroup.position.set(-7.5, 2.45, BACK_Z - 1.45);
  g.add(sharkGroup);

  // 5. Sleek Laboratory Architectural Bulkhead Wall with HUGE CHAMFERED OCTAGONAL VIEWPORT!
  const wallShape = new Shape();
  wallShape.moveTo(-10.5, -1.5);
  wallShape.lineTo(10.5, -1.5);
  wallShape.lineTo(10.5, 8.8);
  wallShape.lineTo(-10.5, 8.8);
  wallShape.closePath();

  // Chamfered octagonal observation viewport hole (W: -5.3..+5.3, Y: 0.55..5.65, chamfer 0.85)
  const wx = 5.3;
  const wyBot = 0.55;
  const wyTop = 5.65;
  const ch = 0.85;
  const hole = new Shape();
  hole.moveTo(-wx + ch, wyBot);
  hole.lineTo(wx - ch, wyBot);
  hole.lineTo(wx, wyBot + ch);
  hole.lineTo(wx, wyTop - ch);
  hole.lineTo(wx - ch, wyTop);
  hole.lineTo(-wx + ch, wyTop);
  hole.lineTo(-wx, wyTop - ch);
  hole.lineTo(-wx, wyBot + ch);
  hole.closePath();
  wallShape.holes.push(hole);

  const bulkhead = new Mesh(new ShapeGeometry(wallShape), wallSteel);
  bulkhead.position.set(0, 0, BACK_Z);
  g.add(bulkhead);

  // Sleek slate-blue beveled viewport frame & glowing cyan inner edge
  const bezelPts: [number, number][] = [
    [-wx + ch, wyBot],
    [wx - ch, wyBot],
    [wx, wyBot + ch],
    [wx, wyTop - ch],
    [wx - ch, wyTop],
    [-wx + ch, wyTop],
    [-wx, wyTop - ch],
    [-wx, wyBot + ch],
  ];
  const windowGlowEdge = makeBasic(0x5ef2ff, 0.72, true);
  for (let i = 0; i < bezelPts.length; i++) {
    const a = bezelPts[i]!;
    const b = bezelPts[(i + 1) % bezelPts.length]!;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);

    const frameBar = new Mesh(new BoxGeometry(len + 0.16, 0.22, 0.44), trimSteel);
    frameBar.position.set((a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, BACK_Z + 0.12);
    frameBar.rotation.z = ang;
    g.add(frameBar);

    const rimLine = new Mesh(new BoxGeometry(len, 0.04, 0.04), windowGlowEdge);
    rimLine.position.set((a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, BACK_Z + 0.35);
    rimLine.rotation.z = ang;
    g.add(rimLine);
  }

  // Clean-room architectural pilasters with vertical cyan status slits & upper ceiling soffit
  const statusCyan = makeBasic(0x62f4ff, 0.85, true);
  for (const s of [-1, 1]) {
    const pilaster = new Mesh(new BoxGeometry(0.95, 7.8, 0.36), trimSteel);
    pilaster.position.set(s * 6.25, 3.3, BACK_Z + 0.18);
    g.add(pilaster);

    const pilasterCap = new Mesh(new BoxGeometry(0.98, 0.65, 0.4), darkSteel);
    pilasterCap.position.set(s * 6.25, 6.2, BACK_Z + 0.2);
    g.add(pilasterCap);

    const statusSlit = new Mesh(new BoxGeometry(0.06, 0.52, 0.04), statusCyan);
    statusSlit.position.set(s * 5.85, 3.6, BACK_Z + 0.38);
    g.add(statusSlit);

    // Subtle upper architectural ceiling soffit beam above the viewport
    const soffit = new Mesh(new BoxGeometry(5.6, 0.42, 0.65), trimSteel);
    soffit.position.set(s * 3.1, 6.85, BACK_Z + 0.32);
    g.add(soffit);
  }

  // Clean laboratory side walls with slate-blue dado bands & cyan trim slits
  for (const s of [-1, 1]) {
    const sideWall = new Mesh(new PlaneGeometry(12.5, 9.8), wallSteel);
    sideWall.position.set(s * 7.8, 3.6, 0.5);
    sideWall.rotation.y = -s * (Math.PI / 2);
    g.add(sideWall);

    for (const bandY of [0.35, 1.05]) {
      const band = new Mesh(new BoxGeometry(0.08, 0.16, 12.2), trimSteel);
      band.position.set(s * 7.75, bandY, 0.5);
      g.add(band);
    }

    const sideLight = new Mesh(new BoxGeometry(0.04, 0.72, 0.08), statusCyan);
    sideLight.position.set(s * 7.72, 2.4, -2.2);
    g.add(sideLight);
  }

  return g;
};

/** Clean sci-fi laboratory floor deck with centered glowing cyan walkway strip. */
const buildFloorDetails = (floorMat: ShaderMaterial, trimSteel: ShaderMaterial): Group => {
  const g = new Group();
  g.name = "bay-floor-details";

  // Smooth pale silver-slate laboratory floor deck
  const floorDeck = new Mesh(new PlaneGeometry(18, 14), floorMat);
  floorDeck.rotation.x = -Math.PI / 2;
  floorDeck.position.set(0, FLOOR_Y, 0.2);
  g.add(floorDeck);

  // Centered slate walkway strip & glowing cyan guide rails leading into the circular platform
  const walkwayMat = makeBasic(0x52f0ff, 0.65, true);
  const walkwayBed = new Mesh(new PlaneGeometry(1.16, 4.4), trimSteel);
  walkwayBed.rotation.x = -Math.PI / 2;
  walkwayBed.position.set(0, FLOOR_Y + 0.008, 3.5);
  g.add(walkwayBed);

  for (const s of [-1, 1]) {
    const rail = new Mesh(new PlaneGeometry(0.06, 4.4), walkwayMat);
    rail.rotation.x = -Math.PI / 2;
    rail.position.set(s * 0.61, FLOOR_Y + 0.012, 3.5);
    g.add(rail);
  }

  return g;
};

// ---------------------------------------------------------------------------
// Lifecycle
// ---------------------------------------------------------------------------
const init = () => {
  if (roomGroup) return;

  shaderMats = [];
  basicMats = [];
  submarineGroup = null;
  sharkGroup = null;
  sharkTailGroup = null;

  roomGroup = new Group();
  roomGroup.name = "underwater-robotics-bay";
  roomGroup.visible = false;

  const wallLab = createBaySteelMaterial("#c7d6e8", "#f6fbff", "#6e82a0", 0.38, 0.08);
  const trimSlate = createBaySteelMaterial("#466086", "#95b8e4", "#1d2b44", 0.48, 0.06);
  const darkAccent = createBaySteelMaterial("#1d2a3d", "#556f92", "#0b111c", 0.35, 0.04);
  const floorLab = createBaySteelMaterial("#a5b8d0", "#e2edf8", "#4e6380", 0.34, 0.1);

  roomGroup.add(buildUnderwaterObservatoryWall(wallLab, darkAccent, trimSlate));
  roomGroup.add(buildFloorDetails(floorLab, trimSlate));

  renderTarget.scene.add(roomGroup);
  gsap.ticker.add(tick);
};

const tick = () => {
  if (!roomGroup) return;

  const isVisible = sceneWeights.about > 0.001 || sceneWeightsInOut.about.in > 0.001;
  roomGroup.visible = isVisible;
  if (!isVisible) return;

  roomGroup.position.copy(lab.group.position);

  const time = gsap.ticker.time;
  for (const m of shaderMats) {
    if (m.uniforms.uTime) m.uniforms.uTime.value = time;
  }

  // Cruise mini underwater submarine gracefully across the upper ocean window!
  if (submarineGroup) {
    const cycle = (time * 0.055) % 1;
    submarineGroup.position.x = 3.8 - cycle * 7.6;
    submarineGroup.position.y = 4.15 + Math.sin(time * 0.85) * 0.16;
    submarineGroup.rotation.z = Math.cos(time * 0.85) * 0.04;
  }

  // Patrol big shark gracefully across the ocean observation window
  if (sharkGroup) {
    const sharkCycle = (time * 0.042 + 0.25) % 1;
    sharkGroup.position.x = -7.5 + sharkCycle * 15.0;
    sharkGroup.position.y = 2.45 + Math.sin(time * 0.65) * 0.14;
    sharkGroup.rotation.z = Math.cos(time * 0.65) * 0.025;
  }
  if (sharkTailGroup) {
    sharkTailGroup.rotation.y = Math.sin(time * 2.6) * 0.26;
  }
};

const destroy = () => {
  gsap.ticker.remove(tick);

  roomGroup?.traverse((obj) => {
    const geo = (obj as Mesh).geometry as BufferGeometry | undefined;
    geo?.dispose();
  });

  shaderMats.forEach((m) => m.dispose());
  basicMats.forEach((m) => m.dispose());

  roomGroup?.removeFromParent();
  roomGroup?.clear();

  shaderMats = [];
  basicMats = [];
  submarineGroup = null;
  sharkGroup = null;
  sharkTailGroup = null;
  roomGroup = null;
};

export const labRoom = { init, destroy };

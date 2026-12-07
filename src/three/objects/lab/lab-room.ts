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
// Shaders: Brutalist Industrial Steel + Abyssal Trench Panorama
// ---------------------------------------------------------------------------
const createBaySteelMaterial = (
  baseHex: string,
  highlightHex: string,
  shadowHex: string,
  oceanRimStr = 0.55,
  seamStrength = 0.24,
): ShaderMaterial => {
  const m = new ShaderMaterial({
    transparent: false,
    uniforms: {
      uBase: { value: new Color(baseHex) },
      uHighlight: { value: new Color(highlightHex) },
      uShadow: { value: new Color(shadowHex) },
      uFogColor: { value: new Color("#081421") },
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

        // High-contrast industrial overhead rig + cold deep-sea window rim
        vec3 oceanDir = normalize(vec3(0.0, 0.22, -0.97));
        vec3 topDir = normalize(vec3(-0.35, 0.88, 0.32));

        float steppedKey = smoothstep(-0.25, 0.85, dot(N, topDir));
        float ndlOcean = clamp(dot(N, -oceanDir) * 0.7 + 0.3, 0.0, 1.0);
        float fresnel = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0);

        // Heavy industrial plate seams & structural weld grid
        float plateX = smoothstep(0.955, 0.992, abs(sin(vWorldPos.x * 1.65)));
        float plateY = smoothstep(0.955, 0.992, abs(sin(vWorldPos.y * 1.85)));
        float seam = max(plateX, plateY) * uSeamStrength;

        // Subtle brushed/grit micro-variation
        float grain = 0.96 + 0.04 * sin(vWorldPos.x * 19.0 + vWorldPos.y * 14.0 + vWorldPos.z * 11.0);

        vec3 col = mix(uShadow, uBase, 0.22 + steppedKey * 0.78) * grain;

        // Cold abyssal cyan/steel rim light from the viewport
        float pulse = 0.95 + 0.05 * sin(uTime * 1.1 + vWorldPos.y * 0.7);
        vec3 oceanLight = vec3(0.16, 0.66, 0.88) * (fresnel * uOceanRimStr + ndlOcean * 0.1) * pulse;

        // Sharp metallic specular highlight
        vec3 H = normalize(topDir + V);
        float spec = pow(clamp(dot(N, H), 0.0, 1.0), 48.0) * 0.36;

        col = col * (1.0 - seam) + oceanLight + uHighlight * spec;

        float depth = length(vViewPos);
        float fog = smoothstep(12.0, 28.0, depth);
        col = mix(col, uFogColor, fog * 0.55);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  shaderMats.push(m);
  return m;
};

/** Deep trench panorama with moody steel-blue depth and sharp shafts of light. */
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

        // Moody industrial trench palette: pitch navy -> cold slate teal -> pale arctic surface
        vec3 abyssal = vec3(0.015, 0.075, 0.14);
        vec3 midOcean = vec3(0.04, 0.22, 0.36);
        vec3 upperWater = vec3(0.09, 0.42, 0.58);
        vec3 surfaceBright = vec3(0.36, 0.76, 0.90);

        vec3 col = mix(abyssal, midOcean, smoothstep(0.0, 0.58, uv.y));
        col = mix(col, upperWater, smoothstep(0.52, 0.90, uv.y));

        // Choppy cold water surface line near top
        float waveSurface = sin(uv.x * 28.0 + uTime * 1.5) * 0.014 + cos(uv.x * 48.0 - uTime * 2.1) * 0.008;
        float surfaceMask = smoothstep(0.86 + waveSurface, 0.995, uv.y);
        float causticNet = pow(0.5 + 0.5 * sin(uv.x * 40.0 + uTime * 1.3) * cos(uv.y * 60.0 - uTime * 1.0), 2.2);
        col = mix(col, surfaceBright, surfaceMask * (0.5 + 0.5 * causticNet));

        // Crisp angled depth shafts
        float slant = uv.x * 1.45 + uv.y * 0.48;
        float ray1 = pow(0.5 + 0.5 * sin(slant * 12.0 + uTime * 0.28), 5.0);
        float ray2 = pow(0.5 + 0.5 * sin(slant * 21.0 - uTime * 0.2 + 1.4), 6.0);
        float rays = (ray1 * 0.6 + ray2 * 0.4) * smoothstep(0.12, 0.94, uv.y);
        col += vec3(0.18, 0.58, 0.78) * rays * 0.32;

        // Marine snow / suspended particles
        vec2 grid = uv * vec2(28.0, 18.0);
        grid.y -= uTime * 0.22;
        vec2 cell = floor(grid);
        vec2 local = fract(grid) - 0.5;
        float rnd = hash(cell);
        if (rnd > 0.8) {
          float d = length(local - (vec2(hash(cell + 1.3), hash(cell + 2.7)) - 0.5) * 0.5);
          float dotB = 1.0 - smoothstep(0.025, 0.1, d);
          col += vec3(0.45, 0.82, 0.95) * dotB * 0.24 * smoothstep(0.1, 0.9, uv.y);
        }

        // Heavy recessed glass vignette
        float edgeX = smoothstep(0.0, 0.09, uv.x) * smoothstep(1.0, 0.91, uv.x);
        float edgeY = smoothstep(0.0, 0.11, uv.y) * smoothstep(1.0, 0.93, uv.y);
        col *= 0.62 + 0.38 * (edgeX * edgeY);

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
// 3D Brutalist Industrial Bay Builders
// ---------------------------------------------------------------------------

/** Heavy armored viewport bulkhead, deep trench structures, submarine & shark. */
const buildUnderwaterObservatoryWall = (
  wallSteel: ShaderMaterial,
  darkSteel: ShaderMaterial,
  trimSteel: ShaderMaterial,
): Group => {
  const g = new Group();
  g.name = "underwater-observatory-wall";

  // 1. Deep Ocean Panorama Backdrop Plane behind the window
  const oceanPlane = new Mesh(new PlaneGeometry(16.5, 8.2), createOceanPanoramaMaterial());
  oceanPlane.position.set(0, 3.2, BACK_Z - 2.4);
  g.add(oceanPlane);

  // 2. Abyssal Trench Rigs & Seabed Masses
  const silhouetteFar = makeBasic(0x07263d);
  const silhouetteMid = makeBasic(0x051c2e);
  const windowGlowAmber = makeBasic(0xffb347, 0.92, true);
  const windowGlowCyan = makeBasic(0x4be0ff, 0.82, true);

  // Right industrial drill/relay rig tower
  const spireX = 4.35;
  const spireZ = BACK_Z - 1.5;
  const spireBase = new Mesh(new CylinderGeometry(1.02, 1.42, 2.2, 8), silhouetteMid);
  spireBase.position.set(spireX, 0.8, spireZ);
  g.add(spireBase);
  const spireMid = new Mesh(new CylinderGeometry(0.58, 0.9, 1.5, 8), silhouetteMid);
  spireMid.position.set(spireX, 2.55, spireZ);
  g.add(spireMid);
  const spireNeedle = new Mesh(new CylinderGeometry(0.07, 0.28, 1.85, 6), silhouetteFar);
  spireNeedle.position.set(spireX, 4.18, spireZ);
  g.add(spireNeedle);

  for (const [py, px] of [
    [1.3, -0.35],
    [1.3, 0.15],
    [1.3, 0.55],
    [2.5, -0.18],
    [2.5, 0.22],
  ] as const) {
    const port = new Mesh(new PlaneGeometry(0.16, 0.09), windowGlowAmber);
    port.position.set(spireX + px, py, spireZ + 0.92);
    g.add(port);
  }

  // Left brutalist mooring caisson & gantry deck
  const leftOutpostX = -4.55;
  const leftOutpostZ = BACK_Z - 1.6;
  const lTower = new Mesh(new CylinderGeometry(0.84, 0.96, 3.2, 8), silhouetteMid);
  lTower.position.set(leftOutpostX, 2.1, leftOutpostZ);
  g.add(lTower);
  const lPlatform = new Mesh(new BoxGeometry(2.8, 0.34, 1.5), silhouetteMid);
  lPlatform.position.set(leftOutpostX + 0.25, 3.4, leftOutpostZ);
  g.add(lPlatform);
  for (const px of [-0.28, 0.18]) {
    const port = new Mesh(new PlaneGeometry(0.15, 0.09), windowGlowCyan);
    port.position.set(leftOutpostX + px, 2.95, leftOutpostZ + 0.86);
    g.add(port);
  }

  // Angular seabed outcrops across bottom of the viewport
  for (const [rx, ry, rr] of [
    [-4.8, 0.3, 1.3],
    [-3.2, 0.1, 1.0],
    [-1.4, -0.1, 0.85],
    [1.8, 0.0, 0.95],
    [3.6, 0.25, 1.25],
    [5.2, 0.45, 1.4],
  ] as const) {
    const rock = new Mesh(new SphereGeometry(rr, 8, 6), silhouetteFar);
    rock.scale.set(1.25, 0.78, 0.55);
    rock.position.set(rx, ry, BACK_Z - 1.9);
    g.add(rock);
  }

  // 3. ANIMATED MINI UNDERWATER RESEARCH SUBMARINE
  submarineGroup = new Group();
  const subHullMat = makeBasic(0x0f2b42);
  const subTrimMat = makeBasic(0xd9822b);
  const subHull = new Mesh(new SphereGeometry(0.42, 16, 12), subHullMat);
  subHull.scale.set(1.45, 0.85, 0.85);
  submarineGroup.add(subHull);

  const subTower = new Mesh(new BoxGeometry(0.34, 0.28, 0.26), subTrimMat);
  subTower.position.set(0.08, 0.32, 0);
  submarineGroup.add(subTower);

  const subDome = new Mesh(new SphereGeometry(0.24, 14, 10), makeBasic(0x5ce6ff));
  subDome.position.set(-0.46, 0.02, 0.08);
  submarineGroup.add(subDome);

  for (const lx of [-0.36, -0.14]) {
    const light = new Mesh(new CircleGeometry(0.07, 10), windowGlowAmber);
    light.position.set(lx, -0.24, 0.32);
    submarineGroup.add(light);
  }
  const thruster = new Mesh(new CircleGeometry(0.09, 10), windowGlowCyan);
  thruster.position.set(0.66, -0.02, 0.05);
  submarineGroup.add(thruster);

  submarineGroup.position.set(1.9, 4.15, BACK_Z - 1.25);
  g.add(submarineGroup);

  // 4. ANIMATED BIG SHARK PATROLLING OUTSIDE THE VIEWPORT
  const sharkDarkMat = makeBasic(0x061f33);
  const sharkBellyMat = makeBasic(0x103b59);
  const sharkAccentMat = makeBasic(0x4be0ff, 0.72, true);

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

  const dorsal2 = new Mesh(dorsalGeo, sharkDarkMat);
  dorsal2.scale.set(0.36, 0.34, 0.8);
  dorsal2.position.set(-0.78, 0.16, 0);
  sharkGroup.add(dorsal2);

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

  for (let i = 0; i < 3; i++) {
    const gill = new Mesh(new PlaneGeometry(0.022, 0.16), sharkAccentMat);
    gill.position.set(0.46 - i * 0.08, -0.01, 0.29);
    gill.rotation.z = -0.18;
    sharkGroup.add(gill);
  }
  const eye = new Mesh(new CircleGeometry(0.032, 10), sharkAccentMat);
  eye.position.set(0.92, 0.05, 0.155);
  sharkGroup.add(eye);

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

  // 5. Brutalist Bulkhead Wall with Chamfered Octagonal Viewport
  const wallShape = new Shape();
  wallShape.moveTo(-10.5, -1.5);
  wallShape.lineTo(10.5, -1.5);
  wallShape.lineTo(10.5, 8.8);
  wallShape.lineTo(-10.5, 8.8);
  wallShape.closePath();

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

  // Heavy bolted viewport frame & warm industrial beacon strip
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
  const windowGlowAmberEdge = makeBasic(0xffa938, 0.78, true);
  for (let i = 0; i < bezelPts.length; i++) {
    const a = bezelPts[i]!;
    const b = bezelPts[(i + 1) % bezelPts.length]!;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);

    const frameBar = new Mesh(new BoxGeometry(len + 0.22, 0.34, 0.62), trimSteel);
    frameBar.position.set((a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, BACK_Z + 0.2);
    frameBar.rotation.z = ang;
    g.add(frameBar);

    const rimLine = new Mesh(new BoxGeometry(len * 0.72, 0.045, 0.05), windowGlowAmberEdge);
    rimLine.position.set((a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, BACK_Z + 0.52);
    rimLine.rotation.z = ang;
    g.add(rimLine);
  }

  // Heavy structural buttress columns, cross-girders & amber indicator bars
  const statusAmber = makeBasic(0xffaa33, 0.9, true);
  for (const s of [-1, 1]) {
    const pilaster = new Mesh(new BoxGeometry(1.18, 8.2, 0.56), trimSteel);
    pilaster.position.set(s * 6.3, 3.3, BACK_Z + 0.28);
    g.add(pilaster);

    const pilasterCap = new Mesh(new BoxGeometry(1.28, 0.85, 0.64), darkSteel);
    pilasterCap.position.set(s * 6.3, 6.25, BACK_Z + 0.32);
    g.add(pilasterCap);

    const statusSlit = new Mesh(new BoxGeometry(0.08, 0.68, 0.05), statusAmber);
    statusSlit.position.set(s * 5.72, 3.4, BACK_Z + 0.58);
    g.add(statusSlit);

    // Overhead industrial steel girder beam
    const soffit = new Mesh(new BoxGeometry(5.8, 0.58, 0.92), darkSteel);
    soffit.position.set(s * 3.1, 6.92, BACK_Z + 0.46);
    g.add(soffit);
  }

  // Brutalist side walls with heavy horizontal structural ribs & amber beacon strips
  for (const s of [-1, 1]) {
    const sideWall = new Mesh(new PlaneGeometry(12.5, 9.8), wallSteel);
    sideWall.position.set(s * 7.8, 3.6, 0.5);
    sideWall.rotation.y = -s * (Math.PI / 2);
    g.add(sideWall);

    for (const bandY of [0.25, 1.15, 5.4]) {
      const band = new Mesh(new BoxGeometry(0.24, 0.28, 12.2), trimSteel);
      band.position.set(s * 7.68, bandY, 0.5);
      g.add(band);
    }

    const sideLight = new Mesh(new BoxGeometry(0.06, 0.95, 0.12), statusAmber);
    sideLight.position.set(s * 7.64, 2.3, -2.2);
    g.add(sideLight);
  }

  return g;
};

/** Heavy industrial deck plate with amber hazard rails along the central corridor. */
const buildFloorDetails = (floorMat: ShaderMaterial, trimSteel: ShaderMaterial): Group => {
  const g = new Group();
  g.name = "bay-floor-details";

  const floorDeck = new Mesh(new PlaneGeometry(18, 14), floorMat);
  floorDeck.rotation.x = -Math.PI / 2;
  floorDeck.position.set(0, FLOOR_Y, 0.2);
  g.add(floorDeck);

  const walkwayMat = makeBasic(0xffa834, 0.78, true);
  const walkwayBed = new Mesh(new PlaneGeometry(1.32, 4.4), trimSteel);
  walkwayBed.rotation.x = -Math.PI / 2;
  walkwayBed.position.set(0, FLOOR_Y + 0.008, 3.5);
  g.add(walkwayBed);

  for (const s of [-1, 1]) {
    const rail = new Mesh(new PlaneGeometry(0.08, 4.4), walkwayMat);
    rail.rotation.x = -Math.PI / 2;
    rail.position.set(s * 0.7, FLOOR_Y + 0.012, 3.5);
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

  // Brutalist industrial palette: heavy gunmetal, dark iron, weathered steel & deck plate
  const wallGunmetal = createBaySteelMaterial("#556375", "#9db0c7", "#232b36", 0.52, 0.24);
  const trimIron = createBaySteelMaterial("#283240", "#62758e", "#0e131a", 0.45, 0.2);
  const darkCastIron = createBaySteelMaterial("#161c24", "#3a485a", "#07090d", 0.35, 0.16);
  const floorDeckSteel = createBaySteelMaterial("#3c4857", "#7c8fa6", "#181f28", 0.4, 0.26);

  roomGroup.add(buildUnderwaterObservatoryWall(wallGunmetal, darkCastIron, trimIron));
  roomGroup.add(buildFloorDetails(floorDeckSteel, trimIron));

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

  if (submarineGroup) {
    const cycle = (time * 0.055) % 1;
    submarineGroup.position.x = 3.8 - cycle * 7.6;
    submarineGroup.position.y = 4.15 + Math.sin(time * 0.85) * 0.16;
    submarineGroup.rotation.z = Math.cos(time * 0.85) * 0.04;
  }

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

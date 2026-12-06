import {
  AdditiveBlending,
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  LineBasicMaterial,
  LinearSRGBColorSpace,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Points,
  PointsMaterial,
  RepeatWrapping,
  RingGeometry,
  ShaderMaterial,
  TorusGeometry,
} from "three";
import gsap from "gsap";
import { sceneWeights, sceneWeightsInOut } from "../../../animations/scenes";
import { aboutProgress } from "../../../animations/transitions/about";

// ---------------------------------------------------------------------------
// Layout constants (avatar stands at x=0, feet at FLOOR_Y)
// ---------------------------------------------------------------------------
const FLOOR_Y = -0.35;
const HALO_Y = 4.05;
const TUBE_R = 1.18;
const TUBE_BOT = FLOOR_Y - 0.05;
const TUBE_TOP = HALO_Y + 0.12;
const TUBE_H = TUBE_TOP - TUBE_BOT;
const TUBE_MID = (TUBE_TOP + TUBE_BOT) * 0.5;

// Overall size of the hologram chamber (1 = original, smaller = shrink).
const CHAMBER_SCALE = 0.9;
// Height the chamber scales around (middle of the avatar) so it stays centered on it.
const CENTER_Y = 1.75;

const CYAN = 0x38e8ff;
const PURPLE = 0xa86bff;

type FadeMat = MeshBasicMaterial | LineBasicMaterial | MeshStandardMaterial | PointsMaterial;

// ---------------------------------------------------------------------------
// Module state
// ---------------------------------------------------------------------------
let rootGroup: Group | null = null;
let fadeMaterials: FadeMat[] = [];
let shaderMats: ShaderMaterial[] = [];
let rotatingMeshes: { mesh: Mesh; speed: number }[] = [];
let ownedTextures: CanvasTexture[] = [];
let floatingPanels: Mesh[] = [];
let particles: Points | null = null;
let scanRing: Mesh | null = null;
let scanMat: MeshBasicMaterial | null = null;
let lastPanelDraw = -1;

type HudPanel = {
  ctx: CanvasRenderingContext2D;
  tex: CanvasTexture;
  w: number;
  h: number;
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number, t: number) => void;
};
let hudPanels: HudPanel[] = [];

let floorOuterTex: CanvasTexture | null = null;
let floorCoreTex: CanvasTexture | null = null;
let gridTex: CanvasTexture | null = null;
let dotTex: CanvasTexture | null = null;

const trackFade = <T extends FadeMat>(mat: T, baseOpacity: number): T => {
  mat.userData.baseOpacity = baseOpacity;
  fadeMaterials.push(mat);
  return mat;
};

const rnd = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

const makeTexture = (canvas: HTMLCanvasElement): CanvasTexture => {
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = LinearSRGBColorSpace;
  ownedTextures.push(tex);
  return tex;
};

const newCanvas = (w: number, h: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  return { canvas, ctx: canvas.getContext("2d") };
};

// ---------------------------------------------------------------------------
// Procedural textures
// ---------------------------------------------------------------------------
const getFloorOuterTexture = (): CanvasTexture => {
  if (floorOuterTex) return floorOuterTex;
  const size = 1024;
  const c = size / 2;
  const { canvas, ctx } = newCanvas(size, size);

  if (ctx) {
    ctx.clearRect(0, 0, size, size);

    ctx.strokeStyle = "rgba(70, 235, 255, 0.85)";
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(c, c, 472, 0, Math.PI * 2);
    ctx.stroke();

    ctx.save();
    ctx.strokeStyle = "rgba(168, 107, 255, 0.6)";
    ctx.lineWidth = 3;
    ctx.setLineDash([12, 10]);
    ctx.beginPath();
    ctx.arc(c, c, 444, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    for (let i = 0; i < 120; i++) {
      const a = (i / 120) * Math.PI * 2;
      const major = i % 10 === 0;
      const r0 = major ? 378 : 392;
      ctx.strokeStyle = major ? "rgba(180, 252, 255, 0.95)" : "rgba(0, 200, 255, 0.55)";
      ctx.lineWidth = major ? 3.5 : 2;
      ctx.beginPath();
      ctx.moveTo(c + Math.cos(a) * r0, c + Math.sin(a) * r0);
      ctx.lineTo(c + Math.cos(a) * 420, c + Math.sin(a) * 420);
      ctx.stroke();
    }

    for (let i = 0; i < 6; i++) {
      const st = (i / 6) * Math.PI * 2 + 0.1;
      ctx.strokeStyle = i % 2 === 0 ? "rgba(85, 245, 255, 0.9)" : "rgba(150, 110, 255, 0.7)";
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.arc(c, c, 336, st, st + 0.78);
      ctx.stroke();
    }

    ctx.strokeStyle = "rgba(140, 250, 255, 0.85)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(c, c, 286, 0, Math.PI * 2);
    ctx.stroke();
  }

  floorOuterTex = makeTexture(canvas);
  return floorOuterTex;
};

const getFloorCoreTexture = (): CanvasTexture => {
  if (floorCoreTex) return floorCoreTex;
  const size = 512;
  const c = size / 2;
  const { canvas, ctx } = newCanvas(size, size);

  if (ctx) {
    const pool = ctx.createRadialGradient(c, c, 8, c, c, 245);
    pool.addColorStop(0, "rgba(210, 255, 255, 0.95)");
    pool.addColorStop(0.28, "rgba(56, 232, 255, 0.7)");
    pool.addColorStop(0.62, "rgba(120, 90, 255, 0.28)");
    pool.addColorStop(1, "rgba(0, 80, 255, 0)");
    ctx.fillStyle = pool;
    ctx.fillRect(0, 0, size, size);
  }

  floorCoreTex = makeTexture(canvas);
  return floorCoreTex;
};

/** Faint HUD grid drawn over the glass wall. */
const getGridTexture = (): CanvasTexture => {
  if (gridTex) return gridTex;
  const size = 512;
  const { canvas, ctx } = newCanvas(size, size);

  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    ctx.strokeStyle = "rgba(90, 210, 255, 0.55)";
    ctx.lineWidth = 2;
    for (let i = 0; i <= 8; i++) {
      const p = (i / 8) * size;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }
    // a few brighter cells
    ctx.fillStyle = "rgba(90, 230, 255, 0.12)";
    ctx.fillRect(64, 128, 64, 64);
    ctx.fillRect(320, 256, 128, 64);
    ctx.fillRect(192, 384, 64, 64);
  }

  gridTex = makeTexture(canvas);
  gridTex.wrapS = RepeatWrapping;
  gridTex.wrapT = RepeatWrapping;
  gridTex.repeat.set(3, 3);
  return gridTex;
};

const getDotTexture = (): CanvasTexture => {
  if (dotTex) return dotTex;
  const { canvas, ctx } = newCanvas(64, 64);
  if (ctx) {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.35, "rgba(255,255,255,0.6)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }
  dotTex = makeTexture(canvas);
  return dotTex;
};

// ---------------------------------------------------------------------------
// Shaders
// ---------------------------------------------------------------------------
const VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vN;
  varying vec3 vV;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vN = normalize(mat3(modelMatrix) * normal);
    vV = normalize(cameraPosition - wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const createGlassMaterial = (): ShaderMaterial => {
  const m = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uColorLow: { value: new Color("#1b78ff") },
      uColorHigh: { value: new Color("#a56bff") },
    },
    vertexShader: VERT,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;
      uniform float uOpacity;
      uniform vec3 uColorLow;
      uniform vec3 uColorHigh;
      void main() {
        float vd = abs(dot(normalize(vN), normalize(vV)));
        float rim = pow(1.0 - vd, 2.6);
        float strip = exp(-pow((vUv.x - 0.62) * 22.0, 2.0)) * 0.5
                    + exp(-pow((vUv.x - 0.88) * 40.0, 2.0)) * 0.3;
        vec3 col = mix(uColorLow, uColorHigh, smoothstep(0.2, 1.0, vUv.y));
        col = mix(col, vec3(0.7, 1.0, 1.0), rim * 0.6);
        float a = 0.035 + rim * 0.5 + strip * 0.07 + smoothstep(0.8, 1.0, vUv.y) * 0.06;
        gl_FragColor = vec4(col, a * uOpacity);
      }
    `,
  });
  shaderMats.push(m);
  return m;
};

// ---------------------------------------------------------------------------
// 3D builders
// ---------------------------------------------------------------------------
const metalMat = () =>
  trackFade(
    new MeshStandardMaterial({
      color: 0x0c1428,
      emissive: 0x0a1634,
      emissiveIntensity: 1,
      roughness: 0.4,
      metalness: 0.7,
      transparent: true,
    }),
    1,
  );

const glowMat = (color: number, opacity: number) =>
  trackFade(
    new MeshBasicMaterial({
      color,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
    }),
    opacity,
  );

const flatRing = (inner: number, outer: number, y: number, color: number, opacity: number, order = 25) => {
  const geo = new RingGeometry(inner, outer, 96);
  geo.rotateX(-Math.PI / 2);
  const mesh = new Mesh(geo, glowMat(color, opacity));
  mesh.position.y = y;
  mesh.renderOrder = order;
  return mesh;
};

const torusRing = (radius: number, tube: number, y: number, mat: FadeMat, order = 26) => {
  const mesh = new Mesh(new TorusGeometry(radius, tube, 10, 128), mat);
  mesh.rotation.x = Math.PI / 2;
  mesh.position.y = y;
  mesh.renderOrder = order;
  return mesh;
};

/** Transparent glass cylinder with side pillars, collars and a faint HUD grid. */
const createGlassTube = (): Group => {
  const g = new Group();
  g.name = "glass-tube";

  const shell = new Mesh(new CylinderGeometry(TUBE_R, TUBE_R, TUBE_H, 64, 1, true), createGlassMaterial());
  shell.position.y = TUBE_MID;
  shell.renderOrder = 21;
  g.add(shell);

  const gridMat = trackFade(
    new MeshBasicMaterial({
      map: getGridTexture(),
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
    }),
    0.3,
  );
  const grid = new Mesh(new CylinderGeometry(TUBE_R * 0.985, TUBE_R * 0.985, TUBE_H, 64, 1, true), gridMat);
  grid.position.y = TUBE_MID;
  grid.renderOrder = 22;
  g.add(grid);

  // Dark side pillars with a thin cyan light strip
  const pillarMat = metalMat();
  const stripMat = glowMat(CYAN, 0.9);
  for (const s of [-1, 1]) {
    const pillar = new Mesh(new CylinderGeometry(0.055, 0.055, TUBE_H, 16), pillarMat);
    pillar.position.set(s * (TUBE_R + 0.03), TUBE_MID, 0);
    pillar.renderOrder = 23;
    g.add(pillar);

    const strip = new Mesh(new CylinderGeometry(0.01, 0.01, TUBE_H * 0.92, 8), stripMat);
    strip.position.set(s * (TUBE_R - 0.02), TUBE_MID, 0);
    strip.renderOrder = 24;
    g.add(strip);
  }

  g.add(torusRing(TUBE_R + 0.04, 0.07, TUBE_TOP, pillarMat));
  g.add(torusRing(TUBE_R + 0.04, 0.07, TUBE_BOT, pillarMat));

  return g;
};

/** Wide flange + dark cap on top of the tube, with glowing rims. */
const createTopCap = (): Group => {
  const g = new Group();
  g.name = "top-cap";
  const dark = metalMat();

  const flangeY = TUBE_TOP + 0.12;
  const flange = new Mesh(new CylinderGeometry(1.34, 1.5, 0.3, 64), dark);
  flange.position.y = flangeY;
  flange.renderOrder = 26;
  g.add(flange);

  g.add(torusRing(1.47, 0.022, flangeY - 0.05, glowMat(PURPLE, 0.95), 27));
  g.add(torusRing(1.33, 0.02, flangeY + 0.15, glowMat(CYAN, 0.85), 27));

  const cap = new Mesh(new CylinderGeometry(0.88, 0.94, 0.72, 48), dark);
  cap.position.y = flangeY + 0.15 + 0.36;
  cap.renderOrder = 26;
  g.add(cap);

  // Dark recessed underside disc visible inside the halo
  const recessGeo = new CircleGeometry(1.15, 64);
  recessGeo.rotateX(Math.PI / 2);
  const recess = new Mesh(recessGeo, dark);
  recess.position.y = HALO_Y + 0.08;
  recess.renderOrder = 24;
  g.add(recess);

  return g;
};

/** Three-tier circular base with glowing rims and the HUD floor discs. */
const createBase = (): Group => {
  const g = new Group();
  g.name = "base-platform";
  const dark = metalMat();

  // Tier 1 (widest)
  const t1 = new Mesh(new CylinderGeometry(2.25, 2.35, 0.18, 96), dark);
  t1.position.y = FLOOR_Y - 0.42;
  t1.renderOrder = 20;
  g.add(t1);
  g.add(torusRing(2.3, 0.03, FLOOR_Y - 0.33, glowMat(CYAN, 0.95), 26));

  // HUD disc with ticks / arcs, rotating slowly
  const discGeo = new PlaneGeometry(4.6, 4.6);
  discGeo.rotateX(-Math.PI / 2);
  const disc = new Mesh(discGeo, glowMat(0xffffff, 0.9));
  (disc.material as MeshBasicMaterial).map = getFloorOuterTexture();
  disc.position.y = FLOOR_Y - 0.32;
  disc.renderOrder = 25;
  g.add(disc);
  rotatingMeshes.push({ mesh: disc, speed: -0.12 });

  // Tier 2 (purple rim)
  const t2 = new Mesh(new CylinderGeometry(1.62, 1.75, 0.24, 96), dark);
  t2.position.y = FLOOR_Y - 0.2;
  t2.renderOrder = 21;
  g.add(t2);
  g.add(torusRing(1.66, 0.03, FLOOR_Y - 0.09, glowMat(PURPLE, 0.95), 26));
  g.add(flatRing(1.5, 2.0, FLOOR_Y - 0.075, PURPLE, 0.25, 24));

  // Tier 3 (emitter pad)
  const t3 = new Mesh(new CylinderGeometry(1.3, 1.38, 0.08, 96), dark);
  t3.position.y = FLOOR_Y - 0.04;
  t3.renderOrder = 22;
  g.add(t3);
  g.add(torusRing(1.3, 0.03, FLOOR_Y, glowMat(CYAN, 1), 27));
  g.add(flatRing(1.02, 1.2, FLOOR_Y + 0.015, CYAN, 0.8, 27));

  // Core glow pool
  const coreGeo = new PlaneGeometry(2.5, 2.5);
  coreGeo.rotateX(-Math.PI / 2);
  const core = new Mesh(coreGeo, glowMat(0xffffff, 0.95));
  (core.material as MeshBasicMaterial).map = getFloorCoreTexture();
  core.position.y = FLOOR_Y + 0.012;
  core.renderOrder = 26;
  g.add(core);

  return g;
};

/** Scanning ring that travels up the tube. */
const createScanElements = (): Group => {
  const g = new Group();
  g.name = "scan-elements";

  scanMat = new MeshBasicMaterial({
    color: CYAN,
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  scanRing = new Mesh(new TorusGeometry(1.1, 0.008, 6, 128), scanMat);
  scanRing.rotation.x = Math.PI / 2;
  scanRing.renderOrder = 27;
  g.add(scanRing);

  return g;
};

/** Floating cyan / purple motes around the capsule. */
const createParticles = (): Points => {
  const count = 160;
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const palette = [new Color(0x6ef0ff), new Color(0xb58bff), new Color(0xffffff)];

  for (let i = 0; i < count; i++) {
    const a = rnd(i * 1.1) * Math.PI * 2;
    const r = 1.5 + rnd(i * 2.2) * 3.2;
    pos[i * 3] = Math.cos(a) * r;
    pos[i * 3 + 1] = FLOOR_Y + rnd(i * 3.3) * 5.2;
    pos[i * 3 + 2] = Math.sin(a) * r - 0.6;
    const c = palette[Math.floor(rnd(i * 4.4) * palette.length)]!;
    col[i * 3] = c.r;
    col[i * 3 + 1] = c.g;
    col[i * 3 + 2] = c.b;
  }

  const geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new Float32BufferAttribute(col, 3));

  const mat = trackFade(
    new PointsMaterial({
      size: 0.07,
      map: getDotTexture(),
      vertexColors: true,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    }),
    0.9,
  );

  const p = new Points(geo, mat);
  p.renderOrder = 19;
  p.name = "motes";
  return p;
};

// ---------------------------------------------------------------------------
// Lifecycle
// ---------------------------------------------------------------------------
const init = (parentGroup: Group) => {
  if (rootGroup) return;

  fadeMaterials = [];
  shaderMats = [];
  rotatingMeshes = [];
  hudPanels = [];
  floatingPanels = [];
  lastPanelDraw = -1;

  rootGroup = new Group();
  rootGroup.name = "hologram-chamber";
  // Scale around the avatar's center so the chamber stays centered on it
  rootGroup.scale.setScalar(CHAMBER_SCALE);
  rootGroup.position.set(0, CENTER_Y * (1 - CHAMBER_SCALE), 0);

  particles = createParticles();
  rootGroup.add(particles);
  rootGroup.add(createBase());
  rootGroup.add(createGlassTube());
  rootGroup.add(createTopCap());
  rootGroup.add(createScanElements());

  parentGroup.add(rootGroup);
  gsap.ticker.add(tick);
};

const tick = () => {
  if (!rootGroup) return;

  const isVisible = sceneWeights.about > 0.001;
  rootGroup.visible = isVisible;
  if (!isVisible) return;

  const time = gsap.ticker.time;
  const opacity = Math.min(1, sceneWeightsInOut.about.in * (0.65 + 0.35 * aboutProgress.value));

  for (const r of rotatingMeshes) {
    r.mesh.rotation.y = time * r.speed;
  }

  for (const mat of fadeMaterials) {
    const ph = mat.userData.pulsePhase as number | undefined;
    const pulse = ph !== undefined ? 0.7 + 0.3 * Math.sin(time * 2.4 + ph) : 1;
    mat.opacity = (mat.userData.baseOpacity as number) * opacity * pulse;
  }

  for (const m of shaderMats) {
    m.uniforms.uTime!.value = time;
    m.uniforms.uOpacity!.value = opacity;
  }

  // Scanning ring travelling up the tube
  if (scanRing && scanMat) {
    const ph = (time * 0.18) % 1;
    scanRing.position.y = FLOOR_Y + 0.15 + ph * 3.6;
    scanMat.opacity = 0.8 * opacity * Math.sin(Math.PI * ph);
  }

  // Gentle float on HUD cards
  for (const p of floatingPanels) {
    p.position.y = (p.userData.baseY as number) + Math.sin(time * 0.8 + (p.userData.phase as number)) * 0.025;
  }

  // Drifting motes
  if (particles) {
    particles.rotation.y = time * 0.02;
    particles.position.y = Math.sin(time * 0.3) * 0.08;
  }

  // Redraw animated canvas HUD at ~15fps
  if (time - lastPanelDraw >= 1 / 15) {
    lastPanelDraw = time;
    for (const p of hudPanels) {
      p.draw(p.ctx, p.w, p.h, time);
      p.tex.needsUpdate = true;
    }
  }
};

const destroy = () => {
  gsap.ticker.remove(tick);

  rootGroup?.traverse((obj) => {
    const geo = (obj as Mesh).geometry as BufferGeometry | undefined;
    geo?.dispose();
  });

  fadeMaterials.forEach((m) => m.dispose());
  shaderMats.forEach((m) => m.dispose());
  scanMat?.dispose();
  ownedTextures.forEach((t) => t.dispose());

  rootGroup?.removeFromParent();
  rootGroup?.clear();

  fadeMaterials = [];
  shaderMats = [];
  rotatingMeshes = [];
  ownedTextures = [];
  hudPanels = [];
  floatingPanels = [];
  particles = null;
  scanRing = null;
  scanMat = null;
  floorOuterTex = null;
  floorCoreTex = null;
  gridTex = null;
  dotTex = null;
  lastPanelDraw = -1;
  rootGroup = null;
};

export const labChamber = { init, destroy };

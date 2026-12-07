import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  LineBasicMaterial,
  LinearSRGBColorSpace,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  ShaderMaterial,
  SphereGeometry,
  TubeGeometry,
  Vector3,
} from "three";
import gsap from "gsap";
import { sceneWeights, sceneWeightsInOut } from "../../../animations/scenes";
import { aboutProgress } from "../../../animations/transitions/about";
import { renderTarget } from "../../core/renderTarget";
import { lab } from ".";

// ---------------------------------------------------------------------------
// Layout constants (avatar stands centered at x=0, feet near FLOOR_Y)
// ---------------------------------------------------------------------------
const FLOOR_Y = -0.35;
const HUB_Y = 4.28;
const CHAMBER_SCALE = 0.9;
const CENTER_Y = 1.75;

const CYAN_GLOW = 0x4ce8ff;
const ICE_WHITE = 0xe6fbff;
const AMBER_GLOW = 0xffa438;

type FadeMat = MeshBasicMaterial | LineBasicMaterial;

// ---------------------------------------------------------------------------
// Module state
// ---------------------------------------------------------------------------
let rootGroup: Group | null = null;
let fadeMaterials: FadeMat[] = [];
let shaderMats: ShaderMaterial[] = [];
let ownedTextures: CanvasTexture[] = [];
let lastHudDraw = -1;

type AnimatedJoint = {
  group: Group;
  axis: "x" | "y" | "z";
  baseAngle: number;
  amp: number;
  speed: number;
  phase: number;
};
let animatedJoints: AnimatedJoint[] = [];

type HudPanel = {
  ctx: CanvasRenderingContext2D;
  tex: CanvasTexture;
  w: number;
  h: number;
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number, t: number, progress: number) => void;
};
let hudPanels: HudPanel[] = [];

let padGlowTex: CanvasTexture | null = null;

const trackFade = <T extends FadeMat>(mat: T, baseOpacity: number): T => {
  mat.userData.baseOpacity = baseOpacity;
  fadeMaterials.push(mat);
  return mat;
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
// Self-lit Industrial Robotics Bay Metal Shader (catches ocean-cyan backlight!)
// ---------------------------------------------------------------------------
const createRigMetalMaterial = (variant: "steel" | "dark" | "joint" | "rust"): ShaderMaterial => {
  const presets = {
    steel: {
      base: new Color("#33485b"),
      highlight: new Color("#84a8c4"),
      shadow: new Color("#111b26"),
      rim: new Color("#42c6f0"),
      specPower: 28.0,
      specStr: 0.44,
      rimStr: 0.56,
    },
    dark: {
      base: new Color("#1d2b38"),
      highlight: new Color("#557088"),
      shadow: new Color("#0a121a"),
      rim: new Color("#34b2e0"),
      specPower: 24.0,
      specStr: 0.36,
      rimStr: 0.45,
    },
    joint: {
      base: new Color("#486175"),
      highlight: new Color("#b8d7ee"),
      shadow: new Color("#162330"),
      rim: new Color("#5ad8ff"),
      specPower: 42.0,
      specStr: 0.62,
      rimStr: 0.58,
    },
    rust: {
      base: new Color("#6e332d"),
      highlight: new Color("#b8645a"),
      shadow: new Color("#26100e"),
      rim: new Color("#40a8d4"),
      specPower: 18.0,
      specStr: 0.25,
      rimStr: 0.32,
    },
  }[variant];

  const m = new ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uBase: { value: presets.base },
      uHighlight: { value: presets.highlight },
      uShadow: { value: presets.shadow },
      uRim: { value: presets.rim },
      uSpecPower: { value: presets.specPower },
      uSpecStr: { value: presets.specStr },
      uRimStr: { value: presets.rimStr },
    },
    vertexShader: /* glsl */ `
      varying vec3 vN;
      varying vec3 vV;
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vN = normalize(mat3(modelMatrix) * normal);
        vV = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vN;
      varying vec3 vV;
      varying vec3 vWorldPos;

      uniform float uOpacity;
      uniform vec3 uBase;
      uniform vec3 uHighlight;
      uniform vec3 uShadow;
      uniform vec3 uRim;
      uniform float uSpecPower;
      uniform float uSpecStr;
      uniform float uRimStr;

      void main() {
        vec3 N = normalize(vN);
        vec3 V = normalize(vV);

        vec3 keyDir = normalize(vec3(0.32, 0.80, 0.50));
        vec3 oceanBack = normalize(vec3(0.0, 0.35, -0.94));

        float wrapKey = smoothstep(-0.35, 1.0, dot(N, keyDir));
        float ndlKey = clamp(dot(N, keyDir), 0.0, 1.0);
        float ndlOcean = clamp(dot(N, oceanBack) * 0.5 + 0.5, 0.0, 1.0);

        vec3 col = mix(uShadow, uBase, wrapKey * 0.86);
        col = mix(col, uHighlight, pow(ndlKey, 2.2) * 0.45);

        // Industrial machined micro-ribbing
        float rib = sin(vWorldPos.y * 70.0) * 0.018;
        col += rib;

        vec3 H = normalize(keyDir + V);
        float spec = pow(clamp(dot(N, H), 0.0, 1.0), uSpecPower) * uSpecStr;
        col += uHighlight * spec;

        // Cool ocean-blue backlight rim from the underwater observation window behind the rig!
        float fresnel = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.3);
        col += uRim * (fresnel * uRimStr + ndlOcean * 0.14);

        gl_FragColor = vec4(col, uOpacity);
      }
    `,
  });
  shaderMats.push(m);
  return m;
};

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

const getPadGlowTexture = (): CanvasTexture => {
  if (padGlowTex) return padGlowTex;
  const size = 256;
  const c = size / 2;
  const { canvas, ctx } = newCanvas(size, size);
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    const g = ctx.createRadialGradient(c, c, 6, c, c, 120);
    g.addColorStop(0.0, "rgba(130, 235, 255, 0.58)");
    g.addColorStop(0.45, "rgba(42, 165, 225, 0.28)");
    g.addColorStop(1.0, "rgba(12, 80, 140, 0.0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = "rgba(125, 232, 255, 0.5)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(c, c, 86, 0, Math.PI * 2);
    ctx.stroke();
  }
  padGlowTex = makeTexture(canvas);
  return padGlowTex;
};

// ---------------------------------------------------------------------------
// Live Animated Console Drawers (Platform Front Bar + Rear Backboard Panel)
// ---------------------------------------------------------------------------

/** Front platform strip: central cyan segmented equalizer bar + colored status LEDs (from image!). */
const drawPlatformFrontPanel = (
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  progress: number,
) => {
  ctx.fillStyle = "#0e1924";
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = "#355168";
  ctx.lineWidth = 3;
  ctx.strokeRect(3, 3, w - 6, h - 6);

  // Left tiny multi-color status LEDs (amber, red, green)
  const leftLeds = ["#ff9d3b", "#ff4747", "#4bf296", "#42d8ff"];
  leftLeds.forEach((col, i) => {
    const blink = 0.55 + 0.45 * Math.sin(t * (2.2 + i) + i * 1.4);
    ctx.fillStyle = col;
    ctx.globalAlpha = blink;
    ctx.fillRect(26 + i * 22, h * 0.5 - 7, 12, 14);
  });
  ctx.globalAlpha = 1.0;

  // Iconic central segmented glowing cyan equalizer/progress bar (|||||||||||||||||)
  const segCount = 24;
  const barW = 246;
  const barX = (w - barW) * 0.5;
  const segW = barW / segCount;
  const activeCount = Math.max(4, Math.round(segCount * (0.28 + 0.72 * progress)));

  ctx.fillStyle = "#061018";
  ctx.fillRect(barX - 6, 12, barW + 12, h - 24);
  ctx.strokeStyle = "#3c6884";
  ctx.lineWidth = 2;
  ctx.strokeRect(barX - 6, 12, barW + 12, h - 24);

  for (let i = 0; i < segCount; i++) {
    const isLit = i < activeCount;
    const wave = 0.78 + 0.22 * Math.sin(t * 4.5 - i * 0.45);
    ctx.fillStyle = isLit ? `rgba(105, 242, 255, ${wave})` : "rgba(25, 65, 92, 0.45)";
    ctx.fillRect(barX + i * segW + 2, 18, segW - 4, h - 36);
  }

  // Right status sockets & blinking amber/cyan lights
  const rightColors = ["#42d8ff", "#ff9d3b", "#4bf296"];
  rightColors.forEach((col, i) => {
    const pulse = 0.5 + 0.5 * Math.sin(t * 3.1 + i * 2.1);
    ctx.fillStyle = col;
    ctx.globalAlpha = 0.45 + 0.55 * pulse;
    ctx.fillRect(w - 110 + i * 28, h * 0.5 - 7, 14, 14);
  });
  ctx.globalAlpha = 1.0;
};

/** Rear vertical diagnostic backboard right behind the avatar (with left/right vertical LED columns!). */
const drawBackboardHud = (
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  progress: number,
) => {
  ctx.fillStyle = "#101c28";
  ctx.fillRect(0, 0, w, h);

  // Dark inner bay panel
  ctx.fillStyle = "#08121c";
  ctx.fillRect(38, 18, w - 76, h - 36);
  ctx.strokeStyle = "#3a576e";
  ctx.lineWidth = 3;
  ctx.strokeRect(38, 18, w - 76, h - 36);

  // Left & right vertical columns of tiny colored status LEDs (matching reference backboard!)
  const ledPalette = ["#4bf296", "#4bf296", "#ffaa3b", "#ff4747", "#42dcff", "#4bf296", "#ffaa3b"];
  for (const colX of [14, w - 28]) {
    for (let i = 0; i < ledPalette.length; i++) {
      const blink = 0.5 + 0.5 * Math.sin(t * (1.8 + i * 0.4) + colX + i);
      ctx.fillStyle = ledPalette[i]!;
      ctx.globalAlpha = 0.45 + 0.55 * blink;
      ctx.fillRect(colX, 34 + i * 26, 14, 14);
    }
  }
  ctx.globalAlpha = 1.0;

  // Subtle horizontal cyan diagnostic telemetry lines inside the backboard
  ctx.fillStyle = "rgba(85, 224, 255, 0.55)";
  ctx.font = "bold 14px monospace";
  ctx.fillText(`UNIT SYNC ${Math.round(progress * 100)}%`, 52, 46);

  for (let r = 0; r < 6; r++) {
    const rw = 42 + ((r * 37) % 115);
    ctx.fillStyle = r % 3 === 0 ? "rgba(255, 165, 65, 0.55)" : "rgba(75, 212, 255, 0.42)";
    ctx.fillRect(52, 66 + r * 24, rw, 8);
  }
};

// ---------------------------------------------------------------------------
// 3D Geometry Builders
// ---------------------------------------------------------------------------

/** Heavy chamfered square steel platform stand with front equalizer console & floor cables. */
const createAssemblyPlatform = (
  steel: ShaderMaterial,
  dark: ShaderMaterial,
  joint: ShaderMaterial,
  rust: ShaderMaterial,
): Group => {
  const g = new Group();
  g.name = "assembly-platform";

  // Heavy lower foundation slab
  const lowerBase = new Mesh(new BoxGeometry(3.25, 0.24, 2.35), dark);
  lowerBase.position.set(0, FLOOR_Y - 0.34, -0.05);
  lowerBase.renderOrder = 20;
  g.add(lowerBase);

  // Main beveled industrial square platform housing
  const mainDeck = new Mesh(new BoxGeometry(2.96, 0.28, 2.12), steel);
  mainDeck.position.set(0, FLOOR_Y - 0.12, -0.05);
  mainDeck.renderOrder = 21;
  g.add(mainDeck);

  // Recessed central grating bed right under the avatar
  const recessDeck = new Mesh(new BoxGeometry(2.18, 0.05, 1.56), dark);
  recessDeck.position.set(0, FLOOR_Y + 0.025, -0.04);
  recessDeck.renderOrder = 22;
  g.add(recessDeck);

  // Raised chamfered side trim rails framing the recessed deck
  for (const s of [-1, 1]) {
    const sideRail = new Mesh(new BoxGeometry(0.24, 0.09, 1.88), joint);
    sideRail.position.set(s * 1.24, FLOOR_Y + 0.04, -0.05);
    sideRail.renderOrder = 23;
    g.add(sideRail);
  }

  // Subtle glowing circular assembly pad projection directly under the avatar
  const glowPlaneGeo = new PlaneGeometry(1.75, 1.75);
  glowPlaneGeo.rotateX(-Math.PI / 2);
  const padMat = glowMat(0xffffff, 0.85);
  padMat.map = getPadGlowTexture();
  const padGlow = new Mesh(glowPlaneGeo, padMat);
  padGlow.position.set(0, FLOOR_Y + 0.06, 0);
  padGlow.renderOrder = 24;
  g.add(padGlow);

  // Live animated front telemetry strip (segmented cyan equalizer + colored LEDs)
  const fw = 512;
  const fh = 64;
  const { canvas, ctx } = newCanvas(fw, fh);
  const frontTex = makeTexture(canvas);
  if (ctx) {
    drawPlatformFrontPanel(ctx, fw, fh, 0, 0);
    frontTex.needsUpdate = true;
    hudPanels.push({ ctx, tex: frontTex, w: fw, h: fh, draw: drawPlatformFrontPanel });
  }

  const frontScreenMat = trackFade(new MeshBasicMaterial({ map: frontTex, transparent: true }), 0.98);
  const frontScreen = new Mesh(new PlaneGeometry(2.42, 0.24), frontScreenMat);
  frontScreen.position.set(0, FLOOR_Y - 0.14, 1.025);
  frontScreen.renderOrder = 26;
  g.add(frontScreen);

  // Heavy colored power cables plugging into front platform sockets and curving down to floor!
  const plugSpecs: { x: number; mat: ShaderMaterial; dx: number }[] = [
    { x: 0.62, mat: rust, dx: 0.32 },
    { x: 0.78, mat: dark, dx: 0.48 },
    { x: 0.94, mat: steel, dx: 0.65 },
    { x: -0.78, mat: dark, dx: -0.45 },
  ];
  for (const ps of plugSpecs) {
    const c = new CatmullRomCurve3([
      new Vector3(ps.x, FLOOR_Y - 0.14, 1.03),
      new Vector3(ps.x + ps.dx * 0.25, FLOOR_Y - 0.22, 1.24),
      new Vector3(ps.x + ps.dx * 0.65, FLOOR_Y - 0.42, 1.48),
      new Vector3(ps.x + ps.dx, FLOOR_Y - 0.45, 1.88),
    ]);
    const tube = new Mesh(new TubeGeometry(c, 16, 0.028, 7, false), ps.mat);
    tube.renderOrder = 24;
    g.add(tube);
  }

  return g;
};

/** Vertical steel diagnostic backboard directly behind the avatar's torso (matching image!). */
const createDiagnosticBackboard = (steel: ShaderMaterial, dark: ShaderMaterial, joint: ShaderMaterial): Group => {
  const g = new Group();
  g.name = "diagnostic-backboard";

  const boardZ = -0.82;
  const boardY = 2.08;

  // Heavy industrial steel backing chassis
  const frame = new Mesh(new BoxGeometry(1.98, 1.62, 0.16), steel);
  frame.position.set(0, boardY, boardZ);
  frame.renderOrder = 21;
  g.add(frame);

  // Corner mounting brackets
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const cap = new Mesh(new BoxGeometry(0.18, 0.18, 0.20), joint);
      cap.position.set(sx * 0.94, boardY + sy * 0.76, boardZ);
      cap.renderOrder = 22;
      g.add(cap);
    }
  }

  // Live animated diagnostic backboard display with left & right colored LED columns
  const bw = 320;
  const bh = 256;
  const { canvas, ctx } = newCanvas(bw, bh);
  const boardTex = makeTexture(canvas);
  if (ctx) {
    drawBackboardHud(ctx, bw, bh, 0, 0);
    boardTex.needsUpdate = true;
    hudPanels.push({ ctx, tex: boardTex, w: bw, h: bh, draw: drawBackboardHud });
  }

  const boardMat = trackFade(new MeshBasicMaterial({ map: boardTex, transparent: true }), 0.96);
  const boardFace = new Mesh(new PlaneGeometry(1.80, 1.44), boardMat);
  boardFace.position.set(0, boardY, boardZ + 0.088);
  boardFace.renderOrder = 23;
  g.add(boardFace);

  // Twin curved steel structural support pipes rising from the rear platform deck into the backboard
  for (const s of [-1, 1]) {
    const sup = new CatmullRomCurve3([
      new Vector3(s * 0.92, FLOOR_Y, -0.78),
      new Vector3(s * 0.92, FLOOR_Y + 0.85, -0.84),
      new Vector3(s * 0.76, FLOOR_Y + 1.45, -0.84),
      new Vector3(s * 0.62, boardY - 0.65, -0.84),
    ]);
    const pipe = new Mesh(new TubeGeometry(sup, 16, 0.068, 10, false), dark);
    pipe.renderOrder = 21;
    g.add(pipe);
  }

  return g;
};

/** Massive overhead cylindrical mechanical gantry hub + 5 vertical umbilical cables! */
const createOverheadGantryHub = (steel: ShaderMaterial, dark: ShaderMaterial, joint: ShaderMaterial): Group => {
  const g = new Group();
  g.name = "overhead-gantry-hub";

  // Bottom beveled circular hub rim
  const lowerLip = new Mesh(new CylinderGeometry(1.06, 0.94, 0.24, 36), joint);
  lowerLip.position.y = HUB_Y;
  lowerLip.renderOrder = 24;
  g.add(lowerLip);

  // Mid ribbed heavy cylindrical drum
  const midDrum = new Mesh(new CylinderGeometry(1.14, 1.08, 0.56, 36), steel);
  midDrum.position.y = HUB_Y + 0.38;
  midDrum.renderOrder = 24;
  g.add(midDrum);

  // Upper massive ceiling column
  const upperDrum = new Mesh(new CylinderGeometry(1.02, 1.08, 1.35, 36), dark);
  upperDrum.position.y = HUB_Y + 1.32;
  upperDrum.renderOrder = 24;
  g.add(upperDrum);

  // Small iconic warm glowing amber indicator slit on the front of the overhead hub
  const amberSlit = new Mesh(new BoxGeometry(0.24, 0.048, 0.05), glowMat(AMBER_GLOW, 0.98));
  amberSlit.position.set(0, HUB_Y + 0.42, 1.14);
  amberSlit.renderOrder = 27;
  g.add(amberSlit);

  // Dark underside recess
  const recessGeo = new CircleGeometry(0.88, 32);
  recessGeo.rotateX(Math.PI / 2);
  const recess = new Mesh(recessGeo, dark);
  recess.position.y = HUB_Y - 0.11;
  recess.renderOrder = 23;
  g.add(recess);

  // 5 heavy dark vertical umbilical cables dropping cleanly from overhead hub behind the avatar!
  const cableOffsets = [-0.46, -0.24, 0.0, 0.24, 0.46];
  cableOffsets.forEach((cx, idx) => {
    const cz = -0.58 - (idx % 2) * 0.10;
    const curve = new CatmullRomCurve3([
      new Vector3(cx * 0.85, HUB_Y - 0.08, cz),
      new Vector3(cx, HUB_Y - 0.85, cz - 0.04),
      new Vector3(cx * 0.92, 2.55, cz - 0.08),
      new Vector3(cx * 0.72, 1.95, -0.74),
    ]);
    const cable = new Mesh(new TubeGeometry(curve, 18, 0.032, 8, false), dark);
    cable.renderOrder = 22;
    g.add(cable);
  });

  return g;
};

/** Helper to build a crisp circular mechanical robotic joint housing. */
const createPivotJoint = (radius: number, width: number, jointMat: ShaderMaterial, darkMat: ShaderMaterial): Group => {
  const j = new Group();
  const drum = new Mesh(new CylinderGeometry(radius, radius, width, 20), jointMat);
  drum.rotation.x = Math.PI / 2;
  drum.renderOrder = 25;
  j.add(drum);

  const cap = new Mesh(new CylinderGeometry(radius * 0.56, radius * 0.56, width + 0.04, 16), darkMat);
  cap.rotation.x = Math.PI / 2;
  cap.renderOrder = 26;
  j.add(cap);

  return j;
};

/**
 * Builds the 2 UPPER OVERHEAD HYDRAULIC PROBE ARMS descending from vertical steel gantry columns
 * on the left & right and aiming precision probe tips toward the avatar's shoulders!
 */
const createUpperRoboticArms = (steel: ShaderMaterial, dark: ShaderMaterial, joint: ShaderMaterial): Group => {
  const g = new Group();
  g.name = "upper-robotic-arms";

  const tipGlowMat = glowMat(CYAN_GLOW, 0.95);
  const tipCoreMat = glowMat(ICE_WHITE, 1.0);

  for (const s of [-1, 1]) {
    // Heavy vertical overhead gantry column descending from ceiling
    const colX = s * 1.96;
    const column = new Mesh(new CylinderGeometry(0.18, 0.21, 3.0, 16), steel);
    column.position.set(colX, 4.95, -0.18);
    column.renderOrder = 24;
    g.add(column);

    const collar = new Mesh(new BoxGeometry(0.46, 0.56, 0.44), dark);
    collar.position.set(colX, 3.95, -0.18);
    collar.renderOrder = 24;
    g.add(collar);

    // Upper shoulder pivot housing at bottom of gantry column
    const shoulder = new Group();
    shoulder.position.set(colX, 3.22, -0.14);
    shoulder.add(createPivotJoint(0.20, 0.34, joint, dark));

    // Upper angled hydraulic boom reaching inward-upward then curving toward elbow
    const boomLen = 1.05;
    const boomAngle = s * (Math.PI * 0.62); // angles inward toward avatar
    const boomGroup = new Group();
    boomGroup.rotation.z = boomAngle;

    const boomMain = new Mesh(new BoxGeometry(0.16, boomLen, 0.18), steel);
    boomMain.position.y = boomLen * 0.5;
    boomMain.renderOrder = 24;
    boomGroup.add(boomMain);

    // Parallel chrome hydraulic piston rod
    const piston = new Mesh(new CylinderGeometry(0.036, 0.036, boomLen * 0.85, 10), joint);
    piston.position.set(-s * 0.11, boomLen * 0.48, 0.04);
    piston.renderOrder = 25;
    boomGroup.add(piston);

    // Elbow pivot at tip of upper boom
    const elbow = new Group();
    elbow.position.set(0, boomLen, 0);
    elbow.add(createPivotJoint(0.15, 0.28, joint, dark));

    // Forearm precision laser/probe assembly angling down toward the avatar's shoulder
    const forearm = new Group();
    const forearmBaseAngle = s * 0.92;
    forearm.rotation.z = forearmBaseAngle;

    const forearmShaft = new Mesh(new CylinderGeometry(0.065, 0.10, 0.72, 12), steel);
    forearmShaft.position.y = 0.36;
    forearmShaft.renderOrder = 25;
    forearm.add(forearmShaft);

    // Tapered probe nozzle tip
    const nozzle = new Mesh(new CylinderGeometry(0.018, 0.052, 0.26, 10), dark);
    nozzle.position.y = 0.84;
    nozzle.renderOrder = 25;
    forearm.add(nozzle);

    // Tiny pulsing cyan emitter core at the precision tip
    const tipCore = new Mesh(new SphereGeometry(0.032, 10, 8), tipCoreMat);
    tipCore.position.y = 0.98;
    tipCore.renderOrder = 27;
    forearm.add(tipCore);

    const tipHalo = new Mesh(new SphereGeometry(0.075, 10, 8), tipGlowMat);
    tipHalo.position.y = 0.98;
    tipHalo.renderOrder = 26;
    forearm.add(tipHalo);

    elbow.add(forearm);
    boomGroup.add(elbow);
    shoulder.add(boomGroup);
    g.add(shoulder);

    // Register subtle smooth mechanical micro-articulation
    animatedJoints.push({
      group: boomGroup,
      axis: "z",
      baseAngle: boomAngle,
      amp: 0.045,
      speed: 0.9,
      phase: s > 0 ? 0.0 : 1.7,
    });
    animatedJoints.push({
      group: forearm,
      axis: "z",
      baseAngle: forearmBaseAngle,
      amp: 0.065,
      speed: 1.25,
      phase: s > 0 ? 0.8 : 2.6,
    });

    // Flex power cable looping cleanly from gantry column down to elbow
    const cableCurve = new CatmullRomCurve3([
      new Vector3(colX + s * 0.12, 3.85, -0.05),
      new Vector3(colX + s * 0.34, 3.25, 0.08),
      new Vector3(colX - s * 0.10, 2.75, 0.06),
      new Vector3(colX - s * 0.52, 3.10, -0.06),
    ]);
    const flexCable = new Mesh(new TubeGeometry(cableCurve, 18, 0.024, 7, false), dark);
    flexCable.renderOrder = 23;
    g.add(flexCable);
  }

  return g;
};

/**
 * Builds the 2 LOWER HEAVY FLOOR-MOUNTED ROBOTIC GRIPPER ARMS bolted onto swivel turrets
 * on left & right of the platform, with hydraulic hoses and dual-prong mechanical claws!
 */
const createLowerRoboticArms = (
  steel: ShaderMaterial,
  dark: ShaderMaterial,
  joint: ShaderMaterial,
  rust: ShaderMaterial,
): Group => {
  const g = new Group();
  g.name = "lower-robotic-arms";

  for (const s of [-1, 1]) {
    const baseX = s * 1.88;
    const baseZ = 0.12;

    // Heavy cylindrical floor turret base
    const turretFoot = new Mesh(new CylinderGeometry(0.42, 0.48, 0.24, 24), dark);
    turretFoot.position.set(baseX, FLOOR_Y - 0.16, baseZ);
    turretFoot.renderOrder = 22;
    g.add(turretFoot);

    const turretNeck = new Mesh(new CylinderGeometry(0.32, 0.38, 0.36, 20), steel);
    turretNeck.position.set(baseX, FLOOR_Y + 0.14, baseZ);
    turretNeck.renderOrder = 23;
    g.add(turretNeck);

    // Lower swivel shoulder pivot
    const shoulder = new Group();
    shoulder.position.set(baseX, FLOOR_Y + 0.46, baseZ);
    shoulder.add(createPivotJoint(0.24, 0.38, joint, dark));

    // Heavy lower boom angling up & outward slightly to dramatic mechanical elbow
    const lowerLen = 1.48;
    const lowerBaseAngle = -s * 0.30;
    const lowerBoom = new Group();
    lowerBoom.rotation.z = lowerBaseAngle;

    const beamA = new Mesh(new BoxGeometry(0.24, lowerLen, 0.26), steel);
    beamA.position.y = lowerLen * 0.5;
    beamA.renderOrder = 24;
    lowerBoom.add(beamA);

    // Recessed dark mechanical armor plate & chrome hydraulic piston along lower boom
    const plate = new Mesh(new BoxGeometry(0.14, lowerLen * 0.72, 0.30), dark);
    plate.position.set(s * 0.04, lowerLen * 0.5, 0);
    plate.renderOrder = 25;
    lowerBoom.add(plate);

    const piston = new Mesh(new CylinderGeometry(0.044, 0.044, lowerLen * 0.78, 10), joint);
    piston.position.set(-s * 0.17, lowerLen * 0.46, 0.04);
    piston.renderOrder = 25;
    lowerBoom.add(piston);

    // Red-rust curved hydraulic hose hugging the outer edge of the lower boom (matching image!)
    const hoseCurve = new CatmullRomCurve3([
      new Vector3(s * 0.12, 0.12, 0.10),
      new Vector3(s * 0.28, lowerLen * 0.45, 0.14),
      new Vector3(s * 0.22, lowerLen * 0.85, 0.10),
      new Vector3(s * 0.08, lowerLen, 0.04),
    ]);
    const hose = new Mesh(new TubeGeometry(hoseCurve, 14, 0.026, 7, false), rust);
    hose.renderOrder = 25;
    lowerBoom.add(hose);

    // Heavy mechanical elbow pivot
    const elbow = new Group();
    elbow.position.set(0, lowerLen, 0);
    elbow.add(createPivotJoint(0.20, 0.34, joint, dark));

    // Upper forearm boom angling sharply inward toward avatar's forearm
    const upperLen = 1.05;
    const upperBaseAngle = s * 1.48;
    const upperBoom = new Group();
    upperBoom.rotation.z = upperBaseAngle;

    const forearmMesh = new Mesh(new BoxGeometry(0.18, upperLen, 0.20), steel);
    forearmMesh.position.y = upperLen * 0.5;
    forearmMesh.renderOrder = 24;
    upperBoom.add(forearmMesh);

    const wrist = new Group();
    wrist.position.set(0, upperLen, 0);
    wrist.add(createPivotJoint(0.11, 0.20, joint, dark));

    // Articulated dual-prong mechanical gripper claws!
    for (const ps of [-1, 1]) {
      const claw = new Group();
      claw.position.set(ps * 0.06, 0.08, 0);
      const baseAngle = -ps * 0.26;
      claw.rotation.z = baseAngle;

      const prong1 = new Mesh(new BoxGeometry(0.045, 0.22, 0.06), joint);
      prong1.position.y = 0.11;
      prong1.renderOrder = 25;
      claw.add(prong1);

      const prongTip = new Mesh(new BoxGeometry(0.035, 0.16, 0.05), dark);
      prongTip.position.set(-ps * 0.04, 0.25, 0);
      prongTip.rotation.z = ps * 0.45;
      prongTip.renderOrder = 25;
      claw.add(prongTip);

      wrist.add(claw);
      animatedJoints.push({
        group: claw,
        axis: "z",
        baseAngle,
        amp: ps * 0.08,
        speed: 1.4,
        phase: s > 0 ? 0.5 : 2.1,
      });
    }

    upperBoom.add(wrist);
    elbow.add(upperBoom);
    lowerBoom.add(elbow);
    shoulder.add(lowerBoom);
    g.add(shoulder);

    // Register smooth subtle robotic arm breathing / micro-calibration
    animatedJoints.push({
      group: lowerBoom,
      axis: "z",
      baseAngle: lowerBaseAngle,
      amp: 0.032,
      speed: 0.72,
      phase: s > 0 ? 0.3 : 2.4,
    });
    animatedJoints.push({
      group: upperBoom,
      axis: "z",
      baseAngle: upperBaseAngle,
      amp: 0.052,
      speed: 1.05,
      phase: s > 0 ? 1.1 : 3.2,
    });
  }

  return g;
};

// ---------------------------------------------------------------------------
// Lifecycle
// ---------------------------------------------------------------------------
const init = (_parentGroup?: Group) => {
  if (rootGroup) return;

  fadeMaterials = [];
  shaderMats = [];
  ownedTextures = [];
  hudPanels = [];
  animatedJoints = [];
  lastHudDraw = -1;

  rootGroup = new Group();
  rootGroup.name = "cybernetic-assembly-stand";
  rootGroup.scale.setScalar(CHAMBER_SCALE);
  rootGroup.position.set(0, CENTER_Y * (1 - CHAMBER_SCALE), 0);
  rootGroup.visible = false;

  const steel = createRigMetalMaterial("steel");
  const dark = createRigMetalMaterial("dark");
  const joint = createRigMetalMaterial("joint");
  const rust = createRigMetalMaterial("rust");

  rootGroup.add(createAssemblyPlatform(steel, dark, joint, rust));
  rootGroup.add(createDiagnosticBackboard(steel, dark, joint));
  rootGroup.add(createOverheadGantryHub(steel, dark, joint));
  rootGroup.add(createUpperRoboticArms(steel, dark, joint));
  rootGroup.add(createLowerRoboticArms(steel, dark, joint, rust));

  // Render inside renderTarget.scene so the About portal (darkPlane) cleanly masks the
  // entire hologram stand off the Hero page and depth-sorts it with the underwater lab room!
  renderTarget.scene.add(rootGroup);
  gsap.ticker.add(tick);
};

const tick = () => {
  if (!rootGroup) return;

  // On desktop, about ScrollTrigger starts 200px early (so about.in can be ~0.18 at scrollY=0).
  // Keep the stand hidden until scrolling genuinely enters About, and fade out cleanly past About.
  const aboutIn = sceneWeightsInOut.about.in;
  const aboutOut = sceneWeightsInOut.about.out;
  const reveal = Math.max(0, Math.min(1, (aboutIn - 0.28) / 0.45)) * (1 - aboutOut);
  const isVisible = sceneWeights.about > 0.01 && reveal > 0.005;
  rootGroup.visible = isVisible;
  if (!isVisible) return;

  rootGroup.position.set(
    lab.group.position.x,
    lab.group.position.y + CENTER_Y * (1 - CHAMBER_SCALE),
    lab.group.position.z,
  );

  const time = gsap.ticker.time;
  const progress = aboutProgress.value;
  const opacity = Math.min(1, reveal * (0.78 + 0.22 * progress));

  for (const mat of fadeMaterials) {
    mat.opacity = (mat.userData.baseOpacity as number) * opacity;
  }

  for (const m of shaderMats) {
    if (m.uniforms.uTime) m.uniforms.uTime.value = time;
    if (m.uniforms.uOpacity) m.uniforms.uOpacity.value = opacity;
  }

  // Smooth live robotic micro-articulation on all 4 arms and gripper claws
  for (const j of animatedJoints) {
    j.group.rotation[j.axis] = j.baseAngle + Math.sin(time * j.speed + j.phase) * j.amp;
  }

  // Redraw platform equalizer bar & backboard diagnostic LEDs at ~12fps
  if (time - lastHudDraw >= 1 / 12) {
    lastHudDraw = time;
    for (const p of hudPanels) {
      p.draw(p.ctx, p.w, p.h, time, progress);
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
  ownedTextures.forEach((t) => t.dispose());

  rootGroup?.removeFromParent();
  rootGroup?.clear();

  fadeMaterials = [];
  shaderMats = [];
  ownedTextures = [];
  hudPanels = [];
  animatedJoints = [];
  padGlowTex = null;
  lastHudDraw = -1;
  rootGroup = null;
};

export const labChamber = { init, destroy };

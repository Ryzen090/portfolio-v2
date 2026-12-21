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
  ExtrudeGeometry,
  Group,
  LineBasicMaterial,
  LinearSRGBColorSpace,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  ShaderMaterial,
  Shape,
  TorusGeometry,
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
const HUB_Y = 4.9;
const CHAMBER_SCALE = 0.9;
const CENTER_Y = 1.75;

const CYAN_GLOW = 0x52f2ff;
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
type RigMetalVariant = "steel" | "dark" | "joint" | "rust" | "whiteArm" | "obsidian" | "copper" | "slateBlue";

const createRigMetalMaterial = (variant: RigMetalVariant): ShaderMaterial => {
  const presets: Record<
    RigMetalVariant,
    {
      base: Color;
      highlight: Color;
      shadow: Color;
      rim: Color;
      specPower: number;
      specStr: number;
      rimStr: number;
    }
  > = {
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
    whiteArm: {
      base: new Color("#dde4ec"),
      highlight: new Color("#ffffff"),
      shadow: new Color("#798b9d"),
      rim: new Color("#6cd4ff"),
      specPower: 38.0,
      specStr: 0.5,
      rimStr: 0.32,
    },
    obsidian: {
      base: new Color("#181d24"),
      highlight: new Color("#566270"),
      shadow: new Color("#07090c"),
      rim: new Color("#42bfe8"),
      specPower: 40.0,
      specStr: 0.56,
      rimStr: 0.36,
    },
    copper: {
      base: new Color("#c97a3c"),
      highlight: new Color("#ffd49e"),
      shadow: new Color("#4a230d"),
      rim: new Color("#ffb266"),
      specPower: 54.0,
      specStr: 0.8,
      rimStr: 0.42,
    },
    slateBlue: {
      base: new Color("#435d82"),
      highlight: new Color("#8db0dc"),
      shadow: new Color("#1a273e"),
      rim: new Color("#52e4ff"),
      specPower: 30.0,
      specStr: 0.44,
      rimStr: 0.48,
    },
  };
  const preset = presets[variant];

  const m = new ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uBase: { value: preset.base },
      uHighlight: { value: preset.highlight },
      uShadow: { value: preset.shadow },
      uRim: { value: preset.rim },
      uSpecPower: { value: preset.specPower },
      uSpecStr: { value: preset.specStr },
      uRimStr: { value: preset.rimStr },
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

/** Front angled console screen: futuristic cyan sci-fi grid, telemetry arcs & equalizer bars. */
const drawPlatformFrontPanel = (ctx: CanvasRenderingContext2D, w: number, h: number, t: number, progress: number) => {
  ctx.fillStyle = "#082036";
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = "#48e2ff";
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  // Subtle horizontal & vertical HUD grid
  ctx.strokeStyle = "rgba(82, 238, 255, 0.14)";
  ctx.lineWidth = 1;
  for (let x = 24; x < w; x += 24) {
    ctx.beginPath();
    ctx.moveTo(x, 8);
    ctx.lineTo(x, h - 8);
    ctx.stroke();
  }

  // Left circular scanner reticle
  const cx = 56;
  const cy = h * 0.5;
  ctx.strokeStyle = "rgba(92, 240, 255, 0.75)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 24, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 14, t * 1.4, t * 1.4 + Math.PI * 1.3);
  ctx.stroke();

  // Central segmented cyan telemetry bar
  const segCount = 22;
  const barW = 260;
  const barX = 112;
  const segW = barW / segCount;
  const activeCount = Math.max(5, Math.round(segCount * (0.32 + 0.68 * progress)));

  ctx.fillStyle = "#041220";
  ctx.fillRect(barX - 4, 18, barW + 8, h - 36);
  ctx.strokeStyle = "#42c8f0";
  ctx.lineWidth = 2;
  ctx.strokeRect(barX - 4, 18, barW + 8, h - 36);

  for (let i = 0; i < segCount; i++) {
    const isLit = i < activeCount;
    const wave = 0.78 + 0.22 * Math.sin(t * 4.2 - i * 0.45);
    ctx.fillStyle = isLit ? `rgba(105, 244, 255, ${wave})` : "rgba(28, 86, 122, 0.4)";
    ctx.fillRect(barX + i * segW + 2, 24, segW - 4, h - 48);
  }

  // Right animated telemetry ticks
  for (let i = 0; i < 4; i++) {
    const pulse = 0.45 + 0.55 * Math.sin(t * 2.8 + i * 1.3);
    ctx.fillStyle = i === 1 ? `rgba(255, 180, 72, ${pulse})` : `rgba(88, 238, 255, ${pulse})`;
    ctx.fillRect(w - 118 + i * 24, 24, 16, h - 48);
  }
};

/** Overhead hub curved cyan HUD display texture. */
const drawOverheadVisorHud = (ctx: CanvasRenderingContext2D, w: number, h: number, t: number, progress: number) => {
  ctx.fillStyle = "#08243d";
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = "#52f0ff";
  ctx.lineWidth = 3;
  ctx.strokeRect(3, 3, w - 6, h - 6);

  ctx.fillStyle = "rgba(110, 244, 255, 0.85)";
  ctx.font = "bold 20px monospace";
  ctx.fillText(`${Math.round(progress * 100)}%`, 18, 36);

  // Rotating mini radar circle on right half of visor
  const rx = w - 46;
  const ry = h * 0.5;
  ctx.strokeStyle = "#62f4ff";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(rx, ry, 24, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(rx, ry);
  ctx.lineTo(rx + Math.cos(t * 2.2) * 22, ry + Math.sin(t * 2.2) * 22);
  ctx.stroke();

  // Telemetry waveform bars
  for (let i = 0; i < 8; i++) {
    const bh = 8 + (0.5 + 0.5 * Math.sin(t * 3.5 + i * 0.7)) * 18;
    ctx.fillStyle = "rgba(86, 238, 255, 0.75)";
    ctx.fillRect(18 + i * 16, h - 12 - bh, 10, bh);
  }
};

/** Rear vertical diagnostic backboard right behind the avatar (with left/right vertical LED columns!). */
const drawBackboardHud = (ctx: CanvasRenderingContext2D, w: number, h: number, t: number, progress: number) => {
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

/**
 * Sleek pearl-white circular tiered assembly platform with glowing cyan moat ring,
 * angled front telemetry console, 3 curved containment pylons, and slate-blue floor wedges.
 */
const createAssemblyPlatform = (
  whiteArm: ShaderMaterial,
  obsidian: ShaderMaterial,
  slateBlue: ShaderMaterial,
  cyanGlowMat: MeshBasicMaterial,
  amberGlowMat: MeshBasicMaterial,
): Group => {
  const g = new Group();
  g.name = "assembly-platform";

  // 1. Wide outer circular tiered base ring
  const outerFoot = new Mesh(new CylinderGeometry(1.66, 1.72, 0.08, 48), obsidian);
  outerFoot.position.set(0, FLOOR_Y - 0.24, 0);
  outerFoot.renderOrder = 20;
  g.add(outerFoot);

  const outerRing = new Mesh(new CylinderGeometry(1.54, 1.64, 0.16, 48), whiteArm);
  outerRing.position.set(0, FLOOR_Y - 0.13, 0);
  outerRing.renderOrder = 21;
  g.add(outerRing);

  // Dark inner moat channel & glowing cyan ring seam
  const moatDeck = new Mesh(new CylinderGeometry(1.28, 1.32, 0.05, 48), obsidian);
  moatDeck.position.set(0, FLOOR_Y - 0.04, 0);
  moatDeck.renderOrder = 21;
  g.add(moatDeck);

  const moatGlowRing = new Mesh(new TorusGeometry(1.22, 0.022, 10, 48), cyanGlowMat);
  moatGlowRing.rotation.x = Math.PI / 2;
  moatGlowRing.position.set(0, FLOOR_Y - 0.01, 0);
  moatGlowRing.renderOrder = 25;
  g.add(moatGlowRing);

  // 2. Elevated tapered pearl-white inner circular stage
  const innerStage = new Mesh(new CylinderGeometry(1.02, 1.18, 0.22, 48), whiteArm);
  innerStage.position.set(0, FLOOR_Y + 0.04, 0);
  innerStage.renderOrder = 22;
  g.add(innerStage);

  const innerWell = new Mesh(new CylinderGeometry(0.84, 0.86, 0.04, 40), obsidian);
  innerWell.position.set(0, FLOOR_Y + 0.145, 0);
  innerWell.renderOrder = 23;
  g.add(innerWell);

  // Subtle glowing circular assembly pad projection directly under the avatar
  const glowPlaneGeo = new PlaneGeometry(1.55, 1.55);
  glowPlaneGeo.rotateX(-Math.PI / 2);
  const padMat = glowMat(0xffffff, 0.85);
  padMat.map = getPadGlowTexture();
  const padGlow = new Mesh(glowPlaneGeo, padMat);
  padGlow.position.set(0, FLOOR_Y + 0.172, 0);
  padGlow.renderOrder = 24;
  g.add(padGlow);

  // Small cyan status indicator strip on front-right rim of inner stage
  const rimLed = new Mesh(new BoxGeometry(0.16, 0.032, 0.02), cyanGlowMat);
  rimLed.position.set(0.56, FLOOR_Y + 0.05, 0.96);
  rimLed.rotation.y = 0.52;
  rimLed.renderOrder = 26;
  g.add(rimLed);

  // 3. Three curved containment pylons around the inner stage (left, right, and rear)
  const pylonShape = new Shape();
  pylonShape.moveTo(0.0, 0.0);
  pylonShape.lineTo(0.22, 0.0);
  pylonShape.quadraticCurveTo(0.12, 0.36, -0.1, 0.54);
  pylonShape.lineTo(-0.22, 0.46);
  pylonShape.quadraticCurveTo(-0.02, 0.3, 0.0, 0.0);
  pylonShape.closePath();

  const pylonGeo = new ExtrudeGeometry(pylonShape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.015,
    bevelSegments: 2,
    curveSegments: 12,
  });
  pylonGeo.translate(0, 0, -0.07);

  // Curved cyan inner glow strip hugging the inner face of each pylon
  const stripShape = new Shape();
  stripShape.moveTo(0.01, 0.06);
  stripShape.quadraticCurveTo(-0.01, 0.28, -0.18, 0.45);
  stripShape.lineTo(-0.14, 0.48);
  stripShape.quadraticCurveTo(0.04, 0.3, 0.05, 0.06);
  stripShape.closePath();
  const stripGeo = new ExtrudeGeometry(stripShape, { depth: 0.08, bevelEnabled: false, curveSegments: 12 });
  stripGeo.translate(0, 0, -0.04);

  for (const ang of [Math.PI * 0.12, Math.PI * 0.88, -Math.PI * 0.5]) {
    const holder = new Group();
    holder.rotation.y = ang;

    const pylon = new Mesh(pylonGeo, slateBlue);
    pylon.position.set(0.92, FLOOR_Y + 0.13, 0);
    pylon.renderOrder = 23;
    holder.add(pylon);

    const glowStrip = new Mesh(stripGeo, cyanGlowMat);
    glowStrip.position.set(0.9, FLOOR_Y + 0.13, 0);
    glowStrip.renderOrder = 26;
    holder.add(glowStrip);

    const capWhite = new Mesh(new BoxGeometry(0.16, 0.07, 0.16), whiteArm);
    capWhite.position.set(0.76, FLOOR_Y + 0.62, 0);
    capWhite.rotation.z = 0.38;
    capWhite.renderOrder = 24;
    holder.add(capWhite);

    g.add(holder);
  }

  // 4. Left & right slate-blue floor wedge anchor blocks with glowing cyan top slits
  for (const s of [-1, 1]) {
    const wedge = new Group();
    wedge.position.set(s * 1.12, FLOOR_Y - 0.1, 1.08);
    wedge.rotation.y = -s * 0.58;

    const block = new Mesh(new BoxGeometry(0.28, 0.18, 0.36), slateBlue);
    block.rotation.x = 0.28;
    block.renderOrder = 22;
    wedge.add(block);

    const slit = new Mesh(new BoxGeometry(0.05, 0.025, 0.24), cyanGlowMat);
    slit.position.set(0, 0.095, 0);
    slit.rotation.x = 0.28;
    slit.renderOrder = 25;
    wedge.add(slit);

    g.add(wedge);
  }

  // 5. Front angled pearl-white telemetry console with live HUD screen & top radial badge
  const consoleGroup = new Group();
  consoleGroup.position.set(0, FLOOR_Y - 0.01, 1.38);
  consoleGroup.rotation.x = -0.44;

  const consoleFrame = new Mesh(new BoxGeometry(1.18, 0.42, 0.2), whiteArm);
  consoleFrame.renderOrder = 23;
  consoleGroup.add(consoleFrame);

  const fw = 512;
  const fh = 128;
  const { canvas, ctx } = newCanvas(fw, fh);
  const frontTex = makeTexture(canvas);
  if (ctx) {
    drawPlatformFrontPanel(ctx, fw, fh, 0, 0);
    frontTex.needsUpdate = true;
    hudPanels.push({ ctx, tex: frontTex, w: fw, h: fh, draw: drawPlatformFrontPanel });
  }

  const frontScreenMat = trackFade(new MeshBasicMaterial({ map: frontTex, transparent: true }), 0.98);
  const frontScreen = new Mesh(new PlaneGeometry(1.04, 0.3), frontScreenMat);
  frontScreen.position.set(0, 0, 0.106);
  frontScreen.renderOrder = 26;
  consoleGroup.add(frontScreen);

  // Small circular radial dial badge perched on top-center of console
  const badgeOuter = new Mesh(new CylinderGeometry(0.11, 0.11, 0.03, 24), cyanGlowMat);
  badgeOuter.rotation.x = Math.PI / 2;
  badgeOuter.position.set(0, 0.22, 0.09);
  badgeOuter.renderOrder = 26;
  consoleGroup.add(badgeOuter);

  const badgeInner = new Mesh(new CylinderGeometry(0.06, 0.06, 0.04, 20), amberGlowMat);
  badgeInner.rotation.x = Math.PI / 2;
  badgeInner.position.set(0, 0.22, 0.095);
  badgeInner.renderOrder = 27;
  consoleGroup.add(badgeInner);

  g.add(consoleGroup);

  return g;
};

/** Vertical diagnostic backboard behind the avatar's torso styled to match the white & slate stand. */
const createDiagnosticBackboard = (
  whiteArm: ShaderMaterial,
  obsidian: ShaderMaterial,
  slateBlue: ShaderMaterial,
  cyanGlowMat: MeshBasicMaterial,
): Group => {
  const g = new Group();
  g.name = "diagnostic-backboard";

  const boardZ = -0.82;
  const boardY = 2.08;

  // Pearl-white beveled outer chassis with slate-blue inner screen bezel & cyan accent bars
  const outerFrame = new Mesh(new BoxGeometry(2.1, 1.74, 0.12), whiteArm);
  outerFrame.position.set(0, boardY, boardZ - 0.02);
  outerFrame.renderOrder = 20;
  g.add(outerFrame);

  const frame = new Mesh(new BoxGeometry(1.94, 1.58, 0.16), slateBlue);
  frame.position.set(0, boardY, boardZ);
  frame.renderOrder = 21;
  g.add(frame);

  for (const sy of [-1, 1]) {
    const cyanTrim = new Mesh(new BoxGeometry(1.36, 0.045, 0.18), cyanGlowMat);
    cyanTrim.position.set(0, boardY + sy * 0.81, boardZ);
    cyanTrim.renderOrder = 24;
    g.add(cyanTrim);
  }

  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const cap = new Mesh(new BoxGeometry(0.18, 0.18, 0.2), whiteArm);
      cap.position.set(sx * 0.94, boardY + sy * 0.76, boardZ);
      cap.renderOrder = 22;
      g.add(cap);
    }
  }

  // Live animated diagnostic backboard display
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
  const boardFace = new Mesh(new PlaneGeometry(1.8, 1.44), boardMat);
  boardFace.position.set(0, boardY, boardZ + 0.088);
  boardFace.renderOrder = 23;
  g.add(boardFace);

  // Twin curved support pipes rising from the rear platform deck into the backboard
  for (const s of [-1, 1]) {
    const sup = new CatmullRomCurve3([
      new Vector3(s * 0.92, FLOOR_Y, -0.78),
      new Vector3(s * 0.92, FLOOR_Y + 0.85, -0.84),
      new Vector3(s * 0.76, FLOOR_Y + 1.45, -0.84),
      new Vector3(s * 0.62, boardY - 0.65, -0.84),
    ]);
    const pipe = new Mesh(new TubeGeometry(sup, 16, 0.068, 10, false), obsidian);
    pipe.renderOrder = 21;
    g.add(pipe);
  }

  return g;
};

/**
 * Overhead pearl-white sci-fi scanner hub with wide ceiling canopy, twin glowing cyan side emitter pods,
 * curved live front HUD visor, floating cyan halo ring, and looped umbilical cables.
 */
const createOverheadGantryHub = (
  whiteArm: ShaderMaterial,
  obsidian: ShaderMaterial,
  slateBlue: ShaderMaterial,
  cyanGlowMat: MeshBasicMaterial,
): Group => {
  const g = new Group();
  g.name = "overhead-gantry-hub";

  // 1. Wide recessed circular ceiling canopy & glowing cyan perimeter seam (matched to bottom ring width)
  const ceilingPlate = new Mesh(new CylinderGeometry(1.62, 1.7, 0.16, 48), whiteArm);
  ceilingPlate.position.y = HUB_Y + 1.05;
  ceilingPlate.renderOrder = 23;
  g.add(ceilingPlate);

  const ceilingTrimRing = new Mesh(new TorusGeometry(1.52, 0.022, 10, 48), cyanGlowMat);
  ceilingTrimRing.rotation.x = Math.PI / 2;
  ceilingTrimRing.position.y = HUB_Y + 0.965;
  ceilingTrimRing.renderOrder = 25;
  g.add(ceilingTrimRing);

  // 2. Upper slate collar & tapered pearl-white bowl housing
  const upperCollar = new Mesh(new CylinderGeometry(1.16, 1.22, 0.34, 40), slateBlue);
  upperCollar.position.y = HUB_Y + 0.8;
  upperCollar.renderOrder = 24;
  g.add(upperCollar);

  const mainBowl = new Mesh(new CylinderGeometry(1.22, 0.84, 0.56, 44), whiteArm);
  mainBowl.position.y = HUB_Y + 0.36;
  mainBowl.renderOrder = 24;
  g.add(mainBowl);

  const lowerRim = new Mesh(new CylinderGeometry(0.84, 0.72, 0.1, 36), obsidian);
  lowerRim.position.y = HUB_Y + 0.03;
  lowerRim.renderOrder = 24;
  g.add(lowerRim);

  // Dark underside emitter recess
  const recessGeo = new CircleGeometry(0.7, 32);
  recessGeo.rotateX(Math.PI / 2);
  const recess = new Mesh(recessGeo, obsidian);
  recess.position.y = HUB_Y - 0.02;
  recess.renderOrder = 23;
  g.add(recess);

  // 3. Curved live glowing cyan HUD visor cleanly outside the front of the tapered hub
  const hw = 256;
  const hh = 96;
  const { canvas: hCanvas, ctx: hCtx } = newCanvas(hw, hh);
  const hudTex = makeTexture(hCanvas);
  if (hCtx) {
    drawOverheadVisorHud(hCtx, hw, hh, 0, 0);
    hudTex.needsUpdate = true;
    hudPanels.push({ ctx: hCtx, tex: hudTex, w: hw, h: hh, draw: drawOverheadVisorHud });
  }
  const visorMat = trackFade(new MeshBasicMaterial({ map: hudTex, transparent: true, side: DoubleSide }), 0.96);
  const visorGeo = new CylinderGeometry(1.145, 0.975, 0.25, 24, 1, true, -0.52, 1.04);
  const visorMesh = new Mesh(visorGeo, visorMat);
  visorMesh.position.y = HUB_Y + 0.36;
  visorMesh.renderOrder = 26;
  g.add(visorMesh);

  // 4. Twin angled circular side emitter pods (left & right) facing forward/outward with glowing cyan rings
  for (const s of [-1, 1]) {
    const pod = new Group();
    pod.position.set(s * 1.24, HUB_Y + 0.44, 0.12);
    pod.rotation.z = -s * 0.42;
    pod.rotation.y = -s * 0.34;

    const podShell = new Mesh(new CylinderGeometry(0.3, 0.34, 0.28, 28), whiteArm);
    podShell.rotation.z = Math.PI / 2;
    podShell.renderOrder = 24;
    pod.add(podShell);

    const podGlowRing = new Mesh(new TorusGeometry(0.24, 0.036, 12, 28), cyanGlowMat);
    podGlowRing.rotation.y = Math.PI / 2;
    podGlowRing.position.x = s * 0.145;
    podGlowRing.renderOrder = 26;
    pod.add(podGlowRing);

    const podCore = new Mesh(new CylinderGeometry(0.19, 0.16, 0.06, 24), obsidian);
    podCore.rotation.z = Math.PI / 2;
    podCore.position.x = s * 0.13;
    podCore.renderOrder = 25;
    pod.add(podCore);

    g.add(pod);

    // Curved ceiling power pipe sweeping from canopy into top of side pod
    const topPipeCurve = new CatmullRomCurve3([
      new Vector3(s * 1.28, HUB_Y + 1.05, 0.04),
      new Vector3(s * 1.26, HUB_Y + 0.8, 0.1),
      new Vector3(s * 1.12, HUB_Y + 0.62, 0.1),
    ]);
    const topPipe = new Mesh(new TubeGeometry(topPipeCurve, 12, 0.045, 8, false), obsidian);
    topPipe.renderOrder = 23;
    g.add(topPipe);

    // Looped thin hanging cables under each side of the hub
    for (const dx of [0.68, 0.84]) {
      const loopCurve = new CatmullRomCurve3([
        new Vector3(s * dx, HUB_Y + 0.08, -0.1),
        new Vector3(s * (dx + 0.12), HUB_Y - 0.3, -0.06),
        new Vector3(s * (dx + 0.28), HUB_Y - 0.24, 0.0),
        new Vector3(s * (dx + 0.34), HUB_Y + 0.16, 0.04),
      ]);
      const loopCable = new Mesh(new TubeGeometry(loopCurve, 14, 0.016, 6, false), obsidian);
      loopCable.renderOrder = 22;
      g.add(loopCable);
    }
  }

  // 6. Vertical umbilical cables dropping behind the avatar into the backboard
  const cableOffsets = [-0.46, -0.24, 0.0, 0.24, 0.46];
  cableOffsets.forEach((cx, idx) => {
    const cz = -0.58 - (idx % 2) * 0.1;
    const curve = new CatmullRomCurve3([
      new Vector3(cx * 0.85, HUB_Y - 0.02, cz),
      new Vector3(cx, HUB_Y - 0.55, cz - 0.06),
      new Vector3(cx * 0.92, 2.55, cz - 0.08),
      new Vector3(cx * 0.72, 1.95, -0.74),
    ]);
    const cable = new Mesh(new TubeGeometry(curve, 18, 0.032, 8, false), obsidian);
    cable.renderOrder = 22;
    g.add(cable);
  });

  return g;
};

/** Helper to build an AUREON-style rotary joint hub with copper-bronze bezel & upright white chevron cap. */
const createAureonJointHub = (
  radius: number,
  width: number,
  obsidianMat: ShaderMaterial,
  copperMat: ShaderMaterial,
  chevronMat: MeshBasicMaterial,
  invertChevron = false,
): Group => {
  const j = new Group();

  // Inner black rotary housing
  const drum = new Mesh(new CylinderGeometry(radius, radius, width, 28), obsidianMat);
  drum.rotation.x = Math.PI / 2;
  drum.renderOrder = 25;
  j.add(drum);

  // Brushed copper-bronze accent bezel rings on front & back faces
  for (const zSign of [-1, 1]) {
    const ring = new Mesh(new TorusGeometry(radius * 0.72, radius * 0.085, 10, 28), copperMat);
    ring.position.z = zSign * (width * 0.5 + 0.005);
    ring.renderOrder = 26;
    j.add(ring);
  }

  // Prominent circular obsidian side hub cap
  const cap = new Mesh(new CylinderGeometry(radius * 0.68, radius * 0.7, width + 0.05, 24), obsidianMat);
  cap.rotation.x = Math.PI / 2;
  cap.renderOrder = 26;
  j.add(cap);

  // Crisp white '^' chevron emblem on the front hub cap (kept upright even on ceiling-mounted arms)
  const chevGroup = new Group();
  chevGroup.position.z = width * 0.5 + 0.032;
  if (invertChevron) chevGroup.rotation.z = Math.PI;

  const barLen = radius * 0.42;
  const barThick = radius * 0.075;
  for (const cs of [-1, 1]) {
    const bar = new Mesh(new BoxGeometry(barThick, barLen, 0.012), chevronMat);
    bar.position.set(cs * barLen * 0.22, 0, 0);
    bar.rotation.z = cs * 0.52;
    bar.renderOrder = 27;
    chevGroup.add(bar);
  }
  j.add(chevGroup);

  return j;
};

/** Helper to build a sleek beveled AUREON tapered armor fairing along +Y in local boom space. */
const createBeveledBoomFairing = (
  bottomHalfW: number,
  topHalfW: number,
  yStart: number,
  yEnd: number,
  depth: number,
  mat: ShaderMaterial,
): Mesh => {
  const shape = new Shape();
  shape.moveTo(-bottomHalfW, yStart);
  shape.lineTo(bottomHalfW, yStart);
  shape.quadraticCurveTo(bottomHalfW * 0.92, (yStart + yEnd) * 0.5, topHalfW, yEnd);
  shape.lineTo(-topHalfW, yEnd);
  shape.quadraticCurveTo(-bottomHalfW * 0.92, (yStart + yEnd) * 0.5, -bottomHalfW, yStart);
  shape.closePath();

  const geo = new ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.032,
    bevelSize: 0.024,
    bevelSegments: 3,
    curveSegments: 12,
  });
  geo.translate(0, 0, -depth * 0.5);
  const mesh = new Mesh(geo, mat);
  mesh.renderOrder = 24;
  return mesh;
};

/** Helper to build a curved pearl-white extruded shroud wrapping the outer bend of an elbow joint. */
const createAureonElbowShroud = (
  innerR: number,
  outerR: number,
  depth: number,
  arcStart: number,
  arcEnd: number,
  whiteArm: ShaderMaterial,
): Mesh => {
  const shroudShape = new Shape();
  shroudShape.absarc(0, 0, outerR, arcStart, arcEnd, false);
  shroudShape.absarc(0, 0, innerR, arcEnd, arcStart, true);
  shroudShape.closePath();
  const shroudGeo = new ExtrudeGeometry(shroudShape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.014,
    bevelSegments: 2,
    curveSegments: 20,
  });
  shroudGeo.translate(0, 0, -depth * 0.5);
  const mesh = new Mesh(shroudGeo, whiteArm);
  mesh.renderOrder = 24;
  return mesh;
};

/** Builds a 3-jaw industrial parallel-linkage gripper matching the AUREON X9 white, obsidian, and copper palette. */
const createParallelThreeJawGripper = (
  sideSign: number,
  phaseOffset: number,
  whiteArm: ShaderMaterial,
  obsidian: ShaderMaterial,
  copper: ShaderMaterial,
  cyanGlowMat: MeshBasicMaterial,
): Group => {
  const wrist = new Group();
  const basePhase = (sideSign > 0 ? 0.5 : 2.1) + phaseOffset;

  // 1. Hexagonal Palm Actuator Block & Dark Central Throat
  const palmBlock = new Mesh(new CylinderGeometry(0.118, 0.11, 0.115, 6), whiteArm);
  palmBlock.rotation.y = Math.PI / 6;
  palmBlock.position.y = 0.045;
  palmBlock.renderOrder = 25;
  wrist.add(palmBlock);

  const palmBaseFlange = new Mesh(new CylinderGeometry(0.112, 0.098, 0.028, 24), obsidian);
  palmBaseFlange.position.y = -0.012;
  palmBaseFlange.renderOrder = 25;
  wrist.add(palmBaseFlange);

  const centerBore = new Mesh(new CylinderGeometry(0.052, 0.06, 0.05, 20), obsidian);
  centerBore.position.y = 0.088;
  centerBore.renderOrder = 25;
  wrist.add(centerBore);

  const throatGlow = new Mesh(new CylinderGeometry(0.026, 0.026, 0.014, 16), cyanGlowMat);
  throatGlow.position.y = 0.072;
  throatGlow.renderOrder = 27;
  wrist.add(throatGlow);

  // Shared beveled tapered jaw geometry (flat inner clamping edge parallel to +Y, angled outer taper to chisel tip)
  const jawShape = new Shape();
  jawShape.moveTo(-0.036, -0.012);
  jawShape.lineTo(0.018, -0.024);
  jawShape.lineTo(0.018, 0.205);
  jawShape.lineTo(-0.004, 0.205);
  jawShape.lineTo(-0.038, 0.085);
  jawShape.closePath();

  const jawGeo = new ExtrudeGeometry(jawShape, {
    depth: 0.044,
    bevelEnabled: true,
    bevelThickness: 0.007,
    bevelSize: 0.006,
    bevelSegments: 2,
  });
  jawGeo.translate(0, 0, -0.022);

  // Shared clevis cheek geometry per finger
  const clevisShape = new Shape();
  clevisShape.moveTo(0.02, -0.012);
  clevisShape.lineTo(0.116, -0.012);
  clevisShape.lineTo(0.116, 0.045);
  clevisShape.lineTo(0.078, 0.106);
  clevisShape.lineTo(0.02, 0.106);
  clevisShape.closePath();

  const clevisGeo = new ExtrudeGeometry(clevisShape, {
    depth: 0.014,
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.003,
    bevelSegments: 1,
  });
  clevisGeo.translate(0, 0, -0.007);

  const linkLen = 0.145;
  const baseAlpha = -0.66;
  const linkAmp = 0.14;
  const linkSpeed = 1.45;

  // 2. Three Symmetric Radial 4-Bar Parallel Linkage Jaws (120 deg intervals)
  for (let i = 0; i < 3; i++) {
    const prongMount = new Group();
    prongMount.rotation.y = (i * Math.PI * 2) / 3 + Math.PI / 6;

    // Dual pearl-white clevis cheek plates housing the base pivots
    for (const cz of [-0.032, 0.032]) {
      const cheek = new Mesh(clevisGeo, whiteArm);
      cheek.position.z = cz;
      cheek.renderOrder = 25;
      prongMount.add(cheek);
    }

    // Outer & Inner base pivot coordinates (offset D = B_in - B_out = (-0.03, +0.05))
    const outerPivotX = 0.092;
    const outerPivotY = 0.032;
    const innerPivotX = 0.062;
    const innerPivotY = 0.082;

    // Outer Parallel Linkage Pair (twin white plates + copper hinge pins)
    const outerLinkGroup = new Group();
    outerLinkGroup.position.set(outerPivotX, outerPivotY, 0);
    outerLinkGroup.rotation.z = baseAlpha;

    for (const lz of [-0.02, 0.02]) {
      const bar = new Mesh(new BoxGeometry(0.024, linkLen + 0.024, 0.012), whiteArm);
      bar.position.set(0, linkLen * 0.5, lz);
      bar.renderOrder = 25;
      outerLinkGroup.add(bar);
    }

    const outerBasePin = new Mesh(new CylinderGeometry(0.014, 0.014, 0.082, 12), copper);
    outerBasePin.rotation.x = Math.PI / 2;
    outerBasePin.renderOrder = 26;
    outerLinkGroup.add(outerBasePin);

    const outerDistalPin = new Mesh(new CylinderGeometry(0.014, 0.014, 0.074, 12), copper);
    outerDistalPin.rotation.x = Math.PI / 2;
    outerDistalPin.position.set(0, linkLen, 0);
    outerDistalPin.renderOrder = 26;
    outerLinkGroup.add(outerDistalPin);

    // Inner Parallel Linkage Strut (obsidian contrast strut + copper hinge pins)
    const innerLinkGroup = new Group();
    innerLinkGroup.position.set(innerPivotX, innerPivotY, 0);
    innerLinkGroup.rotation.z = baseAlpha;

    const innerBar = new Mesh(new BoxGeometry(0.022, linkLen + 0.022, 0.022), obsidian);
    innerBar.position.set(0, linkLen * 0.5, 0);
    innerBar.renderOrder = 25;
    innerLinkGroup.add(innerBar);

    const innerBasePin = new Mesh(new CylinderGeometry(0.014, 0.014, 0.082, 12), copper);
    innerBasePin.rotation.x = Math.PI / 2;
    innerBasePin.renderOrder = 26;
    innerLinkGroup.add(innerBasePin);

    const innerDistalPin = new Mesh(new CylinderGeometry(0.014, 0.014, 0.074, 12), copper);
    innerDistalPin.rotation.x = Math.PI / 2;
    innerDistalPin.position.set(0, linkLen, 0);
    innerDistalPin.renderOrder = 26;
    innerLinkGroup.add(innerDistalPin);

    // Tapered Beveled Jaw attached at outerLink tip; counter-rotates by -alpha to stay parallel
    const jawGroup = new Group();
    jawGroup.position.set(0, linkLen, 0);
    jawGroup.rotation.z = -baseAlpha;

    const jawBody = new Mesh(jawGeo, whiteArm);
    jawBody.renderOrder = 25;
    jawGroup.add(jawBody);

    const gripPad = new Mesh(new BoxGeometry(0.008, 0.09, 0.036), obsidian);
    gripPad.position.set(-0.041, 0.042, 0);
    gripPad.renderOrder = 26;
    jawGroup.add(gripPad);

    outerLinkGroup.add(jawGroup);
    prongMount.add(outerLinkGroup);
    prongMount.add(innerLinkGroup);
    wrist.add(prongMount);

    animatedJoints.push({
      group: outerLinkGroup,
      axis: "z",
      baseAngle: baseAlpha,
      amp: linkAmp,
      speed: linkSpeed,
      phase: basePhase,
    });
    animatedJoints.push({
      group: innerLinkGroup,
      axis: "z",
      baseAngle: baseAlpha,
      amp: linkAmp,
      speed: linkSpeed,
      phase: basePhase,
    });
    animatedJoints.push({
      group: jawGroup,
      axis: "z",
      baseAngle: -baseAlpha,
      amp: -linkAmp,
      speed: linkSpeed,
      phase: basePhase,
    });
  }

  animatedJoints.push({
    group: wrist,
    axis: "y",
    baseAngle: 0,
    amp: 0.24,
    speed: 0.55,
    phase: basePhase,
  });

  return wrist;
};

/**
 * Builds a single AUREON X9 6-axis articulated robotic arm in local upright space
 * (pedestal base around y=0, reaching inward along sideSign = -1 | +1).
 * Both the 2 lower floor arms and 2 upper ceiling-mounted arms share this exact assembly!
 */
const createAureonRoboticArm = (
  sideSign: number,
  whiteArm: ShaderMaterial,
  obsidian: ShaderMaterial,
  copper: ShaderMaterial,
  cyanGlowMat: MeshBasicMaterial,
  amberGlowMat: MeshBasicMaterial,
  chevronMat: MeshBasicMaterial,
  invertChevron: boolean,
  phaseOffset: number,
  lengthMult = 1,
): Group => {
  const arm = new Group();

  // 1. Stepped circular pedestal base (obsidian foot + white cylinder + glowing amber neck seam)
  const footBottom = new Mesh(new CylinderGeometry(0.47, 0.5, 0.07, 32), obsidian);
  footBottom.position.set(0, -0.24, 0);
  footBottom.renderOrder = 22;
  arm.add(footBottom);

  const footMid = new Mesh(new CylinderGeometry(0.43, 0.46, 0.05, 32), obsidian);
  footMid.position.set(0, -0.18, 0);
  footMid.renderOrder = 22;
  arm.add(footMid);

  const baseDrum = new Mesh(new CylinderGeometry(0.41, 0.42, 0.22, 32), whiteArm);
  baseDrum.position.set(0, -0.05, 0);
  baseDrum.renderOrder = 23;
  arm.add(baseDrum);

  for (const side of [-1, 1]) {
    const sideRecess = new Mesh(new BoxGeometry(0.06, 0.13, 0.14), obsidian);
    sideRecess.position.set(side * 0.4, -0.05, 0);
    sideRecess.renderOrder = 24;
    arm.add(sideRecess);
  }

  const baseLed = new Mesh(new BoxGeometry(0.022, 0.11, 0.02), amberGlowMat);
  baseLed.position.set(sideSign * 0.14, -0.05, 0.415);
  baseLed.renderOrder = 26;
  arm.add(baseLed);

  const baseAmberRing = new Mesh(new CylinderGeometry(0.35, 0.37, 0.028, 32), amberGlowMat);
  baseAmberRing.position.set(0, 0.075, 0);
  baseAmberRing.renderOrder = 26;
  arm.add(baseAmberRing);

  const baseCopperRing = new Mesh(new CylinderGeometry(0.32, 0.34, 0.036, 32), copper);
  baseCopperRing.position.set(0, 0.105, 0);
  baseCopperRing.renderOrder = 24;
  arm.add(baseCopperRing);

  const turretCollar = new Mesh(new CylinderGeometry(0.24, 0.31, 0.15, 28), whiteArm);
  turretCollar.position.set(0, 0.195, 0);
  turretCollar.renderOrder = 23;
  arm.add(turretCollar);

  // 2. Shoulder Pivot (Axis 2) with twin white cheek brackets & AUREON rotary hub
  const shoulder = new Group();
  shoulder.position.set(0, 0.44, 0);
  shoulder.add(createAureonJointHub(0.24, 0.36, obsidian, copper, chevronMat, invertChevron));

  for (const zSide of [-1, 1]) {
    const cheek = new Mesh(new CylinderGeometry(0.22, 0.25, 0.08, 24), whiteArm);
    cheek.rotation.x = Math.PI / 2;
    cheek.position.set(-sideSign * 0.04, -0.02, zSide * 0.14);
    cheek.renderOrder = 24;
    shoulder.add(cheek);
  }

  // 3. Lower Boom (beveled white tapered fairing + obsidian structural channel + outer braided cable)
  const lowerLen = 1.44 * lengthMult;
  const lowerBaseAngle = -sideSign * 0.36;
  const lowerBoom = new Group();
  lowerBoom.rotation.z = lowerBaseAngle;

  lowerBoom.add(createBeveledBoomFairing(0.16, 0.115, 0.14, lowerLen - 0.12, 0.24, whiteArm));

  const lowerChannel = new Mesh(new BoxGeometry(0.085, lowerLen * 0.68, 0.28), obsidian);
  lowerChannel.position.set(-sideSign * 0.06, lowerLen * 0.48, 0);
  lowerChannel.renderOrder = 25;
  lowerBoom.add(lowerChannel);

  const lowerCableCurve = new CatmullRomCurve3([
    new Vector3(sideSign * 0.14, 0.14, 0.04),
    new Vector3(sideSign * 0.24, lowerLen * 0.46, 0.06),
    new Vector3(sideSign * 0.2, lowerLen * 0.86, 0.04),
    new Vector3(sideSign * 0.08, lowerLen - 0.04, 0.02),
  ]);
  const lowerCable = new Mesh(new TubeGeometry(lowerCableCurve, 16, 0.023, 8, false), obsidian);
  lowerCable.renderOrder = 25;
  lowerBoom.add(lowerCable);

  // 4. Elbow Rotary Joint (Axis 3)
  const elbow = new Group();
  elbow.position.set(0, lowerLen, 0);
  elbow.add(createAureonJointHub(0.21, 0.33, obsidian, copper, chevronMat, invertChevron));

  const arcStart = sideSign > 0 ? -Math.PI * 0.28 : Math.PI * 0.22;
  const arcEnd = sideSign > 0 ? Math.PI * 0.78 : Math.PI * 1.28;
  elbow.add(createAureonElbowShroud(0.195, 0.24, 0.26, arcStart, arcEnd, whiteArm));

  // 5. Upper Forearm (beveled white tapered casing + obsidian groove + curved conduit)
  const upperLen = 0.88 * lengthMult;
  const upperBaseAngle = sideSign * 1.54;
  const upperBoom = new Group();
  upperBoom.rotation.z = upperBaseAngle;

  upperBoom.add(createBeveledBoomFairing(0.135, 0.095, 0.08, upperLen - 0.16, 0.21, whiteArm));

  const forearmGroove = new Mesh(new BoxGeometry(0.055, Math.max(0.32, upperLen - 0.36), 0.25), obsidian);
  forearmGroove.position.set(-sideSign * 0.055, upperLen * 0.5 - 0.04, 0);
  forearmGroove.renderOrder = 25;
  upperBoom.add(forearmGroove);

  const upperCableCurve = new CatmullRomCurve3([
    new Vector3(-sideSign * 0.12, 0.04, 0.02),
    new Vector3(-sideSign * 0.17, (upperLen - 0.18) * 0.45, 0.04),
    new Vector3(-sideSign * 0.11, upperLen - 0.22, 0.02),
  ]);
  const upperCable = new Mesh(new TubeGeometry(upperCableCurve, 12, 0.019, 7, false), obsidian);
  upperCable.renderOrder = 25;
  upperBoom.add(upperCable);

  // 6. Stepped Multi-Ring Wrist Actuator + Copper Hydraulic Loop
  const wristCollarBlack = new Mesh(new CylinderGeometry(0.115, 0.12, 0.06, 20), obsidian);
  wristCollarBlack.position.y = upperLen - 0.13;
  wristCollarBlack.renderOrder = 25;
  upperBoom.add(wristCollarBlack);

  const wristRingCopper1 = new Mesh(new CylinderGeometry(0.124, 0.124, 0.032, 22), copper);
  wristRingCopper1.position.y = upperLen - 0.085;
  wristRingCopper1.renderOrder = 26;
  upperBoom.add(wristRingCopper1);

  const wristNeckBlack = new Mesh(new CylinderGeometry(0.098, 0.105, 0.08, 20), obsidian);
  wristNeckBlack.position.y = upperLen - 0.03;
  wristNeckBlack.renderOrder = 25;
  upperBoom.add(wristNeckBlack);

  const wristRingCopper2 = new Mesh(new CylinderGeometry(0.11, 0.11, 0.026, 20), copper);
  wristRingCopper2.position.y = upperLen + 0.02;
  wristRingCopper2.renderOrder = 26;
  upperBoom.add(wristRingCopper2);

  const copperLoopCurve = new CatmullRomCurve3([
    new Vector3(sideSign * 0.11, upperLen - 0.32, 0.03),
    new Vector3(sideSign * 0.19, upperLen - 0.14, 0.04),
    new Vector3(sideSign * 0.17, upperLen + 0.02, 0.03),
    new Vector3(sideSign * 0.09, upperLen + 0.11, 0.02),
  ]);
  const copperLoop = new Mesh(new TubeGeometry(copperLoopCurve, 14, 0.017, 8, false), copper);
  copperLoop.renderOrder = 26;
  upperBoom.add(copperLoop);

  // 7. 3-Jaw Industrial Parallel-Linkage Gripper
  const wrist = createParallelThreeJawGripper(sideSign, phaseOffset, whiteArm, obsidian, copper, cyanGlowMat);
  wrist.position.set(0, upperLen + 0.06, 0);

  upperBoom.add(wrist);
  elbow.add(upperBoom);
  lowerBoom.add(elbow);
  shoulder.add(lowerBoom);
  arm.add(shoulder);

  animatedJoints.push({
    group: lowerBoom,
    axis: "z",
    baseAngle: lowerBaseAngle,
    amp: 0.032,
    speed: 0.72,
    phase: (sideSign > 0 ? 0.3 : 2.4) + phaseOffset,
  });
  animatedJoints.push({
    group: upperBoom,
    axis: "z",
    baseAngle: upperBaseAngle,
    amp: 0.052,
    speed: 1.05,
    phase: (sideSign > 0 ? 1.1 : 3.2) + phaseOffset,
  });

  return arm;
};

/**
 * Builds the 2 UPPER OVERHEAD ARTICULATED AUREON X9 ROBOTIC ARMS mounted inverted
 * on ceiling gantry columns, mirroring the lower arms consistently.
 */
const createUpperRoboticArms = (
  whiteArm: ShaderMaterial,
  obsidian: ShaderMaterial,
  copper: ShaderMaterial,
  cyanGlowMat: MeshBasicMaterial,
  amberGlowMat: MeshBasicMaterial,
  chevronMat: MeshBasicMaterial,
): Group => {
  const g = new Group();
  g.name = "upper-robotic-arms";

  for (const s of [-1, 1]) {
    const colX = s * 2.04;
    const colZ = -0.14;
    const mountY = HUB_Y + 0.68;

    // White overhead cylindrical mounting column from ceiling down to pedestal base
    const column = new Mesh(new CylinderGeometry(0.24, 0.36, 2.2, 28), whiteArm);
    column.position.set(colX, mountY + 1.28, colZ);
    column.renderOrder = 22;
    g.add(column);

    // Inverted AUREON X9 arm (rotation.z = PI keeps +Z front facing camera while bending outward & inward!)
    const arm = createAureonRoboticArm(-s, whiteArm, obsidian, copper, cyanGlowMat, amberGlowMat, chevronMat, true, 1.3, 1.28);
    arm.position.set(colX, mountY, colZ);
    arm.rotation.z = Math.PI;
    arm.scale.setScalar(0.88);
    g.add(arm);
  }

  return g;
};

/**
 * Builds the 2 LOWER FLOOR-MOUNTED ARTICULATED AUREON X9 ROBOTIC ARMS
 * on left & right of the platform.
 */
const createLowerRoboticArms = (
  whiteArm: ShaderMaterial,
  obsidian: ShaderMaterial,
  copper: ShaderMaterial,
  cyanGlowMat: MeshBasicMaterial,
  amberGlowMat: MeshBasicMaterial,
  chevronMat: MeshBasicMaterial,
): Group => {
  const g = new Group();
  g.name = "lower-robotic-arms";

  for (const s of [-1, 1]) {
    const arm = createAureonRoboticArm(s, whiteArm, obsidian, copper, cyanGlowMat, amberGlowMat, chevronMat, false, 0);
    arm.position.set(s * 2.04, FLOOR_Y, 0.12);
    g.add(arm);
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

  const whiteArm = createRigMetalMaterial("whiteArm");
  const obsidian = createRigMetalMaterial("obsidian");
  const copper = createRigMetalMaterial("copper");
  const slateBlue = createRigMetalMaterial("slateBlue");

  const cyanGlowMat = glowMat(CYAN_GLOW, 0.92);
  const amberGlowMat = glowMat(AMBER_GLOW, 0.92);
  const chevronMat = trackFade(new MeshBasicMaterial({ color: 0xeff6ff, transparent: true }), 0.96);

  rootGroup.add(createAssemblyPlatform(whiteArm, obsidian, slateBlue, cyanGlowMat, amberGlowMat));
  rootGroup.add(createDiagnosticBackboard(whiteArm, obsidian, slateBlue, cyanGlowMat));
  rootGroup.add(createOverheadGantryHub(whiteArm, obsidian, slateBlue, cyanGlowMat));
  rootGroup.add(createUpperRoboticArms(whiteArm, obsidian, copper, cyanGlowMat, amberGlowMat, chevronMat));
  rootGroup.add(createLowerRoboticArms(whiteArm, obsidian, copper, cyanGlowMat, amberGlowMat, chevronMat));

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

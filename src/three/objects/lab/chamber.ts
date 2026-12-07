import {
  AdditiveBlending,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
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
  PlaneGeometry,
  Points,
  PointsMaterial,
  RingGeometry,
  ShaderMaterial,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from "three";
import gsap from "gsap";
import { sceneWeights, sceneWeightsInOut } from "../../../animations/scenes";
import { aboutProgress } from "../../../animations/transitions/about";

// ---------------------------------------------------------------------------
// Layout constants (avatar stands at x=0, feet at FLOOR_Y)
// ---------------------------------------------------------------------------
const FLOOR_Y = -0.35;
const HALO_Y = 4.08;
const TUBE_R = 1.18;
const TUBE_BOT = FLOOR_Y - 0.04;
const TUBE_TOP = HALO_Y + 0.10;
const TUBE_H = TUBE_TOP - TUBE_BOT;
const TUBE_MID = (TUBE_TOP + TUBE_BOT) * 0.5;

const CHAMBER_SCALE = 0.9;
const CENTER_Y = 1.75;

// Clinical ice-cyan / cryo-blue sci-fi palette (no purple)
const ICE_WHITE = 0xe8fbff;
const CRYO_CYAN = 0x3ad8ff;
const DEEP_CYAN = 0x0f8fe0;

type FadeMat = MeshBasicMaterial | LineBasicMaterial | PointsMaterial;

// ---------------------------------------------------------------------------
// Module state
// ---------------------------------------------------------------------------
let rootGroup: Group | null = null;
let fadeMaterials: FadeMat[] = [];
let shaderMats: ShaderMaterial[] = [];
let rotatingMeshes: { mesh: Mesh; speed: number }[] = [];
let ownedTextures: CanvasTexture[] = [];
let ambientMotes: Points | null = null;
let scanRing: Mesh | null = null;
let scanMat: MeshBasicMaterial | null = null;
let lastPanelDraw = -1;

type HudPanel = {
  ctx: CanvasRenderingContext2D;
  tex: CanvasTexture;
  w: number;
  h: number;
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number, t: number, progress: number) => void;
};
let hudPanels: HudPanel[] = [];

let floorPoolTex: CanvasTexture | null = null;
let bubbleTex: CanvasTexture | null = null;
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

/** Crisp glossy cryo-bubble sprite with translucent body, cyan rim, and sharp specular glint. */
const getBubbleTexture = (): CanvasTexture => {
  if (bubbleTex) return bubbleTex;
  const size = 128;
  const c = size / 2;
  const { canvas, ctx } = newCanvas(size, size);

  if (ctx) {
    ctx.clearRect(0, 0, size, size);

    // Translucent icy bubble interior + bright rim
    const body = ctx.createRadialGradient(c, c, 4, c, c, 54);
    body.addColorStop(0.0, "rgba(180, 240, 255, 0.06)");
    body.addColorStop(0.62, "rgba(110, 225, 255, 0.16)");
    body.addColorStop(0.84, "rgba(185, 246, 255, 0.72)");
    body.addColorStop(0.94, "rgba(235, 252, 255, 0.92)");
    body.addColorStop(1.0, "rgba(70, 200, 255, 0.0)");
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(c, c, 54, 0, Math.PI * 2);
    ctx.fill();

    // Primary sharp upper-left glass reflection glint
    const glint = ctx.createRadialGradient(c - 17, c - 17, 1, c - 17, c - 17, 15);
    glint.addColorStop(0, "rgba(255, 255, 255, 1.0)");
    glint.addColorStop(0.45, "rgba(230, 252, 255, 0.85)");
    glint.addColorStop(1, "rgba(255, 255, 255, 0.0)");
    ctx.fillStyle = glint;
    ctx.beginPath();
    ctx.arc(c - 17, c - 17, 15, 0, Math.PI * 2);
    ctx.fill();

    // Secondary soft lower-right refraction highlight
    const glint2 = ctx.createRadialGradient(c + 16, c + 18, 1, c + 16, c + 18, 10);
    glint2.addColorStop(0, "rgba(180, 246, 255, 0.75)");
    glint2.addColorStop(1, "rgba(180, 246, 255, 0.0)");
    ctx.fillStyle = glint2;
    ctx.beginPath();
    ctx.arc(c + 16, c + 18, 10, 0, Math.PI * 2);
    ctx.fill();
  }

  bubbleTex = makeTexture(canvas);
  return bubbleTex;
};

/** Luminous radial cryo-liquid emitter pool under the avatar's feet. */
const getFloorPoolTexture = (): CanvasTexture => {
  if (floorPoolTex) return floorPoolTex;
  const size = 512;
  const c = size / 2;
  const { canvas, ctx } = newCanvas(size, size);

  if (ctx) {
    ctx.clearRect(0, 0, size, size);

    const pool = ctx.createRadialGradient(c, c, 8, c, c, 245);
    pool.addColorStop(0.0, "rgba(235, 252, 255, 0.92)");
    pool.addColorStop(0.26, "rgba(120, 232, 255, 0.72)");
    pool.addColorStop(0.58, "rgba(24, 158, 238, 0.34)");
    pool.addColorStop(0.84, "rgba(140, 238, 255, 0.55)");
    pool.addColorStop(0.93, "rgba(225, 252, 255, 0.85)");
    pool.addColorStop(1.0, "rgba(20, 150, 255, 0.0)");
    ctx.fillStyle = pool;
    ctx.fillRect(0, 0, size, size);

    // Subtle concentric cryo emitter rings
    for (const [rad, alpha, width] of [
      [115, 0.55, 3],
      [168, 0.45, 2],
      [212, 0.85, 5],
    ] as const) {
      ctx.strokeStyle = `rgba(215, 250, 255, ${alpha})`;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.arc(c, c, rad, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  floorPoolTex = makeTexture(canvas);
  return floorPoolTex;
};

const getDotTexture = (): CanvasTexture => {
  if (dotTex) return dotTex;
  const { canvas, ctx } = newCanvas(64, 64);
  if (ctx) {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(230,252,255,1)");
    g.addColorStop(0.35, "rgba(95,220,255,0.55)");
    g.addColorStop(1, "rgba(50,180,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }
  dotTex = makeTexture(canvas);
  return dotTex;
};

// ---------------------------------------------------------------------------
// Custom Shaders (work cleanly with zero scene lights!)
// ---------------------------------------------------------------------------
const COMMON_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vN;
  varying vec3 vV;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vN = normalize(mat3(modelMatrix) * normal);
    vV = normalize(cameraPosition - wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

/**
 * Self-lit brushed sci-fi metal shader (titanium-white or dark gunmetal)
 * with realistic studio specular highlights and cool cyan cryo-pod rim bounce.
 */
const createCryoMetalMaterial = (variant: "titanium" | "gunmetal" | "chrome"): ShaderMaterial => {
  const presets = {
    titanium: {
      base: new Color("#9fb0c2"),
      highlight: new Color("#e2edf7"),
      shadow: new Color("#2c3b4c"),
      rim: new Color("#56dcff"),
      specPower: 28.0,
      specStr: 0.42,
      rimStr: 0.48,
    },
    gunmetal: {
      base: new Color("#273545"),
      highlight: new Color("#657c94"),
      shadow: new Color("#0c141f"),
      rim: new Color("#38cfff"),
      specPower: 34.0,
      specStr: 0.48,
      rimStr: 0.55,
    },
    chrome: {
      base: new Color("#7f93a8"),
      highlight: new Color("#f2f8ff"),
      shadow: new Color("#1c2836"),
      rim: new Color("#7de8ff"),
      specPower: 52.0,
      specStr: 0.72,
      rimStr: 0.52,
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
    vertexShader: COMMON_VERT,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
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

        vec3 keyDir = normalize(vec3(0.35, 0.78, 0.52));
        vec3 fillDir = normalize(vec3(-0.65, 0.25, 0.72));
        vec3 cryoGlowDir = normalize(vec3(0.0, -0.4, 0.92));

        float ndlKey = clamp(dot(N, keyDir), 0.0, 1.0);
        float ndlFill = clamp(dot(N, fillDir), 0.0, 1.0);
        float ndlCryo = clamp(dot(N, cryoGlowDir), 0.0, 1.0);

        float wrapKey = smoothstep(-0.3, 1.0, dot(N, keyDir));
        vec3 col = mix(uShadow, uBase, clamp(wrapKey * 0.85 + ndlFill * 0.28, 0.0, 1.0));
        col = mix(col, uHighlight, pow(ndlKey, 2.2) * 0.58);

        // Brushed horizontal metal micro-grain
        float brush = sin(vWorldPos.y * 95.0) * 0.025;
        col += brush;

        // Crisp metallic specular highlight
        vec3 H = normalize(keyDir + V);
        float spec = pow(clamp(dot(N, H), 0.0, 1.0), uSpecPower) * uSpecStr;
        col += uHighlight * spec;

        // Cool icy-cyan rim reflection from the illuminated cryo chamber
        float fresnel = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.5);
        col += uRim * (fresnel * uRimStr + ndlCryo * 0.09);

        gl_FragColor = vec4(col, uOpacity);
      }
    `,
  });
  shaderMats.push(m);
  return m;
};

/** Crystal-clear cryo-liquid containment glass wall with specular streaks & fluid shimmer. */
const createCryoGlassMaterial = (): ShaderMaterial => {
  const m = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
    },
    vertexShader: COMMON_VERT,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;
      uniform float uTime;
      uniform float uOpacity;

      void main() {
        float vd = abs(dot(normalize(vN), normalize(vV)));
        float rim = pow(1.0 - vd, 2.5);
        float sharpEdge = pow(1.0 - vd, 6.0);

        // Crisp studio cylindrical glass reflections along left & right curves
        float streak1 = exp(-pow((vUv.x - 0.14) * 32.0, 2.0)) * 0.55;
        float streak2 = exp(-pow((vUv.x - 0.36) * 48.0, 2.0)) * 0.28;
        float streak3 = exp(-pow((vUv.x - 0.84) * 30.0, 2.0)) * 0.50;
        float streaks = streak1 + streak2 + streak3;

        // Soft glowing liquid illumination strongest near top & bottom LED halos
        float topGlow = smoothstep(0.76, 1.0, vUv.y);
        float botGlow = smoothstep(0.28, 0.0, vUv.y);
        float endGlow = max(topGlow * 0.75, botGlow * 0.85);

        // Gentle rising cryo-fluid caustic shimmer
        float caustic = sin(vUv.y * 24.0 - uTime * 1.1 + sin(vUv.x * 18.0 + uTime * 0.5)) * 0.5 + 0.5;
        caustic = pow(caustic, 3.0) * 0.08 * (0.4 + endGlow);

        vec3 iceBlue = vec3(0.14, 0.68, 0.98);
        vec3 brightIce = vec3(0.84, 0.97, 1.0);
        vec3 col = mix(iceBlue, brightIce, clamp(sharpEdge * 0.9 + streaks * 0.7 + endGlow * 0.45, 0.0, 1.0));

        float alpha = 0.045 + rim * 0.42 + sharpEdge * 0.38 + streaks * 0.22 + endGlow * 0.24 + caustic;
        gl_FragColor = vec4(col, alpha * uOpacity);
      }
    `,
  });
  shaderMats.push(m);
  return m;
};

/** GPU-animated rising cryo-bubbles suspended INSIDE the liquid glass cylinder. */
const createCryoBubbles = (): Points => {
  const count = 380;
  const positions = new Float32Array(count * 3);
  const aRadius = new Float32Array(count);
  const aAngle = new Float32Array(count);
  const aPhase = new Float32Array(count);
  const aSpeed = new Float32Array(count);
  const aSize = new Float32Array(count);
  const aWobble = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    // Concentrate bubbles in a rich cylinder shell around the avatar (r = 0.35 .. TUBE_R * 0.88)
    // with some fine micro-fizz closer to center so the avatar stays clearly readable
    const ringBias = Math.pow(rnd(i * 1.7 + 3.1), 0.55);
    const r = 0.28 + ringBias * (TUBE_R * 0.88 - 0.28);
    const ang = rnd(i * 2.9 + 7.3) * Math.PI * 2;

    aRadius[i] = r;
    aAngle[i] = ang;
    aPhase[i] = rnd(i * 4.3 + 1.1);
    aSpeed[i] = 0.045 + rnd(i * 5.7 + 2.2) * 0.095;
    // Mix of tiny pinpoint sparkling fizz (70%) and distinct larger glossy cryo-bubbles (30%)
    const isLarge = rnd(i * 7.1 + 9.4) > 0.70;
    aSize[i] = isLarge ? 16.0 + rnd(i * 8.3) * 20.0 : 5.5 + rnd(i * 8.3) * 8.5;
    aWobble[i] = 0.5 + rnd(i * 9.7) * 1.6;

    positions[i * 3] = Math.cos(ang) * r;
    positions[i * 3 + 1] = TUBE_MID;
    positions[i * 3 + 2] = Math.sin(ang) * r;
  }

  const geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geo.setAttribute("aRadius", new Float32BufferAttribute(aRadius, 1));
  geo.setAttribute("aAngle", new Float32BufferAttribute(aAngle, 1));
  geo.setAttribute("aPhase", new Float32BufferAttribute(aPhase, 1));
  geo.setAttribute("aSpeed", new Float32BufferAttribute(aSpeed, 1));
  geo.setAttribute("aSize", new Float32BufferAttribute(aSize, 1));
  geo.setAttribute("aWobble", new Float32BufferAttribute(aWobble, 1));

  const mat = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uTexture: { value: getBubbleTexture() },
      uBottomY: { value: FLOOR_Y + 0.06 },
      uHeight: { value: HALO_Y - FLOOR_Y - 0.10 },
    },
    vertexShader: /* glsl */ `
      attribute float aRadius;
      attribute float aAngle;
      attribute float aPhase;
      attribute float aSpeed;
      attribute float aSize;
      attribute float aWobble;

      uniform float uTime;
      uniform float uBottomY;
      uniform float uHeight;

      varying float vAlpha;
      varying float vBright;

      void main() {
        float t = fract(aPhase + uTime * aSpeed);
        float y = uBottomY + t * uHeight;

        // Gentle helical liquid drift
        float ang = aAngle + uTime * 0.08 * aWobble + sin(t * 9.0 + aPhase * 12.0) * 0.06;
        float r = aRadius + sin(t * 7.0 + aPhase * 18.0) * 0.035;

        vec3 pos = vec3(cos(ang) * r, y, sin(ang) * r);
        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mvPosition;

        // Smooth fade in at bottom emitter & out at top LED ring
        float fadeEdge = smoothstep(0.0, 0.12, t) * smoothstep(1.0, 0.86, t);
        // Brighter shimmer near bottom & top LED halos
        vBright = 0.72 + 0.28 * max(smoothstep(0.25, 0.0, t), smoothstep(0.75, 1.0, t));
        vAlpha = fadeEdge;

        gl_PointSize = aSize * (9.5 / max(-mvPosition.z, 1.0));
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uTexture;
      uniform float uOpacity;
      varying float vAlpha;
      varying float vBright;

      void main() {
        vec4 tex = texture2D(uTexture, gl_PointCoord);
        if (tex.a < 0.02) discard;
        vec3 col = tex.rgb * vBright;
        gl_FragColor = vec4(col, tex.a * vAlpha * uOpacity * 0.92);
      }
    `,
  });
  shaderMats.push(mat);

  const pts = new Points(geo, mat);
  pts.name = "cryo-bubbles";
  pts.renderOrder = 25;
  pts.frustumCulled = false;
  return pts;
};

// ---------------------------------------------------------------------------
// Live Animated Canvas HUD Drawers (matching reference medical console + side screens!)
// ---------------------------------------------------------------------------

/** Draws a crisp stylized anatomical body scan figure on a 2D canvas. */
const drawAnatomicalFigure = (
  ctx: CanvasRenderingContext2D,
  cx: number,
  topY: number,
  scale: number,
  t: number,
) => {
  ctx.save();
  ctx.translate(cx, topY);
  ctx.scale(scale, scale);

  // Subtle glow aura
  const grad = ctx.createRadialGradient(0, 62, 4, 0, 62, 58);
  grad.addColorStop(0, "rgba(85, 225, 255, 0.35)");
  grad.addColorStop(1, "rgba(20, 140, 230, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(-50, 0, 100, 135);

  ctx.fillStyle = "rgba(150, 240, 255, 0.82)";
  ctx.strokeStyle = "rgba(215, 252, 255, 0.95)";
  ctx.lineWidth = 1.6;

  // Head
  ctx.beginPath();
  ctx.arc(0, 12, 9, 0, Math.PI * 2);
  ctx.fill();

  // Torso
  ctx.beginPath();
  ctx.moveTo(-14, 26);
  ctx.lineTo(14, 26);
  ctx.lineTo(11, 66);
  ctx.lineTo(-11, 66);
  ctx.closePath();
  ctx.fill();

  // Arms
  ctx.lineWidth = 5.5;
  ctx.lineCap = "round";
  ctx.strokeStyle = "rgba(140, 235, 255, 0.85)";
  ctx.beginPath();
  ctx.moveTo(-15, 29);
  ctx.lineTo(-24, 65);
  ctx.moveTo(15, 29);
  ctx.lineTo(24, 65);
  ctx.stroke();

  // Legs
  ctx.lineWidth = 6.5;
  ctx.beginPath();
  ctx.moveTo(-6, 66);
  ctx.lineTo(-8, 118);
  ctx.moveTo(6, 66);
  ctx.lineTo(8, 118);
  ctx.stroke();

  // Moving cyan horizontal scan bar across figure
  const scanY = 6 + ((t * 36) % 116);
  ctx.strokeStyle = "rgba(235, 255, 255, 0.95)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-30, scanY);
  ctx.lineTo(30, scanY);
  ctx.stroke();

  ctx.restore();
};

/** Front pedestal medical console HUD: ECG pulse, anatomical scan, and live percentage. */
const drawPedestalConsoleHud = (
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  progress: number,
) => {
  // Deep clinical dark-glass console backdrop
  ctx.fillStyle = "#04111e";
  ctx.fillRect(0, 0, w, h);

  // Subtle inner vignette glow
  const bgGlow = ctx.createRadialGradient(w * 0.45, h * 0.55, 10, w * 0.45, h * 0.55, w * 0.55);
  bgGlow.addColorStop(0, "rgba(22, 130, 200, 0.24)");
  bgGlow.addColorStop(1, "rgba(4, 15, 28, 0.0)");
  ctx.fillStyle = bgGlow;
  ctx.fillRect(0, 0, w, h);

  // Subtle horizontal grid lines
  ctx.strokeStyle = "rgba(60, 195, 255, 0.12)";
  ctx.lineWidth = 1;
  for (let y = 24; y < h; y += 22) {
    ctx.beginPath();
    ctx.moveTo(12, y);
    ctx.lineTo(w - 12, y);
    ctx.stroke();
  }

  // Outer glowing border
  ctx.strokeStyle = "rgba(95, 228, 255, 0.78)";
  ctx.lineWidth = 3;
  ctx.strokeRect(6, 6, w - 12, h - 12);

  // Header status text
  ctx.fillStyle = "rgba(180, 244, 255, 0.92)";
  ctx.font = "bold 18px monospace";
  ctx.textAlign = "left";
  ctx.fillText("STASIS RECOVERY IN PROGRESS", 22, 34);

  // Blinking status LED dot
  const blink = 0.5 + 0.5 * Math.sin(t * 5.0);
  ctx.fillStyle = `rgba(90, 240, 255, ${0.4 + 0.6 * blink})`;
  ctx.beginPath();
  ctx.arc(w - 28, 27, 6, 0, Math.PI * 2);
  ctx.fill();

  // Live ECG heartbeat waveform (left/center panel)
  ctx.save();
  ctx.strokeStyle = "#62ebff";
  ctx.shadowColor = "#38d8ff";
  ctx.shadowBlur = 8;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  const ecgX0 = 22;
  const ecgW = 315;
  const ecgY = 104;
  for (let i = 0; i <= 90; i++) {
    const u = i / 90;
    const x = ecgX0 + u * ecgW;
    const phase = (u * 3.0 - t * 0.65) % 1;
    const p = phase < 0 ? phase + 1 : phase;
    let dy = 0;
    if (p > 0.36 && p < 0.42) dy = -10 * Math.sin(((p - 0.36) / 0.06) * Math.PI);
    else if (p >= 0.45 && p < 0.48) dy = 14 * Math.sin(((p - 0.45) / 0.03) * Math.PI);
    else if (p >= 0.48 && p < 0.53) dy = -42 * Math.sin(((p - 0.48) / 0.05) * Math.PI);
    else if (p >= 0.53 && p < 0.57) dy = 20 * Math.sin(((p - 0.53) / 0.04) * Math.PI);
    else if (p > 0.63 && p < 0.74) dy = -12 * Math.sin(((p - 0.63) / 0.11) * Math.PI);
    if (i === 0) ctx.moveTo(x, ecgY + dy);
    else ctx.lineTo(x, ecgY + dy);
  }
  ctx.stroke();
  ctx.restore();

  // Divider line
  ctx.strokeStyle = "rgba(85, 220, 255, 0.35)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(22, 154);
  ctx.lineTo(340, 154);
  ctx.stroke();

  // Large bold live percentage readout (synced with aboutProgress, like "98%" in reference!)
  const pct = Math.min(100, Math.max(0, Math.round(progress * 100)));
  ctx.save();
  ctx.fillStyle = "#e4fbff";
  ctx.shadowColor = "#38d8ff";
  ctx.shadowBlur = 12;
  ctx.font = "bold 62px monospace";
  ctx.textAlign = "left";
  ctx.fillText(`${pct}%`, 26, 224);
  ctx.restore();

  // Mini vitals telemetry bars next to percentage
  const barsX = 212;
  const barLabels = ["O2", "CRYO", "SYNC"];
  const barVals = [0.92, 0.84 + 0.08 * Math.sin(t * 1.6), Math.max(0.18, progress)];
  barLabels.forEach((lbl, idx) => {
    const by = 174 + idx * 20;
    ctx.fillStyle = "rgba(145, 232, 255, 0.78)";
    ctx.font = "bold 12px monospace";
    ctx.fillText(lbl, barsX, by + 10);

    ctx.fillStyle = "rgba(30, 110, 165, 0.42)";
    ctx.fillRect(barsX + 44, by + 1, 80, 10);

    ctx.fillStyle = "#4de4ff";
    ctx.fillRect(barsX + 44, by + 1, 80 * barVals[idx]!, 10);
  });

  // Right-side anatomical scan box
  ctx.strokeStyle = "rgba(80, 218, 255, 0.45)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(360, 48, 134, 194);
  drawAnatomicalFigure(ctx, 427, 64, 1.32, t);
};

/** Left & right flanking background biometric HUD monitors (matching upper monitors in image). */
const drawSideMonitorHud = (
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  _progress: number,
  variant: "body" | "radar",
) => {
  ctx.fillStyle = "rgba(4, 18, 32, 0.88)";
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = "rgba(80, 224, 255, 0.78)";
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  // Corner accent ticks
  ctx.fillStyle = "#b8f6ff";
  ctx.fillRect(4, 4, 24, 5);
  ctx.fillRect(w - 28, 4, 24, 5);
  ctx.fillRect(4, h - 9, 24, 5);
  ctx.fillRect(w - 28, h - 9, 24, 5);

  if (variant === "body") {
    ctx.fillStyle = "rgba(160, 240, 255, 0.88)";
    ctx.font = "bold 15px monospace";
    ctx.fillText("BIO-SCAN // ACTIVE", 18, 28);
    drawAnatomicalFigure(ctx, w * 0.34, 42, 1.35, t);

    // Side data readouts
    ctx.fillStyle = "rgba(120, 228, 255, 0.78)";
    ctx.font = "12px monospace";
    const lines = ["HR: 64 BPM", "TEMP: 4.2°C", "NEURAL: OK", "POD: LOCKED"];
    lines.forEach((line, idx) => {
      ctx.fillText(line, w * 0.56, 68 + idx * 28);
      ctx.fillStyle = "rgba(65, 210, 255, 0.45)";
      ctx.fillRect(w * 0.56, 74 + idx * 28, 86 * (0.65 + 0.3 * Math.sin(t * 1.4 + idx)), 4);
      ctx.fillStyle = "rgba(120, 228, 255, 0.78)";
    });
  } else {
    ctx.fillStyle = "rgba(160, 240, 255, 0.88)";
    ctx.font = "bold 15px monospace";
    ctx.fillText("CRYO TELEMETRY", 18, 28);

    const cx = w * 0.34;
    const cy = h * 0.56;
    for (const r of [24, 44, 62]) {
      ctx.strokeStyle = "rgba(75, 218, 255, 0.45)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Rotating radar sweep arc
    const ang = t * 1.4;
    ctx.strokeStyle = "#b5f8ff";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, 52, ang, ang + 1.1);
    ctx.stroke();

    // Right waveform bars
    for (let i = 0; i < 6; i++) {
      const val = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(t * 2.1 + i * 1.3));
      const bx = w * 0.60 + i * 16;
      const bh = 90 * val;
      ctx.fillStyle = "rgba(72, 220, 255, 0.75)";
      ctx.fillRect(bx, h - 34 - bh, 10, bh);
    }
  }
};

// ---------------------------------------------------------------------------
// 3D Geometry Builders
// ---------------------------------------------------------------------------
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

const torusRing = (radius: number, tube: number, y: number, mat: FadeMat | ShaderMaterial, order = 26) => {
  const mesh = new Mesh(new TorusGeometry(radius, tube, 12, 128), mat);
  mesh.rotation.x = Math.PI / 2;
  mesh.position.y = y;
  mesh.renderOrder = order;
  return mesh;
};

/** Crystal-clear cryo-glass containment cylinder with bright top/bottom LED halo rings & sleek side struts. */
const createGlassTube = (): Group => {
  const g = new Group();
  g.name = "cryo-glass-tube";

  // Main outer glass cylinder
  const shell = new Mesh(new CylinderGeometry(TUBE_R, TUBE_R, TUBE_H, 72, 1, true), createCryoGlassMaterial());
  shell.position.y = TUBE_MID;
  shell.renderOrder = 22;
  g.add(shell);

  // Inner faint glass refraction wall for thick cryo-cylinder depth
  const innerShell = new Mesh(
    new CylinderGeometry(TUBE_R * 0.96, TUBE_R * 0.96, TUBE_H, 64, 1, true),
    glowMat(DEEP_CYAN, 0.04),
  );
  innerShell.position.y = TUBE_MID;
  innerShell.renderOrder = 21;
  g.add(innerShell);

  // Iconic bright glowing white-cyan circular LED halo rings at TOP & BOTTOM inside the glass!
  g.add(torusRing(TUBE_R * 0.92, 0.036, HALO_Y - 0.02, glowMat(ICE_WHITE, 1.0), 28));
  g.add(torusRing(TUBE_R * 0.92, 0.075, HALO_Y - 0.02, glowMat(CRYO_CYAN, 0.55), 27));
  g.add(torusRing(TUBE_R * 0.72, 0.018, HALO_Y + 0.02, glowMat(CRYO_CYAN, 0.75), 27));

  g.add(torusRing(TUBE_R * 0.93, 0.034, FLOOR_Y + 0.04, glowMat(ICE_WHITE, 0.98), 28));
  g.add(torusRing(TUBE_R * 0.93, 0.072, FLOOR_Y + 0.04, glowMat(CRYO_CYAN, 0.58), 27));

  // 4 sleek brushed-chrome & gunmetal vertical containment struts placed on sides/back (front stays clear!)
  const strutMetal = createCryoMetalMaterial("gunmetal");
  const chromeCollar = createCryoMetalMaterial("chrome");
  const stripMat = glowMat(CRYO_CYAN, 0.85);
  const strutAngles = [0.42 * Math.PI, -0.42 * Math.PI, 0.76 * Math.PI, -0.76 * Math.PI];

  for (const ang of strutAngles) {
    const sx = Math.sin(ang);
    const sz = Math.cos(ang);
    const r = TUBE_R + 0.045;

    const strut = new Mesh(new CylinderGeometry(0.042, 0.042, TUBE_H, 14), strutMetal);
    strut.position.set(sx * r, TUBE_MID, sz * r);
    strut.renderOrder = 23;
    g.add(strut);

    // Thin inner glowing cyan LED strip facing inward
    const strip = new Mesh(new CylinderGeometry(0.011, 0.011, TUBE_H * 0.94, 8), stripMat);
    strip.position.set(sx * (TUBE_R - 0.01), TUBE_MID, sz * (TUBE_R - 0.01));
    strip.renderOrder = 24;
    g.add(strip);

    // Metallic clamp collars along each vertical strut
    for (const cy of [FLOOR_Y + 0.55, TUBE_MID, HALO_Y - 0.55]) {
      const clamp = new Mesh(new CylinderGeometry(0.062, 0.062, 0.09, 14), chromeCollar);
      clamp.position.set(sx * r, cy, sz * r);
      clamp.renderOrder = 24;
      g.add(clamp);
    }
  }

  // Heavy machined metallic rings clamping top & bottom of the glass tube
  g.add(torusRing(TUBE_R + 0.035, 0.065, TUBE_TOP, chromeCollar, 26));
  g.add(torusRing(TUBE_R + 0.035, 0.065, TUBE_BOT, chromeCollar, 26));

  return g;
};

/** Heavy industrial sci-fi metallic cryo top cap with glowing LED vents & curved conduit pipes. */
const createTopCap = (): Group => {
  const g = new Group();
  g.name = "cryo-top-cap";

  const titanium = createCryoMetalMaterial("titanium");
  const gunmetal = createCryoMetalMaterial("gunmetal");
  const chrome = createCryoMetalMaterial("chrome");

  // Lower beveled clamping ring
  const flangeY = TUBE_TOP + 0.14;
  const lowerFlange = new Mesh(new CylinderGeometry(1.36, 1.48, 0.28, 72), gunmetal);
  lowerFlange.position.y = flangeY;
  lowerFlange.renderOrder = 26;
  g.add(lowerFlange);

  // Brushed titanium mechanical collar band
  const midBand = new Mesh(new CylinderGeometry(1.42, 1.44, 0.16, 72), titanium);
  midBand.position.y = flangeY + 0.22;
  midBand.renderOrder = 26;
  g.add(midBand);

  // Glowing segmented cyan status ring vents around the upper housing
  g.add(torusRing(1.43, 0.022, flangeY + 0.08, glowMat(CRYO_CYAN, 0.95), 27));
  g.add(torusRing(1.38, 0.018, flangeY + 0.31, glowMat(ICE_WHITE, 0.9), 27));

  // Upper heavy cryo manifold drum
  const upperDrum = new Mesh(new CylinderGeometry(1.22, 1.32, 0.56, 64), gunmetal);
  upperDrum.position.y = flangeY + 0.56;
  upperDrum.renderOrder = 26;
  g.add(upperDrum);

  const crownRim = new Mesh(new CylinderGeometry(1.26, 1.26, 0.10, 64), chrome);
  crownRim.position.y = flangeY + 0.84;
  crownRim.renderOrder = 26;
  g.add(crownRim);

  // Symmetrical curved heavy metallic cryo-conduit pipes sweeping out from left & right sides!
  for (const s of [-1, 1]) {
    const curve = new CatmullRomCurve3([
      new Vector3(s * 1.18, flangeY + 0.08, 0.0),
      new Vector3(s * 1.62, flangeY + 0.12, 0.02),
      new Vector3(s * 1.78, flangeY + 0.42, 0.0),
      new Vector3(s * 1.66, flangeY + 0.82, -0.04),
      new Vector3(s * 1.24, flangeY + 0.94, -0.06),
    ]);
    const pipe = new Mesh(new TubeGeometry(curve, 28, 0.068, 12, false), chrome);
    pipe.renderOrder = 25;
    g.add(pipe);

    // Glowing cyan valve ring on each pipe elbow
    const valve = new Mesh(new TorusGeometry(0.082, 0.018, 8, 24), glowMat(CRYO_CYAN, 0.95));
    valve.position.set(s * 1.75, flangeY + 0.40, 0.0);
    valve.rotation.x = Math.PI / 2;
    valve.renderOrder = 27;
    g.add(valve);
  }

  // Dark recessed inner ceiling disc above the glowing white-cyan top LED halo
  const recessGeo = new CircleGeometry(TUBE_R * 0.97, 64);
  recessGeo.rotateX(Math.PI / 2);
  const recess = new Mesh(recessGeo, gunmetal);
  recess.position.y = HALO_Y + 0.06;
  recess.renderOrder = 24;
  g.add(recess);

  // Subtle glowing radial light disc inside the ceiling halo
  const ceilingGlow = flatRing(0.12, TUBE_R * 0.90, HALO_Y + 0.03, CRYO_CYAN, 0.22, 25);
  g.add(ceilingGlow);

  return g;
};

/** Sleek brushed titanium-white tiered cryo pedestal with live curved diagnostic console screen! */
const createBase = (): Group => {
  const g = new Group();
  g.name = "cryo-base-pedestal";

  const titanium = createCryoMetalMaterial("titanium");
  const gunmetal = createCryoMetalMaterial("gunmetal");
  const chrome = createCryoMetalMaterial("chrome");

  // Bottom wide metallic floor foundation
  const tier1 = new Mesh(new CylinderGeometry(1.92, 2.04, 0.16, 84), titanium);
  tier1.position.y = FLOOR_Y - 0.82;
  tier1.renderOrder = 20;
  g.add(tier1);
  g.add(torusRing(1.96, 0.022, FLOOR_Y - 0.74, glowMat(CRYO_CYAN, 0.85), 26));

  // Recessed dark mechanical skirt
  const skirt = new Mesh(new CylinderGeometry(1.80, 1.88, 0.14, 72), gunmetal);
  skirt.position.y = FLOOR_Y - 0.67;
  skirt.renderOrder = 20;
  g.add(skirt);

  // Main sloped titanium-white console drum (matching the iconic medical cryo base in image!)
  const consoleDrum = new Mesh(new CylinderGeometry(1.42, 1.74, 0.56, 84), titanium);
  consoleDrum.position.y = FLOOR_Y - 0.34;
  consoleDrum.renderOrder = 21;
  g.add(consoleDrum);

  // Sleek chrome collar trims framing top & bottom of the console housing
  g.add(torusRing(1.74, 0.026, FLOOR_Y - 0.61, chrome, 25));
  g.add(torusRing(1.43, 0.028, FLOOR_Y - 0.06, chrome, 25));
  g.add(torusRing(1.46, 0.016, FLOOR_Y - 0.04, glowMat(CRYO_CYAN, 0.92), 26));

  // Upper dark emitter bed right below the glass floor
  const emitterBed = new Mesh(new CylinderGeometry(1.26, 1.36, 0.08, 72), gunmetal);
  emitterBed.position.y = FLOOR_Y - 0.02;
  emitterBed.renderOrder = 22;
  g.add(emitterBed);

  // Luminous radial underwater cryo-emitter pool right beneath the avatar
  const coreGeo = new PlaneGeometry(2.42, 2.42);
  coreGeo.rotateX(-Math.PI / 2);
  const coreMat = glowMat(0xffffff, 0.95);
  coreMat.map = getFloorPoolTexture();
  const core = new Mesh(coreGeo, coreMat);
  core.position.y = FLOOR_Y + 0.025;
  core.renderOrder = 26;
  g.add(core);
  rotatingMeshes.push({ mesh: core, speed: 0.15 });

  // Outer floor light reflection halo ring around the base
  g.add(flatRing(1.94, 2.45, FLOOR_Y - 0.89, CRYO_CYAN, 0.16, 19));

  // --- LIVE CURVED FRONT DIAGNOSTIC CONSOLE SCREEN (ECG + Anatomical Scan + Live %) ---
  const screenW = 512;
  const screenH = 256;
  const { canvas, ctx } = newCanvas(screenW, screenH);
  const screenTex = makeTexture(canvas);
  if (ctx) {
    drawPedestalConsoleHud(ctx, screenW, screenH, 0, 0);
    screenTex.needsUpdate = true;
    hudPanels.push({ ctx, tex: screenTex, w: screenW, h: screenH, draw: drawPedestalConsoleHud });
  }

  // Dark recessed console bezel curving along the front arc of the sloped pedestal
  const arcLen = 0.78;
  const bezelGeo = new CylinderGeometry(1.49, 1.76, 0.47, 32, 1, true, -arcLen * 0.5, arcLen);
  const bezel = new Mesh(bezelGeo, gunmetal);
  bezel.position.y = FLOOR_Y - 0.34;
  bezel.renderOrder = 23;
  g.add(bezel);

  // Glowing live diagnostic glass screen nested snugly inside the bezel
  const screenArc = 0.68;
  const screenGeo = new CylinderGeometry(1.515, 1.78, 0.41, 32, 1, true, -screenArc * 0.5, screenArc);
  const screenMat = trackFade(
    new MeshBasicMaterial({
      map: screenTex,
      transparent: true,
      side: DoubleSide,
    }),
    0.98,
  );
  const screenMesh = new Mesh(screenGeo, screenMat);
  screenMesh.position.y = FLOOR_Y - 0.34;
  screenMesh.renderOrder = 27;
  g.add(screenMesh);

  // Flanking glowing cyan indicator button strips on left & right of the console screen
  for (const s of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      const ang = s * (0.46 + k * 0.11);
      const r = 1.62;
      const led = new Mesh(new PlaneGeometry(0.11, 0.055), glowMat(k === 0 ? ICE_WHITE : CRYO_CYAN, 0.92));
      led.position.set(Math.sin(ang) * r, FLOOR_Y - 0.30, Math.cos(ang) * r);
      led.rotation.y = ang;
      led.rotation.x = -0.42;
      led.renderOrder = 27;
      g.add(led);
    }
  }

  return g;
};

/** Subtle flanking holographic biometric displays framing the upper left & right of the cryo pod. */
const createFlankingMonitors = (): Group => {
  const g = new Group();
  g.name = "cryo-side-monitors";

  const configs: { x: number; y: number; z: number; rotY: number; variant: "body" | "radar" }[] = [
    { x: -2.42, y: 3.35, z: -0.95, rotY: 0.38, variant: "body" },
    { x: 2.42, y: 3.35, z: -0.95, rotY: -0.38, variant: "radar" },
  ];

  for (const cfg of configs) {
    const w = 320;
    const h = 220;
    const { canvas, ctx } = newCanvas(w, h);
    const tex = makeTexture(canvas);
    if (ctx) {
      const drawFn = (c: CanvasRenderingContext2D, cw: number, ch: number, t: number, p: number) =>
        drawSideMonitorHud(c, cw, ch, t, p, cfg.variant);
      drawFn(ctx, w, h, 0, 0);
      tex.needsUpdate = true;
      hudPanels.push({ ctx, tex, w, h, draw: drawFn });
    }

    const mat = trackFade(
      new MeshBasicMaterial({
        map: tex,
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
        side: DoubleSide,
      }),
      0.52,
    );

    const panel = new Mesh(new PlaneGeometry(1.45, 1.0), mat);
    panel.position.set(cfg.x, cfg.y, cfg.z);
    panel.rotation.y = cfg.rotY;
    panel.renderOrder = 20;
    g.add(panel);
  }

  return g;
};

/** Subtle cryo-scan light ring travelling smoothly up the inside of the glass cylinder. */
const createScanElements = (): Group => {
  const g = new Group();
  g.name = "scan-elements";

  scanMat = new MeshBasicMaterial({
    color: ICE_WHITE,
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  scanRing = new Mesh(new TorusGeometry(TUBE_R * 0.94, 0.010, 8, 128), scanMat);
  scanRing.rotation.x = Math.PI / 2;
  scanRing.renderOrder = 27;
  g.add(scanRing);

  return g;
};

/** Subtle icy atmospheric dust motes outside the cryo pod. */
const createAmbientMotes = (): Points => {
  const count = 90;
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const palette = [new Color(0x88eeff), new Color(0x3bc8ff), new Color(0xe8fbff)];

  for (let i = 0; i < count; i++) {
    const a = rnd(i * 1.1) * Math.PI * 2;
    const r = 1.65 + rnd(i * 2.2) * 2.8;
    pos[i * 3] = Math.cos(a) * r;
    pos[i * 3 + 1] = FLOOR_Y + rnd(i * 3.3) * 5.0;
    pos[i * 3 + 2] = Math.sin(a) * r - 0.5;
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
      size: 0.055,
      map: getDotTexture(),
      vertexColors: true,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    }),
    0.55,
  );

  const p = new Points(geo, mat);
  p.renderOrder = 19;
  p.name = "cryo-ambient-motes";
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
  lastPanelDraw = -1;

  rootGroup = new Group();
  rootGroup.name = "cryo-hologram-chamber";
  rootGroup.scale.setScalar(CHAMBER_SCALE);
  rootGroup.position.set(0, CENTER_Y * (1 - CHAMBER_SCALE), 0);

  ambientMotes = createAmbientMotes();
  rootGroup.add(ambientMotes);
  rootGroup.add(createBase());
  rootGroup.add(createGlassTube());
  rootGroup.add(createCryoBubbles());
  rootGroup.add(createTopCap());
  rootGroup.add(createFlankingMonitors());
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
  const progress = aboutProgress.value;
  const opacity = Math.min(1, sceneWeightsInOut.about.in * (0.68 + 0.32 * progress));

  for (const r of rotatingMeshes) {
    r.mesh.rotation.y = time * r.speed;
  }

  for (const mat of fadeMaterials) {
    const ph = mat.userData.pulsePhase as number | undefined;
    const pulse = ph !== undefined ? 0.75 + 0.25 * Math.sin(time * 2.4 + ph) : 1;
    mat.opacity = (mat.userData.baseOpacity as number) * opacity * pulse;
  }

  for (const m of shaderMats) {
    if (m.uniforms.uTime) m.uniforms.uTime.value = time;
    if (m.uniforms.uOpacity) m.uniforms.uOpacity.value = opacity;
  }

  // Smooth scanning ring travelling up the cryo cylinder
  if (scanRing && scanMat) {
    const ph = (time * 0.16) % 1;
    scanRing.position.y = FLOOR_Y + 0.14 + ph * (HALO_Y - FLOOR_Y - 0.24);
    scanMat.opacity = 0.65 * opacity * Math.sin(Math.PI * ph);
  }

  if (ambientMotes) {
    ambientMotes.rotation.y = time * 0.018;
    ambientMotes.position.y = Math.sin(time * 0.35) * 0.06;
  }

  // Redraw animated medical console & flanking biometric HUDs at ~15fps
  if (time - lastPanelDraw >= 1 / 15) {
    lastPanelDraw = time;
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
  scanMat?.dispose();
  ownedTextures.forEach((t) => t.dispose());

  rootGroup?.removeFromParent();
  rootGroup?.clear();

  fadeMaterials = [];
  shaderMats = [];
  rotatingMeshes = [];
  ownedTextures = [];
  hudPanels = [];
  ambientMotes = null;
  scanRing = null;
  scanMat = null;
  floorPoolTex = null;
  bubbleTex = null;
  dotTex = null;
  lastPanelDraw = -1;
  rootGroup = null;
};

export const labChamber = { init, destroy };

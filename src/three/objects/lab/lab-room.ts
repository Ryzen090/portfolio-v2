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
  LinearSRGBColorSpace,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  ShaderMaterial,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  TubeGeometry,
  Vector3,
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
let ownedTextures: CanvasTexture[] = [];
let submarineGroup: Group | null = null;
let fishList: { mesh: Mesh; baseX: number; baseY: number; speed: number; range: number; dir: number }[] = [];
let lastHudDraw = -1;

type MonitorHud = {
  ctx: CanvasRenderingContext2D;
  tex: CanvasTexture;
  w: number;
  h: number;
  variant: "wave" | "bars" | "data";
};
let monitorHuds: MonitorHud[] = [];

const FLOOR_Y = -0.52;
const BACK_Z = -5.2;

const newCanvas = (w: number, h: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  return { canvas, ctx: canvas.getContext("2d") };
};

const makeTexture = (canvas: HTMLCanvasElement): CanvasTexture => {
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = LinearSRGBColorSpace;
  ownedTextures.push(tex);
  return tex;
};

// ---------------------------------------------------------------------------
// Shaders: Industrial Robotics Bay Steel + Animated Underwater Ocean Panorama
// ---------------------------------------------------------------------------
const createBaySteelMaterial = (
  baseHex: string,
  highlightHex: string,
  shadowHex: string,
  oceanRimStr = 0.55,
): ShaderMaterial => {
  const m = new ShaderMaterial({
    transparent: false,
    uniforms: {
      uBase: { value: new Color(baseHex) },
      uHighlight: { value: new Color(highlightHex) },
      uShadow: { value: new Color(shadowHex) },
      uFogColor: { value: new Color("#091622") },
      uOceanRimStr: { value: oceanRimStr },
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
      uniform float uTime;

      void main() {
        vec3 N = normalize(vNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);

        // Cool blue-teal ocean backlight streaming through the rear observatory window!
        vec3 oceanDir = normalize(vec3(0.0, 0.35, -0.94));
        vec3 topDir = normalize(vec3(0.2, 0.92, 0.35));

        float ndlTop = smoothstep(-0.35, 1.0, dot(N, topDir));
        float ndlOcean = clamp(dot(N, -oceanDir) * 0.65 + 0.35, 0.0, 1.0);
        float fresnel = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.3);

        // Industrial riveted panel grid lines
        float seamX = smoothstep(0.955, 0.992, abs(sin(vWorldPos.x * 1.6)));
        float seamY = smoothstep(0.955, 0.992, abs(sin(vWorldPos.y * 1.9)));
        float seam = max(seamX, seamY) * 0.22;

        vec3 col = mix(uShadow, uBase, ndlTop * 0.78);

        // Subtle underwater caustic ripple cast onto lab interior steel
        float caustic = 0.92 + 0.08 * sin(uTime * 1.5 + vWorldPos.x * 1.3 + vWorldPos.y * 0.9);
        vec3 oceanLight = vec3(0.16, 0.64, 0.88) * (fresnel * uOceanRimStr + ndlOcean * 0.16) * caustic;

        vec3 H = normalize(topDir + V);
        float spec = pow(clamp(dot(N, H), 0.0, 1.0), 24.0) * 0.28;

        col = col * (1.0 - seam) + oceanLight + uHighlight * spec;

        float depth = length(vViewPos);
        float fog = smoothstep(11.0, 26.0, depth);
        col = mix(col, uFogColor, fog * 0.62);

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
// Live Animated Side Wall Telemetry Monitors (matching left & right edges!)
// ---------------------------------------------------------------------------
const drawMonitorCanvas = (
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  variant: "wave" | "bars" | "data",
) => {
  ctx.fillStyle = "#061b2e";
  ctx.fillRect(0, 0, w, h);

  // Subtle grid
  ctx.strokeStyle = "rgba(70, 215, 255, 0.16)";
  ctx.lineWidth = 1;
  for (let x = 24; x < w; x += 24) {
    ctx.beginPath();
    ctx.moveTo(x, 8);
    ctx.lineTo(x, h - 8);
    ctx.stroke();
  }
  for (let y = 24; y < h; y += 24) {
    ctx.beginPath();
    ctx.moveTo(8, y);
    ctx.lineTo(w - 8, y);
    ctx.stroke();
  }

  ctx.strokeStyle = "#48dcff";
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  if (variant === "wave") {
    ctx.fillStyle = "#9ef2ff";
    ctx.font = "bold 14px monospace";
    ctx.fillText("NEURAL SYNC // LIVE", 14, 24);

    ctx.strokeStyle = "#5eeeff";
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i <= 50; i++) {
      const u = i / 50;
      const x = 14 + u * (w - 28);
      const y = h * 0.58 + Math.sin(u * 14 - t * 2.8) * 24 + Math.cos(u * 27 + t * 1.9) * 10;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  } else if (variant === "bars") {
    ctx.fillStyle = "#9ef2ff";
    ctx.font = "bold 14px monospace";
    ctx.fillText("HYDRAULIC PRESSURE", 14, 24);

    const barCount = 9;
    const bw = (w - 36) / barCount;
    for (let i = 0; i < barCount; i++) {
      const val = 0.25 + 0.65 * (0.5 + 0.5 * Math.sin(t * 2.1 + i * 0.85));
      const bh = (h - 52) * val;
      ctx.fillStyle = i % 4 === 0 ? "#7cf5ff" : "#2ec8f8";
      ctx.fillRect(18 + i * bw, h - 16 - bh, bw - 6, bh);
    }
  } else {
    ctx.fillStyle = "#9ef2ff";
    ctx.font = "bold 14px monospace";
    ctx.fillText("DEPTH: 1,420M // OK", 14, 24);
    for (let i = 0; i < 6; i++) {
      const lw = 55 + ((i * 43 + Math.floor(t * 6)) % 120);
      ctx.fillStyle = i % 2 === 0 ? "rgba(85, 228, 255, 0.82)" : "rgba(180, 248, 255, 0.62)";
      ctx.fillRect(16, 40 + i * 20, Math.min(w - 32, lw), 8);
    }
  }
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
    const port = new Mesh(new PlaneGeometry(0.16, 0.10), windowGlowCyan);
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

  // 4. Animated Swimming Silhouette Fish gliding across the blue water!
  const fishMat = makeBasic(0x3ad4ff, 0.65, true);
  const fishSpecs = [
    { x: -3.2, y: 2.75, speed: 0.28, range: 2.8, dir: 1, s: 0.22 },
    { x: -2.4, y: 2.52, speed: 0.32, range: 3.1, dir: 1, s: 0.16 },
    { x: 2.2, y: 2.15, speed: 0.22, range: 2.4, dir: -1, s: 0.18 },
    { x: 0.8, y: 3.65, speed: 0.19, range: 2.6, dir: -1, s: 0.15 },
  ];
  for (const fs of fishSpecs) {
    const fShape = new Shape();
    fShape.moveTo(0.8, 0);
    fShape.quadraticCurveTo(0.1, 0.35, -0.45, 0.08);
    fShape.lineTo(-0.85, 0.32);
    fShape.lineTo(-0.7, 0);
    fShape.lineTo(-0.85, -0.32);
    fShape.lineTo(-0.45, -0.08);
    fShape.quadraticCurveTo(0.1, -0.35, 0.8, 0);
    const fMesh = new Mesh(new ShapeGeometry(fShape), fishMat);
    fMesh.scale.set(fs.s * fs.dir, fs.s, 1);
    fMesh.position.set(fs.x, fs.y, BACK_Z - 1.35);
    g.add(fMesh);
    fishList.push({ mesh: fMesh, baseX: fs.x, baseY: fs.y, speed: fs.speed, range: fs.range, dir: fs.dir });
  }

  // 5. Heavy Armored Bulkhead Wall with HUGE CHAMFERED OCTAGONAL WINDOW CUTOUT!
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

  // Heavy recessed steel bezel framing the chamfered window edge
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
  const windowGlowEdge = makeBasic(0x52dcff, 0.45, true);
  for (let i = 0; i < bezelPts.length; i++) {
    const a = bezelPts[i]!;
    const b = bezelPts[(i + 1) % bezelPts.length]!;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);

    const frameBar = new Mesh(new BoxGeometry(len + 0.16, 0.24, 0.58), trimSteel);
    frameBar.position.set((a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, BACK_Z + 0.12);
    frameBar.rotation.z = ang;
    g.add(frameBar);

    const rimLine = new Mesh(new BoxGeometry(len, 0.035, 0.04), windowGlowEdge);
    rimLine.position.set((a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, BACK_Z + 0.42);
    rimLine.rotation.z = ang;
    g.add(rimLine);
  }

  // Heavy upper mechanical vents & industrial pipes along top bulkhead above window
  for (const s of [-1, 1]) {
    const ventBox = new Mesh(new BoxGeometry(2.2, 0.85, 0.45), darkSteel);
    ventBox.position.set(s * 3.8, 6.45, BACK_Z + 0.25);
    g.add(ventBox);

    const upperPipe = new Mesh(new CylinderGeometry(0.14, 0.14, 5.2, 12), trimSteel);
    upperPipe.rotation.z = Math.PI / 2;
    upperPipe.position.set(s * 3.6, 7.15, BACK_Z + 0.55);
    g.add(upperPipe);
  }

  // Side walls closing off left & right flanks
  for (const s of [-1, 1]) {
    const sideWall = new Mesh(new PlaneGeometry(12.5, 9.8), wallSteel);
    sideWall.position.set(s * 7.8, 3.6, 0.5);
    sideWall.rotation.y = -s * (Math.PI / 2);
    g.add(sideWall);
  }

  return g;
};

/** Left & right stacked glowing cyan telemetry monitor bays (matching left/right borders of image!). */
const buildFlankingMonitorStacks = (darkSteel: ShaderMaterial): Group => {
  const g = new Group();
  g.name = "bay-monitor-stacks";

  const specs: { x: number; y: number; z: number; rotY: number; w: number; h: number; variant: "wave" | "bars" | "data" }[] = [
    // Left stack (top waveform, mid bar chart, bottom data)
    { x: -4.55, y: 3.15, z: -1.4, rotY: 0.46, w: 1.55, h: 0.96, variant: "wave" },
    { x: -4.65, y: 1.98, z: -1.2, rotY: 0.44, w: 1.48, h: 1.12, variant: "bars" },
    { x: -4.65, y: 0.82, z: -1.1, rotY: 0.44, w: 1.42, h: 0.88, variant: "data" },
    // Right stack (top data, mid bar chart)
    { x: 4.55, y: 3.15, z: -1.4, rotY: -0.46, w: 1.55, h: 0.96, variant: "data" },
    { x: 4.65, y: 1.98, z: -1.2, rotY: -0.44, w: 1.48, h: 1.12, variant: "bars" },
  ];

  for (const sp of specs) {
    const cw = 256;
    const ch = 176;
    const { canvas, ctx } = newCanvas(cw, ch);
    const tex = makeTexture(canvas);
    if (ctx) {
      drawMonitorCanvas(ctx, cw, ch, 0, sp.variant);
      tex.needsUpdate = true;
      monitorHuds.push({ ctx, tex, w: cw, h: ch, variant: sp.variant });
    }

    const holder = new Group();
    holder.position.set(sp.x, sp.y, sp.z);
    holder.rotation.y = sp.rotY;

    const frame = new Mesh(new BoxGeometry(sp.w + 0.14, sp.h + 0.14, 0.12), darkSteel);
    holder.add(frame);

    const screenMat = new MeshBasicMaterial({ map: tex });
    basicMats.push(screenMat);
    const screen = new Mesh(new PlaneGeometry(sp.w, sp.h), screenMat);
    screen.position.z = 0.068;
    holder.add(screen);

    g.add(holder);
  }

  return g;
};

/** Industrial lab deck with glossy ocean-reflecting puddles, trailing cables & equipment crates. */
const buildFloorDetails = (darkSteel: ShaderMaterial, trimSteel: ShaderMaterial): Group => {
  const g = new Group();
  g.name = "bay-floor-details";

  // Dark steel floor slab under the robotics bay
  const floorDeck = new Mesh(new PlaneGeometry(18, 14), darkSteel);
  floorDeck.rotation.x = -Math.PI / 2;
  floorDeck.position.set(0, FLOOR_Y, 0.2);
  g.add(floorDeck);

  // Subtle glossy ocean-blue reflecting puddles on the wet metal floor (iconic detail from image!)
  const puddleMat = makeBasic(0x42b4e6, 0.34, true);
  const puddles: [number, number, number, number][] = [
    [-2.5, 2.4, 0.72, 0.38],
    [-3.6, 1.3, 0.55, 0.28],
    [1.8, 2.1, 0.65, 0.30],
    [3.1, 1.0, 0.48, 0.26],
  ];
  for (const [px, pz, sx, sz] of puddles) {
    const p = new Mesh(new CircleGeometry(1, 20), puddleMat);
    p.rotation.x = -Math.PI / 2;
    p.scale.set(sx, sz, 1);
    p.position.set(px, FLOOR_Y + 0.015, pz);
    g.add(p);
  }

  // Heavy industrial floor cables snaking across the steel deck
  const cableDark = makeBasic(0x121d28);
  const cableRust = makeBasic(0x6b322d);
  const floorCables: { pts: [number, number, number][]; mat: MeshBasicMaterial; r: number }[] = [
    {
      pts: [
        [0.55, FLOOR_Y + 0.04, 1.35],
        [0.95, FLOOR_Y + 0.03, 2.2],
        [2.4, FLOOR_Y + 0.03, 2.6],
        [4.5, FLOOR_Y + 0.03, 2.3],
      ],
      mat: cableRust,
      r: 0.032,
    },
    {
      pts: [
        [0.75, FLOOR_Y + 0.04, 1.35],
        [1.3, FLOOR_Y + 0.03, 2.45],
        [3.0, FLOOR_Y + 0.03, 2.9],
        [5.0, FLOOR_Y + 0.03, 2.7],
      ],
      mat: cableDark,
      r: 0.038,
    },
    {
      pts: [
        [-0.65, FLOOR_Y + 0.04, 1.35],
        [-1.35, FLOOR_Y + 0.03, 2.15],
        [-2.85, FLOOR_Y + 0.03, 2.35],
        [-4.8, FLOOR_Y + 0.03, 1.9],
      ],
      mat: cableDark,
      r: 0.036,
    },
  ];
  for (const fc of floorCables) {
    const curve = new CatmullRomCurve3(fc.pts.map(([x, y, z]) => new Vector3(x, y, z)));
    g.add(new Mesh(new TubeGeometry(curve, 22, fc.r, 7, false), fc.mat));
  }

  // Industrial equipment crates / consoles framing lower-left & lower-right foreground corners
  const crateL = new Mesh(new BoxGeometry(1.15, 0.72, 0.95), trimSteel);
  crateL.position.set(-4.1, FLOOR_Y + 0.36, 2.5);
  crateL.rotation.y = 0.25;
  g.add(crateL);

  const crateR = new Mesh(new BoxGeometry(1.25, 0.88, 1.05), trimSteel);
  crateR.position.set(4.2, FLOOR_Y + 0.44, 2.4);
  crateR.rotation.y = -0.22;
  g.add(crateR);

  return g;
};

// ---------------------------------------------------------------------------
// Lifecycle
// ---------------------------------------------------------------------------
const init = () => {
  if (roomGroup) return;

  shaderMats = [];
  basicMats = [];
  ownedTextures = [];
  monitorHuds = [];
  fishList = [];
  submarineGroup = null;
  lastHudDraw = -1;

  roomGroup = new Group();
  roomGroup.name = "underwater-robotics-bay";
  roomGroup.visible = false;

  const wallSteel = createBaySteelMaterial("#1b2c3b", "#5c86a6", "#09131c", 0.58);
  const trimSteel = createBaySteelMaterial("#283d4f", "#7aa6c7", "#0f1c28", 0.68);
  const darkSteel = createBaySteelMaterial("#121f2b", "#45637d", "#070f17", 0.42);

  roomGroup.add(buildUnderwaterObservatoryWall(wallSteel, darkSteel, trimSteel));
  roomGroup.add(buildFlankingMonitorStacks(darkSteel));
  roomGroup.add(buildFloorDetails(darkSteel, trimSteel));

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

  // Swim background fish silhouettes peacefully
  for (const f of fishList) {
    const offset = Math.sin(time * f.speed + f.baseX) * f.range;
    f.mesh.position.x = f.baseX + offset;
    f.mesh.position.y = f.baseY + Math.sin(time * (f.speed * 2.2) + f.baseY) * 0.08;
  }

  // Redraw animated side monitor canvases at ~10fps
  if (time - lastHudDraw >= 1 / 10) {
    lastHudDraw = time;
    for (const mh of monitorHuds) {
      drawMonitorCanvas(mh.ctx, mh.w, mh.h, time, mh.variant);
      mh.tex.needsUpdate = true;
    }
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
  ownedTextures.forEach((t) => t.dispose());

  roomGroup?.removeFromParent();
  roomGroup?.clear();

  shaderMats = [];
  basicMats = [];
  ownedTextures = [];
  monitorHuds = [];
  fishList = [];
  submarineGroup = null;
  roomGroup = null;
};

export const labRoom = { init, destroy };

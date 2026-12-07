import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  LinearSRGBColorSpace,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  ShaderMaterial,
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
let serverRackTex: CanvasTexture | null = null;
let serverRackCtx: CanvasRenderingContext2D | null = null;
let lastHudDraw = -1;

const FLOOR_Y = -0.52;
const CEIL_Y = 7.6;
const BACK_Z = -5.4;
const SIDE_X = 7.4;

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
// Self-lit atmospheric sci-fi lab steel shader (catches cyan glow from central pod!)
// ---------------------------------------------------------------------------
const createLabSteelMaterial = (
  baseHex: string,
  highlightHex: string,
  shadowHex: string,
  podGlowStrength = 0.45,
): ShaderMaterial => {
  const m = new ShaderMaterial({
    transparent: false,
    uniforms: {
      uBase: { value: new Color(baseHex) },
      uHighlight: { value: new Color(highlightHex) },
      uShadow: { value: new Color(shadowHex) },
      uFogColor: { value: new Color("#081420") },
      uPodGlowStr: { value: podGlowStrength },
      uPodCenter: { value: new Vector3(0, 2.0, 6.0) },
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
      uniform float uPodGlowStr;
      uniform vec3 uPodCenter;
      uniform float uTime;

      void main() {
        vec3 N = normalize(vNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);

        // Cool overhead lab key light
        vec3 overheadDir = normalize(vec3(0.0, 0.92, 0.38));
        float ndlTop = smoothstep(-0.35, 1.0, dot(N, overheadDir));

        // Central glowing stasis-pod point light radiating cyan-aqua illumination onto the lab room!
        vec3 toPod = uPodCenter - vWorldPos;
        float distPod = length(toPod);
        vec3 podDir = toPod / max(distPod, 0.001);
        float atten = 1.0 / (1.0 + 0.075 * distPod * distPod);
        float ndlPod = clamp(dot(N, podDir) * 0.75 + 0.25, 0.0, 1.0);

        // Subtle industrial panel seam grid in world coordinates
        float seamY = smoothstep(0.95, 0.99, abs(sin(vWorldPos.y * 2.2)));
        float seamX = smoothstep(0.96, 0.995, abs(sin(vWorldPos.x * 1.4)));
        float seam = max(seamY, seamX) * 0.16;

        vec3 col = mix(uShadow, uBase, ndlTop * 0.78);

        // Specular catch from overhead & pod
        vec3 H = normalize(podDir + V);
        float spec = pow(clamp(dot(N, H), 0.0, 1.0), 22.0) * atten * 0.55;

        // Luminous aqua-cyan glow cast by the central liquid stasis pod
        float shimmer = 0.94 + 0.06 * sin(uTime * 1.8 + vWorldPos.y * 1.2);
        vec3 cyanBounce = vec3(0.16, 0.76, 1.0) * (ndlPod * atten * uPodGlowStr * shimmer);

        col = col * (1.0 - seam) + cyanBounce + uHighlight * spec;

        // Soft atmospheric depth fog blending distant walls into moody dark slate-blue
        float depth = length(vViewPos);
        float fog = smoothstep(10.0, 23.0, depth);
        col = mix(col, uFogColor, fog * 0.78);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  shaderMats.push(m);
  return m;
};

const makeEmissive = (hex: number, opacity = 1.0, additive = false): MeshBasicMaterial => {
  const m = new MeshBasicMaterial({
    color: hex,
    transparent: opacity < 1 || additive,
    opacity,
    blending: additive ? AdditiveBlending : undefined,
    depthWrite: !additive,
    side: DoubleSide,
  });
  m.userData.baseOpacity = opacity;
  basicMats.push(m);
  return m;
};

// ---------------------------------------------------------------------------
// Procedural Canvas Textures for Background Server Racks & Lab Workstations
// ---------------------------------------------------------------------------
const drawServerRackLeds = (ctx: CanvasRenderingContext2D, w: number, h: number, t: number) => {
  ctx.fillStyle = "#08121c";
  ctx.fillRect(0, 0, w, h);

  // Rack bays
  const rows = 14;
  const rowH = h / rows;
  for (let r = 0; r < rows; r++) {
    const y = r * rowH + 4;
    ctx.fillStyle = "#102030";
    ctx.fillRect(8, y, w - 16, rowH - 8);

    // Ventilation slits
    ctx.fillStyle = "#050b12";
    ctx.fillRect(14, y + 6, w * 0.45, rowH - 20);

    // Status LEDs (red, amber, green, cyan — matching the left background server rack in reference!)
    const ledColors = ["#ff4444", "#ff9d3b", "#45f59c", "#42dcff"];
    for (let k = 0; k < 4; k++) {
      const hash = Math.sin((r * 7 + k * 13) * 12.9898) * 43758.5453;
      const frac = hash - Math.floor(hash);
      const pulse = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * (1.8 + frac * 4.0) + r * 2.1 + k));
      if (frac > 0.22) {
        const lx = w * 0.66 + k * 13;
        const ly = y + (rowH - 8) * 0.5;
        ctx.fillStyle = ledColors[(r + k) % ledColors.length]!;
        ctx.globalAlpha = pulse;
        ctx.fillRect(lx, ly - 3, 7, 6);
        ctx.globalAlpha = 1.0;
      }
    }
  }
};

const createLabMonitorTexture = (variant: "left" | "right"): CanvasTexture => {
  const w = 256;
  const h = 160;
  const { canvas, ctx } = newCanvas(w, h);
  if (ctx) {
    // Bright icy-cyan glowing lab terminal screen (matching glowing cyan desktop monitors in image!)
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#195e8a");
    g.addColorStop(0.5, "#3bbce8");
    g.addColorStop(1, "#114870");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = "rgba(215, 250, 255, 0.85)";
    ctx.lineWidth = 4;
    ctx.strokeRect(6, 6, w - 12, h - 12);

    ctx.fillStyle = "rgba(220, 252, 255, 0.85)";
    if (variant === "left") {
      for (let i = 0; i < 6; i++) {
        ctx.fillRect(20, 24 + i * 18, 70 + ((i * 37) % 110), 7);
      }
    } else {
      ctx.strokeStyle = "rgba(225, 252, 255, 0.9)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let x = 18; x < w - 18; x += 6) {
        const y = h * 0.52 + Math.sin(x * 0.08) * 26 + Math.cos(x * 0.19) * 10;
        if (x === 18) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.fillRect(20, 20, 90, 8);
      ctx.fillRect(20, h - 32, 130, 8);
    }
  }
  return makeTexture(canvas);
};

// ---------------------------------------------------------------------------
// 3D Lab Room Builders
// ---------------------------------------------------------------------------
const buildWallsAndBulkheads = (
  wallSteel: ShaderMaterial,
  columnSteel: ShaderMaterial,
  darkSteel: ShaderMaterial,
): Group => {
  const g = new Group();
  g.name = "lab-bulkheads";

  const cyanStrip = makeEmissive(0x52e0ff, 0.85, true);
  const softLightStrip = makeEmissive(0xbef4ff, 0.75, true);

  // Back wall
  const backWall = new Mesh(new PlaneGeometry(20, 9.5), wallSteel);
  backWall.position.set(0, 3.6, BACK_Z);
  g.add(backWall);

  // Recessed central alcove behind the stasis pod
  const alcoveFrameL = new Mesh(new BoxGeometry(0.55, 8.6, 0.9), columnSteel);
  alcoveFrameL.position.set(-2.35, 3.6, BACK_Z + 0.35);
  g.add(alcoveFrameL);

  const alcoveFrameR = new Mesh(new BoxGeometry(0.55, 8.6, 0.9), columnSteel);
  alcoveFrameR.position.set(2.35, 3.6, BACK_Z + 0.35);
  g.add(alcoveFrameR);

  // Structural vertical bulkhead columns across back wall
  for (const cx of [-6.6, -4.6, 4.6, 6.6]) {
    const col = new Mesh(new BoxGeometry(0.48, 8.6, 0.65), columnSteel);
    col.position.set(cx, 3.6, BACK_Z + 0.25);
    g.add(col);
  }

  // Horizontal steel girder beams across back wall (mid-level & ceiling soffit)
  for (const by of [2.5, 5.2, 6.8]) {
    const beam = new Mesh(new BoxGeometry(18.0, by === 5.2 ? 0.42 : 0.24, 0.55), darkSteel);
    beam.position.set(0, by, BACK_Z + 0.28);
    g.add(beam);
  }

  // Cool recessed horizontal light strips running along upper lab bulkhead
  const upperLight = new Mesh(new PlaneGeometry(16.0, 0.08), softLightStrip);
  upperLight.position.set(0, 5.48, BACK_Z + 0.57);
  g.add(upperLight);

  const midAccent = new Mesh(new PlaneGeometry(14.0, 0.04), cyanStrip);
  midAccent.position.set(0, 2.66, BACK_Z + 0.57);
  g.add(midAccent);

  // Left & Right side walls with structural ribs & ceiling light strips
  for (const s of [-1, 1]) {
    const sideWall = new Mesh(new PlaneGeometry(12.5, 9.5), wallSteel);
    sideWall.position.set(s * SIDE_X, 3.6, 0.6);
    sideWall.rotation.y = -s * (Math.PI / 2);
    g.add(sideWall);

    for (const cz of [-4.2, -1.8, 0.6, 3.0]) {
      const rib = new Mesh(new BoxGeometry(0.55, 8.6, 0.42), columnSteel);
      rib.position.set(s * (SIDE_X - 0.25), 3.6, cz);
      g.add(rib);
    }

    // Horizontal conduit rail on side walls
    const rail = new Mesh(new BoxGeometry(0.35, 0.28, 11.5), darkSteel);
    rail.position.set(s * (SIDE_X - 0.22), 4.8, 0.5);
    g.add(rail);

    const sideLight = new Mesh(new PlaneGeometry(11.0, 0.07), softLightStrip);
    sideLight.position.set(s * (SIDE_X - 0.42), 5.02, 0.5);
    sideLight.rotation.y = -s * (Math.PI / 2);
    g.add(sideLight);
  }

  // Industrial Ceiling deck with recessed overhead light bays
  const ceiling = new Mesh(new PlaneGeometry(18, 13), darkSteel);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, CEIL_Y, 0.5);
  g.add(ceiling);

  for (const lz of [-3.6, -1.2, 1.4]) {
    const cBeam = new Mesh(new BoxGeometry(16.0, 0.36, 0.45), columnSteel);
    cBeam.position.set(0, CEIL_Y - 0.22, lz);
    g.add(cBeam);
  }

  return g;
};

/** Industrial metal catwalk railings flanking both left & right sides of the cryo pod! */
const buildCatwalkRailings = (railSteel: ShaderMaterial, darkSteel: ShaderMaterial): Group => {
  const g = new Group();
  g.name = "lab-catwalks";

  const railYTop = FLOOR_Y + 1.38;
  const railYMid = FLOOR_Y + 0.78;
  const postH = 1.42;

  for (const s of [-1, 1]) {
    // Raised metal walkway deck on left & right of central pod bay
    const deck = new Mesh(new BoxGeometry(5.2, 0.14, 5.8), darkSteel);
    deck.position.set(s * 4.85, FLOOR_Y + 0.04, -1.2);
    g.add(deck);

    // Front horizontal guardrail facing the camera (X = ±2.35 .. ±7.2 at Z = 0.65)
    const frontLen = 4.9;
    const frontX = s * 4.78;
    const frontZ = 0.65;

    for (const ry of [railYTop, railYMid]) {
      const bar = new Mesh(new CylinderGeometry(0.032, 0.032, frontLen, 10), railSteel);
      bar.rotation.z = Math.PI / 2;
      bar.position.set(frontX, ry, frontZ);
      g.add(bar);
    }

    // Bottom toe kick-plate
    const kick = new Mesh(new BoxGeometry(frontLen, 0.16, 0.04), darkSteel);
    kick.position.set(frontX, FLOOR_Y + 0.16, frontZ);
    g.add(kick);

    // Vertical stanchion posts along front rail
    for (let i = 0; i <= 4; i++) {
      const px = s * (2.35 + i * 1.2);
      const post = new Mesh(new CylinderGeometry(0.036, 0.036, postH, 10), railSteel);
      post.position.set(px, FLOOR_Y + postH * 0.5, frontZ);
      g.add(post);
    }

    // Side return guardrail running back alongside the central pod bay (X = ±2.35, Z = -3.6..0.65)
    const sideLen = 4.25;
    const sideZ = -1.48;
    const sideX = s * 2.35;

    for (const ry of [railYTop, railYMid]) {
      const bar = new Mesh(new CylinderGeometry(0.032, 0.032, sideLen, 10), railSteel);
      bar.rotation.x = Math.PI / 2;
      bar.position.set(sideX, ry, sideZ);
      g.add(bar);
    }

    for (let i = 1; i <= 3; i++) {
      const pz = frontZ - i * 1.35;
      const post = new Mesh(new CylinderGeometry(0.036, 0.036, postH, 10), railSteel);
      post.position.set(sideX, FLOOR_Y + postH * 0.5, pz);
      g.add(post);
    }
  }

  return g;
};

/** Glowing background server racks & cyan lab workstations behind the left & right catwalks. */
const buildLabEquipment = (darkSteel: ShaderMaterial, columnSteel: ShaderMaterial): Group => {
  const g = new Group();
  g.name = "lab-equipment";

  // Animated server rack LED canvas texture
  const sw = 128;
  const sh = 320;
  const { canvas, ctx } = newCanvas(sw, sh);
  serverRackCtx = ctx;
  serverRackTex = makeTexture(canvas);
  if (ctx) {
    drawServerRackLeds(ctx, sw, sh, 0);
    serverRackTex.needsUpdate = true;
  }

  const rackFaceMat = new MeshBasicMaterial({ map: serverRackTex });
  basicMats.push(rackFaceMat);

  const leftMonMat = new MeshBasicMaterial({ map: createLabMonitorTexture("left") });
  const rightMonMat = new MeshBasicMaterial({ map: createLabMonitorTexture("right") });
  basicMats.push(leftMonMat, rightMonMat);

  const redLed = makeEmissive(0xff3838, 0.95, true);
  const amberLed = makeEmissive(0xff9630, 0.95, true);

  for (const s of [-1, 1]) {
    // Tall dark server rack cabinet flanking the back wall
    const rackX = s * 4.35;
    const rackZ = BACK_Z + 1.15;
    const rackBody = new Mesh(new BoxGeometry(1.15, 3.3, 0.85), darkSteel);
    rackBody.position.set(rackX, FLOOR_Y + 1.65, rackZ);
    g.add(rackBody);

    const rackFace = new Mesh(new PlaneGeometry(0.96, 2.95), rackFaceMat);
    rackFace.position.set(rackX, FLOOR_Y + 1.68, rackZ + 0.435);
    g.add(rackFace);

    // Top red/amber indicator beacon on server rack (matches red beacon in left background of image!)
    const beacon = new Mesh(new BoxGeometry(0.18, 0.08, 0.08), s < 0 ? redLed : amberLed);
    beacon.position.set(rackX - s * 0.32, FLOOR_Y + 3.22, rackZ + 0.44);
    g.add(beacon);

    // Glowing lab workstation desk + dual cyan monitor console beside the server rack
    const deskX = s * 3.15;
    const deskZ = BACK_Z + 1.55;
    const desk = new Mesh(new BoxGeometry(1.45, 0.98, 0.78), columnSteel);
    desk.position.set(deskX, FLOOR_Y + 0.49, deskZ);
    g.add(desk);

    const monFrame = new Mesh(new BoxGeometry(1.18, 0.78, 0.08), darkSteel);
    monFrame.position.set(deskX, FLOOR_Y + 1.48, deskZ - 0.12);
    monFrame.rotation.y = -s * 0.18;
    g.add(monFrame);

    const monScreen = new Mesh(new PlaneGeometry(1.06, 0.66), s < 0 ? leftMonMat : rightMonMat);
    monScreen.position.set(deskX + s * 0.01, FLOOR_Y + 1.48, deskZ - 0.07);
    monScreen.rotation.y = -s * 0.18;
    g.add(monScreen);
  }

  return g;
};

/** Overhead industrial steel conduit pipes & sweeping dark cables connecting pod to lab walls. */
const buildOverheadPipesAndCables = (pipeSteel: ShaderMaterial, darkSteel: ShaderMaterial): Group => {
  const g = new Group();
  g.name = "lab-pipes";

  // Horizontal steel pipes across upper back wall
  for (const [py, pz, r] of [
    [5.85, BACK_Z + 0.65, 0.085],
    [6.15, BACK_Z + 0.72, 0.06],
    [4.45, BACK_Z + 0.55, 0.055],
  ] as const) {
    const pipe = new Mesh(new CylinderGeometry(r, r, 16.0, 12), pipeSteel);
    pipe.rotation.z = Math.PI / 2;
    pipe.position.set(0, py, pz);
    g.add(pipe);
  }

  // Sweeping hanging cables arching from the upper pod zone out to the left & right lab bulkheads
  for (const s of [-1, 1]) {
    const c1 = new CatmullRomCurve3([
      new Vector3(s * 1.15, 4.65, -0.15),
      new Vector3(s * 2.45, 4.35, -1.25),
      new Vector3(s * 4.4, 4.85, -3.1),
      new Vector3(s * 6.8, 5.55, -4.4),
    ]);
    g.add(new Mesh(new TubeGeometry(c1, 24, 0.048, 8, false), darkSteel));

    const c2 = new CatmullRomCurve3([
      new Vector3(s * 1.25, 4.3, 0.15),
      new Vector3(s * 2.8, 3.6, -0.6),
      new Vector3(s * 5.2, 4.1, -2.0),
      new Vector3(s * 7.2, 4.75, -2.8),
    ]);
    g.add(new Mesh(new TubeGeometry(c2, 24, 0.032, 8, false), darkSteel));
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
  ownedTextures = [];
  lastHudDraw = -1;

  roomGroup = new Group();
  roomGroup.name = "sci-fi-lab-room";

  const wallSteel = createLabSteelMaterial("#162535", "#4c7394", "#08121c", 0.52);
  const columnSteel = createLabSteelMaterial("#1f3042", "#698fb0", "#0b1622", 0.62);
  const railSteel = createLabSteelMaterial("#3a5168", "#9ec8e8", "#101e2c", 0.78);
  const darkSteel = createLabSteelMaterial("#101a26", "#3d556e", "#050b12", 0.35);

  roomGroup.add(buildWallsAndBulkheads(wallSteel, columnSteel, darkSteel));
  roomGroup.add(buildCatwalkRailings(railSteel, darkSteel));
  roomGroup.add(buildLabEquipment(darkSteel, columnSteel));
  roomGroup.add(buildOverheadPipesAndCables(railSteel, darkSteel));

  // Add to renderTarget.scene so the lab room clips cleanly inside the About rounded portal!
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
    if (m.uniforms.uPodCenter) {
      m.uniforms.uPodCenter.value.set(
        lab.group.position.x,
        lab.group.position.y + 2.0,
        lab.group.position.z,
      );
    }
  }

  // Gently animate server rack LEDs at ~6fps
  if (serverRackCtx && serverRackTex && time - lastHudDraw >= 1 / 6) {
    lastHudDraw = time;
    drawServerRackLeds(serverRackCtx, 128, 320, time);
    serverRackTex.needsUpdate = true;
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
  serverRackTex = null;
  serverRackCtx = null;
  roomGroup = null;
};

export const labRoom = { init, destroy };

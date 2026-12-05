import {
  BoxGeometry,
  CanvasTexture,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
} from "three";

let rightCanvas: HTMLCanvasElement | null = null;
let rightCtx: CanvasRenderingContext2D | null = null;
let rightTex: CanvasTexture | null = null;

let leftCanvas: HTMLCanvasElement | null = null;
let leftCtx: CanvasRenderingContext2D | null = null;
let leftTex: CanvasTexture | null = null;

let lastDrawTime = -1;
const monitorState = {
  rightScroll: 0,
  leftMessageIntensity: 0,
};

export const setRightMonitorScroll = (value: number) => {
  monitorState.rightScroll = value;
};

export const setLeftMonitorMessage = (value: number) => {
  monitorState.leftMessageIntensity = value;
};

const CODE_LINES: { indent: number; tokens: [string, string][] }[] = [
  {
    indent: 0,
    tokens: [
      ["import ", "#c678dd"],
      ["{ Scene, PerspectiveCamera }", "#e5c07b"],
      [" from ", "#c678dd"],
      ['"three"', "#98c379"],
    ],
  },
  {
    indent: 0,
    tokens: [
      ["import ", "#c678dd"],
      ["gsap", "#e06c75"],
      [" from ", "#c678dd"],
      ['"gsap"', "#98c379"],
    ],
  },
  { indent: 0, tokens: [] },
  {
    indent: 0,
    tokens: [
      ["export const ", "#c678dd"],
      ["createRoomScene", "#61afef"],
      [" = () => {", "#abb2bf"],
    ],
  },
  {
    indent: 1,
    tokens: [
      ["const ", "#c678dd"],
      ["monitors", "#e06c75"],
      [" = ", "#56b6c2"],
      ["setupDualMonitors", "#61afef"],
      ["({", "#abb2bf"],
    ],
  },
  {
    indent: 2,
    tokens: [
      ["left: ", "#e06c75"],
      ['"vertical-portrait"', "#98c379"],
      [",", "#abb2bf"],
    ],
  },
  {
    indent: 2,
    tokens: [
      ["right: ", "#e06c75"],
      ['"horizontal-landscape"', "#98c379"],
      [",", "#abb2bf"],
    ],
  },
  {
    indent: 2,
    tokens: [
      ["theme: ", "#e06c75"],
      ['"cyber-japandi"', "#98c379"],
      [",", "#abb2bf"],
    ],
  },
  { indent: 1, tokens: [["});", "#abb2bf"]] },
  { indent: 0, tokens: [] },
  {
    indent: 1,
    tokens: [
      ["const ", "#c678dd"],
      ["renderLoop", "#61afef"],
      [" = (", "#abb2bf"],
      ["t", "#d19a66"],
      [": number) => {", "#abb2bf"],
    ],
  },
  {
    indent: 2,
    tokens: [
      ["monitors.", "#e06c75"],
      ["update", "#61afef"],
      ["(t);", "#abb2bf"],
    ],
  },
  {
    indent: 2,
    tokens: [
      ["ipad.", "#e06c75"],
      ["playTikTok", "#61afef"],
      ["(t);", "#abb2bf"],
    ],
  },
  {
    indent: 2,
    tokens: [
      ["renderer.", "#e06c75"],
      ["render", "#61afef"],
      ["(scene, camera);", "#abb2bf"],
    ],
  },
  { indent: 1, tokens: [["};", "#abb2bf"]] },
  { indent: 0, tokens: [] },
  {
    indent: 1,
    tokens: [
      ["gsap.ticker.", "#e06c75"],
      ["add", "#61afef"],
      ["(renderLoop);", "#abb2bf"],
    ],
  },
  {
    indent: 1,
    tokens: [
      ["return ", "#c678dd"],
      ["{ monitors, renderLoop };", "#abb2bf"],
    ],
  },
  { indent: 0, tokens: [["};", "#abb2bf"]] },
  { indent: 0, tokens: [] },
  { indent: 0, tokens: [["// Lighting & Angkor Wat Wall Frame", "#5c6370"]] },
  {
    indent: 0,
    tokens: [
      ["const ", "#c678dd"],
      ["accent", "#e06c75"],
      [" = ", "#56b6c2"],
      ["0x38d9e8", "#d19a66"],
      [";", "#abb2bf"],
    ],
  },
  {
    indent: 0,
    tokens: [
      ["initLights", "#61afef"],
      ["(group, { warm: ", "#abb2bf"],
      ["true", "#d19a66"],
      [" });", "#abb2bf"],
    ],
  },
];

/**
 * Right Monitor (Horizontal / Landscape): VS Code dark IDE with scrollable code + terminal
 */
const drawRightMonitor = (timeSec: number) => {
  if (!rightCanvas || !rightCtx || !rightTex) return;
  const ctx = rightCtx;
  const w = rightCanvas.width;
  const h = rightCanvas.height;

  // Editor background
  ctx.fillStyle = "#11141c";
  ctx.fillRect(0, 0, w, h);

  // Top window / tab bar
  ctx.fillStyle = "#181c27";
  ctx.fillRect(0, 0, w, 40);

  // macOS traffic lights
  const dots = ["#ff5f56", "#ffbd2e", "#27c93f"];
  dots.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(22 + i * 20, 20, 6, 0, Math.PI * 2);
    ctx.fill();
  });

  // Editor tabs
  const tabs = ["monitors.ts", "room/index.ts", "peripherals.ts"];
  tabs.forEach((tab, i) => {
    const tx = 110 + i * 168;
    ctx.fillStyle = i === 0 ? "#11141c" : "#1d2230";
    ctx.fillRect(tx, 6, 160, 34);
    if (i === 0) {
      ctx.fillStyle = "#38d9e8";
      ctx.fillRect(tx, 6, 160, 3);
    }
    ctx.fillStyle = i === 0 ? "#eef4ff" : "#7e8a9e";
    ctx.font = "600 14px monospace";
    ctx.fillText(tab, tx + 16, 28);
  });

  // Left Explorer Sidebar
  const sideW = 188;
  ctx.fillStyle = "#151923";
  ctx.fillRect(0, 40, sideW, h - 68);
  ctx.fillStyle = "#6c7890";
  ctx.font = "700 12px sans-serif";
  ctx.fillText("EXPLORER", 18, 66);

  const files = [
    "▾ src/",
    "  ▾ three/",
    "    ▾ room/",
    "      index.ts",
    "      monitors.ts",
    "      peripherals.ts",
    "      desktops.ts",
    "  ▾ assets/",
    "      room.glb",
  ];
  files.forEach((f, i) => {
    const fy = 94 + i * 26;
    if (f.includes("monitors.ts")) {
      ctx.fillStyle = "rgba(56, 217, 232, 0.14)";
      ctx.fillRect(0, fy - 17, sideW, 24);
      ctx.fillStyle = "#5eeef8";
    } else {
      ctx.fillStyle = "#9aa7bd";
    }
    ctx.font = "500 14px monospace";
    ctx.fillText(f, 14, fy);
  });

  // Code area (scrollable)
  const editorX = sideW + 12;
  const editorY = 44;
  const editorH = h - 190;
  ctx.save();
  ctx.beginPath();
  ctx.rect(editorX, editorY, w - editorX - 70, editorH);
  ctx.clip();

  const lineH = 26;
  const scrollPx = monitorState.rightScroll * 220 + Math.sin(timeSec * 0.45) * 18;
  CODE_LINES.forEach((line, idx) => {
    const ly = editorY + 26 + idx * lineH - scrollPx;
    if (ly < editorY - 20 || ly > editorY + editorH + 20) return;

    // Line number
    ctx.fillStyle = "#485266";
    ctx.font = "500 14px monospace";
    ctx.fillText(String(idx + 1).padStart(2, " "), editorX + 6, ly);

    // Tokens
    let cx = editorX + 42 + line.indent * 20;
    ctx.font = "500 15px monospace";
    for (const [text, color] of line.tokens) {
      ctx.fillStyle = color;
      ctx.fillText(text, cx, ly);
      cx += ctx.measureText(text).width;
    }

    // Blinking cursor on active line
    if (idx === 12 && Math.floor(timeSec * 2.2) % 2 === 0) {
      ctx.fillStyle = "#38d9e8";
      ctx.fillRect(cx + 2, ly - 14, 3, 18);
    }
  });
  ctx.restore();

  // Right minimap strip
  ctx.fillStyle = "#141822";
  ctx.fillRect(w - 64, 40, 64, editorH + 6);
  for (let i = 0; i < 24; i++) {
    ctx.fillStyle = i % 3 === 0 ? "rgba(56,217,232,0.45)" : "rgba(170,185,210,0.25)";
    ctx.fillRect(w - 54, 52 + i * 11, 18 + ((i * 13) % 30), 4);
  }

  // Bottom Terminal Panel
  const termY = h - 140;
  ctx.fillStyle = "#0d1017";
  ctx.fillRect(sideW, termY, w - sideW, 112);
  ctx.fillStyle = "#262d3d";
  ctx.fillRect(sideW, termY, w - sideW, 2);

  ctx.fillStyle = "#38d9e8";
  ctx.font = "700 12px monospace";
  ctx.fillText("TERMINAL   PROBLEMS   OUTPUT", sideW + 18, termY + 22);

  ctx.fillStyle = "#98c379";
  ctx.font = "500 14px monospace";
  ctx.fillText("➜  portfolio-2025  npm run dev", sideW + 18, termY + 50);
  ctx.fillStyle = "#61afef";
  ctx.fillText("  VITE v7.1.7  ready in 248 ms", sideW + 18, termY + 74);
  ctx.fillStyle = "#eef4ff";
  ctx.fillText("  ➜  Local:   http://localhost:3000/", sideW + 18, termY + 98);

  // Bottom VS Code Status Bar
  ctx.fillStyle = "#165c6b";
  ctx.fillRect(0, h - 28, w, 28);
  ctx.fillStyle = "#e8fdff";
  ctx.font = "600 13px monospace";
  ctx.fillText("⎇ main   ✓ 0 Errors   TypeScript   Three.js WebGL   UTF-8", 16, h - 9);

  rightTex.needsUpdate = true;
};

const drawClaudeSparkle = (ctx: CanvasRenderingContext2D, cx: number, cy: number, radius: number, rotation = 0) => {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rotation);
  ctx.strokeStyle = "#d97757";
  ctx.lineWidth = Math.max(2, radius * 0.22);
  ctx.lineCap = "round";
  const rays = 8;
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2;
    const len = i % 2 === 0 ? radius : radius * 0.72;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * radius * 0.18, Math.sin(a) * radius * 0.18);
    ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
    ctx.stroke();
  }
  ctx.restore();
};

/**
 * Left Monitor (Vertical / Portrait): Claude AI dark-mode chat interface
 */
const drawLeftMonitor = (timeSec: number) => {
  if (!leftCanvas || !leftCtx || !leftTex) return;
  const ctx = leftCtx;
  const w = leftCanvas.width;
  const h = leftCanvas.height;

  // Signature Claude warm charcoal dark background
  ctx.fillStyle = "#1f1e1c";
  ctx.fillRect(0, 0, w, h);

  // Top App Header
  ctx.fillStyle = "#262522";
  ctx.fillRect(0, 0, w, 62);
  ctx.fillStyle = "#34322e";
  ctx.fillRect(0, 61, w, 1);

  // Sidebar toggle icon
  ctx.strokeStyle = "#9b968c";
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 21, 20, 18);
  ctx.beginPath();
  ctx.moveTo(27, 21);
  ctx.lineTo(27, 39);
  ctx.stroke();

  // Claude sparkle + title
  drawClaudeSparkle(ctx, 64, 31, 11, timeSec * 0.25);
  ctx.fillStyle = "#f2eee6";
  ctx.font = "700 20px Georgia, serif";
  ctx.textAlign = "left";
  ctx.fillText("Claude", 84, 38);

  // Model selector pill
  ctx.fillStyle = "#302e2a";
  ctx.beginPath();
  ctx.roundRect(w - 172, 16, 152, 30, 15);
  ctx.fill();
  ctx.fillStyle = "#d4cec3";
  ctx.font = "600 13px sans-serif";
  ctx.fillText("Sonnet 4.5  ▾", w - 154, 36);

  // --- Message 1: User bubble ---
  ctx.fillStyle = "#2d2c28";
  ctx.beginPath();
  ctx.roundRect(24, 84, w - 48, 84, 16);
  ctx.fill();

  // User avatar badge
  ctx.fillStyle = "#4a463f";
  ctx.beginPath();
  ctx.arc(52, 116, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f2eee6";
  ctx.font = "700 12px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("SC", 52, 120);

  ctx.textAlign = "left";
  ctx.fillStyle = "#f0ece4";
  ctx.font = "500 15px sans-serif";
  ctx.fillText("Build a dual-monitor setup with Three.js", 78, 114);
  ctx.fillText("and optimize the lighting for room.glb", 78, 138);

  // --- Message 2: Claude response + Code Artifact ---
  drawClaudeSparkle(ctx, 42, 204, 10, 0);
  ctx.fillStyle = "#ece7de";
  ctx.font = "400 15px Georgia, serif";
  ctx.fillText("Here's a clean portrait + landscape setup", 64, 202);
  ctx.fillText("with instanced peripherals & warm lighting:", 64, 224);

  // Embedded Code Artifact card
  ctx.fillStyle = "#161513";
  ctx.beginPath();
  ctx.roundRect(24, 244, w - 48, 224, 14);
  ctx.fill();
  ctx.strokeStyle = "#36342f";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Artifact header bar
  ctx.fillStyle = "#22211e";
  ctx.beginPath();
  ctx.roundRect(24, 244, w - 48, 36, [14, 14, 0, 0]);
  ctx.fill();
  ctx.fillStyle = "#b8b2a6";
  ctx.font = "600 13px monospace";
  ctx.fillText("typescript  •  monitors.ts", 40, 267);
  ctx.fillStyle = "#d97757";
  ctx.fillText("Copy", w - 76, 267);

  // Code lines inside Claude artifact
  const snippet: [string, string][] = [
    ["export const createMonitors = () => {", "#e5c07b"],
    ["  const left = buildPortrait({", "#d8d3c8"],
    ['    app: "Claude AI",', "#98c379"],
    ["    size: [1.18, 1.94],", "#d19a66"],
    ["  });", "#d8d3c8"],
    ["  const right = buildLandscape({", "#d8d3c8"],
    ['    app: "VS Code",', "#98c379"],
    ["  });", "#d8d3c8"],
    ["  return group.add(left, right);", "#61afef"],
    ["};", "#e5c07b"],
  ];
  snippet.forEach(([line, color], i) => {
    ctx.fillStyle = color;
    ctx.font = "500 13px monospace";
    ctx.fillText(line, 38, 302 + i * 17);
  });

  // --- Message 3: Follow-up User prompt ---
  ctx.fillStyle = "#2d2c28";
  ctx.beginPath();
  ctx.roundRect(24, 488, w - 48, 62, 16);
  ctx.fill();
  ctx.fillStyle = "#4a463f";
  ctx.beginPath();
  ctx.arc(52, 519, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f2eee6";
  ctx.font = "700 12px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("SC", 52, 523);
  ctx.textAlign = "left";
  ctx.fillStyle = "#f0ece4";
  ctx.font = "500 15px sans-serif";
  ctx.fillText("Also play Koh Rong TikTok clips on iPad", 78, 524);

  // --- Message 4: Live streaming Claude reply (highlights on showMessage) ---
  const msgGlow = monitorState.leftMessageIntensity;
  if (msgGlow > 0.05) {
    ctx.fillStyle = `rgba(217, 119, 87, ${0.14 * msgGlow})`;
    ctx.beginPath();
    ctx.roundRect(20, 564, w - 40, 118, 14);
    ctx.fill();
  }

  drawClaudeSparkle(ctx, 42, 590, 10, timeSec * 1.4);
  ctx.fillStyle = "#ece7de";
  ctx.font = "400 15px Georgia, serif";

  const streamText = "Done! Added 10 Cambodia island clips with";
  const streamText2 = "smooth swipe-up transitions & live waves.";
  const cycle = (timeSec % 6) / 6;
  const chars1 = Math.min(streamText.length, Math.floor(cycle * (streamText.length + streamText2.length + 18)));
  const chars2 = Math.max(
    0,
    Math.min(streamText2.length, Math.floor(cycle * (streamText.length + streamText2.length + 18)) - streamText.length),
  );

  const line1 = streamText.slice(0, chars1);
  const line2 = streamText2.slice(0, chars2);
  ctx.fillText(line1, 64, 590);
  ctx.fillText(line2, 64, 614);

  // Terracotta streaming dot cursor
  if (Math.floor(timeSec * 3) % 2 === 0) {
    const activeLine = chars2 > 0 ? line2 : line1;
    const cursorX = 64 + ctx.measureText(activeLine).width + 6;
    const cursorY = chars2 > 0 ? 609 : 585;
    ctx.fillStyle = "#d97757";
    ctx.beginPath();
    ctx.arc(cursorX, cursorY, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Action icons row under Claude response
  ctx.fillStyle = "#8a857b";
  ctx.font = "500 13px sans-serif";
  ctx.fillText("⧉ Copy    ↻ Retry    👍  👎", 64, 650);

  // --- Bottom Claude Prompt Composer ---
  ctx.fillStyle = "#2b2a26";
  ctx.beginPath();
  ctx.roundRect(22, h - 122, w - 44, 98, 20);
  ctx.fill();
  ctx.strokeStyle = "#3f3d37";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = "#8f8a80";
  ctx.font = "400 15px sans-serif";
  ctx.fillText("Reply to Claude...", 42, h - 86);

  // Composer bottom toolbar (+ icon, model tag, terracotta send button)
  ctx.fillStyle = "#a5a096";
  ctx.font = "600 20px sans-serif";
  ctx.fillText("+", 42, h - 42);

  ctx.fillStyle = "#9c978d";
  ctx.font = "500 13px sans-serif";
  ctx.fillText("Claude 4.5 Sonnet", 76, h - 44);

  // Terracotta Send Circle Button
  ctx.fillStyle = "#d97757";
  ctx.beginPath();
  ctx.arc(w - 50, h - 49, 17, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = "700 18px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("↑", w - 50, h - 43);
  ctx.textAlign = "left";

  leftTex.needsUpdate = true;
};

const getRightMonitorTexture = (): CanvasTexture => {
  if (rightTex) return rightTex;
  rightCanvas = document.createElement("canvas");
  rightCanvas.width = 1024;
  rightCanvas.height = 576;
  rightCtx = rightCanvas.getContext("2d");
  rightTex = new CanvasTexture(rightCanvas);
  rightTex.colorSpace = SRGBColorSpace;
  drawRightMonitor(0);
  return rightTex;
};

const getLeftMonitorTexture = (): CanvasTexture => {
  if (leftTex) return leftTex;
  leftCanvas = document.createElement("canvas");
  leftCanvas.width = 512;
  leftCanvas.height = 832;
  leftCtx = leftCanvas.getContext("2d");
  leftTex = new CanvasTexture(leftCanvas);
  leftTex.colorSpace = SRGBColorSpace;
  drawLeftMonitor(0);
  return leftTex;
};

export const updateMonitors = (timeSec: number) => {
  if (!rightTex || !leftTex) return;
  if (timeSec - lastDrawTime < 1 / 18) return;
  lastDrawTime = timeSec;
  drawRightMonitor(timeSec);
  drawLeftMonitor(timeSec);
};

import type { BufferGeometry } from "three";

let asusLogoTex: CanvasTexture | null = null;

const getAsusLogoTexture = (): CanvasTexture => {
  if (asusLogoTex) return asusLogoTex;
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, 256, 64);
    ctx.fillStyle = "#cfd8e6";
    ctx.font = "900 38px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    // Wide geometric ASUS wordmark
    ctx.save();
    ctx.scale(1.22, 0.88);
    ctx.fillText("ASUS", 256 / (2 * 1.22), 36);
    ctx.restore();
  }
  asusLogoTex = new CanvasTexture(canvas);
  asusLogoTex.colorSpace = SRGBColorSpace;
  return asusLogoTex;
};

const curveGeometry = (geo: BufferGeometry, radius: number, zOffset = 0) => {
  const pos = geo.attributes.position;
  if (!pos) return;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i) + zOffset;
    const theta = x / radius;
    const r = radius - z;
    pos.setX(i, r * Math.sin(theta));
    pos.setZ(i, radius - r * Math.cos(theta));
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
};

const buildMonitorUnit = ({
  name,
  screenWidth,
  screenHeight,
  centerHeight,
  screenTex,
  curveRadius = 0,
}: {
  name: string;
  screenWidth: number;
  screenHeight: number;
  centerHeight: number;
  screenTex: CanvasTexture;
  curveRadius?: number;
}): Group => {
  const unit = new Group();
  unit.name = name;

  const bezelMat = new MeshStandardMaterial({
    color: 0x12151c,
    roughness: 0.36,
    metalness: 0.32,
  });

  const standMat = new MeshStandardMaterial({
    color: 0x181c24,
    roughness: 0.32,
    metalness: 0.62,
  });

  const ledMat = new MeshStandardMaterial({
    color: 0x38d9e8,
    emissive: 0x38d9e8,
    emissiveIntensity: 1.8,
    roughness: 0.2,
  });

  const screenMat = new MeshStandardMaterial({
    map: screenTex,
    emissive: 0xffffff,
    emissiveMap: screenTex,
    emissiveIntensity: 0.82,
    roughness: 0.14,
    metalness: 0.05,
  });

  const bezelPadX = 0.08;
  const bezelPadTop = 0.07;
  const bezelPadBottom = 0.11;
  const bezelW = screenWidth + bezelPadX;
  const bezelH = screenHeight + bezelPadTop + bezelPadBottom;
  const bezelD = 0.065;

  // --- ASUS ROG Tripod V-Stand sitting flush at y = 0 (desk top y = 1.51) ---
  const standScale = Math.min(1, screenWidth / 2.2);
  const hubRadius = 0.13 * standScale + 0.03;

  // Central sculpted base hub
  const baseHub = new Mesh(new CylinderGeometry(hubRadius * 0.78, hubRadius, 0.045, 6), standMat);
  baseHub.position.set(0, 0.0225, -0.09);
  unit.add(baseHub);

  // Two splayed forward V-legs (classic ASUS ROG Swift tripod silhouette)
  const legLen = 0.42 * standScale + 0.16;
  for (const side of [-1, 1]) {
    const leg = new Mesh(new BoxGeometry(0.055, 0.024, legLen), standMat);
    const angle = side * 0.62;
    leg.rotation.y = angle;
    leg.position.set(side * Math.sin(0.62) * (legLen * 0.48), 0.012, -0.09 + Math.cos(0.62) * (legLen * 0.48));
    unit.add(leg);
  }

  // Rear stabilizer leg
  const rearLeg = new Mesh(new BoxGeometry(0.065, 0.024, 0.22), standMat);
  rearLeg.position.set(0, 0.012, -0.2);
  unit.add(rearLeg);

  // Angular tapered ASUS ROG neck column
  const pillarH = centerHeight;
  const pillar = new Mesh(new BoxGeometry(0.14, pillarH, 0.07), standMat);
  pillar.position.set(0, pillarH / 2 + 0.03, -0.11);
  unit.add(pillar);

  // VESA mount connector arm
  const vesa = new Mesh(new BoxGeometry(0.26, 0.24, 0.09), standMat);
  vesa.position.set(0, centerHeight, -0.065);
  unit.add(vesa);

  // Outer matte-black monitor chassis (subdivided when curved)
  const segsX = curveRadius > 0 ? 36 : 1;
  const chassisGeo = new BoxGeometry(bezelW, bezelH, bezelD, segsX, 1, 1);
  if (curveRadius > 0) {
    curveGeometry(chassisGeo, curveRadius, 0);
  }
  const chassis = new Mesh(chassisGeo, bezelMat);
  chassis.position.set(0, centerHeight, 0);
  unit.add(chassis);

  // Active display screen slightly proud of chassis front (+Z)
  const screenZOffset = bezelD / 2 + 0.003;
  const screenGeo = new PlaneGeometry(screenWidth, screenHeight, segsX, 1);
  if (curveRadius > 0) {
    curveGeometry(screenGeo, curveRadius, screenZOffset);
  }
  const screen = new Mesh(screenGeo, screenMat);
  screen.position.set(0, centerHeight + (bezelPadBottom - bezelPadTop) / 2, curveRadius > 0 ? 0 : screenZOffset);
  unit.add(screen);

  // Crisp metallic "ASUS" logo badge centered on the bottom chin
  const logoMat = new MeshStandardMaterial({
    map: getAsusLogoTexture(),
    transparent: true,
    roughness: 0.25,
    metalness: 0.7,
    emissive: 0x3b4454,
    emissiveIntensity: 0.35,
  });
  const logoW = 0.26;
  const logoH = 0.065;
  const logoGeo = new PlaneGeometry(logoW, logoH, curveRadius > 0 ? 8 : 1, 1);
  if (curveRadius > 0) {
    curveGeometry(logoGeo, curveRadius, bezelD / 2 + 0.0035);
  }
  const logo = new Mesh(logoGeo, logoMat);
  logo.position.set(0, centerHeight - bezelH / 2 + 0.052, curveRadius > 0 ? 0 : bezelD / 2 + 0.0035);
  unit.add(logo);

  // Subtle cyan power indicator LED on bottom-right chin
  const powerLed = new Mesh(new CylinderGeometry(0.011, 0.011, 0.006, 12), ledMat);
  powerLed.rotation.x = Math.PI / 2;
  const ledLocalX = bezelW / 2 - 0.1;
  if (curveRadius > 0) {
    const theta = ledLocalX / curveRadius;
    const r = curveRadius - (bezelD / 2 + 0.003);
    powerLed.position.set(r * Math.sin(theta), centerHeight - bezelH / 2 + 0.045, curveRadius - r * Math.cos(theta));
    powerLed.rotation.z = theta;
  } else {
    powerLed.position.set(ledLocalX, centerHeight - bezelH / 2 + 0.045, bezelD / 2 + 0.002);
  }
  unit.add(powerLed);

  return unit;
};

/**
 * Dual monitor setup:
 * - Left Monitor: Vertical / Portrait developer console & chat screen
 * - Right Monitor: Horizontal / Landscape main VS Code widescreen display
 */
export const createMonitors = (): Group => {
  const monitorsGroup = new Group();
  monitorsGroup.name = "dual-monitors";

  // Right Monitor (Horizontal / Landscape) — 32-inch 16:9 curved main display
  const rightMonitor = buildMonitorUnit({
    name: "right-monitor-landscape",
    screenWidth: 2.74,
    screenHeight: 1.56,
    centerHeight: 1.18,
    screenTex: getRightMonitorTexture(),
    curveRadius: 4.8,
  });
  rightMonitor.position.set(-2.0, 1.51, -0.52);
  rightMonitor.rotation.y = 1.547;
  monitorsGroup.add(rightMonitor);

  // Left Monitor (Vertical / Portrait) — positioned further back & to the left
  const leftMonitor = buildMonitorUnit({
    name: "left-monitor-portrait",
    screenWidth: 1.18,
    screenHeight: 1.94,
    centerHeight: 1.24,
    screenTex: getLeftMonitorTexture(),
  });
  leftMonitor.position.set(-1.95, 1.51, 1.85);
  leftMonitor.rotation.y = 1.76;
  monitorsGroup.add(leftMonitor);

  return monitorsGroup;
};

import {
  BoxGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  TorusGeometry,
} from "three";

import type { Object3D } from "three";

const createKeycapMatrix = (x: number, y: number, z: number, sx: number, sy: number, sz: number) => {
  const m = new Matrix4();
  m.makeScale(sx, sy, sz);
  m.setPosition(x, y, z);
  return m;
};

/**
 * Compact 65% matte-black mechanical keyboard sitting on the desk pad.
 */
export const createMechanicalKeyboard = (): Group => {
  const keyboard = new Group();
  keyboard.name = "mechanical-keyboard";
  // Positioned flush on Gaming_DeskPad (y = 1.52) where the original keyboard sat
  keyboard.position.set(-0.84, 1.522, 0.49);
  // Slight ergonomic tilt: back (-X, monitor side) raised, front (+X, user side) lower
  keyboard.rotation.z = -0.065;

  const caseWidthZ = 0.92;
  const caseDepthX = 0.34;
  const caseHeightY = 0.036;

  const caseMat = new MeshStandardMaterial({
    color: 0x13161c,
    roughness: 0.38,
    metalness: 0.35,
  });

  const plateMat = new MeshStandardMaterial({
    color: 0x0a0c10,
    roughness: 0.7,
    metalness: 0.2,
  });

  const underglowMat = new MeshStandardMaterial({
    color: 0x38d9e8,
    emissive: 0x38d9e8,
    emissiveIntensity: 0.9,
    roughness: 0.25,
  });

  // Main anodized aluminum black frame
  const base = new Mesh(new BoxGeometry(caseDepthX, caseHeightY, caseWidthZ), caseMat);
  base.position.set(0, caseHeightY / 2, 0);
  keyboard.add(base);

  // Subtle recessed dark switch plate
  const plate = new Mesh(new BoxGeometry(caseDepthX - 0.036, 0.006, caseWidthZ - 0.036), plateMat);
  plate.position.set(0, caseHeightY + 0.001, 0);
  keyboard.add(plate);

  // Subtle cyan backlight glow layer beneath keycaps
  const glow = new Mesh(new BoxGeometry(caseDepthX - 0.048, 0.003, caseWidthZ - 0.048), underglowMat);
  glow.position.set(0, caseHeightY + 0.0045, 0);
  keyboard.add(glow);

  // 5-row compact 65% layout (units per row = 15u total)
  const rows: number[][] = [
    [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2], // Esc, 1..0, -, =, Backspace
    [1.5, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.5], // Tab, Q..P, [, ], \
    [1.75, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.25], // Caps, A..L, ;, ', Enter
    [2.25, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.75, 1], // LShift, Z../, RShift, Up
    [1.25, 1.25, 1.25, 6.25, 1, 1, 1, 1, 1], // Ctrl, Win, Alt, Space, Fn, Ctrl, Left, Down, Right
  ];

  const totalKeys = rows.reduce((sum, r) => sum + r.length, 0);
  const keyGeo = new BoxGeometry(1, 1, 1);
  const keyMat = new MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.45,
    metalness: 0.12,
  });

  const instancedKeys = new InstancedMesh(keyGeo, keyMat, totalKeys);
  instancedKeys.name = "mechanical-keyboard-keys";

  const usableZ = caseWidthZ - 0.056;
  const usableX = caseDepthX - 0.056;
  const unitZ = usableZ / 15;
  const rowPitchX = usableX / rows.length;
  const keyGap = 0.008;
  const keyHeight = 0.022;
  const keyY = caseHeightY + 0.004 + keyHeight / 2;

  const alphaColor = new Color(0x1e222b);
  const modifierColor = new Color(0x14171f);
  const accentColor = new Color(0x28313e);

  let idx = 0;
  rows.forEach((row, rIdx) => {
    const x = -usableX / 2 + (rIdx + 0.5) * rowPitchX;
    // User's left is +Z, right is -Z
    let cursorU = 0;
    row.forEach((u, cIdx) => {
      const z = usableZ / 2 - (cursorU + u / 2) * unitZ;
      const sx = rowPitchX - keyGap;
      const sz = u * unitZ - keyGap;
      instancedKeys.setMatrixAt(idx, createKeycapMatrix(x, keyY, z, sx, keyHeight, sz));

      const isAccent = (rIdx === 0 && cIdx === 0) || (rIdx === 2 && cIdx === row.length - 1);
      const isModifier = u > 1.05 || rIdx === 4;
      instancedKeys.setColorAt(idx, isAccent ? accentColor : isModifier ? modifierColor : alphaColor);

      cursorU += u;
      idx++;
    });
  });

  instancedKeys.instanceMatrix.needsUpdate = true;
  if (instancedKeys.instanceColor) instancedKeys.instanceColor.needsUpdate = true;
  keyboard.add(instancedKeys);

  return keyboard;
};

/**
 * Restyles the desk cup, liquid, and coaster into a sleek matte-black Ember-style
 * smart coffee mug with espresso crema on a dark slate coaster.
 */
export const styleDeskCup = (obj: Object3D) => {
  if (obj.name === "Ceramic_MatchaMug") {
    const mugMat = new MeshStandardMaterial({
      color: 0x151820,
      roughness: 0.34,
      metalness: 0.28,
    });
    const rimMat = new MeshStandardMaterial({
      color: 0x8a95a6,
      roughness: 0.25,
      metalness: 0.85,
    });

    obj.traverse((node) => {
      if (node instanceof Mesh) {
        node.material = mugMat;
      }
    });

    // Brushed steel lip rim around top of mug
    const rim = new Mesh(new TorusGeometry(0.107, 0.007, 10, 32), rimMat);
    rim.name = "mug-steel-rim";
    rim.rotation.x = Math.PI / 2;
    rim.position.set(-0.42, 1.728, -1.38);
    obj.add(rim);
  } else if (obj.name === "Matcha_Liquid") {
    const coffeeMat = new MeshStandardMaterial({
      color: 0x4b2c1a,
      roughness: 0.14,
      metalness: 0.05,
    });
    obj.traverse((node) => {
      if (node instanceof Mesh) {
        node.material = coffeeMat;
      }
    });
  } else if (obj.name === "Wood_Coaster") {
    const coasterMat = new MeshStandardMaterial({
      color: 0x1a1e26,
      roughness: 0.48,
      metalness: 0.32,
    });
    obj.traverse((node) => {
      if (node instanceof Mesh) {
        node.material = coasterMat;
      }
    });
  }
};

/**
 * Restyles the existing GLB mouse mesh into a sleek matte-black gaming mouse
 * with a dark metallic scroll wheel and subtle cyan accent.
 */
export const styleBlackMouse = (mouseObj: Object3D) => {
  const bodyMat = new MeshStandardMaterial({
    color: 0x14171e,
    roughness: 0.34,
    metalness: 0.18,
  });

  const wheelMat = new MeshStandardMaterial({
    color: 0x262b36,
    roughness: 0.4,
    metalness: 0.65,
  });

  const accentMat = new MeshStandardMaterial({
    color: 0x38d9e8,
    emissive: 0x38d9e8,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });

  mouseObj.traverse((node) => {
    if (node instanceof Mesh) {
      node.material = bodyMat;
    }
  });

  // Scroll wheel near front (-X) of mouse
  const wheel = new Mesh(new CylinderGeometry(0.014, 0.014, 0.018, 16), wheelMat);
  wheel.name = "mouse-scroll-wheel";
  wheel.rotation.x = Math.PI / 2;
  wheel.position.set(-0.075, 0.04, 0);
  mouseObj.add(wheel);

  // Subtle cyan DPI/logo accent strip on mouse spine
  const accent = new Mesh(new BoxGeometry(0.032, 0.004, 0.008), accentMat);
  accent.name = "mouse-led-accent";
  accent.position.set(0.055, 0.043, 0);
  mouseObj.add(accent);
};

let ipadCanvas: HTMLCanvasElement | null = null;
let ipadCtx: CanvasRenderingContext2D | null = null;
let ipadScreenTexture: CanvasTexture | null = null;
let lastIpadDrawTime = -1;

type TikTokClip = {
  user: string;
  caption: string;
  tags: string;
  likes: string;
  comments: string;
  shares: string;
  colors: [string, string, string];
  accent: string;
};

const TIKTOK_CLIPS: TikTokClip[] = [
  {
    user: "@koh.rong.days",
    caption: "Turquoise water at Koh Rong sunrise",
    tags: "#kohrong #cambodia #islandlife",
    likes: "67.3K",
    comments: "982",
    shares: "4.7K",
    colors: ["#06283d", "#0b6e8a", "#7fd6d1"],
    accent: "#25f4ee",
  },
  {
    user: "@saracen.bay",
    caption: "Sunset sail around Koh Rong Samloem",
    tags: "#sailing #sunset #fyp",
    likes: "112.6K",
    comments: "2.1K",
    shares: "9.8K",
    colors: ["#1a1033", "#b4455a", "#f7a35c"],
    accent: "#fe2c55",
  },
  {
    user: "@bioluminescent.nights",
    caption: "Glowing plankton at midnight swim",
    tags: "#bioluminescence #night #ocean",
    likes: "203.9K",
    comments: "5.6K",
    shares: "21.4K",
    colors: ["#020b1c", "#0a2a5c", "#14c4c9"],
    accent: "#25f4ee",
  },
  {
    user: "@kep.crab.market",
    caption: "Fresh seafood by the Kep seaside",
    tags: "#kep #crabmarket #foodtok",
    likes: "35.1K",
    comments: "744",
    shares: "2.2K",
    colors: ["#1b2a36", "#3f6f7a", "#e6b36a"],
    accent: "#fe2c55",
  },
  {
    user: "@islandhopper.kh",
    caption: "Longtail boat to a secret beach",
    tags: "#islandhopping #longtail #travel",
    likes: "58.7K",
    comments: "1.1K",
    shares: "5.4K",
    colors: ["#0a2e4a", "#1f8aa8", "#f2d9a0"],
    accent: "#25f4ee",
  },
  {
    user: "@deepblue.dives",
    caption: "Diving with turtles off Koh Tang",
    tags: "#scubadiving #turtles #underwater",
    likes: "148.2K",
    comments: "3.3K",
    shares: "12.9K",
    colors: ["#031a2e", "#06507a", "#2fb5b0"],
    accent: "#25f4ee",
  },
  {
    user: "@stormy.seas",
    caption: "Monsoon waves rolling in at Otres",
    tags: "#monsoon #waves #moody",
    likes: "19.4K",
    comments: "287",
    shares: "1.2K",
    colors: ["#10151f", "#2d3b4f", "#6b8196"],
    accent: "#fe2c55",
  },
  {
    user: "@hammock.hours",
    caption: "Hammock chill on a private island",
    tags: "#hammock #chill #paradise",
    likes: "76.0K",
    comments: "1.3K",
    shares: "6.8K",
    colors: ["#0d3b3f", "#2a9d8f", "#f4e3b1"],
    accent: "#25f4ee",
  },
  {
    user: "@fishermen.dawn",
    caption: "Fishing boats leaving at first light",
    tags: "#fishing #dawn #cambodia",
    likes: "28.6K",
    comments: "391",
    shares: "1.7K",
    colors: ["#1c1b2e", "#6a4a6d", "#f0a66b"],
    accent: "#fe2c55",
  },
  {
    user: "@neon.pier",
    caption: "Night market lights on the waterfront",
    tags: "#nightmarket #sihanoukville #vibes",
    likes: "44.3K",
    comments: "856",
    shares: "3.5K",
    colors: ["#140a2a", "#4a1d7a", "#e03e8c"],
    accent: "#25f4ee",
  },
];

const drawWaves = (
  ctx: CanvasRenderingContext2D,
  w: number,
  baseY: number,
  rows: number,
  amp: number,
  time: number,
  color: string,
) => {
  ctx.fillStyle = color;
  for (let r = 0; r < rows; r++) {
    const y = baseY + r * 24;
    ctx.beginPath();
    ctx.moveTo(0, y + 40);
    for (let x = 0; x <= w; x += 24) {
      const wy = y + Math.sin(x * 0.03 + time * (2 + r * 0.4) + r) * amp;
      ctx.lineTo(x, wy);
    }
    ctx.lineTo(w, y + 60);
    ctx.closePath();
    ctx.fill();
  }
};

const drawTikTokClip = (
  ctx: CanvasRenderingContext2D,
  clip: TikTokClip,
  clipIndex: number,
  localTime: number,
  yOffset: number,
  w: number,
  h: number,
) => {
  ctx.save();
  ctx.translate(0, yOffset);

  // Clip background gradient
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, clip.colors[0]);
  bg.addColorStop(0.55, clip.colors[1]);
  bg.addColorStop(1, clip.colors[2]);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Custom animated coastal/ocean scene per clip
  switch (clipIndex) {
    case 0: {
      // Koh Rong turquoise sunrise + gentle waves
      const sunY = h * 0.42 - Math.sin(localTime * 0.7) * 10;
      const sun = ctx.createRadialGradient(w * 0.48, sunY, 10, w * 0.48, sunY, 95);
      sun.addColorStop(0, "rgba(255,248,200,0.95)");
      sun.addColorStop(0.45, "rgba(127,214,209,0.45)");
      sun.addColorStop(1, "rgba(11,110,138,0)");
      ctx.fillStyle = sun;
      ctx.beginPath();
      ctx.arc(w * 0.48, sunY, 95, 0, Math.PI * 2);
      ctx.fill();
      drawWaves(ctx, w, h * 0.56, 4, 6, localTime, "rgba(127,214,209,0.28)");
      break;
    }
    case 1: {
      // Sunset sail around Koh Rong Samloem
      const sun = ctx.createRadialGradient(w * 0.5, h * 0.46, 12, w * 0.5, h * 0.46, 100);
      sun.addColorStop(0, "rgba(255,230,150,0.95)");
      sun.addColorStop(0.45, "rgba(247,163,92,0.5)");
      sun.addColorStop(1, "rgba(180,69,90,0)");
      ctx.fillStyle = sun;
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.46, 100, 0, Math.PI * 2);
      ctx.fill();

      // Rocking sailboat silhouette
      const bx = w * 0.42 + Math.sin(localTime * 0.9) * 16;
      const by = h * 0.56 + Math.sin(localTime * 2.2) * 4;
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(Math.sin(localTime * 2) * 0.05);
      ctx.fillStyle = "#190c24";
      ctx.beginPath();
      ctx.moveTo(-36, 0);
      ctx.lineTo(36, 0);
      ctx.lineTo(24, 14);
      ctx.lineTo(-26, 14);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0, -4);
      ctx.lineTo(0, -74);
      ctx.lineTo(30, -6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      drawWaves(ctx, w, h * 0.6, 3, 5, localTime, "rgba(255,195,120,0.24)");
      break;
    }
    case 2: {
      // Glowing bioluminescent plankton at midnight
      for (let i = 0; i < 28; i++) {
        const px = ((i * 53 + localTime * (14 + (i % 5) * 6)) % (w + 20)) - 10;
        const py = h * 0.36 + ((i * 37) % (h * 0.46)) + Math.sin(localTime * 2.5 + i) * 10;
        const r = 3 + (Math.sin(localTime * 4 + i * 1.7) + 1) * 0.5 * 7;
        const glow = ctx.createRadialGradient(px, py, 1, px, py, r * 2.4);
        glow.addColorStop(0, "rgba(80,255,255,0.95)");
        glow.addColorStop(0.5, "rgba(20,196,201,0.45)");
        glow.addColorStop(1, "rgba(2,11,28,0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(px, py, r * 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 3: {
      // Kep crab market warm coastal lanterns + seaside shimmer
      for (let i = 0; i < 5; i++) {
        const lx = 44 + i * 66;
        const ly = 135 + Math.sin(localTime * 2 + i) * 4;
        const glow = ctx.createRadialGradient(lx, ly, 4, lx, ly, 34);
        glow.addColorStop(0, "rgba(255,220,130,0.95)");
        glow.addColorStop(1, "rgba(230,179,106,0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(lx, ly, 34, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ffca64";
        ctx.beginPath();
        ctx.arc(lx, ly, 10, 0, Math.PI * 2);
        ctx.fill();
      }
      drawWaves(ctx, w, h * 0.58, 3, 5, localTime, "rgba(230,179,106,0.22)");
      break;
    }
    case 4: {
      // Longtail boat gliding to a secret beach
      drawWaves(ctx, w, h * 0.52, 4, 6, localTime * 1.3, "rgba(242,217,160,0.22)");
      const bx = w * 0.45 + Math.sin(localTime * 1.2) * 24;
      const by = h * 0.56 + Math.cos(localTime * 2.4) * 5;
      ctx.fillStyle = "#16202a";
      ctx.beginPath();
      ctx.moveTo(bx - 52, by);
      ctx.quadraticCurveTo(bx, by + 16, bx + 54, by - 14);
      ctx.lineTo(bx + 44, by + 12);
      ctx.lineTo(bx - 42, by + 12);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.45)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(bx - 46, by + 10);
      ctx.lineTo(bx - 96, by + 16 + Math.sin(localTime * 6) * 3);
      ctx.stroke();
      break;
    }
    case 5: {
      // Deep blue diving with turtles + rising bubbles
      ctx.fillStyle = "rgba(120,245,240,0.12)";
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(60 + i * 75, 0);
        ctx.lineTo(95 + i * 75, 0);
        ctx.lineTo(35 + i * 85, h * 0.72);
        ctx.lineTo(-10 + i * 85, h * 0.72);
        ctx.closePath();
        ctx.fill();
      }
      const tx = w * 0.46 + Math.sin(localTime * 1.1) * 28;
      const ty = h * 0.46 + Math.cos(localTime * 1.4) * 14;
      ctx.save();
      ctx.translate(tx, ty);
      ctx.fillStyle = "#062538";
      ctx.beginPath();
      ctx.ellipse(0, 0, 32, 22, -0.2, 0, Math.PI * 2);
      ctx.fill();
      const flap = Math.sin(localTime * 4) * 0.35;
      ctx.save();
      ctx.rotate(flap);
      ctx.beginPath();
      ctx.ellipse(8, -24, 22, 8, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.save();
      ctx.rotate(-flap);
      ctx.beginPath();
      ctx.ellipse(8, 24, 22, 8, 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.restore();
      ctx.strokeStyle = "rgba(170,255,250,0.55)";
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 12; i++) {
        const bx = 50 + ((i * 29) % (w - 110));
        const by = h * 0.78 - ((localTime * (38 + (i % 4) * 12) + i * 47) % (h * 0.65));
        ctx.beginPath();
        ctx.arc(bx, by, 3 + (i % 4), 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    }
    case 6: {
      // Moody monsoon waves & rain streaks
      drawWaves(ctx, w, h * 0.5, 5, 13, localTime * 1.8, "rgba(180,205,225,0.22)");
      ctx.strokeStyle = "rgba(210,230,245,0.28)";
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 24; i++) {
        const rx = ((i * 41 + localTime * 90) % (w + 40)) - 20;
        const ry = (i * 67 + localTime * 280) % (h * 0.75);
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 8, ry + 22);
        ctx.stroke();
      }
      break;
    }
    case 7: {
      // Hammock swaying between palm silhouettes
      drawWaves(ctx, w, h * 0.58, 3, 5, localTime, "rgba(244,227,177,0.28)");
      ctx.strokeStyle = "#162d2c";
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.moveTo(42, h * 0.72);
      ctx.quadraticCurveTo(65, h * 0.45, 86, h * 0.28);
      ctx.moveTo(w - 64, h * 0.72);
      ctx.quadraticCurveTo(w - 82, h * 0.45, w - 98, h * 0.28);
      ctx.stroke();
      const sway = Math.sin(localTime * 1.8) * 9;
      ctx.strokeStyle = "#f4e3b1";
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(64, h * 0.48);
      ctx.quadraticCurveTo(w * 0.47, h * 0.58 + sway, w - 82, h * 0.48);
      ctx.stroke();
      break;
    }
    case 8: {
      // Fishing boats leaving at first light
      const glow = ctx.createRadialGradient(w * 0.5, h * 0.52, 8, w * 0.5, h * 0.52, 130);
      glow.addColorStop(0, "rgba(240,166,107,0.75)");
      glow.addColorStop(1, "rgba(106,74,109,0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.52, 130, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < 3; i++) {
        const bx = ((w * 0.2 + i * 95 + localTime * (12 + i * 5)) % (w - 40)) + 10;
        const by = h * 0.54 + i * 18;
        ctx.fillStyle = "#141122";
        ctx.fillRect(bx - 18, by, 36, 7);
        ctx.fillRect(bx - 6, by - 9, 12, 9);
      }
      drawWaves(ctx, w, h * 0.62, 3, 4, localTime, "rgba(240,166,107,0.2)");
      break;
    }
    default: {
      // Neon pier night market lights reflecting on waterfront
      const neonCols = ["#25f4ee", "#fe2c55", "#ffd166", "#b967ff", "#25f4ee", "#ff6ec7"];
      for (let i = 0; i < neonCols.length; i++) {
        const nx = 36 + i * 54;
        const pulse = 0.75 + Math.sin(localTime * 3.5 + i * 1.1) * 0.25;
        ctx.fillStyle = neonCols[i]!;
        ctx.globalAlpha = pulse;
        ctx.beginPath();
        ctx.roundRect(nx, h * 0.38, 28, 36, 6);
        ctx.fill();
        for (let r = 0; r < 5; r++) {
          const rw = 26 - r * 3;
          const rx = nx + 14 + Math.sin(localTime * 4 + r + i) * 6;
          ctx.globalAlpha = pulse * (0.45 - r * 0.07);
          ctx.fillRect(rx - rw / 2, h * 0.52 + r * 18, rw, 6);
        }
      }
      ctx.globalAlpha = 1;
      break;
    }
  }

  // Bottom dark gradient scrim for TikTok caption readability
  const scrim = ctx.createLinearGradient(0, h * 0.62, 0, h);
  scrim.addColorStop(0, "rgba(0,0,0,0)");
  scrim.addColorStop(1, "rgba(0,0,0,0.85)");
  ctx.fillStyle = scrim;
  ctx.fillRect(0, h * 0.62, w, h * 0.38);

  // Right-side TikTok action rail
  const rx = w - 42;
  // Profile avatar circle
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(rx, h * 0.47, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = clip.accent;
  ctx.beginPath();
  ctx.arc(rx, h * 0.47, 17, 0, Math.PI * 2);
  ctx.fill();
  // Pink + follow badge
  ctx.fillStyle = "#fe2c55";
  ctx.beginPath();
  ctx.arc(rx, h * 0.47 + 19, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = "700 13px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("+", rx, h * 0.47 + 23);

  // Pulsing red heart + likes
  const heartPulse = 1 + Math.sin(localTime * 5) * 0.08;
  ctx.save();
  ctx.translate(rx, h * 0.57);
  ctx.scale(heartPulse, heartPulse);
  ctx.fillStyle = "#fe2c55";
  ctx.font = "700 28px sans-serif";
  ctx.fillText("♥", 0, 8);
  ctx.restore();
  ctx.fillStyle = "#ffffff";
  ctx.font = "600 12px sans-serif";
  ctx.fillText(clip.likes, rx, h * 0.57 + 24);

  // Comment icon + count
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(rx, h * 0.66, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#111";
  ctx.fillRect(rx - 6, h * 0.66 - 2, 12, 3);
  ctx.fillStyle = "#ffffff";
  ctx.font = "600 12px sans-serif";
  ctx.fillText(clip.comments, rx, h * 0.66 + 26);

  // Share arrow + count
  ctx.fillStyle = "#ffffff";
  ctx.font = "700 22px sans-serif";
  ctx.fillText("↪", rx, h * 0.74 + 6);
  ctx.font = "600 12px sans-serif";
  ctx.fillText(clip.shares, rx, h * 0.74 + 24);

  // Spinning vinyl music disc
  ctx.save();
  ctx.translate(rx, h * 0.84);
  ctx.rotate(localTime * 2.8);
  ctx.fillStyle = "#181818";
  ctx.beginPath();
  ctx.arc(0, 0, 17, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#444";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = clip.accent;
  ctx.beginPath();
  ctx.arc(0, 0, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.fillRect(8, -2, 6, 3);
  ctx.restore();

  // Bottom-left creator handle, caption, hashtags & audio ticker
  ctx.textAlign = "left";
  ctx.fillStyle = "#ffffff";
  ctx.font = "700 17px sans-serif";
  ctx.fillText(clip.user, 18, h - 102);

  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.font = "400 14px sans-serif";
  ctx.fillText(clip.caption, 18, h - 82);

  ctx.fillStyle = "#25f4ee";
  ctx.font = "600 13px sans-serif";
  ctx.fillText(clip.tags, 18, h - 64);

  ctx.fillStyle = "rgba(255,255,255,0.8)";
  ctx.font = "400 12px sans-serif";
  ctx.fillText("♪ Original Sound - TikTok", 18, h - 46);

  ctx.restore();
};

const drawIpadTikTokFrame = (timeSec: number) => {
  if (!ipadCanvas || !ipadCtx || !ipadScreenTexture) return;
  const ctx = ipadCtx;
  const w = ipadCanvas.width;
  const h = ipadCanvas.height;

  const clipDuration = 4.5;
  const swipeDuration = 0.45;
  const totalIndex = Math.floor(timeSec / clipDuration);
  const clipTime = timeSec % clipDuration;
  const currIdx = totalIndex % TIKTOK_CLIPS.length;
  const nextIdx = (totalIndex + 1) % TIKTOK_CLIPS.length;

  ctx.clearRect(0, 0, w, h);

  // Smooth vertical swipe-up transition near the end of each clip
  if (clipTime > clipDuration - swipeDuration) {
    const p = (clipTime - (clipDuration - swipeDuration)) / swipeDuration;
    const ease = p * p * (3 - 2 * p);
    const shift = ease * h;
    drawTikTokClip(ctx, TIKTOK_CLIPS[currIdx]!, currIdx, clipTime, -shift, w, h);
    drawTikTokClip(ctx, TIKTOK_CLIPS[nextIdx]!, nextIdx, 0, h - shift, w, h);
  } else {
    drawTikTokClip(ctx, TIKTOK_CLIPS[currIdx]!, currIdx, clipTime, 0, w, h);
  }

  // Persistent TikTok top header ("Following | For You")
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(255,255,255,0.6)";
  ctx.font = "600 15px sans-serif";
  ctx.fillText("Following", w * 0.36, 36);

  ctx.fillStyle = "#ffffff";
  ctx.font = "700 16px sans-serif";
  ctx.fillText("For You", w * 0.61, 36);

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(w * 0.61 - 24, 43, 48, 3);

  // Animated video playback progress bar
  const progress = Math.min(1, clipTime / (clipDuration - swipeDuration));
  ctx.fillStyle = "rgba(255,255,255,0.22)";
  ctx.fillRect(0, h - 36, w, 3);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, h - 36, w * progress, 3);

  // Bottom TikTok navigation bar
  ctx.fillStyle = "#08080a";
  ctx.fillRect(0, h - 33, w, 33);

  // Signature TikTok cyan + pink + white "+" create button
  const cx = w / 2;
  const cy = h - 17;
  ctx.fillStyle = "#25f4ee";
  ctx.beginPath();
  ctx.roundRect(cx - 21, cy - 10, 36, 20, 6);
  ctx.fill();
  ctx.fillStyle = "#fe2c55";
  ctx.beginPath();
  ctx.roundRect(cx - 15, cy - 10, 36, 20, 6);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.roundRect(cx - 18, cy - 10, 36, 20, 6);
  ctx.fill();
  ctx.fillStyle = "#08080a";
  ctx.font = "700 18px sans-serif";
  ctx.fillText("+", cx, cy + 6);

  ctx.fillStyle = "rgba(255,255,255,0.7)";
  ctx.font = "600 10px sans-serif";
  ctx.fillText("Home", w * 0.14, cy + 4);
  ctx.fillText("Friends", w * 0.32, cy + 4);
  ctx.fillText("Inbox", w * 0.68, cy + 4);
  ctx.fillText("Profile", w * 0.86, cy + 4);

  ipadScreenTexture.needsUpdate = true;
};

const getIpadScreenTexture = (): CanvasTexture => {
  if (ipadScreenTexture) return ipadScreenTexture;

  ipadCanvas = document.createElement("canvas");
  ipadCanvas.width = 384;
  ipadCanvas.height = 512;
  ipadCtx = ipadCanvas.getContext("2d");

  ipadScreenTexture = new CanvasTexture(ipadCanvas);
  ipadScreenTexture.colorSpace = SRGBColorSpace;
  drawIpadTikTokFrame(0);
  return ipadScreenTexture;
};

/**
 * Updates the live TikTok playback canvas on the iPad screen (~24fps).
 */
export const updateIpadTikTok = (timeSec: number) => {
  if (!ipadScreenTexture) return;
  if (timeSec - lastIpadDrawTime < 1 / 24) return;
  lastIpadDrawTime = timeSec;
  drawIpadTikTokFrame(timeSec);
};

/**
 * Upright black iPad playing an animated TikTok feed on a matte-black charging stand,
 * placed on the desk L-wing right beside the matcha mug.
 */
export const createIpadOnStand = (): Group => {
  const root = new Group();
  root.name = "ipad-tiktok-stand";
  // Flush on GamingDesk_Top L-wing (y = 1.51), right beside Ceramic_MatchaMug & Wood_Coaster
  root.position.set(0.18, 1.51, 2.26);
  // Angled toward the user and hero camera
  root.rotation.y = 2.15;

  const standMat = new MeshStandardMaterial({
    color: 0x13161c,
    roughness: 0.4,
    metalness: 0.38,
  });

  const padMat = new MeshStandardMaterial({
    color: 0x0c0e13,
    roughness: 0.85,
    metalness: 0.05,
  });

  const ipadBodyMat = new MeshStandardMaterial({
    color: 0x101319,
    roughness: 0.24,
    metalness: 0.65,
  });

  const screenTex = getIpadScreenTexture();
  const screenMat = new MeshStandardMaterial({
    map: screenTex,
    emissive: 0xffffff,
    emissiveMap: screenTex,
    emissiveIntensity: 0.85,
    roughness: 0.12,
    metalness: 0.06,
  });

  const ledMat = new MeshStandardMaterial({
    color: 0x38d9e8,
    emissive: 0x38d9e8,
    emissiveIntensity: 2.0,
    roughness: 0.2,
  });

  // --- Matte-Black Tablet Charging Stand ---
  const base = new Mesh(new BoxGeometry(0.32, 0.026, 0.28), standMat);
  base.position.set(0, 0.013, 0);
  root.add(base);

  // Charging status LED on front edge of base
  const statusLed = new Mesh(new CylinderGeometry(0.008, 0.008, 0.006, 12), ledMat);
  statusLed.rotation.x = Math.PI / 2;
  statusLed.position.set(0, 0.014, 0.141);
  root.add(statusLed);

  // Angled tablet cradle leaning back ~18 degrees
  const cradle = new Group();
  cradle.position.set(0, 0.026, 0.02);
  cradle.rotation.x = -0.3;
  root.add(cradle);

  // Stand support arm / backplate
  const backplate = new Mesh(new BoxGeometry(0.24, 0.38, 0.024), standMat);
  backplate.position.set(0, 0.21, -0.028);
  cradle.add(backplate);

  // Magnetic charging ring detail on stand backplate
  const coilRing = new Mesh(new TorusGeometry(0.062, 0.006, 10, 24), padMat);
  coilRing.position.set(0, 0.24, -0.015);
  cradle.add(coilRing);

  // Bottom support lip holding the iPad upright
  const shelf = new Mesh(new BoxGeometry(0.28, 0.018, 0.06), standMat);
  shelf.position.set(0, 0.018, 0.002);
  cradle.add(shelf);

  const frontLip = new Mesh(new BoxGeometry(0.28, 0.032, 0.012), standMat);
  frontLip.position.set(0, 0.028, 0.03);
  cradle.add(frontLip);

  // --- Black iPad (3:4 portrait proportions for TikTok) ---
  const ipadWidth = 0.44;
  const ipadHeight = 0.58;
  const ipadDepth = 0.022;

  const ipadBody = new Mesh(new BoxGeometry(ipadWidth, ipadHeight, ipadDepth), ipadBodyMat);
  ipadBody.position.set(0, 0.028 + ipadHeight / 2, 0.002);
  cradle.add(ipadBody);

  // Front animated TikTok OLED screen
  const screen = new Mesh(new PlaneGeometry(ipadWidth - 0.032, ipadHeight - 0.036), screenMat);
  screen.position.set(0, 0.028 + ipadHeight / 2, 0.002 + ipadDepth / 2 + 0.0015);
  cradle.add(screen);

  return root;
};

/**
 * Strips the center Z-leg assembly (around z = 1.24) from GamingDesk_Legs while
 * preserving the outer end legs and the under-tabletop apron frame.
 */
export const removeCenterDeskLeg = (obj: Object3D) => {
  obj.traverse((node) => {
    if (!(node instanceof Mesh)) return;

    const geom = node.geometry.clone();
    const pos = geom.getAttribute("position");
    const index = geom.getIndex();
    if (!pos || !index) return;

    const parent = Array.from({ length: pos.count }, (_, i) => i);
    const find = (x: number): number => {
      while (parent[x] !== x) {
        parent[x] = parent[parent[x]!]!;
        x = parent[x]!;
      }
      return x;
    };
    const unite = (a: number, b: number) => {
      const ra = find(a);
      const rb = find(b);
      if (ra !== rb) parent[ra] = rb;
    };

    const vertexBuckets = new Map<string, number>();
    for (let i = 0; i < pos.count; i++) {
      const key = `${pos.getX(i).toFixed(4)},${pos.getY(i).toFixed(4)},${pos.getZ(i).toFixed(4)}`;
      const existing = vertexBuckets.get(key);
      if (existing !== undefined) {
        unite(i, existing);
      } else {
        vertexBuckets.set(key, i);
      }
    }

    for (let i = 0; i < index.count; i += 3) {
      const a = index.getX(i);
      const b = index.getX(i + 1);
      const c = index.getX(i + 2);
      unite(a, b);
      unite(b, c);
    }

    const bounds = new Map<number, { minZ: number; maxZ: number; minY: number }>();
    for (let i = 0; i < index.count; i += 3) {
      const root = find(index.getX(i));
      let entry = bounds.get(root);
      if (!entry) {
        entry = { minZ: Infinity, maxZ: -Infinity, minY: Infinity };
        bounds.set(root, entry);
      }
      for (let k = 0; k < 3; k++) {
        const vi = index.getX(i + k);
        const y = pos.getY(vi);
        const z = pos.getZ(vi);
        if (y < entry.minY) entry.minY = y;
        if (z < entry.minZ) entry.minZ = z;
        if (z > entry.maxZ) entry.maxZ = z;
      }
    }

    const kept: number[] = [];
    for (let i = 0; i < index.count; i += 3) {
      const a = index.getX(i);
      const b = index.getX(i + 1);
      const c = index.getX(i + 2);
      const entry = bounds.get(find(a));
      const isCenterLeg = entry && entry.minZ >= 1.15 && entry.maxZ <= 1.33 && entry.minY < 1.0;
      if (!isCenterLeg) {
        kept.push(a, b, c);
      }
    }

    geom.setIndex(kept);
    geom.computeBoundingBox();
    geom.computeBoundingSphere();
    node.geometry = geom;
  });
};

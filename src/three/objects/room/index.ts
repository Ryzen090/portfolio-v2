import { resources } from "../../../utils/resources";
import { scene } from "../../core/scene";
import { DirectionalLight, Euler, Group, HemisphereLight, Mesh, MeshStandardMaterial } from "three";
import { sceneWeights } from "../../../animations/scenes";
import gsap from "gsap";
import { shadow } from "./shadow";
import { desktops } from "./desktops";
import { mouse } from "./mouse";
import {
  createIpadOnStand,
  createMechanicalKeyboard,
  removeCenterDeskLeg,
  styleBlackMouse,
  styleDeskCup,
  updateIpadTikTok,
} from "./peripherals";
import { createMonitors, updateMonitors } from "./monitors";
import { createGamingShelf } from "./gaming-shelf";
import { createExecutiveChair } from "./chair";

import type { Material, Object3D } from "three";

const group = new Group();
const chairScrollRotation = new Euler();

const EXCLUDED_FROM_ROOM_LOOP = new Set([
  "shadow-catcher",
  "desktop-plane-0",
  "desktop-plane-1",
  "room",
  "music",
  "shelf",
  "blackboard",
  "Headphone_Arms",
  "Headphone_Cups",
  "Headphone_Headband",
  "Headphone_Pads",
  "Headphone_Peg",
  "Japandi_OakSlats",
  "Japandi_AcousticBacking",
  "plant",
  "carpet",
  "frame",
  "penguin",
  "DeskLamp_Bulb",
  "DeskLamp_Shade",
  "DeskLamp_Stem",
  "Japandi_BudVase",
  "Dried_PampasReeds",
  "GamingDesk_Accessories",
]);

const ANGKOR_SOURCE_CENTER = { x: -2.6325, y: 3.72, z: -4.92 };
const ANGKOR_TARGET_CENTER = { x: -2.6325, y: 5.2, z: 3.5 };
const ANGKOR_SCALE = 0.83;

const STUDIO_MATERIAL_OVERRIDES: Record<
  string,
  {
    color: number;
    roughness?: number;
    metalness?: number;
    emissive?: number;
    emissiveIntensity?: number;
  }
> = {
  // Desk & architectural hardware
  Gaming_CarbonFiber: { color: 0xf1f5fa, roughness: 0.34, metalness: 0.06 },
  Gaming_PowderSteel: { color: 0xdce4ee, roughness: 0.28, metalness: 0.55 },
  Gaming_Gunmetal: { color: 0x7b8da3, roughness: 0.32, metalness: 0.55 },
  Gaming_Mousepad: { color: 0x000000, roughness: 0.72, metalness: 0.04 },

  // Cyan studio LED accents
  Gaming_RGB_Strip: { color: 0xf1f5fa, emissive: 0xff0000, emissiveIntensity: 1.8, roughness: 0.2 },
  Japandi_LEDStrip: { color: 0x26e8ff, emissive: 0x26e8ff, emissiveIntensity: 1.8, roughness: 0.2 },
  Shelf_CyanLED_Mat: { color: 0x26e8ff, emissive: 0x26e8ff, emissiveIntensity: 1.8, roughness: 0.2 },
  Controller_CyanLED: { color: 0x26e8ff, emissive: 0x26e8ff, emissiveIntensity: 1.8, roughness: 0.2 },

  // White & Cyan gaming chair
  GamingChair_PUBlack: { color: 0xf4f7fb, roughness: 0.45, metalness: 0.05 },
  GamingChair_PUSlate: { color: 0xd5dfe9, roughness: 0.45, metalness: 0.05 },
  GamingChair_PUSage: { color: 0x1cb6d6, roughness: 0.42, metalness: 0.08 },

  // Gallery frame, shelves & desk accessories
  Japandi_Walnut: { color: 0xe6ecf3, roughness: 0.35, metalness: 0.12 },
  Japandi_CreamMatte: { color: 0xf7f9fc, roughness: 0.55, metalness: 0.02 },
  AngkorWat_SkyMat: { color: 0x7fd2f2, emissive: 0x13384d, emissiveIntensity: 0.8 },
  Shelf_DarkReddishBrown: { color: 0xf0f4f8, roughness: 0.36, metalness: 0.12 },
  Shelf_LEDChannel_Mat: { color: 0x8ea0b5, roughness: 0.32, metalness: 0.5 },
  Controller_GlossyRed: { color: 0xf2f6fa, roughness: 0.26, metalness: 0.08 },
  Pot_MattePink: { color: 0xf0f4f8, roughness: 0.42, metalness: 0.05 },
};

const enhanceMaterial = (material: Material) => {
  if (!(material instanceof MeshStandardMaterial)) return;

  const override = STUDIO_MATERIAL_OVERRIDES[material.name];
  if (override && !material.map) {
    material.color.setHex(override.color);
    if (override.roughness !== undefined) material.roughness = override.roughness;
    if (override.metalness !== undefined) material.metalness = override.metalness;
    if (override.emissive !== undefined) material.emissive.setHex(override.emissive);
    if (override.emissiveIntensity !== undefined) material.emissiveIntensity = override.emissiveIntensity;
    material.needsUpdate = true;
  }
};

export const getRoomScene = (): Group => {
  const resource = resources.items["room-model"];
  return resource.scenes?.find((s: Group) => s.name === "Scene") ?? resource.scene;
};

let objects: {
  chair: Object3D | null;
  mouse: Mesh | null;
} | null = null;

const CHAIR_PIVOT = { x: 0, y: 0.016881121322512627, z: 0.6600000262260437 };

const initLights = () => {
  const hemiLight = new HemisphereLight(0xf6fbff, 0xc9d7e8, 1.85);
  group.add(hemiLight);

  const keyLight = new DirectionalLight(0xffffff, 1.95);
  keyLight.position.set(7, 10, 5);
  group.add(keyLight);
  group.add(keyLight.target);

  const fillLight = new DirectionalLight(0x9eeeff, 0.95);
  fillLight.position.set(5, 4, -8);
  group.add(fillLight);
  group.add(fillLight.target);
};

const init = () => {
  gsap.ticker.add(tick);
  initObjects();
  shadow.init();
  desktops.init();
  if (objects?.mouse) mouse.init(objects.mouse);
};

const initObjects = () => {
  if (objects) return;
  const roomScene = getRoomScene();

  initLights();

  const chairGroup = new Group();
  chairGroup.name = "chair-group";
  chairGroup.position.set(CHAIR_PIVOT.x, CHAIR_PIVOT.y, CHAIR_PIVOT.z);

  const angkorGroup = new Group();
  angkorGroup.name = "angkor-wat-frame-group";
  angkorGroup.position.set(ANGKOR_TARGET_CENTER.x, ANGKOR_TARGET_CENTER.y, ANGKOR_TARGET_CENTER.z);
  angkorGroup.scale.set(1, ANGKOR_SCALE, ANGKOR_SCALE);

  let legacyChair: Object3D | null = null;
  let mouseMesh: Mesh | null = null;

  for (const originalChild of roomScene.children) {
    if (EXCLUDED_FROM_ROOM_LOOP.has(originalChild.name) || originalChild.name.startsWith("GamingChair_")) {
      continue;
    }

    const child = originalChild.clone(true);

    if (child.name === "mouse") {
      styleBlackMouse(child);
    } else if (child.name === "Gaming_DeskPad" || child.name === "Gaming_DeskPadRGB") {
      const matteBlackPadMat = new MeshStandardMaterial({
        color: 0x0b0c10,
        roughness: 0.78,
        metalness: 0.02,
      });
      child.traverse((node) => {
        if (node instanceof Mesh) {
          node.material = matteBlackPadMat;
        }
      });
    } else if (child.name === "Ceramic_MatchaMug" || child.name === "Matcha_Liquid" || child.name === "Wood_Coaster") {
      styleDeskCup(child);
    } else {
      if (child.name === "GamingDesk_Legs") {
        removeCenterDeskLeg(child);
      }
      child.traverse((node) => {
        if (node instanceof Mesh) {
          if (Array.isArray(node.material)) {
            node.material.forEach(enhanceMaterial);
          } else if (node.material) {
            enhanceMaterial(node.material);
          }
        }
      });
    }

    if (child.name === "mouse" && child instanceof Mesh) {
      mouseMesh = child;
    }

    if (child.name === "chair") {
      legacyChair = child;
      group.add(child);
    } else if (child.name.startsWith("AngkorWat_")) {
      child.position.set(
        child.position.x - ANGKOR_SOURCE_CENTER.x,
        child.position.y - ANGKOR_SOURCE_CENTER.y,
        child.position.z - ANGKOR_SOURCE_CENTER.z,
      );
      angkorGroup.add(child);
    } else {
      group.add(child);
    }
  }

  chairGroup.add(createExecutiveChair());
  group.add(chairGroup);

  if (angkorGroup.children.length > 0) {
    group.add(angkorGroup);
  }

  group.add(createMonitors());
  group.add(createGamingShelf());
  group.add(createMechanicalKeyboard());
  group.add(createIpadOnStand());

  objects = {
    chair: chairGroup.children.length > 0 ? chairGroup : legacyChair,
    mouse: mouseMesh,
  };

  scene.instance.add(group);
};

const tick = (time: number) => {
  group.visible = sceneWeights.hero > 0.001;

  if (group.visible) {
    updateIpadTikTok(time);
    updateMonitors(time);
  }

  if (objects?.chair) {
    objects.chair.rotation.copy(chairScrollRotation);
  }
};

const destroy = () => {
  gsap.ticker.remove(tick);
  shadow.destroy();
  desktops.destroy();
  mouse.destroy();
  group.clear();
  scene.instance.remove(group);
  objects = null;
};

export const room = { init, destroy, group, chairScrollRotation };

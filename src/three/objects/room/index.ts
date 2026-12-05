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
const ANGKOR_TARGET_CENTER = { x: -2.6325, y: 4.55, z: 3.8 };
const ANGKOR_SCALE = 0.83;

const PROCEDURAL_FALLBACK_COLORS: Record<string, number> = {
  Japandi_Walnut: 0x5c3a21,
  Japandi_WarmOak: 0xc4955a,
  AngkorWat_SkyMat: 0xefa065,
  Gaming_CarbonFiber: 0x1d2026,
  Gaming_RGB_Strip: 0xff1e38,
  Japandi_LEDStrip: 0xff1e38,
  GamingChair_PUSage: 0xb91c1c,
  GamingChair_PUBlack: 0x12141a,
  GamingChair_PUSlate: 0x1c1f27,
};

const enhanceMaterial = (material: Material) => {
  if (!(material instanceof MeshStandardMaterial)) return;

  const fallbackHex = PROCEDURAL_FALLBACK_COLORS[material.name];
  if (fallbackHex !== undefined && !material.map) {
    material.color.setHex(fallbackHex);
    if (material.name === "AngkorWat_SkyMat") {
      material.emissive.setHex(0x3a1c08);
    } else if (material.name === "Gaming_RGB_Strip" || material.name === "Japandi_LEDStrip") {
      material.emissive.setHex(fallbackHex);
      material.emissiveIntensity = 1.6;
    }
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
  const hemiLight = new HemisphereLight(0xfff5e6, 0x8f7d6b, 1.7);
  group.add(hemiLight);

  const keyLight = new DirectionalLight(0xfff1dc, 1.9);
  keyLight.position.set(7, 10, 5);
  group.add(keyLight);
  group.add(keyLight.target);

  const fillLight = new DirectionalLight(0xdce8ff, 0.85);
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
    if (EXCLUDED_FROM_ROOM_LOOP.has(originalChild.name)) continue;

    const child = originalChild.clone(true);

    if (child.name === "mouse") {
      styleBlackMouse(child);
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
    } else if (child.name.startsWith("GamingChair_")) {
      child.position.set(
        child.position.x - CHAIR_PIVOT.x,
        child.position.y - CHAIR_PIVOT.y,
        child.position.z - CHAIR_PIVOT.z,
      );
      chairGroup.add(child);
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

  if (chairGroup.children.length > 0) {
    group.add(chairGroup);
  }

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

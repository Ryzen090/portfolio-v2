import { Group, Vector3, Color } from "three";
import { scene } from "../../core/scene";
import { labParticles } from "./particles";
import { labPlane } from "./plane";
import { labChamber } from "./chamber";
import { DigitalNumbers } from "../digital-numbers";
import { aboutProgress } from "../../../animations/transitions/about";
import gsap from "gsap";

const group = new Group();

let initialized = false;
let aboutNumbers: DigitalNumbers | null = null;

const init = () => {
  if (initialized) return;
  initialized = true;

  scene.instance.add(group);

  labChamber.init(group);
  labParticles.init();
  labPlane.init();

  if (labPlane.mesh) {
    group.add(labPlane.mesh);
  }

  aboutNumbers = new DigitalNumbers({
    count: 3,
    scene: group,
    position: new Vector3(0, -0.23, 1.07),
    scale: 0.17,
    renderOrder: 22,
    color: new Color("#bae9ff"),
  });
  aboutNumbers.updateFrames(0);

  gsap.ticker.add(tick);
};

const tick = () => {
  if (!aboutNumbers) return;
  const value = Math.floor(aboutProgress.value * 100);
  aboutNumbers.updateFrames(value);
};

const destroy = () => {
  gsap.ticker.remove(tick);
  labChamber.destroy();
  labParticles.destroy();
  labPlane.destroy();
  aboutNumbers?.destroy();
  aboutNumbers = null;
  group.clear();
  scene.instance.remove(group);
  initialized = false;
};

export const lab = { init, destroy, group };

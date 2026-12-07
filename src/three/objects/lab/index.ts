import { Group } from "three";
import { scene } from "../../core/scene";
import { labParticles } from "./particles";
import { labChamber } from "./chamber";
import { labRoom } from "./lab-room";

const group = new Group();

let initialized = false;

const init = () => {
  if (initialized) return;
  initialized = true;

  scene.instance.add(group);

  labRoom.init();
  labChamber.init(group);
  labParticles.init();
};

const destroy = () => {
  labRoom.destroy();
  labChamber.destroy();
  labParticles.destroy();
  group.clear();
  scene.instance.remove(group);
  initialized = false;
};

export const lab = { init, destroy, group };

import { Group } from "three";
import { scene } from "../../core/scene";
import { labParticles } from "./particles";
import { labPlane } from "./plane";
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
  labPlane.init();

  if (labPlane.mesh) {
    group.add(labPlane.mesh);
  }
};

const destroy = () => {
  labRoom.destroy();
  labChamber.destroy();
  labParticles.destroy();
  labPlane.destroy();
  group.clear();
  scene.instance.remove(group);
  initialized = false;
};

export const lab = { init, destroy, group };

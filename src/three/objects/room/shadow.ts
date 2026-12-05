import { resources } from "../../../utils/resources";
import { room, getRoomScene } from ".";
import { getShadowMaterial } from "../../common/materials";
import { colors } from "../../common/colors";
import { Color } from "three";

import type { Object3D } from "three";

const backgroundColor = colors.beigeLight.clone().convertLinearToSRGB();
const shadowColor = new Color("rgb(215, 194, 169)");

const init = () => {
  initObjects();
};

const initObjects = () => {
  const roomScene = getRoomScene();
  const texture = resources.items["room-shadow-texture"];
  if (!texture) return;
  texture.flipY = false;

  const originalMesh = roomScene.children.find((child: Object3D) => child.name === "shadow-catcher") as any;
  if (!originalMesh) return;

  const mesh = originalMesh.clone();
  mesh.material = getShadowMaterial();
  mesh.onBeforeRender = () => {
    mesh.material.uniforms.uTexture.value = texture;
    mesh.material.uniforms.uColorBackground.value = backgroundColor;
    mesh.material.uniforms.uColorShadow.value = shadowColor;
  };

  mesh.renderOrder = -1000;

  room.group.add(mesh);
};

const destroy = () => {};

export const shadow = { init, destroy };

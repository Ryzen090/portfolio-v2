import { resources } from "../../../utils/resources";
import { Mesh, SkinnedMesh, Vector3, Euler, Group, ShaderMaterial, LinearSRGBColorSpace } from "three";
import { scene } from "../../core/scene";
import { animations } from "./animations";
import { sceneWeights, sceneWeightsInOut } from "../../../animations/scenes";
import { clone as cloneSkeleton } from "three/examples/jsm/utils/SkeletonUtils.js";
import { face } from "./face";
import { leftDesktop as avatarLeftDesktop } from "./left-desktop";
import { createFluffyHairMesh } from "./hair";
import { createJacketCollarMesh } from "./collar";
import { styleBodyMesh, styleHeadMesh } from "./style";
import matcapVertexShader from "../../shaders/avatar-matcap/vertex.glsl";
import matcapFragmentShader from "../../shaders/avatar-matcap/fragment.glsl";
import headVertexShader from "../../shaders/avatar-head/vertex.glsl";
import headFragmentShader from "../../shaders/avatar-head/fragment.glsl";
import gsap from "gsap";
import { aboutProgress } from "../../../animations/transitions/about";
//import { avatarHologram } from "./hologram";

import type { Material, Bone, Texture } from "three";

let mesh: Mesh | null = null;
let rightHandBone: Bone | null = null;
let outfitMaterial: ShaderMaterial | null = null;

const tIdleIntensity = { value: 0 };

const waypointsPosition = new Vector3();
const waypointsRotation = new Euler();
const transform = new Group();
const uniforms = { uProgress: { value: 0 }, uAmbientStrength: { value: 0 } };
const contactPosition = new Vector3(0, -13, 0);
const contactRotation = new Euler(0, -Math.PI, 0);

const init = () => {
  setupMesh();
  animations.init();
  face.init();
  avatarLeftDesktop.init();
  gsap.ticker.add(tick);
};

const prepareMatcap = (key: string): Texture => {
  const tex: Texture = resources.items[key];
  tex.colorSpace = LinearSRGBColorSpace;
  tex.generateMipmaps = false;
  return tex;
};

const getOutfitMaterial = (): ShaderMaterial => {
  if (outfitMaterial) return outfitMaterial;

  outfitMaterial = new ShaderMaterial({
    vertexShader: matcapVertexShader,
    fragmentShader: matcapFragmentShader,
    transparent: true,
    uniforms: {
      uMatcapJacket: { value: prepareMatcap("matcap-jacket") },
      uMatcapShirt: { value: prepareMatcap("matcap-shirt") },
      uMatcapPants: { value: prepareMatcap("matcap-pants") },
      uMatcapShoes: { value: prepareMatcap("matcap-shoes") },
      uMatcapSkin: { value: prepareMatcap("matcap-skin-chibi") },
      ...uniforms,
    },
  });

  return outfitMaterial;
};

const getMaterial = (name: string): Material | null => {
  if (name === "face") return face.getMaterial();
  if (name === "head") {
    const texture = resources.items["head-texture"];
    texture.flipY = false;
    texture.colorSpace = LinearSRGBColorSpace;
    texture.generateMipmaps = false;
    return new ShaderMaterial({
      vertexShader: headVertexShader,
      fragmentShader: headFragmentShader,
      transparent: true,
      uniforms: {
        uHeadTexture: { value: texture },
        uSkinMatcap: { value: prepareMatcap("matcap-skin-chibi") },
        uHairMatcap: { value: prepareMatcap("matcap-hair") },
        ...uniforms,
      },
    });
  }

  return getOutfitMaterial();
};

const setupMesh = () => {
  if (mesh) return;
  const resource = resources.items["avatar-model"];
  mesh = cloneSkeleton(resource.scene.children[0]) as Mesh;

  mesh.frustumCulled = false;

  mesh.traverse((child) => {
    if (child instanceof Mesh) {
      if (child instanceof SkinnedMesh) {
        if (child.name === "head") {
          styleHeadMesh(child);
        } else if (child.name !== "face") {
          styleBodyMesh(child);
        }
      }

      const mat = getMaterial(child.name);
      if (!mat) return;
      child.material = mat;
      child.frustumCulled = false;
      child.renderOrder = child.name === "face" ? 25 : 24;
    }
  });

  const brain = mesh.getObjectByName("brain") as Mesh;
  if (brain) {
    mesh.remove(brain);
  }

  // Attach sculpted 3D fluffy wavy black anime hair to headBone
  const headBone = mesh.getObjectByName("headBone") as Bone | undefined;
  if (headBone) {
    headBone.add(createFluffyHairMesh(uniforms));
  }

  // Attach 3D folded black jacket collar to spine2Bone
  const spine2Bone = mesh.getObjectByName("spine2Bone") as Bone | undefined;
  if (spine2Bone) {
    spine2Bone.add(createJacketCollarMesh(uniforms));
  }

  mesh.rotation.z = 0;

  transform.add(mesh);

  rightHandBone = mesh.getObjectByName("bone-right-hand") as Bone;

  scene.instance.add(transform);
};

const tick = () => {
  animations.update();

  const isContact = sceneWeights.contact > 0.001;

  if (isContact) {
    transform.position.copy(contactPosition);
    transform.rotation.copy(contactRotation);
    transform.scale.setScalar(1);
    uniforms.uProgress.value = 0;
    uniforms.uAmbientStrength.value = 0;
    transform.visible = true;
    return;
  }

  const hologramScaleWeight = sceneWeightsInOut.about.in * (1 - sceneWeightsInOut.about.out);
  const avatarScale = 1 - 0.28 * hologramScaleWeight;

  transform.position.copy(waypointsPosition);
  transform.position.y -= 0 * hologramScaleWeight;
  transform.rotation.copy(waypointsRotation);
  transform.scale.setScalar(avatarScale);

  //uniforms.uProgress.value = sceneWeightsInOut.about.in * 1.1 - 0.1;
  uniforms.uProgress.value = aboutProgress.value * 1.1 - 0.1;
  uniforms.uAmbientStrength.value = sceneWeightsInOut.about.in;

  if (!mesh) return;
  if (uniforms.uProgress.value > 0.999 && sceneWeights.contact > 0.99) {
    mesh.visible = false;
  } else {
    mesh.visible = true;
  }
};

const destroy = () => {
  //mesh = null;
  //transform.clear();
  face.destroy();
  gsap.ticker.remove(tick);
};

export const avatar = {
  init,
  destroy,
  getMesh: () => mesh,
  getRightHandBone: () => rightHandBone,
  tIdleIntensity,
  waypointsPosition,
  waypointsRotation,
  uniforms,
  transform,
};

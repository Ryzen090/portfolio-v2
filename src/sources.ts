import avatarModel from "./assets/models/avatar.glb";
import roomModel from "./assets/models/room.glb";
import contactModel from "./assets/models/contact.glb";

import contactTexture from "./assets/textures/contact.webp";
import contactShadowTexture from "./assets/textures/contact-shadow.webp";
import desktopsTexture from "./assets/textures/desktops.webp";
import faceTexture from "./assets/textures/face-spritesheet.png";
import headTexture from "./assets/textures/head.webp";
import matcapBlack from "./assets/textures/matcap-black.webp";
import matcapGray from "./assets/textures/matcap-gray.webp";
import matcapSkin from "./assets/textures/matcap-skin.webp";
import matcapWhite from "./assets/textures/matcap-white.webp";
import matcapHair from "./assets/textures/matcap-hair.png";
import matcapJacket from "./assets/textures/matcap-jacket.png";
import matcapShirt from "./assets/textures/matcap-shirt.png";
import matcapPants from "./assets/textures/matcap-pants.png";
import matcapShoes from "./assets/textures/matcap-shoes.png";
import matcapSkinChibi from "./assets/textures/matcap-skin-chibi.png";
import numbersBitmap from "./assets/textures/numbers-bitmap.webp";
import roomTexture from "./assets/textures/room.webp";
import hologramPlaneTexture from "./assets/textures/hologram-plane.webp";

type Source = {
  name: string;
  type: "gltfModel" | "texture";
  path: string;
};

export const sources = [
  //models
  { name: "avatar-model", type: "gltfModel", path: avatarModel },
  { name: "room-model", type: "gltfModel", path: roomModel },
  { name: "contact-model", type: "gltfModel", path: contactModel },

  //textures
  { name: "contact-texture", type: "texture", path: contactTexture },
  { name: "contact-shadow-texture", type: "texture", path: contactShadowTexture },
  { name: "desktops-texture", type: "texture", path: desktopsTexture },
  { name: "face-texture", type: "texture", path: faceTexture },
  { name: "head-texture", type: "texture", path: headTexture },
  { name: "hologram-plane-texture", type: "texture", path: hologramPlaneTexture },
  { name: "matcap-black", type: "texture", path: matcapBlack },
  { name: "matcap-gray", type: "texture", path: matcapGray },
  { name: "matcap-skin", type: "texture", path: matcapSkin },
  { name: "matcap-white", type: "texture", path: matcapWhite },
  { name: "matcap-hair", type: "texture", path: matcapHair },
  { name: "matcap-jacket", type: "texture", path: matcapJacket },
  { name: "matcap-shirt", type: "texture", path: matcapShirt },
  { name: "matcap-pants", type: "texture", path: matcapPants },
  { name: "matcap-shoes", type: "texture", path: matcapShoes },
  { name: "matcap-skin-chibi", type: "texture", path: matcapSkinChibi },
  { name: "numbers-bitmap", type: "texture", path: numbersBitmap },
  { name: "room-texture", type: "texture", path: roomTexture },
] as const satisfies Source[];

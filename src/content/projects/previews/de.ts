import thumbnailSocialSecuritySystem from "../../../assets/thumbnails/social-security-system.jpg";
import thumbnailHspis from "../../../assets/thumbnails/hspis.jpg";

import type { ProjectPreview } from "../../types";

export default [
  {
    title: "Social Security System",
    slug: "social-security-system",
    thumbnail: thumbnailSocialSecuritySystem,
    description: "NSSF Inspektions- & Missionsverwaltung",
  },
  {
    title: "HSPIS",
    slug: "hspis",
    thumbnail: thumbnailHspis,
    description: "Gesundheitsdienstleister-System",
  },
] as const satisfies ProjectPreview[];

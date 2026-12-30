import thumbnailSocialSecuritySystem from "../../../assets/thumbnails/social-security-system.jpg";
import thumbnailHspis from "../../../assets/thumbnails/hspis.jpg";

import type { ProjectPreview } from "../../types";

export default [
  {
    title: "Social Security System",
    slug: "social-security-system",
    thumbnail: thumbnailSocialSecuritySystem,
    description: "NSSF inspection & mission management",
  },
  {
    title: "HSPIS",
    slug: "hspis",
    thumbnail: thumbnailHspis,
    description: "Health service provider system",
  },
] as const satisfies ProjectPreview[];

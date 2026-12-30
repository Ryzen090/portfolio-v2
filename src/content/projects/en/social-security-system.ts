import masterMissionPlan from "../../../assets/images/projects/social-security-system/master-mission-plan.jpg";

import type { ProjectContent } from "../../types";

export default {
  title: "Social Security System",
  theme: "dark",
  tags: ["typescript", "node", "postgresql", "css"],
  description:
    "An enterprise web platform built for the National Social Security Fund (NSSF) to streamline enterprise inspections, audit workflows, and monthly mission planning across regional branches.<br/><br/>Features include Master Mission Plan tracking with multi-stage approval statuses, CamDX and LACMS enterprise integration, contribution notifications, penalty audits, and Excel report exports.",
  components: [
    {
      type: "media",
      props: {
        type: "image",
        src: masterMissionPlan,
        alt: "Social Security System — Master Mission Plan",
        caption: "Master Mission Plan",
      },
    },
    {
      type: "list",
      props: {
        title: "Key Modules",
        items: [
          "<b>Master Mission Plan:</b> Monthly mission scheduling by branch with multi-stage status workflows (Submitted, Accepted, Approved, Returned) and Excel export.",
          "<b>Enterprise Integrations:</b> Direct enterprise lookup and synchronization across CamDX and LACMS registries.",
          "<b>Inspection & Audits:</b> End-to-end management for new enterprise inspections, letters of introduction, audit lists, and compliance reviews.",
          "<b>Contribution & Penalties:</b> Automated contribution notifications, penalty audits, and enforcement tracking.",
        ],
      },
    },
  ],
} as const satisfies ProjectContent;

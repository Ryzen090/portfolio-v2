import masterMissionPlan from "../../../assets/images/projects/social-security-system/master-mission-plan.jpg";

import type { ProjectContent } from "../../types";

export default {
  title: "Social Security System",
  theme: "dark",
  tags: ["typescript", "node", "postgresql", "css"],
  description:
    "Eine Enterprise-Webplattform für den National Social Security Fund (NSSF) zur Verwaltung von Unternehmensinspektionen, Audit-Workflows und monatlicher Missionsplanung über regionale Zweigstellen hinweg.<br/><br/>Zu den Funktionen gehören die Master-Missionsplanung mit mehrstufigen Genehmigungsstatus, CamDX- und LACMS-Integration, Beitragsbenachrichtigungen, Bußgeldprüfungen sowie Excel-Exporte.",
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
        title: "Zentrale Module",
        items: [
          "<b>Master Mission Plan:</b> Monatliche Missionsplanung nach Zweigstelle mit mehrstufigen Status-Workflows (Submitted, Accepted, Approved, Returned) und Excel-Export.",
          "<b>Unternehmensintegrationen:</b> Direkte Unternehmenssuche und Synchronisation mit CamDX- und LACMS-Registern.",
          "<b>Inspektion & Audits:</b> Durchgängige Verwaltung für Neuinspektionen, Einführungsschreiben, Audit-Listen und Compliance-Prüfungen.",
          "<b>Beiträge & Bußgelder:</b> Beitragsbenachrichtigungen, Bußgeldprüfungen und Durchsetzungsverfolgung.",
        ],
      },
    },
  ],
} as const satisfies ProjectContent;

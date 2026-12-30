import printPatientForm from "../../../assets/images/projects/hspis/print-patient-form.jpg";

import type { ProjectContent } from "../../types";

export default {
  title: "HSPIS",
  theme: "light",
  tags: ["typescript", "node", "postgresql", "html"],
  description:
    "Das Health Service Provider Information System (HSPIS) ist eine Webanwendung für das Gesundheitsmanagement des National Social Security Fund (NSSF), die Krankenhäuser, Leistungsempfänger und Abrechnungsprozesse verbindet.<br/><br/>Es bietet eine schnelle Mitgliedersuche per Mitgliedscode, Ausweis, Beschäftigungs-ID oder QR-Scan zum Drucken von Patientenformularen sowie Module für Gesundheitsversorgung, Zahlungsansprüche, Arbeitsunfälle und Datensynchronisation.",
  components: [
    {
      type: "media",
      props: {
        type: "image",
        src: printPatientForm,
        alt: "HSPIS — Print Patient Form",
        caption: "Print Patient Form",
      },
    },
    {
      type: "list",
      props: {
        title: "Zentrale Module",
        items: [
          "<b>Mitgliedersuche & Patientenformulare:</b> Sofortige Verifizierung per Mitgliedscode, Ausweis, Beschäftigungs-ID oder QR-Code-Scan zum Drucken von Patientenformularen.",
          "<b>Leistungsempfänger & Gesundheitsversorgung:</b> Zentrale Verwaltung von Begünstigten und medizinischen Leistungen.",
          "<b>Zahlungsansprüche & Krankenhäuser:</b> Strukturierte Krankenhausverwaltung, Abrechnungseinreichung und Erstattungsprozesse.",
          "<b>Arbeitsunfälle, Berichte & Sync:</b> Verwaltung von Arbeitsunfällen, Reporting, NSSF-Benutzerverwaltung und Datensynchronisation.",
        ],
      },
    },
  ],
} as const satisfies ProjectContent;

import printPatientForm from "../../../assets/images/projects/hspis/print-patient-form.jpg";

import type { ProjectContent } from "../../types";

export default {
  title: "HSPIS",
  theme: "light",
  tags: ["typescript", "node", "postgresql", "html"],
  description:
    "The Health Service Provider Information System (HSPIS) is a healthcare management web application developed for the National Social Security Fund (NSSF) to connect hospitals, beneficiaries, and claims operations.<br/><br/>It provides fast member lookup via Member Code, ID Card, Employment ID, or QR scanning for printing patient forms, alongside dedicated modules for health care tracking, payment claims, work injury records, and data synchronization.",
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
        title: "Key Modules",
        items: [
          "<b>Member Lookup & Patient Forms:</b> Instant member verification by Member Code, ID Card, Employment ID, or QR code scan for printing patient forms.",
          "<b>Beneficiary & Health Care:</b> Centralized beneficiary records and health care service tracking across partner facilities.",
          "<b>Payment Claims & Hospitals:</b> Streamlined hospital administration, claim submissions, and reimbursement processing.",
          "<b>Work Injury, Reporting & Sync:</b> Dedicated work injury case management, operational reporting, NSSF user access control, and system synchronization.",
        ],
      },
    },
  ],
} as const satisfies ProjectContent;

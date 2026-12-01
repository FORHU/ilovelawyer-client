import { SUPPORT_EMAIL } from "./copy";
import type { PrivacyNotice } from "./privacy";

export const PRIVACY_PH: PrivacyNotice = {
  version: "ph-client-interim-2026-12-01",
  title: "Privacy information for Philippine clients",
  description: "How the Philippine client workspace handles your account, documents and privacy requests.",
  updated: "Interim notice - Updated 1 December 2026",
  sections: [
    {
      title: "Using the Philippine workspace",
      blocks: ["This interim notice covers the Philippine client site. You can create an account, organise a case, upload documents and contact support. Lawyer requests and the intake chat are closed on this site."],
    },
    {
      title: "What you share",
      blocks: ["We use the name, email and sign-in details you provide to open and secure your account. Your case can contain notes, attachments and information about other people. Include only what you need for your case. If you connect Gmail, the service uses the permissions you grant to help you select messages to import.", "We use this information to run your workspace, provide the features you request, respond to support messages and keep accounts secure."],
    },
    {
      title: "How documents are processed",
      blocks: ["When your AI processing choices allow it, uploaded documents can be processed to extract text from scans, categorise files and organise case information. This is separate from the client intake chat. Cloud services can store the file, extract text from scans and use AI to organise its contents. OpenAI is the default AI provider. You can review your AI choices in Settings.", "Service providers may process information outside the Philippines. You can ask support about recipients, storage and safeguards for your records."],
    },
    {
      title: "Keeping your information",
      blocks: ["Account details and saved files support your case workspace. Service and security records help us investigate technical problems and misuse. Backups and any records needed to meet legal obligations can remain after information disappears from the workspace. Contact support to ask about access, deletion or retention for a particular record."],
    },
    {
      title: "Your rights and how to reach us",
      blocks: [`Under the Philippine Data Privacy Act of 2012 (RA 10173), you can ask about our use of your data, request access or correction, object to processing, or request blocking or erasure where applicable. Send privacy questions through general support at ${SUPPORT_EMAIL}. You can also contact the National Privacy Commission (NPC) about a complaint at privacy.gov.ph.`],
    },
  ],
};

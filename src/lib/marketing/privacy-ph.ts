import { SUPPORT_EMAIL } from "./copy";
import type { PrivacyNotice } from "./privacy";

export const PRIVACY_PH: PrivacyNotice = {
  version: "ph-client-interim-2026-12-02-model-notice",
  title: "Privacy information for Philippine clients",
  description: "How the Philippine client workspace handles your account, documents and privacy requests.",
  updated: "Interim notice - Updated 2 December 2026",
  sections: [
    {
      title: "Using the Philippine workspace",
      blocks: ["This interim notice covers the Philippine client site. You can create an account, organise a case, upload documents and contact support. With your AI processing consent, intake can organise your account and relevant document text into a case brief. You can correct it in chat. Lawyer requests are closed on this site."],
    },
    {
      title: "What you share",
      blocks: ["We use the name, email and sign-in details you provide to open and secure your account. Your case can contain notes, attachments and information about other people. Include only what you need for your case. If you connect Gmail, the service uses the permissions you grant to help you select messages to import.", "We use this information to run your workspace, provide the features you request, respond to support messages and keep accounts secure."],
    },
    {
      title: "Cookies and browser storage",
      blocks: [
        "The Philippine site loads Google's sign-in script on the sign-in and sign-up screens and where you can connect Gmail. Opening those screens contacts Google even if you use email to sign in. The home, privacy, refunds and case list pages do not load that script. Cookies used by Google on its own services can vary with your browser settings and Google session.",
        "Your browser also stores display preferences such as the theme. An unfinished case can leave draft text and attached files in this browser so you can return to it. Clearing site data can remove those local drafts.",
      ],
      table: {
        headings: ["Site cookie", "When and why it is used"],
        rows: [
          ["refreshToken", "Set when you sign in. It lets the service renew your session. Page scripts cannot read it."],
          ["hasSession", "Set with refreshToken. It tells the app that it can try to restore your session. Both cookies can persist across browser sessions when the service remembers your sign-in. Signing out clears them."],
        ],
      },
    },
    {
      title: "How documents are processed",
      blocks: ["When your AI processing choices allow it, uploaded documents can be processed to extract text from scans, categorise files and organise case information. This is separate from the client intake chat. Cloud services can store the file, extract text from scans and use AI to organise its contents. OpenAI is the default AI provider. Before DeepSeek can be enabled for Philippine clients, we publish an advance notice in the signed-in workspace. If DeepSeek is enabled and used, relevant case or document text may be sent to DeepSeek in China, subject to your AI processing choices. You can review your AI choices in Settings.", "Service providers may process information outside the Philippines. You can ask support about recipients, storage and safeguards for your records."],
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

// The public face of each AI employee: what the chat panel needs to show.
// Safe to ship to the browser. How an employee thinks (personality, system
// prompt) lives server-side in employees.ts.

export interface AiEmployeeProfile {
  id: string;
  name: string;
  role: string;
  // Shown as the employee's first message when a conversation starts.
  greeting: string;
  // Extra tools the chat panel offers for this employee. The tools are run
  // by the application when the user asks for them, never by the AI itself.
  tools?: "documents";
}

export const AI_EMPLOYEE_PROFILES: AiEmployeeProfile[] = [
  {
    id: "document-assistant",
    name: "Rani",
    role: "Document Assistant",
    greeting:
      "Halo, saya Rani, Document Assistant di kantor ini. Lampirkan file dengan tombol di bawah, lalu pilih yang ingin dikerjakan: konversi ke PDF, gabung atau pisah PDF, PDF ke gambar, atau ambil teks (OCR).",
    tools: "documents",
  },
  {
    id: "translator",
    name: "Dinda",
    role: "Translator",
    greeting:
      "Halo, saya Dinda, Translator. Kirim teks yang ingin diterjemahkan dan sebutkan bahasa tujuannya.",
  },
];

export function getAiEmployeeProfile(id: string): AiEmployeeProfile | undefined {
  return AI_EMPLOYEE_PROFILES.find((profile) => profile.id === id);
}

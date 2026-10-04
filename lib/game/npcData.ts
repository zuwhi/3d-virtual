import { getAiEmployeeProfile } from "../ai/employeeProfiles";
import {
  DESK_CHAIR_DISTANCE,
  DESKS,
  type Vec3,
} from "./officeLayout";

export type NpcActivity = "working" | "idle";

export interface NpcData {
  id: string;
  name: string;
  role: string;
  position: Vec3;
  // Facing angle around the y axis; 0 faces +z, Math.PI faces the back wall.
  rotation: number;
  activity: NpcActivity;
  // Shown one line at a time when the player talks to the NPC.
  dialogue: string[];
  // Set for NPCs that are AI employees: interacting opens the AI chat panel
  // for this employee instead of the scripted dialogue.
  aiEmployeeId?: string;
  appearance: {
    hair: string;
    shirt: string;
    skin?: string;
    longHair?: boolean;
  };
}

// Seat of a desk from the office layout: on its chair, turned with the chair,
// so an NPC stays in place if the desk is moved.
function deskSeat(deskId: string): Pick<NpcData, "position" | "rotation"> {
  const desk = DESKS.find((d) => d.id === deskId);
  if (!desk) throw new Error(`Unknown desk "${deskId}"`);
  const [x, y, z] = desk.position;
  return {
    position: [x + (desk.chairOffset ?? 0), y, z + DESK_CHAIR_DISTANCE],
    rotation: Math.PI + (desk.chairRotation ?? 0),
  };
}

// Identity of an NPC that is an AI employee, taken from its AI profile so the
// name and role are defined in one place.
function aiStaff(employeeId: string): Pick<NpcData, "name" | "role" | "dialogue" | "aiEmployeeId"> {
  const profile = getAiEmployeeProfile(employeeId);
  if (!profile) throw new Error(`Unknown AI employee "${employeeId}"`);
  return { name: profile.name, role: profile.role, dialogue: [], aiEmployeeId: profile.id };
}

// Placeholder staff. Everything about an NPC lives here, so this list can
// later be replaced by data loaded from a backend.
export const NPCS: NpcData[] = [
  {
    id: "rani",
    ...aiStaff("document-assistant"),
    ...deskSeat("a1"),
    activity: "working",
    appearance: { hair: "#2b2230", shirt: "#e86a92", longHair: true },
  },
  {
    id: "fajar",
    name: "Fajar",
    role: "IT Support",
    ...deskSeat("a2"),
    activity: "working",
    dialogue: [
      "Hai, sebentar ya, saya sedang memperbaiki server.",
      "Kalau laptopmu bermasalah, tinggalkan saja di meja saya.",
    ],
    appearance: { hair: "#1f1f24", shirt: "#3fb7a5", skin: "#e0a67c" },
  },
  {
    id: "dinda",
    ...aiStaff("translator"),
    ...deskSeat("a3"),
    activity: "idle",
    appearance: { hair: "#6b3f2a", shirt: "#f2a65a", longHair: true },
  },
  {
    id: "gilang",
    name: "Gilang",
    role: "Finance",
    ...deskSeat("b1"),
    activity: "working",
    dialogue: [
      "Halo, saya sedang merekap laporan keuangan.",
      "Nota pengeluaran bisa diserahkan paling lambat hari Jumat.",
    ],
    appearance: { hair: "#3a2a1e", shirt: "#f4f4f6", skin: "#f1c29b" },
  },
  {
    id: "arka",
    name: "Arka",
    role: "Product Designer",
    ...deskSeat("b2"),
    activity: "idle",
    dialogue: [
      "Hmm... saya sedang mencari inspirasi.",
      "Menurutmu warna biru atau hijau yang lebih cocok?",
      "Terima kasih, nanti saya coba keduanya.",
    ],
    appearance: { hair: "#5a4632", shirt: "#8a6fe8", skin: "#d99b74" },
  },
  {
    id: "salva",
    name: "Salva",
    role: "Marketing",
    ...deskSeat("b3"),
    activity: "working",
    dialogue: [
      "Hai! Saya sedang menyiapkan materi kampanye.",
      "Ada ide untuk konten minggu depan?",
    ],
    appearance: { hair: "#2b2230", shirt: "#ef6f6c", longHair: true },
  },
];

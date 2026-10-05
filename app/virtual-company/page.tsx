import type { Metadata } from "next";
import VirtualCompany from "@/components/virtual-company/VirtualCompany";

export const metadata: Metadata = {
  title: "Virtual Company",
  description: "Walk around the company campus in 3D",
};

export default function VirtualCompanyPage() {
  return <VirtualCompany />;
}

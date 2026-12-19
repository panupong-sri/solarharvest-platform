import type { Metadata } from "next";
import { AtlasPage } from "@/components/atlas/AtlasPage";

export const metadata: Metadata = {
  title: "SolarHarvest — solar atlas, yield simulator and wiki",
  description: 
    "Explore where solar power is cheap, simulate the yield, battery and finances of your own system, and learn the physics behind each number.",
};

export default function Page() {
  return <AtlasPage />;
}

import type { Metadata } from "next";
import MyCatView from "./MyCatView";

export const metadata: Metadata = {
  title: "내 고양이 | 우리냥이맘마",
  robots: { index: false, follow: false },
};

export default function MyCatPage() {
  return <MyCatView />;
}

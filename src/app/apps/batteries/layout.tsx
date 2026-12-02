import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AppFrame } from "@/components/app-frame";
import manifest from "./manifest";

export const metadata: Metadata = {
  title: manifest.name,
  description: manifest.description,
};

export default function Layout({ children }: { children: ReactNode }) {
  return <AppFrame app={manifest}>{children}</AppFrame>;
}

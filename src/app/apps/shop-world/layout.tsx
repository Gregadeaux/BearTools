import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { AppFrame } from "@/components/app-frame";
import { Frame } from "./_components/frame";
import manifest from "./manifest";

export const metadata: Metadata = {
  title: manifest.name,
  description: manifest.description,
};

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <Suspense>
      <Frame framed={<AppFrame app={manifest}>{children}</AppFrame>}>
        <div data-tool={manifest.slug} data-accent={manifest.accent}>
          {children}
        </div>
      </Frame>
    </Suspense>
  );
}

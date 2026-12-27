import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { cards } from "@/lib/apps/presentation";
import type { AppManifest } from "@/lib/apps/types";
import { AppIcon } from "./app-icon";

/** The tool's artwork and palette follow its card on the homepage. */
export function AppFrame({
  app,
  children,
}: {
  app: AppManifest;
  children: ReactNode;
}) {
  const card = cards[app.slug];
  return (
    <div
      data-tool={app.slug}
      data-accent={app.accent}
      className="mx-auto flex w-9/10 max-w-[1140px] flex-col gap-6 pt-6 pb-14"
    >
      <header
        className="relative isolate flex items-center justify-between gap-2 overflow-hidden rounded-[20px] border border-border bg-accent-soft px-5 py-5 sm:px-8 sm:py-6"
        style={{ backgroundColor: card && `var(--toolbox-${card.color})` }}
      >
        <div className="flex min-w-0 flex-col gap-2">
          <Link href="/" className="w-fit text-sm font-medium text-inherit no-underline hover:underline">
            ← Team toolbox
          </Link>
          <h1 className="max-sm:mt-2 text-[clamp(1.65rem,4vw,2.75rem)] leading-tight font-bold tracking-tighter">
            {app.slug === "parts" ? "Parts MCP" : app.name}
          </h1>
          <p className="max-w-xl text-sm sm:text-base">{card?.summary ?? app.description}</p>
        </div>
        {card ? (
          <>
            <div
              aria-hidden="true"
              className="absolute inset-y-0 right-0 -z-10 w-1/2 mask-l-from-50%"
              style={{
                backgroundImage: "radial-gradient(var(--toolbox-dots) 1px, transparent 1px)",
                backgroundSize: "14px 14px",
              }}
            />
            <Image
              src={`/toolbox/${card.image}.svg`}
              width={300}
              height={170}
              alt=""
              unoptimized
              className="absolute top-1 right-1 h-12 w-auto min-[440px]:h-14 sm:static sm:h-32"
            />
          </>
        ) : <AppIcon app={app} size="lg" />}
      </header>
      {children}
    </div>
  );
}

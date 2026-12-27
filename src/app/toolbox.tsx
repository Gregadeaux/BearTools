"use client";

import Image from "next/image";
import { useState } from "react";
import { Button } from "@ui-sdk/react/button";
import { AppIcon } from "@/components/app-icon";
import { AppLink } from "@/components/app-link";
import type { AppManifest } from "@/lib/apps/types";

import { cards, filters, type Filter } from "@/lib/apps/presentation";

const order = Object.keys(cards);
function rank(app: AppManifest) {
  return Object.hasOwn(cards, app.slug) ? order.indexOf(app.slug) : order.length;
}

export function Toolbox({ apps }: { apps: AppManifest[] }) {
  const [filter, setFilter] = useState<Filter>("All apps");
  const sorted = [...apps].sort((a, b) => rank(a) - rank(b));
  const compact = filter === "All apps" && sorted.length === 7;

  return (
    <div data-home className="mx-auto w-9/10 max-w-[1140px] pb-12">
      <div className="flex flex-col gap-4 pt-6 pb-5 sm:pt-10 sm:pb-7 lg:flex-row lg:items-end lg:justify-between">
        <h1 className="text-[clamp(2.25rem,4vw,3.75rem)] leading-[1.04] font-bold tracking-tighter">
          Team toolbox
        </h1>
        <div className="flex flex-wrap gap-1">
          {filters.map((label) => (
            <Button
              key={label}
              aria-pressed={filter === label}
              onClick={() => setFilter(label)}
              className="rounded-full border-0 bg-transparent px-2.5 py-2 text-[13px] font-semibold text-muted-foreground shadow-none hover:bg-muted aria-pressed:bg-(--toolbox-ink) aria-pressed:text-(--toolbox-card) sm:px-4 sm:text-sm"
            >
              {label}
            </Button>
          ))}
        </div>
      </div>
      <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-12">
        {sorted.map((app, index) => {
          const card = cards[app.slug];
          if (filter !== "All apps" && card?.category !== filter) return null;
          const small = compact && index >= 3;
          return (
            <li key={app.slug} className={small ? "lg:col-span-3" : "lg:col-span-4"}>
              <AppLink app={app} className="group block h-full overflow-hidden rounded-[20px] border border-border bg-(--toolbox-card) text-inherit no-underline focus-visible:outline-2 focus-visible:outline-offset-2 motion-safe:transition motion-safe:hover:-translate-y-1 hover:shadow-lg">
                <div
                  className="relative grid h-[150px] place-items-center bg-muted"
                  style={{
                    backgroundColor: card && `var(--toolbox-${card.color})`,
                    backgroundImage: "radial-gradient(var(--toolbox-dots) 0.85px, transparent 1px)",
                    backgroundSize: "14px 14px",
                  }}
                >
                  <span aria-hidden="true" className="absolute top-4 left-4 font-mono text-xs font-bold tracking-widest opacity-55">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  {card ? (
                    <Image src={`/toolbox/${card.image}.svg`} width={300} height={170}
                      alt="" unoptimized className="h-[149px] w-full object-contain motion-safe:transition-transform motion-safe:group-hover:scale-105" />
                  ) : <AppIcon app={app} size="lg" />}
                </div>
                <div className={small ? "px-4 py-5" : "px-[22px] py-5"}>
                  <h2 className={`flex items-center justify-between gap-1 leading-tight font-bold tracking-tight ${small ? "text-[clamp(18px,1.7vw,21px)]" : "text-2xl"}`}>
                    {app.slug === "parts" ? "Parts MCP" : app.name}
                    <span aria-hidden="true" className="text-2xl font-normal">↗</span>
                  </h2>
                  <p className={`mt-2 leading-normal text-muted-foreground ${small ? "text-sm" : "text-[15px]"}`}>
                    {card?.summary ?? app.description}
                  </p>
                </div>
              </AppLink>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

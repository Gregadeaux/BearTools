import type { AppManifest } from "./types";
import elevator from "@/app/apps/elevator/manifest";
import batteries from "@/app/apps/batteries/manifest";
import shot from "@/app/apps/shot/manifest";
import parts from "@/app/apps/parts/manifest";
import shopWorld from "@/app/apps/shop-world/manifest";
import bearsim from "@/app/apps/bearsim/manifest";
import spacers from "@/app/apps/spacers/manifest";
import pulleys from "@/app/apps/pulleys/manifest";
import nesting from "@/app/apps/nesting/manifest";
import trainingSim from "@/app/apps/training-sim/manifest";

/**
 * Every mini-app, in the order the sidebar and overview show them.
 * `npm run new:app` adds a line here; `npm run check:apps` fails if a folder is missing.
 */
export const apps: AppManifest[] = [
  elevator,
  batteries,
  shot,
  parts,
  shopWorld,
  bearsim,
  spacers,
  pulleys,
  nesting,
  trainingSim,
  // new-app:insert (keep this line; the generator adds apps above it)
  {
    slug: "robots",
    href: "/robots",
    name: "Robot Archive",
    description:
      "The top 100 FRC robots of each season since 2016: CAD, code, technical binders, autos and what teams used.",
    accent: "green",
    status: "live",
    usesDatabase: false,
    authors: ["BearTools maintainers"],
  },
  {
    slug: "bearparts",
    href: "https://bearparts.fly.dev",
    name: "BearParts",
    description:
      "The machine shop's part queue: upload a DXF, see how to machine it, then claim and finish parts.",
    accent: "amber",
    status: "live",
    usesDatabase: false,
    authors: ["BearTools maintainers"],
  },
  {
    slug: "beartasks",
    href: "https://beartasks.fly.dev",
    name: "BearTasks",
    description:
      "The team's projects and tasks: lists and boards, assignments, due dates, files and comments.",
    accent: "teal",
    status: "live",
    usesDatabase: false,
    authors: ["BearTools maintainers"],
  },
];

export function visibleApps(): AppManifest[] {
  if (process.env.NODE_ENV !== "production") return apps;
  return apps.filter((app) => app.status === "live");
}

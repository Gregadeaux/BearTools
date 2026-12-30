"use client";

import { useEffect, useState } from "react";
import { Button } from "@ui-sdk/react/button";
import Image from "next/image";
import gallery from "./gallery.png";
import { Card } from "@/components/card";

const repo = "Gregadeaux/BearSim";
const releases = "https://github.com/" + repo + "/releases";
const platforms = [
  ["Windows", "64-bit", "Windows", "Extract the entire ZIP and open BearSim.exe."],
  ["macOS", "Apple silicon and Intel", "macOS", "Extract the ZIP and open BearSim.app."],
  ["Linux", "x86-64", "Linux", "Extract the ZIP and run ./BearSim.x86_64."],
];

type Release = { tag_name: string; assets: { name: string; size: number }[] };

export default function Page() {
  const [build, setBuild] = useState<Release | "unavailable" | "empty" | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    let active = true;
    async function load() {
      try {
        const response = await fetch("https://api.github.com/repos/" + repo + "/releases/latest", {
          signal: controller.signal,
        });
        if (response.status === 404) {
          if (active) setBuild("empty");
          return;
        }
        if (!response.ok) throw new Error("GitHub unavailable");
        const release: Release = await response.json();
        if (!Array.isArray(release.assets)) throw new Error("No assets");
        if (active) setBuild(release);
      } catch {
        if (active) setBuild("unavailable");
      } finally {
        clearTimeout(timer);
      }
    }
    void load();
    return () => { active = false; clearTimeout(timer); controller.abort(); };
  }, []);
  const latest = typeof build === "object" ? build : null;
  return (
    <div className="grid gap-5">
      <Card className="grid items-center gap-5 lg:grid-cols-2">
        <div className="min-w-0 space-y-4">
        <span className="inline-flex rounded-ui bg-accent-soft px-3 py-1 text-sm font-semibold text-accent">
          CRESCENDO · REEFSCAPE · Workshop
        </span>
        <h2 className="text-3xl font-bold tracking-tight">Practice together on your local network</h2>
        <p className="max-w-2xl text-muted-foreground">
          Compare robot designs, rehearse autonomous routes or watch a match from the stands.
          Everyone in a lobby should use the same release.
        </p>
        <p aria-live="polite" className="text-sm font-medium">
          {latest ? "Latest release · " + latest.tag_name : build === "empty"
            ? "The first public release is not available yet." : build === "unavailable"
            ? "Could not check GitHub. Try the release page directly." : "Checking for builds…"}
        </p>
        </div>
        <Image src={gallery} alt="Spectator view of the REEFSCAPE practice field" className="w-full rounded-ui" sizes="(min-width: 1024px) 520px, 90vw" />
      </Card>
      <div className="grid gap-4 md:grid-cols-3">
        {platforms.map(([name, arch, key, instructions]) => {
          const file = "BearSim-" + key + ".zip";
          const asset = latest?.assets.find((a) => a.name === file);
          return (
            <Card key={key} className="flex flex-col gap-3">
              <h3 className="text-xl font-semibold">{name}</h3>
              <p className="text-sm text-muted-foreground">{arch}</p>
              <p className="grow text-sm">{instructions}</p>
              {asset && latest ? (
                <Button render={<a href={releases + "/download/" + encodeURIComponent(latest.tag_name) + "/" + file} />}>
                  Download ZIP · {(asset.size / 1048576).toFixed(1)} MB
                </Button>
              ) : <p className="text-sm text-muted-foreground">{build ? "Download unavailable" : "Checking…"}</p>}
            </Card>
          );
        })}
      </div>
      <Card className="space-y-3">
        <p className="text-sm text-muted-foreground">Public builds use simplified fields. The apps are unsigned. macOS and Linux have not been playtested yet.</p>
        <h3 className="text-xl font-semibold">Start a match</h3>
        <p>Press H to name a lobby, select a game and host. Choose your robot and alliance.</p>
        <p>On another computer, press J to browse. Select the lobby and press Enter to join or W to watch.</p>
        {build && build !== "empty" && (
          <Button render={<a href={releases} />}>Release notes and previous builds</Button>
        )}
      </Card>
    </div>
  );
}

import { ToolboxHeader } from "@/components/toolbox-header";
import { visibleApps } from "@/lib/apps/registry";
import { Toolbox } from "./toolbox";

export default function Home() {
  return (
    <>
      <ToolboxHeader />
      <Toolbox apps={visibleApps()} />
    </>
  );
}

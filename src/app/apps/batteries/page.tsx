import { Suspense } from "react";
import { Card } from "@/components/card";
import { BatteryDashboard } from "./_components/battery-dashboard";
import { loadBatteries } from "./_lib/load";

async function Batteries() {
  return <BatteryDashboard batteries={await loadBatteries()} />;
}

export default function Page() {
  return (
    <Suspense
      fallback={
        <Card>
          <p className="text-sm text-muted-foreground">Loading batteries…</p>
        </Card>
      }
    >
      <Batteries />
    </Suspense>
  );
}

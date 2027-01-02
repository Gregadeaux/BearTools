import { Suspense } from "react";
import { Card } from "@/components/card";
import { TrainingSim } from "./_components/training-sim";
import { loadBoards } from "./_server/load-boards";

async function Simulator() {
  return <TrainingSim boards={await loadBoards()} />;
}

export default function Page() {
  return (
    <Suspense
      fallback={
        <Card>
          <p className="text-sm text-muted-foreground">Loading the field…</p>
        </Card>
      }
    >
      <Simulator />
    </Suspense>
  );
}

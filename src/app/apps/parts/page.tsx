import Link from "next/link";
import { Card } from "@/components/card";

const EXAMPLES = ["WCP-0940", "kraken x60", "1.125 hex bearing", "60 tooth 20dp gear"];

export default function Page() {
  return (
    <div className="flex flex-col gap-4">
      <Card className="flex flex-col gap-3">
        <h2 className="text-lg font-medium">What it does</h2>
        <p>
          Claude can look up a real part while it designs: its dimensions, where it bolts on, how to
          use it well, and its STEP file. It asks by part number or by description.
        </p>
        <ul className="flex flex-wrap gap-2">
          {EXAMPLES.map((example) => (
            <li key={example} className="rounded-ui bg-accent-soft px-2 py-1 text-sm text-accent">
              {example}
            </li>
          ))}
        </ul>
        <p>
          It can also research the <a href="/robots">Robot Archive</a>: find top robots by season,
          mechanism or team, and read their technical binders. Try “Design an elevator based on the
          best elevators in 2023”.
        </p>
      </Card>
      <Card className="flex flex-col gap-3">
        <h2 className="text-lg font-medium">Connect Claude</h2>
        <p>
          In Claude, add a custom connector with the address{" "}
          <code className="break-all">https://beartools.fly.dev/apps/parts/mcp</code>. Claude then
          asks you to sign in with the account you use here.
        </p>
        <p className="text-sm text-muted-foreground">
          Advice marked “draft” has not been checked by a lead or admin yet.{" "}
          <Link href="/apps/parts/review">Review advice</Link>
        </p>
      </Card>
    </div>
  );
}

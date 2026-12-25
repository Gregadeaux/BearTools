import Link from "next/link";
import { Card } from "@/components/card";

const EXAMPLES = ["WCP-0940", "kraken x60", "1.125 hex bearing", "60 tooth 20dp gear"];

// This page is public, so it explains the library without showing what is in it.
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
      </Card>
      <Card className="flex flex-col gap-3">
        <h2 className="text-lg font-medium">Connect Claude</h2>
        <p>
          The library is for our team only, so it needs a key. Ask a mentor for the connector
          address, then add it in Claude as a custom connector. Don’t share the address: it contains
          the key.
        </p>
        <p className="text-sm text-muted-foreground">
          Advice marked “draft” has not been checked by a mentor yet.{" "}
          <Link href="/apps/parts/review">Mentors: review advice</Link>
        </p>
      </Card>
    </div>
  );
}

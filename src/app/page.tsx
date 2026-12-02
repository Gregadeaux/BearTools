import Link from "next/link";
import { Card } from "@/components/card";
import { visibleApps } from "@/lib/apps/registry";

export default function Home() {
  const apps = visibleApps();

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Apps</h1>
        <p className="text-sm text-muted-foreground">
          Small tools built by students. Pick one to open it.
        </p>
      </header>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {apps.map((app) => (
          <li key={app.slug}>
            <Link
              href={`/apps/${app.slug}`}
              className="block h-full rounded-ui no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <Card className="flex h-full flex-col gap-2 transition-colors hover:bg-muted">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-medium">{app.name}</h2>
                  {app.status === "draft" ? (
                    <span className="rounded-ui border border-border px-1.5 py-0.5 text-xs text-muted-foreground">
                      Draft
                    </span>
                  ) : null}
                </div>
                <p className="text-sm text-muted-foreground">
                  {app.description}
                </p>
              </Card>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

import { AppIcon } from "@/components/app-icon";
import { AppLink } from "@/components/app-link";
import { Card } from "@/components/card";
import { visibleApps } from "@/lib/apps/registry";

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <Card className="flex flex-col gap-1">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-3xl font-semibold tracking-tight tabular-nums">
        {value}
      </dd>
    </Card>
  );
}

export default function Home() {
  const apps = visibleApps();
  const authors = new Set(apps.flatMap((app) => app.authors));

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Overview</h1>
        <p className="text-sm text-muted-foreground">
          Small tools built by students. Pick one to open it.
        </p>
      </header>

      <dl className="grid gap-4 sm:grid-cols-3">
        <Stat label="Apps" value={apps.length} />
        <Stat
          label="Using the database"
          value={apps.filter((app) => app.usesDatabase).length}
        />
        <Stat label="Contributors" value={authors.size} />
      </dl>

      <section className="flex flex-col gap-4">
        <h2 className="text-lg font-medium">Apps</h2>
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {apps.map((app) => (
            <li key={app.slug} data-accent={app.accent}>
              <AppLink
                app={app}
                className="group block h-full rounded-ui no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <Card className="flex h-full flex-col gap-4 transition-colors group-hover:border-accent">
                  <div className="flex items-center gap-3">
                    <AppIcon app={app} />
                    <h3 className="font-medium">{app.name}</h3>
                  </div>
                  <p className="flex-1 text-sm text-muted-foreground">
                    {app.description}
                  </p>
                  <div className="flex flex-wrap gap-2 text-xs">
                    {app.usesDatabase ? (
                      <span className="rounded-full bg-accent-soft px-2 py-0.5 font-medium text-accent">
                        Database
                      </span>
                    ) : null}
                    {app.status === "draft" ? (
                      <span className="rounded-full border border-border px-2 py-0.5 text-muted-foreground">
                        Draft
                      </span>
                    ) : null}
                  </div>
                </Card>
              </AppLink>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

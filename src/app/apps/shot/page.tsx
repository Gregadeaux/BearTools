import { Suspense } from "react";
import { ShotCalculator } from "./_components/shot-calculator";
import { DEFAULTS, parseSettings } from "./_lib/settings";

// A shared link carries the settings in its query string, which is only known
// per request. Everyone gets the default calculator at once; a shared link then
// swaps in its own settings.
async function SharedCalculator({
  searchParams,
}: Pick<PageProps<"/apps/shot">, "searchParams">) {
  const settings = parseSettings(await searchParams);
  return <ShotCalculator key={JSON.stringify(settings)} initial={settings} />;
}

export default function Page({ searchParams }: PageProps<"/apps/shot">) {
  return (
    <Suspense fallback={<ShotCalculator initial={DEFAULTS} />}>
      <SharedCalculator searchParams={searchParams} />
    </Suspense>
  );
}

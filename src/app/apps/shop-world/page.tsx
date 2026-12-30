import { Suspense } from "react";
import { getDb } from "@/lib/db/client";
import { ShopWorld } from "./_components/client-only";
import { loadOpenFlags } from "./_server/activity";
import { loadStart } from "./_server/data";
import { readId } from "./_server/check";

type Props = PageProps<"/apps/shop-world">;

async function Shop({ searchParams }: Pick<Props, "searchParams">) {
  const { shop, idea, area } = await searchParams;
  const id = (value: typeof shop) => readId(typeof value === "string" ? value : null) ?? undefined;
  const start = await loadStart(id(shop), { idea: id(idea), area: id(area) });
  const openFlags = start.me.isLead ? (await loadOpenFlags(await getDb())).length : 0;
  return <ShopWorld start={start} openFlags={{ open: openFlags }} />;
}

export default function Page({ searchParams }: Props) {
  // The site's header is 76 px high, and 90 px from 640 px up. The shop gets the rest, and nothing scrolls.
  // The dressing room and the bench need some height, so in a low window or zoomed in, the page scrolls there.
  return (
    <div className="h-[calc(100dvh-76px)] min-h-80 has-data-tall:min-h-140 bg-(--toolbox-blue) sm:h-[calc(100dvh-90px)]">
      <Suspense fallback={<p className="grid h-full place-items-center">Opening the shop…</p>}>
        <Shop searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

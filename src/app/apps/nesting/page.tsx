import { Suspense } from "react";
import { NestingTool } from "./_components/nesting-tool";

// BearParts opens this page with a cut list in the address, which is only known per request.
async function FromLink({ searchParams }: Pick<PageProps<"/apps/nesting">, "searchParams">) {
  const { cut, machine } = await searchParams;
  return (
    <NestingTool
      cut={typeof cut === "string" ? cut : null}
      machine={machine === "laser" || machine === "cnc" ? machine : null}
    />
  );
}

export default function Page({ searchParams }: PageProps<"/apps/nesting">) {
  return (
    <Suspense fallback={<NestingTool cut={null} machine={null} />}>
      <FromLink searchParams={searchParams} />
    </Suspense>
  );
}

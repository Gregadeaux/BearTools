import Link from "next/link";

export function SiteHeader() {
  return (
    <header className="border-b border-border">
      <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between px-4 sm:px-6">
        <Link href="/" className="font-semibold tracking-tight no-underline">
          BearTools
        </Link>
        <nav aria-label="Main" className="text-sm text-muted-foreground">
          <Link href="/" className="no-underline hover:text-foreground">
            All apps
          </Link>
        </nav>
      </div>
    </header>
  );
}

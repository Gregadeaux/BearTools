import Image from "next/image";
import { Suspense } from "react";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@ui-sdk/react/popover";
import { SignOutButton } from "@/components/sign-out-button";
import { visibleApps } from "@/lib/apps/registry";
import { getMember } from "@/lib/auth/server";
import Link from "next/link";
import { MobileNav } from "./mobile-nav";

async function Account() {
  const member = await getMember();
  if (!member) return null;
  const initials = member.name.trim().split(/\s+/).slice(0, 2)
    .map((part) => part.charAt(0)).join("").toUpperCase();

  return (
    <Popover>
      <PopoverTrigger
        aria-label={`Account for ${member.name}`}
        className="size-10 rounded-full border-0 bg-(--toolbox-gold) p-0 text-sm font-semibold text-(--toolbox-navy)"
      >
        {initials || "?"}
      </PopoverTrigger>
      <PopoverContent>
        <PopoverTitle>{member.name}</PopoverTitle>
        <SignOutButton />
      </PopoverContent>
    </Popover>
  );
}

export function ToolboxHeader({ withMenu = false }: { withMenu?: boolean }) {
  return (
    <header className="bg-(--toolbox-navy) text-(--toolbox-card)">
      <div className="mx-auto flex h-19 w-9/10 max-w-[1140px] items-center gap-3 sm:h-[90px] sm:gap-5">
        <Link href="/" aria-label="BearTools home" className="mr-auto flex items-center gap-3 text-inherit no-underline sm:gap-5">
          <Image src="/toolbox/team930.png" alt="Team 930 Mukwonago BEARs Robotics"
            width={101} height={60} unoptimized className="w-16 sm:w-[101px]" />
          <span className="border-l border-current/30 pl-3 text-xl font-bold tracking-tight sm:pl-5 sm:text-[25px]">
            BearTools
          </span>
        </Link>
        {withMenu ? (
          <Suspense>
            <MobileNav apps={visibleApps()} />
          </Suspense>
        ) : (
          <span className="hidden font-mono text-xs font-bold tracking-widest sm:block">
            TEAM 930
          </span>
        )}
        <Suspense fallback={<span className="size-10" />}>
          <Account />
        </Suspense>
      </div>
    </header>
  );
}

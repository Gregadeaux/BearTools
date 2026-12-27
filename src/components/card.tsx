import type { ComponentProps } from "react";

/** A bordered surface. Pass className to add spacing or layout. */
export function Card({ className = "", ...props }: ComponentProps<"div">) {
  return (
    <div
      className={`min-w-0 rounded-[20px] border border-border bg-background p-4 sm:p-6 ${className}`}
      {...props}
    />
  );
}

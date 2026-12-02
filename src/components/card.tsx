import type { ComponentProps } from "react";

/** A bordered surface. Pass className to add spacing or layout. */
export function Card({ className = "", ...props }: ComponentProps<"div">) {
  return (
    <div
      className={`rounded-ui border border-border bg-background p-5 ${className}`}
      {...props}
    />
  );
}

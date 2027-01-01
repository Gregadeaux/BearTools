import type { Issue } from "@/lib/printing/part";

export function IssueList({ issues }: { issues: Issue[] }) {
  return (
    <ul aria-live="polite" className="flex flex-col gap-2 text-sm empty:hidden">
      {issues.map(({ level, text }) => (
        <li
          key={text}
          className={`rounded-ui border px-3 py-2 ${level === "error" ? "border-destructive" : "border-border bg-muted"}`}
        >
          <strong className={level === "error" ? "text-destructive" : ""}>
            {level === "error" ? "Error: " : "Warning: "}
          </strong>
          {text}
        </li>
      ))}
    </ul>
  );
}

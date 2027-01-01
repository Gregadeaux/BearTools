import { Button } from "@ui-sdk/react/button";
import { Checkbox, CheckboxIndicator } from "@ui-sdk/react/checkbox";
import { useMemo } from "react";
import { QuantityInput } from "@/components/printing/quantity-input";
import { formatLength, type Unit } from "@/lib/printing/units";
import { MAX_EACH, type PartRow } from "../_lib/parts";
import { loopBox, scaleShape } from "../_lib/shape";
import { shapePath } from "./drawing";

function PartPicture({ shape }: Pick<PartRow, "shape">) {
  const { path, width, height } = useMemo(() => {
    const { maxX, maxY } = loopBox(shape.outer);
    return { path: shapePath(shape, maxY), width: maxX, height: maxY };
  }, [shape]);
  const room = Math.max(width, height) * 0.03;
  return (
    <svg
      aria-hidden="true"
      viewBox={`${-room} ${-room} ${width + 2 * room} ${height + 2 * room}`}
      className="size-12 shrink-0"
    >
      <path
        d={path}
        fillRule="evenodd"
        className="fill-accent-soft stroke-accent"
        strokeWidth={1.25}
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

export function PartList({
  rows,
  unit,
  problems,
  onChange,
}: {
  rows: PartRow[];
  unit: Unit;
  /** What keeps a part off the sheet, by its id. */
  problems: Map<string, string>;
  onChange: (rows: PartRow[]) => void;
}) {
  const update = (id: string, change: Partial<PartRow>) =>
    onChange(rows.map((row) => (row.id === id ? { ...row, ...change } : row)));

  return (
    <ol className="flex flex-col divide-y divide-border">
      {rows.map((row, index) => {
        const { maxX, maxY } = loopBox(row.shape.outer);
        const facts = [
          `${formatLength(maxX, unit).replace(/ \w+$/, "")} × ${formatLength(maxY, unit)}`,
          row.material,
          row.thickness === null ? null : `${formatLength(row.thickness, unit)} thick`,
        ].filter(Boolean);
        const other = row.guessed === "in" ? "mm" : "in";
        return (
          <li key={row.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3 first:pt-0 last:pb-0">
            <Checkbox
              aria-label={`Nest ${row.name}`}
              checked={row.included}
              onCheckedChange={(checked) => update(row.id, { included: checked === true })}
            >
              <CheckboxIndicator />
            </Checkbox>
            <span className="w-5 shrink-0 text-right text-sm font-semibold text-accent tabular-nums">{index + 1}</span>
            <PartPicture shape={row.shape} />
            <div className={`min-w-36 flex-1 text-sm ${row.included ? "" : "opacity-60"}`}>
              <p className="font-medium wrap-anywhere">
                {row.page ? (
                  <a href={row.page} target="_blank" rel="noreferrer">
                    {row.name}
                  </a>
                ) : (
                  row.name
                )}
              </p>
              <p className="text-muted-foreground">{facts.join(" · ")}</p>
              {problems.has(row.id) ? <p className="text-destructive">{problems.get(row.id)}</p> : null}
              {row.warnings.map((text) => (
                <p key={text}>{text}</p>
              ))}
              {row.guessed ? (
                <p>
                  The file doesn&apos;t say its units, so this is a guess.{" "}
                  <Button
                    onClick={() =>
                      update(row.id, {
                        guessed: other,
                        shape: scaleShape(row.shape, other === "in" ? 25.4 : 1 / 25.4),
                      })
                    }
                  >
                    Use {other === "in" ? "inches" : "millimeters"}
                  </Button>
                </p>
              ) : null}
            </div>
            <div className="flex items-center gap-2">
              <QuantityInput
                label={row.name}
                max={MAX_EACH}
                value={row.quantity}
                onChange={(quantity) => update(row.id, { quantity })}
              />
              <Button
                aria-label={`Remove ${row.name}`}
                onClick={() => onChange(rows.filter((one) => one.id !== row.id))}
              >
                Remove
              </Button>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

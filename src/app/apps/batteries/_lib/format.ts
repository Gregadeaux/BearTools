export type Metric = "resistance" | "voltage" | "charge";

export const METRICS: Record<
  Metric,
  { title: string; unit: string; digits: number }
> = {
  resistance: { title: "Internal resistance", unit: "Ω", digits: 3 },
  voltage: { title: "Open-load voltage", unit: "V", digits: 2 },
  charge: { title: "Charge", unit: "%", digits: 0 },
};

/** "0.015 Ω", "12.80 V", "95%". A dash when the reading has no such number. */
export function formatValue(metric: Metric, value: number | null) {
  if (value === null) return "–";
  const { unit, digits } = METRICS[metric];
  return `${value.toFixed(digits)}${unit === "%" ? "" : " "}${unit}`;
}

const day = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
});
const dayWithYear = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
});
const dayAndTime = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

export const formatDay = (time: number) => day.format(time);
export const formatDayWithYear = (time: number) => dayWithYear.format(time);
export const formatDayAndTime = (time: number) => dayAndTime.format(time);

/** A battery's name with its year, because a name can be reused for a newer battery. */
export function batteryLabel(battery: { name: string; year: number }) {
  return `${battery.name} (${battery.year})`;
}

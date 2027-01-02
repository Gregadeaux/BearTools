"use client";

import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Listbox, ListboxGroup, ListboxGroupLabel, ListboxItem } from "@ui-sdk/react/listbox";
import {
  Select, SelectContent, SelectGroup, SelectGroupLabel, SelectItem, SelectTrigger, SelectValue, type ListData,
} from "@ui-sdk/react/select";
import { GROUPS, SCENARIOS, type Scenario } from "../_lib/scenarios";

const GROUPED = Object.entries(GROUPS).map(([id, label]) => ({
  label, scenarios: SCENARIOS.filter((scenario) => scenario.group === id),
}));
const ITEMS: ListData = GROUPED.map(({ label, scenarios }) => ({
  type: "group", label, items: scenarios.map(({ id, name }) => ({ value: id, label: name })),
}));

type Props = { scenario: Scenario; onChange: (id: string) => void };

/** Next to the field on a wide screen. `best` is your own score, as text. */
export function ScenarioList({ scenario, best, onChange }: Props & { best: (scenario: Scenario) => string | undefined }) {
  return (
    <Listbox
      aria-label="Scenarios"
      value={scenario.id}
      onValueChange={(id) => id && onChange(String(id))}
      className="max-h-[43rem] overflow-y-auto"
    >
      {GROUPED.map(({ label, scenarios }) => (
        <ListboxGroup key={label}>
          <ListboxGroupLabel className="mt-2 text-xs text-muted-foreground">{label}</ListboxGroupLabel>
          {scenarios.map((one) => (
            <ListboxItem
              key={one.id} value={one.id} label={one.name}
              className={`flex justify-between gap-2 ${one.id === scenario.id ? "bg-accent-soft font-medium text-accent" : ""}`}
            >
              {one.name}
              <span className="font-normal text-muted-foreground tabular-nums">{best(one)}</span>
            </ListboxItem>
          ))}
        </ListboxGroup>
      ))}
    </Listbox>
  );
}

/** Above the field on a narrow one. */
export function ScenarioSelect({ scenario, onChange }: Props) {
  return (
    <Field>
      <FieldLabel>Scenario</FieldLabel>
      <Select items={ITEMS} value={scenario.id} onValueChange={(id) => id && onChange(String(id))}>
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {GROUPED.map(({ label, scenarios }) => (
            <SelectGroup key={label}>
              <SelectGroupLabel>{label}</SelectGroupLabel>
              {scenarios.map(({ id, name }) => <SelectItem key={id} value={id}>{name}</SelectItem>)}
            </SelectGroup>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

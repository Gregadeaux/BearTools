"use client";

import { DialogDescription } from "@ui-sdk/react/dialog";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { Radio, RadioGroup } from "@ui-sdk/react/radio";
import { useState, type CSSProperties, type ReactNode } from "react";
import { AREA_TINTS, LIMITS, SHOP_WALLS, type Area } from "../_lib/types";
import { Pad, PadForm } from "./pad";
import { useShopNow, useTools, type Actions } from "./shop-context";
import { TextField } from "./text-field";
import { many } from "../_lib/words";

function LeadForm({
  title, button, keep, onSave, onClose, children,
}: {
  title: string;
  button: string;
  keep: boolean;
  onSave(): Promise<boolean>;
  onClose(): void;
  children: ReactNode;
}) {
  const save = async () => {
    const isSaved = await onSave();
    if (isSaved) onClose();
    return isSaved;
  };
  return (
    <Pad title={title} size="small" keep={keep} onClose={onClose}>
      <PadForm button={button} onSend={save}>
        {children}
      </PadForm>
    </Pad>
  );
}

const WALL_NAMES = ["Navy", "Green", "Purple", "Brown"];
const TINT_NAMES = ["Blue", "Green", "Orange", "Purple", "Yellow", "Pink"];

function Colors({
  name, values, names, value, onChange,
}: {
  name: string;
  names: string[];
  values: readonly string[];
  value: number;
  onChange(value: number): void;
}) {
  return (
    <Field>
      <FieldLabel>{name}</FieldLabel>
      <RadioGroup className="sw-dots" value={String(value)} onValueChange={(next) => onChange(Number(next))}>
        {values.map((color, index) => (
          <Radio
            key={color}
            value={String(index)}
            className="sw-dot"
            aria-label={names[index]}
            style={{ "--c": color } as CSSProperties}
          />
        ))}
      </RadioGroup>
    </Field>
  );
}

const readSeason = (text: string) => (/^\d{4}$/.test(text.trim()) ? Number(text) : null);

/** "2028 shop" is for 2028 without having to say so. */
const seasonIn = (name: string) => name.match(/\b20\d\d\b/)?.[0] ?? "";

function ShopFields({
  name, setName, season, setSeason,
}: {
  name: string;
  setName(name: string): void;
  season: string | null;
  setSeason(season: string): void;
}) {
  return (
    <>
      <TextField
        label="What is it called?"
        required
        most={LIMITS.shopName}
        placeholder="2028 shop, or Summer project"
        value={name}
        onChange={setName}
      />
      <Field>
        <FieldLabel>Which season is it for, if any?</FieldLabel>
        <Input
          inputMode="numeric"
          pattern="\d{4}"
          title="A year, like 2028"
          maxLength={4}
          placeholder="2028"
          autoComplete="off"
          value={season ?? seasonIn(name)}
          onValueChange={setSeason}
        />
      </Field>
    </>
  );
}

const USUAL = "Drivetrain, Intake, Indexer, Shooter, Climber";

/** Also for the very first shop, so it can't count on there being one. */
export function NewShopDialog({
  areaNames, addShop, onMade, onClose,
}: {
  areaNames: string[];
  addShop: Actions["addShop"];
  onMade(shopId: number): void;
  onClose(): void;
}) {
  const [name, setName] = useState("");
  const [season, setSeason] = useState<string | null>(null);
  const [areas, setAreas] = useState("");
  const usual = areaNames.length > 0 ? areaNames.join(", ") : USUAL;

  const list = (areas.trim() || usual).split(",").map((one) => one.trim()).filter(Boolean);
  const tooLong = list.find((one) => one.length > LIMITS.areaName);
  const problem =
    tooLong ? `“${tooLong}” is too long. A name can have ${LIMITS.areaName} characters.`
    : list.length > LIMITS.areasPerShop ? `That’s ${list.length} subsystems. ${LIMITS.areasPerShop} is the most.`
    : "";

  const save = async () => {
    const shop = await addShop(name.trim(), readSeason(season ?? seasonIn(name)), list);
    if (shop) onMade(shop.id);
    return shop !== null;
  };

  return (
    <LeadForm
      title="New shop"
      button="Put it up"
      keep={name + (season ?? "") + areas !== ""}
      onSave={save}
      onClose={onClose}
    >
      <ShopFields name={name} setName={setName} season={season} setSeason={setSeason} />
      <TextField
        label="Subsystems, with commas between them"
        most={LIMITS.areasPerShop * (LIMITS.areaName + 2)}
        placeholder={usual}
        problem={problem}
        value={areas}
        onChange={setAreas}
      />
    </LeadForm>
  );
}

export function EditShopDialog({ onClose }: { onClose(): void }) {
  const { data: { shop } } = useShopNow();
  const { actions } = useTools();
  const [name, setName] = useState(shop.name);
  const [season, setSeason] = useState(shop.season ? String(shop.season) : "");
  const [wall, setWall] = useState(shop.wall % SHOP_WALLS.length);
  const isChanged = name !== shop.name || wall !== shop.wall || season !== (shop.season ? String(shop.season) : "");
  return (
    <LeadForm
      title="Change this shop"
      button="Save"
      keep={isChanged}
      onSave={() => actions.editShop(shop, { name: name.trim(), season: readSeason(season), wall })}
      onClose={onClose}
    >
      <ShopFields name={name} setName={setName} season={season} setSeason={setSeason} />
      <Colors name="Wall color" names={WALL_NAMES} values={SHOP_WALLS} value={wall} onChange={setWall} />
    </LeadForm>
  );
}

export function NewAreaDialog({ onClose }: { onClose(): void }) {
  const { actions } = useTools();
  const [name, setName] = useState("");
  return (
    <LeadForm
      title="New subsystem"
      button="Put it up"
      keep={name !== ""}
      onSave={() => actions.addArea(name.trim())}
      onClose={onClose}
    >
      <TextField
        label="What is it called?"
        required
        most={LIMITS.areaName}
        placeholder="Turret"
        value={name}
        onChange={setName}
      />
    </LeadForm>
  );
}

export function EditAreaDialog({ area, onClose }: { area: Area; onClose(): void }) {
  const { actions } = useTools();
  const [name, setName] = useState(area.name);
  const [tint, setTint] = useState(area.tint % AREA_TINTS.length);
  return (
    <LeadForm
      title="Change this subsystem"
      button="Save"
      keep={name !== area.name || tint !== area.tint}
      onSave={() => actions.editArea(area, name.trim(), tint)}
      onClose={onClose}
    >
      <TextField label="What is it called?" required most={LIMITS.areaName} value={name} onChange={setName} />
      <Colors
        name="Color"
        names={TINT_NAMES}
        values={AREA_TINTS.map(([light]) => light)}
        value={tint}
        onChange={setTint}
      />
    </LeadForm>
  );
}

/** `area`: only this subsystem, or the whole shop without it. */
export function ArchiveDialog({ area, onClose }: { area?: Area; onClose(): void }) {
  const { data: { shop, pieces } } = useShopNow();
  const { actions } = useTools();
  const count = area ? pieces.filter(({ areaId }) => areaId === area.id).length : pieces.length;
  // Whoever is in it moves out as soon as it is gone, and so do you.
  const save = () => (area ? actions.archiveArea(area) : actions.archiveShop(shop));
  return (
    <LeadForm
      title={`Archive ${area?.name ?? shop.name}?`}
      button="Archive it"
      keep={false}
      onSave={save}
      onClose={onClose}
    >
      <DialogDescription>
        It goes away for everyone, with {many(count, "card")} in it. Nothing is deleted: a lead can
        bring it back from “Who did what”.
      </DialogDescription>
    </LeadForm>
  );
}

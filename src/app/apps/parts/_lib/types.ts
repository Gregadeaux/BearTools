/** Where a value came from. An "unknown" is recorded on purpose, so nobody invents a number. */
export type Source = "vendor" | "measured" | "calculated" | "unknown";

export type Spec = {
  name: string;
  value: string;
  source: Source;
  /** Where to check it, or how it was measured. */
  ref?: string;
};

export type PartFile = {
  /** File name inside the private "cad" folder. Also its name in download links. */
  file: string;
  label: string;
  /** Known problems with the file, such as geometry that needs repair. */
  warning?: string;
};

export type Part = {
  number: string;
  /** A name from vendors.ts. */
  vendor: string;
  /** The same item under another number, such as a REV motor that AndyMark resells. */
  otherNumbers?: string[];
  name: string;
  category: string;
  /** Other things people call it. Used by search. */
  aliases: string[];
  specs: Spec[];
  /** The CAD file's own axes and origin, and where other parts attach. Inches. */
  mounting: Spec[];
  /** Groups this part belongs to; notes can be written for a whole group. */
  families: string[];
  assemblies: string[];
  files: PartFile[];
  links: { label: string; url: string }[];
};

export type Note = {
  id: string;
  /** "part" uses a part number as its key; the others use a family or assembly name. */
  level: "family" | "part" | "assembly";
  key: string;
  text: string;
  sourceType: "vendor" | "guide" | "forum" | "mentor" | "reasoned";
  sourceUrl?: string;
  confidence: "high" | "medium" | "low";
  /** The mentor who approved it, or null while it is only a draft. */
  approvedBy: string | null;
  lastChecked: string;
};

export type Catalog = { parts: Part[]; notes: Note[] };

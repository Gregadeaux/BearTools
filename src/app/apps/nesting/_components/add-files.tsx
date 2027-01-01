import { FileInput, FileInputDropzone, FileInputTrigger } from "@ui-sdk/react/file-input";
import { ACCEPT, MAX_FILE_BYTES } from "../_lib/parts";

const REASONS: Record<string, string> = {
  "file-type": "Only DXF and STEP files can be nested.",
  "file-too-large": `The file is over ${MAX_FILE_BYTES / 1_000_000} MB.`,
};

export function AddFiles({
  onFiles,
  onReject,
}: {
  onFiles: (files: File[]) => void;
  onReject: (rejected: { name: string; text: string }[]) => void;
}) {
  return (
    // The list below shows the parts, so this never keeps the files itself.
    <FileInput
      className="w-full max-w-none"
      multiple
      accept={ACCEPT}
      maxSize={MAX_FILE_BYTES}
      value={[]}
      onValueChange={(files) => {
        if (files.length) onFiles(files);
      }}
      onReject={(rejected) =>
        onReject(
          rejected.map(({ file, reasons }) => ({
            name: file.name,
            text: REASONS[reasons[0]] ?? "This file can't be used.",
          })),
        )
      }
    >
      <FileInputDropzone className="w-full max-w-none">
        <p>Drop DXF or STEP files here</p>
        <p data-slot="hint">Parts are read in your browser and aren&apos;t uploaded.</p>
        <FileInputTrigger>Choose files</FileInputTrigger>
      </FileInputDropzone>
    </FileInput>
  );
}

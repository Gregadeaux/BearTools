"use client";

import { Button } from "@ui-sdk/react/button";
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { useState } from "react";
import { Card } from "@/components/card";

export function Greeter() {
  const [name, setName] = useState("");
  const [greeting, setGreeting] = useState<string | null>(null);

  return (
    <Card className="flex max-w-md flex-col gap-4">
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          setGreeting(`Hello, ${name.trim() || "stranger"}!`);
        }}
      >
        <Field>
          <FieldLabel>Your name</FieldLabel>
          <Input value={name} onValueChange={(value) => setName(value)} />
          <FieldDescription>Stays in your browser.</FieldDescription>
        </Field>
        <Button type="submit" data-variant="solid" className="self-start">
          Greet me
        </Button>
      </form>
      <output aria-live="polite" className="text-lg font-medium">
        {greeting}
      </output>
    </Card>
  );
}

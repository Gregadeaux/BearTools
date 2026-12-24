"use client";

import { Button } from "@ui-sdk/react/button";
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import { PasswordInput, PasswordInputControl } from "@ui-sdk/react/password-input";
import { useState, useTransition, type FormEvent } from "react";
import { signIn } from "../_actions";

export function SignInForm() {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const key = String(new FormData(event.currentTarget).get("key") ?? "");
    startTransition(async () => setError(await signIn(key)));
  }

  return (
    <form onSubmit={submit} className="flex max-w-md flex-col gap-4">
      <Field name="key">
        <FieldLabel>Review key</FieldLabel>
        <PasswordInput required>
          <PasswordInputControl />
        </PasswordInput>
        <FieldDescription>Your own key, not the one Claude uses.</FieldDescription>
      </Field>
      <p role="alert" className="text-sm text-destructive empty:hidden">
        {error}
      </p>
      <Button type="submit" data-variant="solid" disabled={pending} className="self-start">
        Sign in
      </Button>
    </form>
  );
}

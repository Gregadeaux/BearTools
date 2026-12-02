"use client";

import { Button } from "@ui-sdk/react/button";
import { Field, FieldError, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { useActionState } from "react";
import { addEntry, type AddEntryState } from "../_actions";

const initialState: AddEntryState = { error: null };

export function EntryForm() {
  const [state, formAction, pending] = useActionState(addEntry, initialState);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <Field name="name">
        <FieldLabel>Name</FieldLabel>
        <Input required maxLength={60} autoComplete="name" />
        <FieldError match="valueMissing">Enter your name.</FieldError>
      </Field>
      <Field name="message" invalid={state.error ? true : undefined}>
        <FieldLabel>Message</FieldLabel>
        <Input required maxLength={280} />
        <FieldError match="valueMissing">Enter a message.</FieldError>
        {state.error ? <FieldError match>{state.error}</FieldError> : null}
      </Field>
      <Button
        type="submit"
        data-variant="solid"
        disabled={pending}
        className="self-start"
      >
        Sign the guestbook
      </Button>
    </form>
  );
}

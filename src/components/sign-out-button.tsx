import { Button } from "@ui-sdk/react/button";

export function SignOutButton() {
  return (
    <form action="/auth/signout" method="post">
      <Button type="submit">Sign out</Button>
    </form>
  );
}

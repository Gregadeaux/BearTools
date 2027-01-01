"use server";

import { requireMember } from "@/lib/auth/server";
import { listSubsystems } from "@/lib/printing/bearparts";
import { answer, sendParts } from "@/lib/printing/send";
import { spacers } from "./_lib/spacer";

export async function getSubsystems() {
  await requireMember();
  return answer(listSubsystems);
}

export async function sendToBearParts(form: FormData) {
  await requireMember();
  return sendParts(spacers, form);
}

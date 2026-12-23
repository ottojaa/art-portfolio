"use server";

import { revalidatePath } from "next/cache";
import { cmsAction } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { closeFirstSteps } from "@/lib/first-steps";

export const closeFirstStepsAction = cmsAction(async (session) => {
  await closeFirstSteps(db(), session.userId);
  revalidatePath("/hallinta");
});

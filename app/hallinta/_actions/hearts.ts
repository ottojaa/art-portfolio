"use server";

import { redirect } from "next/navigation";
import { cmsAction } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { markHeartsSeen } from "@/lib/hearts/repo";

export const markHeartsSeenAction = cmsAction(async (session) => {
  await markHeartsSeen(db(), session.userId);
  redirect("/hallinta/sydamet");
});

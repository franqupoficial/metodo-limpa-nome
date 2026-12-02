"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { userMessage } from "@/lib/server/errors";
import {
  addProfilesFromText, createSegment, createSegmentFromPreset, deleteSegment, removeSegmentProfiles, SegmentError,
  setSegmentProfileStatus, updateSegment, updateSegmentProfileNote, type AddProfilesResult,
} from "@/lib/segments/service";

type Result<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

function refresh(id?: string) {
  revalidatePath("/segmentos");
  if (id) revalidatePath(`/segmentos/${id}`);
  revalidatePath("/dashboard");
}

export async function createSegmentAction(_: unknown, fd: FormData): Promise<Result> {
  const user = await requireUser();
  let id: string;
  try {
    id = (await createSegment(user.id, { name: fd.get("name"), description: fd.get("description") ?? "" })).id;
  } catch (e) {
    return { ok: false, error: userMessage(e, [SegmentError]) };
  }
  refresh();
  redirect(`/segmentos/${id}`);
}

export async function createPresetAction(key: string): Promise<Result> {
  const user = await requireUser();
  try {
    await createSegmentFromPreset(user.id, key);
  } catch (e) {
    return { ok: false, error: userMessage(e, [SegmentError]) };
  }
  refresh();
  return { ok: true };
}

export async function updateSegmentAction(id: string, name: string, description: string): Promise<Result> {
  const user = await requireUser();
  try {
    await updateSegment(user.id, id, { name, description });
  } catch (e) {
    return { ok: false, error: userMessage(e, [SegmentError]) };
  }
  refresh(id);
  return { ok: true };
}

export async function deleteSegmentAction(id: string) {
  const user = await requireUser();
  await deleteSegment(user.id, id);
  refresh();
  redirect("/segmentos");
}

export async function addProfilesAction(id: string, text: string, source: "MANUAL" | "CSV"): Promise<Result<AddProfilesResult>> {
  const user = await requireUser();
  try {
    const data = await addProfilesFromText(user.id, id, String(text), source === "CSV" ? "CSV" : "MANUAL");
    refresh(id);
    return { ok: true, data };
  } catch (e) {
    return { ok: false, error: userMessage(e, [SegmentError]) };
  }
}

export async function setProfileStatusAction(id: string, ids: string[], status: string): Promise<Result> {
  const user = await requireUser();
  try {
    await setSegmentProfileStatus(user.id, id, ids, status);
    refresh(id);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: userMessage(e, [SegmentError]) };
  }
}

export async function updateNoteAction(id: string, profileId: string, note: string): Promise<Result> {
  const user = await requireUser();
  try {
    await updateSegmentProfileNote(user.id, id, profileId, note);
    revalidatePath(`/segmentos/${id}`);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: userMessage(e, [SegmentError]) };
  }
}

export async function removeProfilesAction(id: string, ids: string[]): Promise<Result> {
  const user = await requireUser();
  try {
    await removeSegmentProfiles(user.id, id, ids);
    refresh(id);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: userMessage(e, [SegmentError]) };
  }
}

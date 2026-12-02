import type { SegmentProfileStatus } from "@prisma/client";
import { z } from "zod";
import { db } from "../db";
import { logActivity } from "../activity";
import { parseUsernameList } from "../instagram/usernameList";
import { latestImport } from "../imports/service";
import { SEGMENT_PRESETS } from "./presets";

export const SEGMENT_STATUS_LABEL: Record<SegmentProfileStatus, string> = {
  TO_REVIEW: "A avaliar",
  TO_FOLLOW: "Seguir",
  FOLLOWED: "Já segui",
  DISCARDED: "Descartado",
};

export const MAX_PROFILES_PER_SEGMENT = 20_000;

export class SegmentError extends Error {}

const segmentInput = z.object({
  name: z.string().trim().min(2, "Nome muito curto.").max(60),
  description: z.string().trim().max(300).default(""),
});

export async function listSegments(userId: string) {
  const segments = await db.segment.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
    include: { _count: { select: { profiles: true } } },
  });
  const grouped = await db.segmentProfile.groupBy({
    by: ["segmentId", "status"],
    where: { segment: { userId } },
    _count: true,
  });
  return segments.map((s) => {
    const byStatus = Object.fromEntries(
      grouped.filter((g) => g.segmentId === s.id).map((g) => [g.status, g._count]),
    ) as Partial<Record<SegmentProfileStatus, number>>;
    return { ...s, total: s._count.profiles, byStatus };
  });
}

export async function createSegment(userId: string, raw: unknown, presetKey?: string) {
  const data = segmentInput.parse(raw);
  const exists = await db.segment.findUnique({ where: { userId_name: { userId, name: data.name } } });
  if (exists) throw new SegmentError("Você já tem um segmento com este nome.");
  const seg = await db.segment.create({ data: { userId, ...data, presetKey: presetKey ?? null } });
  await logActivity({ userId, type: "segment.created", message: `Segmento "${seg.name}" criado.`, meta: { segmentId: seg.id } });
  return seg;
}

export async function createSegmentFromPreset(userId: string, key: string) {
  const preset = SEGMENT_PRESETS.find((p) => p.key === key);
  if (!preset) throw new SegmentError("Segmento sugerido inválido.");
  return createSegment(userId, { name: preset.name, description: preset.description }, preset.key);
}

async function ownedSegment(userId: string, segmentId: string) {
  const seg = await db.segment.findFirst({ where: { id: segmentId, userId } });
  if (!seg) throw new SegmentError("Segmento não encontrado.");
  return seg;
}

export async function updateSegment(userId: string, segmentId: string, raw: unknown) {
  await ownedSegment(userId, segmentId);
  const data = segmentInput.parse(raw);
  const clash = await db.segment.findFirst({ where: { userId, name: data.name, NOT: { id: segmentId } } });
  if (clash) throw new SegmentError("Você já tem um segmento com este nome.");
  return db.segment.update({ where: { id: segmentId }, data });
}

export async function deleteSegment(userId: string, segmentId: string) {
  const seg = await ownedSegment(userId, segmentId);
  await db.segment.delete({ where: { id: seg.id } });
  await logActivity({ userId, type: "segment.deleted", message: `Segmento "${seg.name}" excluído.` });
}

export interface AddProfilesResult {
  added: number;
  alreadyInSegment: number;
  duplicates: number;
  invalid: string[];
  truncated: boolean;
}

export async function addProfilesFromText(
  userId: string,
  segmentId: string,
  text: string,
  source: "MANUAL" | "CSV",
): Promise<AddProfilesResult> {
  const seg = await ownedSegment(userId, segmentId);
  if (text.length > 2_000_000) throw new SegmentError("Conteúdo grande demais.");
  const current = await db.segmentProfile.count({ where: { segmentId } });
  const room = MAX_PROFILES_PER_SEGMENT - current;
  if (room <= 0) throw new SegmentError(`O segmento atingiu o limite de ${MAX_PROFILES_PER_SEGMENT} perfis.`);

  const parsed = parseUsernameList(text, room);
  if (parsed.usernames.length === 0) {
    throw new SegmentError(
      parsed.invalid.length ? "Nenhum username válido encontrado." : "Informe pelo menos um username.",
    );
  }
  const r = await db.segmentProfile.createMany({
    data: parsed.usernames.map((username) => ({ segmentId, username, source })),
    skipDuplicates: true,
  });
  if (r.count > 0) {
    await logActivity({
      userId,
      type: "segment.profiles_added",
      message: `${r.count} perfil(is) adicionado(s) a "${seg.name}".`,
      meta: { segmentId, count: r.count, source },
    });
  }
  return {
    added: r.count,
    alreadyInSegment: parsed.usernames.length - r.count,
    duplicates: parsed.duplicates,
    invalid: parsed.invalid.slice(0, 20),
    truncated: parsed.usernames.length >= room,
  };
}

const profileIdsInput = z.array(z.string().min(1).max(40)).min(1).max(5000);
const statusEnum = z.enum(["TO_REVIEW", "TO_FOLLOW", "FOLLOWED", "DISCARDED"]);

export async function setSegmentProfileStatus(userId: string, segmentId: string, ids: unknown, status: unknown) {
  const seg = await ownedSegment(userId, segmentId);
  const s = statusEnum.parse(status);
  const r = await db.segmentProfile.updateMany({ where: { segmentId, id: { in: profileIdsInput.parse(ids) } }, data: { status: s } });
  if (r.count > 0) {
    await logActivity({
      userId,
      type: "segment.profiles_status",
      message: `${r.count} perfil(is) de "${seg.name}" marcado(s) como "${SEGMENT_STATUS_LABEL[s]}".`,
      meta: { segmentId, status: s, count: r.count },
    });
  }
  return r.count;
}

export async function updateSegmentProfileNote(userId: string, segmentId: string, profileId: string, note: unknown) {
  await ownedSegment(userId, segmentId);
  const n = z.string().trim().max(500).parse(note);
  const r = await db.segmentProfile.updateMany({ where: { id: profileId, segmentId }, data: { note: n } });
  if (r.count === 0) throw new SegmentError("Perfil não encontrado.");
}

export async function removeSegmentProfiles(userId: string, segmentId: string, ids: unknown) {
  const seg = await ownedSegment(userId, segmentId);
  const r = await db.segmentProfile.deleteMany({ where: { segmentId, id: { in: profileIdsInput.parse(ids) } } });
  if (r.count > 0) {
    await logActivity({
      userId,
      type: "segment.profiles_removed",
      message: `${r.count} perfil(is) removido(s) de "${seg.name}".`,
      meta: { segmentId, count: r.count },
    });
  }
  return r.count;
}

/**
 * Segmento com os perfis e o relacionamento de cada um com a conta, segundo a importação mais recente.
 * Sem importação, o relacionamento fica desconhecido (null) — nunca presumido.
 */
export async function getSegmentDetail(userId: string, segmentId: string) {
  const seg = await ownedSegment(userId, segmentId);
  const [profiles, last] = await Promise.all([
    db.segmentProfile.findMany({ where: { segmentId }, orderBy: [{ createdAt: "desc" }, { username: "asc" }] }),
    latestImport(userId),
  ]);
  const followers = last ? new Set(last.followers) : null;
  const following = last ? new Set(last.following) : null;
  return {
    segment: seg,
    importedAt: last?.createdAt ?? null,
    profiles: profiles.map((p) => ({
      id: p.id,
      username: p.username,
      status: p.status,
      note: p.note,
      source: p.source,
      createdAt: p.createdAt,
      youFollow: following ? following.has(p.username) : null,
      followsYou: followers ? followers.has(p.username) : null,
    })),
  };
}

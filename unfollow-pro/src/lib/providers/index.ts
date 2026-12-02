import { db } from "../db";
import { connectionConfigured, META_PROVIDER, syncConnection } from "../connection/service";
import type { ProviderStatus, RelationshipDataProvider } from "./types";

export const FILE_EXPORT = "file-export";

/** Arquivos oficiais de "Baixar suas informações": listas completas no momento da exportação. Manual. */
export const fileExportProvider: RelationshipDataProvider = {
  key: FILE_EXPORT,
  name: "Exportação oficial do Instagram (arquivos)",
  coverage: { followers: "complete", following: "complete" },
  automatic: false,
  async status(userId) {
    const last = await db.importBatch.findFirst({
      where: { userId, source: FILE_EXPORT },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true, followersCount: true, followingCount: true },
    });
    return {
      key: this.key,
      name: this.name,
      coverage: this.coverage,
      automatic: false,
      availability: { available: true, reason: null },
      lastSyncAt: last?.createdAt ?? null,
      followers: last?.followersCount ?? null,
      following: last?.followingCount ?? null,
    };
  },
};

/** API oficial (Business Login for Instagram): somente totais, sincronizados automaticamente pelo worker. */
export const metaApiProvider: RelationshipDataProvider = {
  key: META_PROVIDER,
  name: "API oficial do Instagram (totais)",
  coverage: { followers: "counts_only", following: "counts_only" },
  automatic: true,
  async status(userId) {
    const cfg = connectionConfigured();
    const c = await db.instagramConnection.findUnique({
      where: { userId },
      select: { status: true, lastSyncAt: true, followersCount: true, followsCount: true },
    });
    const availability = !cfg.ok
      ? { available: false, reason: `Não configurada no servidor (${cfg.missing.join(", ")}).` }
      : !c
        ? { available: false, reason: "Nenhuma conta conectada." }
        : c.status !== "CONNECTED"
          ? { available: false, reason: c.status === "EXPIRED" ? "Sessão expirada: reconecte a conta." : "Conexão com erro." }
          : { available: true, reason: null };
    return {
      key: this.key,
      name: this.name,
      coverage: this.coverage,
      automatic: true,
      availability,
      lastSyncAt: c?.lastSyncAt ?? null,
      followers: c?.followersCount ?? null,
      following: c?.followsCount ?? null,
    };
  },
  async sync(userId) {
    const r = await syncConnection(userId);
    return r ? { ok: true, message: "Totais oficiais atualizados." } : { ok: false, message: "Conexão ausente ou expirada." };
  },
};

export const PROVIDERS: RelationshipDataProvider[] = [fileExportProvider, metaApiProvider];

export async function providerStatuses(userId: string): Promise<ProviderStatus[]> {
  return Promise.all(PROVIDERS.map((p) => p.status(userId)));
}

export type Freshness = "current" | "recent" | "stale" | "none";

export interface ListsDataStatus {
  /** Provedor que forneceu as listas em uso (sempre "complete" ou nenhum). */
  source: { key: string; name: string } | null;
  lastSyncAt: Date | null;
  ageHours: number | null;
  freshness: Freshness;
  /** Comparação com os totais oficiais mais recentes (quando há conexão sincronizada depois da importação). */
  divergence: { followersList: number; followersOfficial: number; followingList: number; followingOfficial: number } | null;
  /** true somente se nada indica que as listas estão incompletas em relação ao estado atual. */
  consideredComplete: boolean;
  notes: string[];
}

const HOURS = 3_600_000;

/**
 * Estado das listas de relacionamento: origem, idade e coerência com os totais oficiais.
 * Nunca apresenta listas como completas quando os totais oficiais atuais divergem.
 */
export async function listsDataStatus(userId: string): Promise<ListsDataStatus> {
  const [last, api] = await Promise.all([
    db.importBatch.findFirst({
      where: { userId },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true, source: true, followersCount: true, followingCount: true },
    }),
    metaApiProvider.status(userId),
  ]);
  if (!last) {
    return { source: null, lastSyncAt: null, ageHours: null, freshness: "none", divergence: null, consideredComplete: false, notes: ["Nenhuma lista disponível ainda."] };
  }
  const provider = PROVIDERS.find((p) => p.key === last.source);
  const ageHours = Math.floor((Date.now() - last.createdAt.getTime()) / HOURS);
  const freshness: Freshness = ageHours < 24 ? "current" : ageHours < 24 * 7 ? "recent" : "stale";
  const notes: string[] = [];
  let divergence: ListsDataStatus["divergence"] = null;
  if (api.availability.available && api.lastSyncAt && api.lastSyncAt > last.createdAt && api.followers !== null && api.following !== null) {
    if (api.followers !== last.followersCount || api.following !== last.followingCount) {
      divergence = {
        followersList: last.followersCount,
        followersOfficial: api.followers,
        followingList: last.followingCount,
        followingOfficial: api.following,
      };
      notes.push("Os totais oficiais mudaram desde a exportação: as listas não refletem o estado atual. Faça uma nova exportação.");
    }
  }
  if (freshness === "stale") notes.push("Listas com mais de 7 dias.");
  return {
    source: provider ? { key: provider.key, name: provider.name } : { key: last.source, name: last.source },
    lastSyncAt: last.createdAt,
    ageHours,
    freshness,
    divergence,
    consideredComplete: divergence === null,
    notes,
  };
}

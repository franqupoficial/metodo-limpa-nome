import { mergeProfiles } from "../analysis/compare";
import { filesOf, type ImportState } from "../import/session";
import type { RelationshipData, RelationshipSource } from "./types";

/** Fonte baseada nos arquivos oficiais do "Baixar suas informações" do Instagram. */
export const fileExportSource: RelationshipSource<ImportState> = {
  kind: "file-export",
  label: "Arquivos exportados do Instagram",
  async load(state) {
    return toRelationshipData(state);
  },
};

export function toRelationshipData(state: ImportState): RelationshipData & {
  duplicates: { followers: number; following: number };
} {
  const followers = mergeProfiles(filesOf(state, "followers").map((f) => f.profiles));
  const following = mergeProfiles(filesOf(state, "following").map((f) => f.profiles));
  return {
    source: "file-export",
    followers: followers.profiles,
    following: following.profiles,
    duplicates: { followers: followers.duplicatesAcrossFiles, following: following.duplicatesAcrossFiles },
  };
}

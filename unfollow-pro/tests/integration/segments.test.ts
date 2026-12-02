import { test, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { db, makeUser, resetDb } from "./helpers";
import {
  addProfilesFromText, createSegment, createSegmentFromPreset, deleteSegment, getSegmentDetail, listSegments,
  removeSegmentProfiles, setSegmentProfileStatus, updateSegmentProfileNote, SegmentError,
} from "../../src/lib/segments/service";
import { saveImport } from "../../src/lib/imports/service";

beforeEach(resetDb);
after(() => db.$disconnect());

test("criação de segmentos personalizados e sugeridos, sem nomes repetidos", async () => {
  const u = await makeUser();
  const s = await createSegmentFromPreset(u.id, "odontologia");
  assert.equal(s.name, "Odontologia");
  await assert.rejects(createSegmentFromPreset(u.id, "odontologia"), SegmentError);
  await assert.rejects(createSegmentFromPreset(u.id, "inexistente"), SegmentError);
  await createSegment(u.id, { name: "Clientes VIP", description: "" });
  assert.equal((await listSegments(u.id)).length, 2);
});

test("adição de perfis por texto e CSV, com validação e sem duplicar", async () => {
  const u = await makeUser();
  const s = await createSegment(u.id, { name: "Tecnologia" });
  const r1 = await addProfilesFromText(u.id, s.id, "@Dev.One dev_two\nhttps://www.instagram.com/dev_three/ inválido!!", "MANUAL");
  assert.equal(r1.added, 3);
  assert.deepEqual(r1.invalid, ["inválido!!"]);
  // CSV exportado pelo próprio UNFOLLOW PRO
  const csv = "﻿username;perfil;seguindo_desde\r\ndev_two;https://www.instagram.com/dev_two/;01/01/2024\r\ndev_four;https://www.instagram.com/dev_four/;\r\n";
  const r2 = await addProfilesFromText(u.id, s.id, csv, "CSV");
  assert.deepEqual({ added: r2.added, already: r2.alreadyInSegment, invalid: r2.invalid.length }, { added: 1, already: 1, invalid: 0 });
  await assert.rejects(addProfilesFromText(u.id, s.id, "   ", "MANUAL"), SegmentError);
});

test("status, nota, remoção e relacionamento com base na última importação", async () => {
  const u = await makeUser();
  const s = await createSegment(u.id, { name: "Moda" });
  await addProfilesFromText(u.id, s.id, "loja_a loja_b loja_c", "MANUAL");
  let d = await getSegmentDetail(u.id, s.id);
  assert.equal(d.importedAt, null);
  assert.ok(d.profiles.every((p) => p.youFollow === null && p.followsYou === null), "sem importação, nada é presumido");

  await saveImport(u.id, { followers: [{ username: "loja_b" }], following: [{ username: "loja_a" }], files: [] });
  d = await getSegmentDetail(u.id, s.id);
  const by = Object.fromEntries(d.profiles.map((p) => [p.username, p]));
  assert.deepEqual([by.loja_a.youFollow, by.loja_a.followsYou], [true, false]);
  assert.deepEqual([by.loja_b.youFollow, by.loja_b.followsYou], [false, true]);

  assert.equal(await setSegmentProfileStatus(u.id, s.id, [by.loja_c.id], "TO_FOLLOW"), 1);
  await assert.rejects(setSegmentProfileStatus(u.id, s.id, [by.loja_c.id], "INVALIDO"));
  await updateSegmentProfileNote(u.id, s.id, by.loja_c.id, "Parceria em potencial");
  assert.equal(await removeSegmentProfiles(u.id, s.id, [by.loja_a.id]), 1);
  d = await getSegmentDetail(u.id, s.id);
  assert.equal(d.profiles.length, 2);
  assert.equal(d.profiles.find((p) => p.username === "loja_c")?.note, "Parceria em potencial");
  const list = await listSegments(u.id);
  assert.equal(list[0].byStatus.TO_FOLLOW, 1);
});

test("isolamento: segmento de outro usuário é inacessível", async () => {
  const a = await makeUser();
  const b = await makeUser();
  const s = await createSegment(a.id, { name: "Imóveis" });
  await assert.rejects(getSegmentDetail(b.id, s.id), SegmentError);
  await assert.rejects(addProfilesFromText(b.id, s.id, "x_y", "MANUAL"), SegmentError);
  await assert.rejects(deleteSegment(b.id, s.id), SegmentError);
  await deleteSegment(a.id, s.id);
  assert.equal((await listSegments(a.id)).length, 0);
});

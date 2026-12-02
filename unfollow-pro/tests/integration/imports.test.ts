import { test, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { db, makeUser, resetDb } from "./helpers";
import { saveImport, ImportValidationError } from "../../src/lib/imports/service";
import { listCurrentReview, setReviewStatus } from "../../src/lib/review/service";
import { getDashboard } from "../../src/lib/dashboard/service";
import { parseInstagramFile } from "../../src/lib/instagram/parser";
import * as fx from "../fixtures";

beforeEach(resetDb);
after(() => db.$disconnect());

const p = (...names: string[]) => names.map((username) => ({ username }));

test("importação a partir dos arquivos oficiais (parser existente) gera a revisão correta", async () => {
  const u = await makeUser();
  const followers = parseInstagramFile("followers_1.json", fx.followersJson).profiles;
  const following = parseInstagramFile("following.json", fx.followingJson).profiles;
  const s = await saveImport(u.id, { followers, following, files: ["followers_1.json", "following.json"] });
  assert.deepEqual(
    { f: s.followersCount, g: s.followingCount, n: s.notFollowingBack, new: s.newSinceLastImport },
    { f: 2, g: 4, n: 3, new: 3 },
  );
  const items = await listCurrentReview(u.id);
  assert.deepEqual(items.map((i) => i.username), ["teste.y", "teste_c", "teste_x"]);
  assert.ok(items.every((i) => i.status === "PENDING"));
  assert.ok(items.find((i) => i.username === "teste_x")?.followedAt instanceof Date);
});

test("servidor revalida usernames e rejeita listas vazias", async () => {
  const u = await makeUser();
  const s = await saveImport(u.id, {
    followers: p("Ana", "ana", "nome inválido!", "bia"),
    following: p("ana", "@Carla", "carla", "<script>"),
    files: [],
  });
  assert.equal(s.followersCount, 2);
  assert.equal(s.followingCount, 2);
  assert.deepEqual((await listCurrentReview(u.id)).map((i) => i.username), ["carla"]);
  await assert.rejects(saveImport(u.id, { followers: p("a"), following: [], files: [] }), ImportValidationError);
  await assert.rejects(saveImport(u.id, { followers: "x", following: [], files: [] }));
});

test("reimportação: mantém 'manter', confirma unfollow, reabre unfollow não feito, detecta novos", async () => {
  const u = await makeUser();
  await saveImport(u.id, { followers: p("a"), following: p("a", "b", "c", "d"), files: [] });
  const items = await listCurrentReview(u.id);
  const id = (n: string) => items.find((i) => i.username === n)!.id;
  await setReviewStatus(u.id, { ids: [id("b")], status: "KEEP" });
  await setReviewStatus(u.id, { ids: [id("c"), id("d")], status: "UNFOLLOWED" });

  // Nova exportação: "c" saiu de seguindo (unfollow confirmado), "d" continua (não foi feito), "e" é novo.
  const s = await saveImport(u.id, { followers: p("a"), following: p("a", "b", "d", "e"), files: [] });
  assert.equal(s.notFollowingBack, 3);
  assert.equal(s.newSinceLastImport, 1);
  assert.equal(s.noLongerListed, 1);
  assert.equal(s.reopened, 1);
  const now = Object.fromEntries((await listCurrentReview(u.id)).map((i) => [i.username, i.status]));
  assert.deepEqual(now, { b: "KEEP", d: "PENDING", e: "PENDING" });

  const dash = await getDashboard(u.id);
  assert.deepEqual(dash.lastImport && { f: dash.lastImport.followersCount, g: dash.lastImport.followingCount, n: dash.lastImport.notFollowingBack }, { f: 1, g: 4, n: 3 });
  assert.deepEqual(dash.review, { pending: 2, keep: 1, unfollowed: 0 });
  assert.ok(dash.activities.some((a) => a.type === "import.created"));
});

test("isolamento: um usuário não altera a revisão de outro", async () => {
  const a = await makeUser();
  const b = await makeUser();
  await saveImport(a.id, { followers: [], following: p("x"), files: [] });
  const [item] = await listCurrentReview(a.id);
  assert.equal(await setReviewStatus(b.id, { ids: [item.id], status: "KEEP" }), 0);
  assert.equal((await listCurrentReview(a.id))[0].status, "PENDING");
});

test("volume: 50 mil seguindo e 40 mil seguidores", async () => {
  const u = await makeUser();
  const following = Array.from({ length: 50_000 }, (_, i) => ({ username: `perfil_${i}` }));
  const followers = following.slice(0, 40_000);
  const t = Date.now();
  const s = await saveImport(u.id, { followers, following, files: [] });
  assert.equal(s.notFollowingBack, 10_000);
  assert.equal((await listCurrentReview(u.id)).length, 10_000);
  assert.ok(Date.now() - t < 30_000, "importação grande deve ser rápida");
});

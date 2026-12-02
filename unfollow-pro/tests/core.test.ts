import { test } from "node:test";
import assert from "node:assert/strict";
import { zipSync, strToU8 } from "fflate";
import { parseInstagramFile, kindFromFileName } from "../src/lib/instagram/parser";
import { normalizeUsername, usernameFromHref } from "../src/lib/instagram/username";
import { addSources, emptyImportState, removeFile } from "../src/lib/import/session";
import { extractFromZip, isSupportedName } from "../src/lib/import/sources";
import { compareLists, filterProfiles } from "../src/lib/analysis/compare";
import { profilesToCsv } from "../src/lib/export/csv";
import { toRelationshipData } from "../src/lib/sources/fileExport";
import * as fx from "./fixtures";

test("usernames: normalização e extração de links", () => {
  assert.equal(normalizeUsername(" @Fulano.Silva "), "fulano.silva");
  assert.equal(normalizeUsername("com espaço"), null);
  assert.equal(normalizeUsername(""), null);
  assert.equal(normalizeUsername("a".repeat(31)), null);
  assert.equal(usernameFromHref("https://www.instagram.com/_u/fulano"), "fulano");
  assert.equal(usernameFromHref("https://instagram.com/fulano/"), "fulano");
  assert.equal(usernameFromHref("https://example.com/fulano"), null);
  assert.equal(usernameFromHref("https://www.instagram.com/explore/"), null);
});

test("classificação pelo nome do arquivo", () => {
  assert.equal(kindFromFileName("followers_1.json"), "followers");
  assert.equal(kindFromFileName("connections/followers_and_following/followers_12.html"), "followers");
  assert.equal(kindFromFileName("following.json"), "following");
  assert.equal(kindFromFileName("following_hashtags.json"), null);
  assert.equal(kindFromFileName("close_friends.json"), null);
  assert.ok(isSupportedName("export.ZIP"));
  assert.ok(!isSupportedName("foto.png"));
});

test("JSON de seguidores: dedup e entradas inválidas", () => {
  const r = parseInstagramFile("followers_1.json", fx.followersJson);
  assert.equal(r.kind, "followers");
  assert.deepEqual(r.profiles.map((p) => p.username), ["teste_a", "teste_b"]);
  assert.equal(r.duplicatesInFile, 1);
  assert.equal(r.invalidEntries, 1);
  assert.equal(r.profiles[0].timestamp, 1700000000);
});

test("JSON de seguindo (formato com title e /_u/)", () => {
  const r = parseInstagramFile("qualquer-nome.json", fx.followingJson);
  assert.equal(r.kind, "following");
  assert.deepEqual(r.profiles.map((p) => p.username), ["teste_a", "teste_x", "teste.y", "teste_c"]);
  assert.equal(r.profiles[2].href, "https://www.instagram.com/teste.y/");
});

test("HTML de seguidores e seguindo", () => {
  const a = parseInstagramFile("followers_1.html", fx.followersHtml);
  assert.equal(a.kind, "followers");
  assert.deepEqual(a.profiles.map((p) => p.username), ["teste_a", "teste_h"]);
  const b = parseInstagramFile("renomeado.html", fx.followingHtml); // identificado pelo <title>
  assert.equal(b.kind, "following");
  assert.equal(b.profiles.length, 2);
});

test("arquivos inválidos geram mensagens claras", () => {
  assert.throws(() => parseInstagramFile("a.json", ""), /vazio/);
  assert.throws(() => parseInstagramFile("a.json", "{ quebrado"), /JSON válido/);
  assert.throws(() => parseInstagramFile("a.json", '{"foo":1}'), /formato/);
  assert.throws(() => parseInstagramFile("a.json", "[1,2,3]"), /formato/);
  assert.throws(() => parseInstagramFile("following_hashtags.json", fx.hashtagsJson), /hashtags seguidas/);
  assert.throws(() => parseInstagramFile("a.txt", "texto qualquer"), /não é um arquivo JSON ou HTML/);
  assert.throws(() => parseInstagramFile("x.html", "<html><a href='https://instagram.com/a'>a</a></html>"), /identificar/);
});

test("sessão: rejeita duplicados e segundo arquivo de seguindo", () => {
  let out = addSources(emptyImportState, [
    { name: "followers_1.json", text: fx.followersJson },
    { name: "following.json", text: fx.followingJson },
    { name: "copia.json", text: "﻿" + fx.followersJson + "\n" },
  ]);
  assert.equal(out.state.files.length, 2);
  assert.equal(out.errors.length, 1);
  assert.match(out.errors[0], /duplicado/);
  assert.equal(out.warnings.length, 1); // registro inválido em followers_1

  out = addSources(out.state, [{ name: "following.html", text: fx.followingHtml }]);
  assert.match(out.errors[0], /já existe uma lista de seguindo/);

  const followingId = out.state.files.find((f) => f.kind === "following")!.id;
  const removed = removeFile(out.state, followingId);
  out = addSources(removed, [{ name: "following.html", text: fx.followingHtml }]);
  assert.equal(out.errors.length, 0);
});

test("comparação com seguidores divididos em vários arquivos", () => {
  const { state } = addSources(emptyImportState, [
    { name: "followers_1.json", text: fx.followersJson },
    { name: "followers_2.json", text: fx.followers2Json },
    { name: "following.json", text: fx.followingJson },
  ]);
  const data = toRelationshipData(state);
  assert.equal(data.duplicates.followers, 1); // teste_a nos dois arquivos
  const c = compareLists(data.followers, data.following);
  assert.equal(c.followersCount, 3);
  assert.equal(c.followingCount, 4);
  assert.deepEqual(c.notFollowingBack.map((p) => p.username), ["teste.y", "teste_x"]);
  assert.deepEqual(filterProfiles(c.notFollowingBack, "@TESTE_X").map((p) => p.username), ["teste_x"]);
  assert.equal(filterProfiles(c.notFollowingBack, "  ").length, 2);
});

test("ZIP: extrai apenas seguidores e seguindo", () => {
  const zip = zipSync({
    "connections/followers_and_following/followers_1.json": strToU8(fx.followersJson),
    "connections/followers_and_following/following.json": strToU8(fx.followingJson),
    "connections/followers_and_following/following_hashtags.json": strToU8(fx.hashtagsJson),
    "your_instagram_activity/likes/liked_posts.json": strToU8("[]"),
  });
  const files = extractFromZip("export.zip", zip);
  assert.equal(files.length, 2);
  assert.ok(files.every((f) => /^export\.zip › (followers_1|following)\.json$/.test(f.name)));

  const empty = zipSync({ "outro.json": strToU8("{}") });
  assert.throws(() => extractFromZip("vazio.zip", empty), /não contém os arquivos/);
  assert.throws(() => extractFromZip("falso.zip", strToU8("não é zip")), /ZIP válido/);
});

test("CSV: cabeçalho, BOM, datas e escape", () => {
  const csv = profilesToCsv([
    { username: "teste_x", href: "https://www.instagram.com/teste_x/", timestamp: 1690000100 },
    { username: "teste.y", href: "https://www.instagram.com/teste.y/" },
  ]);
  assert.ok(csv.startsWith("﻿username;perfil;seguindo_desde\r\n"));
  const lines = csv.trim().split("\r\n");
  assert.equal(lines.length, 3);
  assert.match(lines[1], /^teste_x;https:\/\/www\.instagram\.com\/teste_x\/;\d{2}\/\d{2}\/2023$/);
  assert.equal(lines[2], "teste.y;https://www.instagram.com/teste.y/;");
  assert.equal(profilesToCsv([]), "﻿username;perfil;seguindo_desde\r\n");
});

test("lista de usernames: texto livre, links e CSVs (inclusive os exportados pelo app)", async () => {
  const { parseUsernameList } = await import("../src/lib/instagram/usernameList");
  const free = parseUsernameList("@Ana.B ana.b, carlos_1;https://instagram.com/_u/dani/\ninválido!!");
  assert.deepEqual(free.usernames, ["ana.b", "carlos_1", "dani"]);
  assert.equal(free.duplicates, 1);
  assert.deepEqual(free.invalid, ["inválido!!"]);
  const exported = "﻿username;perfil;seguindo_desde;status\r\nteste_x;https://www.instagram.com/teste_x/;22/07/2023;Manter\r\n";
  assert.deepEqual(parseUsernameList(exported).usernames, ["teste_x"]);
  const segmentCsv = "username;perfil;status;nota;voce_segue;segue_voce\nloja;https://www.instagram.com/loja/;Seguir;Contato;sim;não\n";
  assert.deepEqual(parseUsernameList(segmentCsv).usernames, ["loja"]);
  assert.equal(parseUsernameList("a b c d", 2).usernames.length, 2);
});

test("relacionamentos: mútuos, não seguem de volta, fãs, novos e perdidos", async () => {
  const { classifyRelationships } = await import("../src/lib/analysis/relationships");
  const r = classifyRelationships({ followers: ["a", "b", "f"], following: ["a", "b", "c"] }, { followers: ["a", "x", "b"] });
  assert.deepEqual(r.mutual, ["a", "b"]);
  assert.deepEqual(r.notFollowingBack, ["c"]);
  assert.deepEqual(r.fans, ["f"]);
  assert.deepEqual(r.newFollowers, ["f"]);
  assert.deepEqual(r.lostFollowers, ["x"]);
  const first = classifyRelationships({ followers: [], following: ["a"] });
  assert.equal(first.newFollowers, null, "sem importação anterior não se inventa histórico");
});

test("criptografia de tokens e tradução de erros da API oficial", async () => {
  process.env.TOKEN_ENCRYPTION_KEY = Buffer.alloc(32, 1).toString("base64");
  const { encrypt, decrypt } = await import("../src/lib/crypto");
  const enc = encrypt("token-secreto");
  assert.ok(!enc.includes("token-secreto"));
  assert.notEqual(encrypt("token-secreto"), enc, "IV aleatório");
  assert.equal(decrypt(enc), "token-secreto");
  const parts = enc.split(".");
  parts[3] = Buffer.from("adulterado").toString("base64");
  assert.throws(() => decrypt(parts.join(".")));

  const { mapMetaError, SessionExpiredError } = await import("../src/lib/instagram-api/errors");
  const { RestrictionError, FatalJobError } = await import("../src/lib/queue/errors");
  assert.ok(mapMetaError(400, { error: { code: 190, message: "expired" } }) instanceof SessionExpiredError);
  assert.ok(mapMetaError(400, { error: { code: 4, message: "limit" } }) instanceof RestrictionError);
  assert.ok(mapMetaError(429, null) instanceof RestrictionError);
  assert.ok(mapMetaError(403, { error: { code: 10, message: "perm" } }) instanceof RestrictionError);
  assert.ok(mapMetaError(400, { error: { code: 100, message: "bad" } }) instanceof FatalJobError);
  assert.ok(!(mapMetaError(502, null) instanceof FatalJobError));
});

test("segurança: segredos removidos de logs e mensagens", async () => {
  const { redact, redactJson, errorMessage } = await import("../src/lib/security/redact");
  const s = redact("GET https://graph.instagram.com/me?fields=x&access_token=IGAAabcdefghijklmnopqrstuvwxyz123456 code=AQBx-1 password=segredo");
  assert.ok(!s.includes("IGAAabc") && !s.includes("AQBx") && !s.includes("segredo"), s);
  assert.ok(s.includes("fields=x"));
  assert.equal(redact("Authorization: Bearer abc.def-ghi"), "Authorization: Bearer [REDACTED]");
  const j = redactJson({ access_token: "tok", nested: { client_secret: "sec" }, ok: 1 });
  assert.deepEqual(j, { access_token: "[REDACTED]", nested: { client_secret: "[REDACTED]" }, ok: 1 });
  assert.ok(!redact("v1.AAAAAAAAAAAA.BBBBBBBBBBBB.CCCCCC").includes("AAAAAAAA"));
  assert.equal(errorMessage(new Error("falha token=xyz")), "falha token=[REDACTED]");
  const { defaultLimitManager } = await import("../src/lib/engine/limits");
  assert.deepEqual([1, 2, 3, 20].map((a) => defaultLimitManager.backoffSeconds(a)), [30, 60, 120, 3600]);
  const { followingListValidator } = await import("../src/lib/engine/validators");
  const f = new Set(["a"]);
  assert.equal(followingListValidator.verdict({ type: "FOLLOW", username: "a" }, f), "confirmed");
  assert.equal(followingListValidator.verdict({ type: "UNFOLLOW", username: "a" }, f), "not_confirmed");
});

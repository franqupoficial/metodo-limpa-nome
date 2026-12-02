// Fixtures SINTÉTICAS usadas apenas nos testes. Reproduzem a estrutura dos arquivos oficiais.

export const followersJson = JSON.stringify([
  { title: "", media_list_attachments: [], string_list_data: [{ href: "https://www.instagram.com/teste_a", value: "teste_a", timestamp: 1700000000 }] },
  { title: "", media_list_attachments: [], string_list_data: [{ href: "https://www.instagram.com/teste_b", value: "Teste_B", timestamp: 1700000100 }] },
  { title: "", media_list_attachments: [], string_list_data: [{ href: "https://www.instagram.com/teste_b", value: "teste_b", timestamp: 1700000100 }] },
  { title: "", media_list_attachments: [], string_list_data: [{ href: "https://example.com/x", value: "nome inválido!", timestamp: 1 }] },
]);

export const followers2Json = JSON.stringify([
  { title: "", media_list_attachments: [], string_list_data: [{ href: "https://www.instagram.com/teste_c", value: "teste_c", timestamp: 1700000200 }] },
  { title: "", media_list_attachments: [], string_list_data: [{ href: "https://www.instagram.com/teste_a", value: "teste_a", timestamp: 1700000000 }] },
]);

// Formato recente: username em "title", sem "value" e com link /_u/.
export const followingJson = JSON.stringify({
  relationships_following: [
    { title: "teste_a", string_list_data: [{ href: "https://www.instagram.com/_u/teste_a", timestamp: 1690000000 }] },
    { title: "teste_x", string_list_data: [{ href: "https://www.instagram.com/_u/teste_x", timestamp: 1690000100 }] },
    { title: "", string_list_data: [{ href: "https://www.instagram.com/_u/teste.y", timestamp: 1690000200 }] },
    { title: "teste_c", string_list_data: [{ href: "https://www.instagram.com/_u/teste_c", timestamp: 1690000300 }] },
  ],
});

export const followersHtml = `<html><head><title>Followers</title></head><body>
<div><a target="_blank" href="https://www.instagram.com/teste_a">teste_a</a><div>Nov 14, 2023</div></div>
<div><a target="_blank" href="https://www.instagram.com/teste_h">teste_h</a></div>
</body></html>`;

export const followingHtml = `<html><head><title>Following</title></head><body>
<div><a target="_blank" href="https://www.instagram.com/_u/teste_h">teste_h</a></div>
<div><a target="_blank" href="https://www.instagram.com/_u/teste_z">teste_z</a></div>
</body></html>`;

export const hashtagsJson = JSON.stringify({ relationships_following_hashtags: [] });

# UNFOLLOW PRO (MVP)

Aplicação web que identifica quais perfis do Instagram você segue e que **não seguem você de volta**, a partir dos arquivos oficiais de "Baixar suas informações" do Instagram.

- Não pede senha, não faz login, não automatiza cliques nem unfollow.
- Todo o processamento acontece **no navegador**: os arquivos não são enviados a nenhum servidor e nada é armazenado.
- Nenhum dado é inventado: os números e a lista vêm exclusivamente dos arquivos importados.

App independente dentro deste repositório: não compartilha código, dependências nem build com o Portal Consumidor da raiz.

## Stack

Next.js 15 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · fflate (leitura de ZIP no navegador)

## Uso

```bash
cd unfollow-pro
npm install
npm run dev        # http://localhost:3100
npm test           # testes do núcleo (parsing, validação, comparação, CSV)
npm run typecheck
npm run build && npm start
```

### Arquivos aceitos

| Entrada | Observação |
| --- | --- |
| `followers_1.json` (e `followers_2.json`, …) | Seguidores; pode vir dividido em vários arquivos |
| `following.json` | Seguindo (arquivo único) |
| `followers_1.html` / `following.html` | Formato HTML da exportação |
| `.zip` da exportação | Apenas os arquivos de seguidores e seguindo são extraídos |

### Validações

- Extensão não suportada, arquivo vazio, JSON quebrado ou estrutura diferente da oficial → erro.
- Outras listas do Instagram (hashtags seguidas, amigos próximos, solicitações etc.) → erro explicando qual arquivo é.
- Arquivo com conteúdo idêntico a um já importado (inclusive dentro de ZIP) → rejeitado como duplicado.
- Segundo arquivo de "seguindo" diferente → rejeitado, para não misturar exportações.
- Usernames repetidos (no mesmo arquivo ou entre arquivos da mesma lista) → contados uma única vez.
- Registros sem username válido → ignorados com aviso.

O CSV exportado usa `;` como separador e UTF-8 com BOM (abre direto no Excel em português). Colunas: `username`, `perfil`, `seguindo_desde` (data presente no arquivo, quando houver). Com uma pesquisa ativa, exporta apenas os resultados filtrados.

## Arquitetura

```
src/
  app/                    layout, página e estilos (tema escuro preto/branco/azul)
  components/             UI (client components)
  lib/
    instagram/            tipos, normalização de usernames e parser dos arquivos oficiais (JSON/HTML)
    import/               leitura de arquivos/ZIP no navegador e sessão de importação (validação, duplicados)
    analysis/             união de listas, comparação e filtro de pesquisa
    export/               geração do CSV
    sources/              contrato RelationshipSource + fonte "file-export"
tests/                    testes com node:test (fixtures sintéticas)
```

`lib/` não depende de React nem do navegador (exceto `readBrowserFiles`), por isso é testado em Node.

### Futuras integrações autorizadas

Novas fontes de dados (por exemplo, uma API oficial da Meta com OAuth) devem implementar `RelationshipSource` em `src/lib/sources/types.ts` e entregar listas de `Profile`. A comparação, a pesquisa, os indicadores e o CSV continuam funcionando sem alterações. Regra do produto: nenhuma fonte pode pedir ou armazenar a senha do Instagram.

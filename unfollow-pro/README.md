# UNFOLLOW PRO — 0.4

SaaS para gestão de follow/unfollow no Instagram: conexão oficial da conta, classificação completa dos relacionamentos,
fila de ações de follow/unfollow com execução assistida e confirmação pelos dados oficiais, segmentos por nicho e dashboard.

**Princípios:** nenhuma senha do Instagram é solicitada; nenhuma API não oficial é usada; nenhuma ação é simulada.
Tudo o que depende de autorização externa está documentado em [Integrações](#integrações).

App independente dentro deste repositório: não compartilha código, dependências nem build com o Portal Consumidor da raiz.

## Funcionalidades

| Módulo | O que faz |
| --- | --- |
| Conta | Cadastro, login e logout. Senha com bcrypt; sessão por cookie httpOnly com token guardado como hash SHA-256; bloqueio após 8 tentativas falhas em 15 min. |
| Conexão com o Instagram | OAuth oficial (Business Login for Instagram) para contas Business/Creator. A senha é digitada somente no Instagram; o app guarda apenas o token de longa duração **criptografado (AES-256-GCM)**, renovado automaticamente. Estados: desconectada, conectada, sessão expirada, erro. Sincroniza os totais oficiais (seguidores, seguindo, publicações) a cada 6 h. |
| Importação | Lê os arquivos oficiais de "Baixar suas informações" (JSON, HTML ou `.zip`) **no navegador**; envia ao servidor apenas usernames, que são revalidados. Rejeita arquivos inválidos, outras listas e duplicados. |
| Relacionamentos | Classificação automática a cada importação: **não seguem de volta, seguem de volta, você não segue de volta, novos seguidores e deixaram de seguir** (as duas últimas comparando com a importação anterior). Busca, seleção individual/múltipla, exportação CSV, adicionar a segmento e enfileirar follow/unfollow. |
| Não seguem de volta | Revisão com status Pendente / Manter / Deixei de seguir, preservada entre importações, e enfileiramento de unfollow. |
| Ações (follow/unfollow) | Fila persistente por usuário: seleção individual/múltipla a partir de relacionamentos, revisão e segmentos; **proteção contra duplicadas e conflitos** (índice único por perfil); descarte do que já está refletido nos dados; execução assistida (abrir perfil → executar no Instagram → registrar); adiar, cancelar, recolocar na fila, **pausar e retomar**; log individual por ação; **confirmação automática pela importação seguinte** (Confirmada / Não confirmada). |
| Motor de execução | Fila em PostgreSQL + worker: tentativas controladas com espera exponencial, estados QUEUED/PAUSED/RUNNING/DONE/FAILED/CANCELLED, recuperação de jobs e ações interrompidas, pausa da integração diante de limites/restrições, pausa da fila do usuário e marcação de conexão expirada quando a sessão autorizada expira. Pronto para executores automáticos autorizados. |
| Segmentos | 7 sugeridos + personalizados; perfis por texto, links ou CSV; status A avaliar / Seguir / Já segui / Descartado, notas, relação real com a conta e enfileiramento de follow/unfollow (o status vira "Já segui" ao executar). |
| Dashboard | Seguidores, seguindo, não seguem de volta, novos seguidores, ações pendentes/concluídas/falhas, perfis em segmentos, seguidores recentes, histórico de execução, estado da conexão e resumo de relacionamentos. |
| Histórico e monitoramento | Log das operações da conta (180 dias) e painel da fila em `/integracoes` para `ADMIN_EMAILS`. |

## Integrações e dependências externas

| Necessidade | Meio oficial | Situação no produto |
| --- | --- | --- |
| Listas de seguidores/seguindo | Somente pelos arquivos de "Baixar suas informações". A API não fornece listas. | Importação de arquivos (ativa). |
| Conexão da conta e totais oficiais | Business Login for Instagram (`instagram_business_basic`), contas Business/Creator. | **Implementado.** Depende de app na Meta + variáveis `INSTAGRAM_APP_ID`, `INSTAGRAM_APP_SECRET`, `TOKEN_ENCRYPTION_KEY`, `APP_URL`. Em produção, o app precisa passar pela revisão da Meta para contas que não sejam testadoras. |
| Seguir / deixar de seguir | **Não existe endpoint oficial.** | Execução assistida (ativa) + motor automático pronto, sem executor registrado. Nenhuma ação é simulada. |
| Descoberta de perfis por nicho | Hashtag Search exige aprovação *Public Content Access* e retorna publicações, não perfis. | Não implementado; segmentos são preenchidos pelo usuário. |

### Limitações externas (verificadas em dez/2026)

1. **Follow automático: indisponível.** A API oficial do Instagram não possui endpoint para seguir perfis.
2. **Unfollow automático: indisponível.** Não há endpoint oficial para deixar de seguir.
3. **Alternativas descartadas:** mutações GraphQL internas do site, APIs privadas (ex.: bibliotecas que imitam o app)
   e automação do navegador logado. São engenharia reversa ou acesso automatizado sem permissão expressa, vedado pelos
   Termos de Uso do Instagram e alvo de ações judiciais da Meta. Também arriscam bloqueio da conta do cliente.
4. **Listas de seguidores/seguindo:** a API oficial expõe apenas os totais. As listas vêm dos arquivos de
   "Baixar suas informações", gerados pelo Instagram sob pedido do usuário (não há agendamento automático pela Meta).
5. **Conexão oficial:** apenas contas Business/Creator; requer app na Meta e, para clientes externos, revisão do app.
6. **Descoberta por nicho:** Hashtag Search requer aprovação *Public Content Access* e retorna publicações, não perfis.

Consequência no produto: follow e unfollow são executados pelo usuário com o assistente (fila, ordem, registro,
pausa, cancelamento, histórico) e **confirmados automaticamente** pela importação seguinte. Totais oficiais,
renovação de token, confirmações e manutenção rodam em segundo plano no worker, e dashboard, ações e conexão se
atualizam sozinhos a cada 20 s. O motor automático (`relationship.action`) está pronto para um executor
autorizado, se a Meta vier a oferecer um.

### Configurar a conexão oficial

1. Em developers.facebook.com, crie um app (tipo Business) e adicione o produto **Instagram → API setup with Instagram login**.
2. Em *Business login settings*, cadastre a URL de redirecionamento `https://SEU_DOMINIO/api/instagram/callback`.
3. Copie *Instagram app ID* e *Instagram app secret* para `INSTAGRAM_APP_ID` e `INSTAGRAM_APP_SECRET`; gere `TOKEN_ENCRYPTION_KEY` com `openssl rand -base64 32`.
4. Enquanto o app estiver em modo de desenvolvimento, adicione as contas como *Instagram testers*. Para clientes, solicite *Advanced Access* para `instagram_business_basic` na revisão do app.
5. Reinicie `unfollow-web` e `unfollow-worker`. A tela **Conexão** passa a exibir "Conectar Instagram".

### Adicionar um executor automático autorizado

1. Implemente `RelationshipActionExecutor` (`src/lib/integrations/actions.ts`) em `src/lib/integrations/<provedor>/`.
2. Chame `registerExecutor()` na inicialização do app e do worker e descreva-o em `src/lib/integrations/registry.ts`.
3. Novas ações passam a ser `AUTOMATIC`, viram jobs `relationship.action` e herdam tentativas, pausa/retomada, cancelamento,
   logs, recuperação e confirmação. Lance `SessionExpiredError` (sessão expirada), `RestrictionError` (limite/bloqueio/
   verificação — pausa a integração) ou `FatalJobError`. **Nunca contorne limites ou verificações.**

### Como as ações são confirmadas

A exportação do Instagram é gerada no momento do pedido. A cada importação, ações "aguardando confirmação" viram
**Confirmada** se os dados refletem o resultado e **Não confirmada** se não refletem (podem ser recolocadas na fila).
Ações pendentes que os dados já mostram como feitas são confirmadas sem execução.

## Novidades da 0.4

- **Camada de provedores de dados** (`src/lib/providers`): cada provedor declara o que fornece (`complete`, `counts_only`, `none`),
  se sincroniza sozinho e sua disponibilidade. Hoje: exportação oficial (listas completas, manual) e API oficial (totais,
  automática pelo worker). As telas mostram **origem, data/hora da última sincronização e nível de atualização**; quando os
  totais oficiais mais recentes divergem das listas importadas, as listas são marcadas como **incompletas em relação ao
  estado atual** — nunca apresentadas como completas.
- **Contratos do motor** (`src/lib/engine`): `FollowExecutor`, `UnfollowExecutor`, `SessionManager` (implementado para o
  OAuth oficial), `ResultValidator` (validador pela lista oficial de seguindo), `LimitManager` (classificação de erros e espera
  exponencial, usado pela fila e pelo job de ações). Executores autorizados se conectam com `registerFollowExecutor()` /
  `registerUnfollowExecutor()` sem alterar worker, filas ou lotes.
- **Centrais de follow e unfollow** com a lista de candidatos (você não segue de volta / não seguem de volta), filtros
  (não processados, na fila, já processados, todos), busca por usuário, ordenação (A–Z, Z–A, tempo seguindo), ocultar
  "Manter", identificação de perfis já processados e bloqueio de seleção de perfis com ação ativa.
- **Lotes**: identificador, tipo, total, pendentes, processadas, confirmadas, falhas, canceladas, **criação e conclusão
  persistidas** (`completedAt`, reaberta se uma ação volta à fila) e página de detalhe com histórico de cada ação.
- **Diagnóstico** (`/integracoes`): sessão (estado real, conta, tipo, validade do token, validação sob demanda), origem dos
  dados, executores, **worker online/offline** (sinal de vida a cada 15 s), capacidades, erros recentes e dependências externas.
- **Segurança**: remoção de tokens, segredos, códigos OAuth, senhas e cookies de logs, erros persistidos e saída do worker
  (`src/lib/security/redact.ts`); estados de carregamento e de erro nas páginas.

**Busca por nome:** os arquivos oficiais e a API não fornecem nome de exibição dos perfis de seguidores/seguindo; a busca é
por usuário (@username).

## Arquitetura

```
prisma/schema.prisma        User, Session, InstagramConnection, ImportBatch, ReviewItem, RelationshipAction, ActionEvent,
                            Segment, SegmentProfile, Job, IntegrationState, ActivityLog
src/app/                    páginas (App Router) e server actions por área
  (auth)/                   entrar, cadastro
  (app)/                    dashboard, acoes, relacoes, resultados, segmentos, segmentos/[id], importar, conexao,
                            atividades, integracoes
  api/instagram/            connect e callback do OAuth oficial
  api/health/               verificação de saúde (banco)
src/components/             UI
src/lib/
  instagram/                parser dos arquivos oficiais, usernames, listas coladas/CSV
  import/                   leitura de arquivos/ZIP no navegador e validação (duplicados, inválidos)
  analysis/                 comparação, classificação de relacionamentos e filtros (puro, sem banco)
  actions/                  motor de ações de follow/unfollow (fila, confirmação, job automático)
  connection/ instagram-api/  OAuth oficial, cliente da API, tradução de erros, sincronização
  crypto.ts                 AES-256-GCM para tokens
  relationships/            relacionamentos a partir das importações
  export/                   CSV
  auth/                     senha, sessão, administradores
  imports/ review/ segments/ dashboard/   serviços de domínio (banco)
  integrations/             registro de capacidades (dinâmico) e contrato/registro de executores
  engine/                   contratos do motor: executores, sessão, validador, limites
  providers/                provedores de dados de relacionamento e estado das listas
  security/                 remoção de segredos em logs e erros
  worker/                   sinal de vida do worker
  queue/ jobs/              fila, disjuntor por integração e tarefas
worker/index.ts             worker contínuo
deploy/                     systemd (web e worker) e Nginx
scripts/                    build de release, deploy, backup, testes de integração
tests/                      unitários (core.test.ts) e integração com PostgreSQL (integration/)
```

## Desenvolvimento

```bash
cd unfollow-pro
cp .env.example .env              # ajuste DATABASE_URL
cp .env.test.example .env.test    # banco EXCLUSIVO para testes (é esvaziado)
npm install
npm run db:migrate:dev
npm run dev                       # http://localhost:3100
npm run worker                    # em outro terminal

npm test                          # unitários
npm run test:integration          # integração (PostgreSQL)
npm run test:all                  # tudo + typecheck
```

## Hospedagem no VPS Ubuntu

Requisitos: Ubuntu 22.04+/24.04, Node.js 20.9+ (recomendado 22), PostgreSQL 14+, Nginx, Certbot.

```bash
# 1. Usuário, banco e diretórios
sudo adduser --system --group --home /opt/unfollow-pro unfollow
sudo -u postgres psql -c "CREATE ROLE unfollow LOGIN PASSWORD 'SENHA_FORTE';"
sudo -u postgres psql -c "CREATE DATABASE unfollow_pro OWNER unfollow;"
sudo mkdir -p /etc/unfollow-pro && sudo cp unfollow-pro/.env.example /etc/unfollow-pro/env
sudo nano /etc/unfollow-pro/env && sudo chown unfollow: /etc/unfollow-pro/env && sudo chmod 600 /etc/unfollow-pro/env

# 2. Código e build (como usuário unfollow)
sudo -u unfollow git clone <repositório> /opt/unfollow-pro/repo
sudo ln -s /opt/unfollow-pro/repo/unfollow-pro /opt/unfollow-pro/app
cd /opt/unfollow-pro/app
sudo -u unfollow bash -c 'set -a; . /etc/unfollow-pro/env; set +a; bash scripts/build-release.sh && npx prisma migrate deploy'

# 3. Serviços
sudo cp deploy/unfollow-web.service deploy/unfollow-worker.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now unfollow-web unfollow-worker
curl http://127.0.0.1:3100/api/health

# 4. Nginx + HTTPS
sudo cp deploy/nginx.conf /etc/nginx/sites-available/unfollow-pro   # ajuste o domínio
sudo ln -s /etc/nginx/sites-available/unfollow-pro /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx && sudo certbot --nginx -d seu-dominio.com.br

# 5. Backup diário (cron do usuário unfollow)
0 3 * * * /opt/unfollow-pro/app/scripts/backup-db.sh
```

Atualizações: `bash scripts/deploy.sh` (pull, build, migrações, reinício e verificação de saúde).
Logs: `journalctl -u unfollow-web -f` e `journalctl -u unfollow-worker -f`.

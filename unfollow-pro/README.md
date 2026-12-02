# UNFOLLOW PRO — MVP 0.1

SaaS para gestão de follow/unfollow no Instagram: identifica com precisão quem não segue você de volta, organiza a revisão
dessas contas e permite montar segmentos de perfis por nicho.

**Princípios:** nenhuma senha do Instagram é solicitada; nenhuma API não oficial é usada; nenhuma ação é simulada.
Tudo o que depende de autorização externa está documentado em [Integrações](#integrações).

App independente dentro deste repositório: não compartilha código, dependências nem build com o Portal Consumidor da raiz.

## Funcionalidades

| Módulo | O que faz |
| --- | --- |
| Conta | Cadastro, login e logout. Senha com bcrypt; sessão por cookie httpOnly com token guardado como hash SHA-256; bloqueio após 8 tentativas falhas em 15 min. |
| Importação | Lê os arquivos oficiais de "Baixar suas informações" (JSON, HTML ou o `.zip`) **no navegador**; envia ao servidor apenas usernames, que são revalidados. Rejeita arquivos inválidos, outras listas do Instagram e duplicados. |
| Não seguem de volta | Comparação exata seguindo × seguidores. Painel de revisão com status **Pendente / Manter / Deixei de seguir**, busca, seleção em massa, link do perfil e exportação CSV. |
| Reimportação | A cada nova importação: perfis que saíram da lista são retirados; "Deixei de seguir" que ainda aparece em seguindo volta para pendente; "Manter" é preservado; novos são contados. |
| Segmentos | 7 segmentos sugeridos (carros de luxo, empreendedorismo, fitness, odontologia, moda, imóveis, tecnologia) e personalizados. Perfis adicionados por texto, links ou CSV/TXT; status **A avaliar / Seguir / Já segui / Descartado**, notas, filtro, exportação, e indicação real de "você segue" / "segue você" com base na última importação. |
| Dashboard | Seguidores, seguindo, não seguem de volta, perfis identificados, revisão, segmentos, atividades recentes e status das integrações. |
| Histórico | Log das operações da conta (retenção de 180 dias). |
| Monitoramento | Fila de tarefas em PostgreSQL + worker contínuo, com novas tentativas, falha definitiva, recuperação de jobs presos e **pausa automática da integração** diante de restrições. Visível em `/integracoes` para `ADMIN_EMAILS`. |

## Integrações

Situação verificada na documentação oficial da Meta (dez/2026):

| Necessidade | Meio oficial | Situação no produto |
| --- | --- | --- |
| Listas de seguidores/seguindo | Somente pelos arquivos de "Baixar suas informações". A API (Instagram Login, contas Business/Creator) expõe apenas os **totais**. | Importação de arquivos (ativa). |
| Seguir / deixar de seguir | **Não existe endpoint oficial.** | Execução manual assistida: o usuário age no Instagram e registra; a reimportação confirma. |
| Descoberta de perfis por nicho | Hashtag Search exige Facebook Login + aprovação *Public Content Access*, limite de 30 hashtags/7 dias e retorna publicações, não perfis. Business Discovery exige saber o username. | Não implementado. Segmentos são preenchidos pelo usuário. |
| Conexão de conta (OAuth Meta) | Disponível, mas não entrega listas nem ações. | Não implementado por decisão de produto (não exibir conexão sem utilidade). |

### Como adicionar uma integração autorizada no futuro

1. Implemente `RelationshipActionExecutor` (`src/lib/integrations/actions.ts`) em `src/lib/integrations/<provedor>/`.
2. Registre-o em `EXECUTORS` e descreva-o em `INTEGRATIONS` (`src/lib/integrations/registry.ts`) com status `active`.
3. Enfileire ações como jobs `relationship.action` com `provider = <chave>`. Lance `RestrictionError` diante de limite de uso,
   bloqueio ou permissão revogada: a integração é pausada até reativação manual. **Nunca contorne limites.**

Hoje, um job `relationship.action` falha de forma definitiva com "Nenhuma integração oficial disponível" — sem simulação.

## Arquitetura

```
prisma/schema.prisma        User, Session, ImportBatch, ReviewItem, Segment, SegmentProfile, Job, IntegrationState, ActivityLog
src/app/                    páginas (App Router) e server actions por área
  (auth)/                   entrar, cadastro
  (app)/                    dashboard, importar, resultados, segmentos, segmentos/[id], atividades, integracoes
  api/health/               verificação de saúde (banco)
src/components/             UI
src/lib/
  instagram/                parser dos arquivos oficiais, usernames, listas coladas/CSV
  import/                   leitura de arquivos/ZIP no navegador e validação (duplicados, inválidos)
  analysis/                 comparação e filtros (puro, sem banco)
  export/                   CSV
  auth/                     senha, sessão, administradores
  imports/ review/ segments/ dashboard/   serviços de domínio (banco)
  integrations/             registro de capacidades e contrato de executores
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

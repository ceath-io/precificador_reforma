# Produção

## Opção A — Docker (recomendada)

A imagem aplica as migrations pendentes ao subir e só então inicia o servidor. Se a migration falhar, o
container não sobe (fail-fast).

```bash
docker build -t precificacao .
docker run -d --name precificacao \
  -e DATABASE_URL="postgres://USUARIO:SENHA@HOST:5432/BANCO" \
  -e ORGANIZACAO_NOME="Contabilidade Ramos" \
  -e MUNICIPIO_PADRAO_IBGE="4314902" -e MUNICIPIO_PADRAO_NOME="Porto Alegre/RS" \
  -p 3000:3000 precificacao
```

Ou, com o banco no mesmo host: `docker compose --profile app up -d --build` (sobe Postgres + app).
**Troque a senha do Postgres do `docker-compose.yml`** antes de usar em produção.

### Primeiro administrador

```bash
docker exec -it precificacao node dist-scripts/criar-usuario.js --email voce@escritorio.com.br --nome "Seu Nome" --admin
```

O comando imprime uma **senha provisória** (uma vez só). No primeiro acesso o sistema obriga a troca.
Depois disso, gerencie os usuários pela tela **Usuários**.

## Opção B — Node direto

```bash
npm ci
npm run build
npm run db:migrate          # com DATABASE_URL no ambiente
node .next/standalone/server.js
```

(copie `public/` e `.next/static/` para dentro de `.next/standalone/` — ou use o Dockerfile, que faz isso.)

## Variáveis de ambiente

| Variável | Obrigatória | Para quê |
|---|---|---|
| `DATABASE_URL` | sim | Conexão com o PostgreSQL 13+ |
| `ORGANIZACAO_NOME` | não (padrão "Contabilidade Ramos") | Nome no login, no PDF e na planilha |
| `MUNICIPIO_PADRAO_IBGE` / `MUNICIPIO_PADRAO_NOME` | não (padrão Chapecó/SC) | Município assumido pela Calculadora quando o caso não informa |
| `CALCULADORA_RTC_BASE_URL` | não | Endereço da Calculadora oficial de IBS/CBS (padrão: piloto público) |
| `SESSAO_HORAS` | não (padrão 12) | Duração da sessão de login |
| `DB_POOL_MAX` | não (padrão 10) | Conexões simultâneas com o banco |
| `COOKIE_INSEGURO=1` | não | SÓ para testar produção sem HTTPS (desliga o `secure` do cookie) |

## HTTPS e rede

- Rode atrás de um proxy com **HTTPS** (Traefik, Caddy, Nginx). O cookie de sessão é `secure` em produção:
  sem HTTPS o login não se mantém.
- O servidor precisa de **saída para a internet** para consultar a Calculadora oficial da Receita.
- O proxy deve repassar `X-Forwarded-For` (o bloqueio por força bruta e a trilha usam o IP).

## Backup

Tudo está no banco (casos, cálculos, XMLs de NF-e, usuários, trilha). Um `pg_dump` diário basta:

```bash
pg_dump --format=custom --file=precificacao-$(date +%F).dump "$DATABASE_URL"
```

## Atualizar

`git pull` + rebuild da imagem. As migrations novas entram sozinhas na subida. **Nunca edite uma migration
já aplicada** — o runner recusa (checksum) — crie uma nova.

# Layout do repositório

Voltar para o [índice transversal](README.md).

---

## Árvore da raiz

```
remote-claude/
├── AGENTS.md                   ← ponto de entrada do agente de IA
├── README.md                  ← para humanos: o que é, como rodar
├── pnpm-workspace.yaml
├── package.json               ← só scripts de orquestração; sem dependência de runtime
├── tsconfig.base.json         ← config de TS herdada pelos workspaces
├── patches/                   ← correções de dependência do `pnpm patch` (`patchedDependencies`
│                                 no package.json) — cada uma com o porquê no decisions do plano
├── docker-compose.yml         ← Postgres 18 para desenvolvimento
│
├── docs/
│   ├── discovery/             ← levantamentos técnicos (insumo, não norma)
│   └── architecture/          ← normativo. Ver o índice geral
│
├── packages/
│   └── contracts/             ← protocolo WS + tipos de API. FONTE DA VERDADE
│       ├── schema/            ← JSON Schema (o contrato de fato)
│       ├── src/               ← tipos TS gerados + guards
│       └── scripts/           ← geração do Dart para o mobile
│
├── backend/                   ← NestJS + Clean Architecture
│   ├── src/
│   └── test/{unit,integration}/
│
├── web/                       ← React + shadcn/ui + Tailwind
│   ├── src/
│   └── test/{unit,integration}/
│
├── mobile/                    ← Flutter (FORA do workspace pnpm)
│   ├── lib/
│   ├── test/{unit,widget}/
│   └── integration_test/
│
└── e2e/                       ← end-to-end (Playwright)
    ├── scenarios/             ← cenários compartilhados web ↔ mobile
    ├── specs/
    ├── fixtures/
    └── smoke-live/            ← contra o Claude real; não roda em PR
```

---

## Workspaces

```yaml
# pnpm-workspace.yaml
packages:
  - 'packages/*'
  - 'backend'
  - 'web'
  - 'e2e'
```

O `mobile/` **não** entra — Dart não participa de workspace Node. Ver
[ADR-007](00-decisions.md#adr-007--pnpm-workspaces-com-o-flutter-fora).

### `packages/contracts/` — por que existe

É o único lugar onde o protocolo WebSocket é definido. Backend e web **importam**; o
mobile **gera** Dart a partir do mesmo JSON Schema.

```
                 packages/contracts/schema/*.json
                    │                │
       gera TS ─────┘                └───── gera Dart
          │                                    │
   backend/ + web/                          mobile/
```

Sem isso, o contrato existiria em três versões que divergem em silêncio até quebrar em
produção. O CI valida que o Dart gerado está em dia com o schema.

**Nunca** declare um tipo do protocolo fora de `packages/contracts/`. Se precisou, o lugar
certo é aqui.

---

## Regras de dependência entre pastas

| De | Pode importar | Nunca importa |
|---|---|---|
| `packages/contracts` | nada do repositório | `backend`, `web`, `mobile` |
| `backend` | `packages/contracts` | `web`, `mobile`, `e2e` |
| `web` | `packages/contracts` | `backend`, `mobile`, `e2e` |
| `mobile` | Dart gerado de `contracts` | qualquer coisa em TS |
| `e2e` | `packages/contracts` | `src/` interno de `backend` ou `web` |

`e2e` fala com o sistema **pela porta do usuário** — HTTP, WebSocket, UI. Importar o
interior de um workspace para "facilitar" transforma e2e em teste de integração disfarçado.

---

## Scripts na raiz

Orquestram; não contêm lógica. Cada workspace tem os seus equivalentes.

São **`.mjs`, tipados por JSDoc com `checkJs`** — nunca `.ts`. Script que precisa de um passo de
build quebra exatamente quando mais se precisa dele: quando o build está quebrado. A tipagem
continua sendo verificada pelo `typecheck`, sem transpilação no caminho.

| Script | Faz |
|---|---|
| `pnpm dev` | sobe Postgres, backend e web em watch |
| `pnpm build` | build de todos os workspaces, em ordem de dependência |
| `pnpm lint` / `pnpm typecheck` | em todos |
| `pnpm test:unit` | unit das três pontas |
| `pnpm test:integration` | integração (exige Docker) |
| `pnpm test:e2e` | e2e web + API |
| `pnpm contracts:generate` | regenera tipos TS **e** Dart a partir do schema |
| `pnpm contracts:check` | falha se o gerado está fora de sincronia — roda no CI |
| `pnpm i18n:check` | paridade de chaves entre `en` e `pt-BR` |

---

## Configuração e segredo

- Config por **variável de ambiente**, validada no boot com schema. Variável ausente ou
  inválida **impede o processo de subir** — nunca caia em default silencioso. **A exceção é declarada
  variável por variável**, no schema e no `.env.example`, quando o plano decidiu o que a ausência quer
  dizer: as três dos aparelhos (`RC_DEVICE_APPROVAL_STEP_UP_WINDOW_MS` ausente vale 5 min,
  `RC_DEVICE_INACTIVE_AFTER_DAYS` vale 30, `RC_DEVICE_INACTIVE_REVOKE_DAYS` é "nunca" —
  [17 · D-09, D-12](../../plans/17-devices/decisions.md)), para uma instalação anterior a elas subir com
  o que o plano decidiu. Ausente é o padrão documentado; **inválido** continua derrubando o boot.
- **Exceção: a allowlist de raízes de workspace mora em arquivo de configuração**, não em
  variável. Ela é a primeira linha de defesa do produto e cresce com comentário e com o dono de
  cada raiz — ver [workspace](../backend/03-modules.md#workspace). Vale o mesmo regime: arquivo
  ausente, ilegível ou fora do schema derruba o boot, e a **recarga é explícita**, nunca um watch
  silencioso: `SIGHUP` ([06 · D-15](../../plans/06-workbench/decisions.md#d-15--como-o-backend-em-execução-recebe-a-allowlist-nova)).
  O default versionado (`infra/workspace-allowlist.yaml`) só declara a raiz de rascunho; a pasta
  real de quem desenvolve vai para a **cópia local** `infra/workspace-allowlist.local.yaml`,
  ignorada pelo git e escrita por `pnpm allowlist add`, que valida pelo **mesmo schema** do boot —
  ele mora em `packages/config`, lido pelo backend e pelo script
  ([06 · D-09](../../plans/06-workbench/decisions.md#d-09--onde-mora-a-cópia-local-da-allowlist-e-como-o-boot-a-escolhe)).
  O `pnpm dev` a usa quando ela existe e `RC_WORKSPACE_ALLOWLIST_FILE` ficou no default; as stacks
  de e2e e de teste nunca a leem.
- **O pid do backend de desenvolvimento** vai para `RC_PID_FILE` (`off` desliga, como o
  `RC_AUDIT_PURGE_INTERVAL_MS`): é por ele que o `pnpm allowlist` acha o processo do app — não o
  do watcher que o reinicia — para mandar o `SIGHUP`. O arquivo é gravado pelo próprio app, e o
  script só sinaliza um processo cuja linha de comando roda o `main.ts`: pid reaproveitado pelo
  sistema nunca recebe o sinal.
- `.env.example` versionado, com **toda** variável e um comentário do que faz — verificado por
  `pnpm test:unit` (raiz).
- Toda variável de ambiente nova ou mudada regenera o catálogo legível em
  [13-environment-variables.md](13-environment-variables.md) com `pnpm env:docs`, e o commit leva
  os dois juntos. Gerado, nunca editado à mão; `pnpm test:unit` (raiz) falha se ficarem fora de
  sincronia.
- `.env` real **nunca** versionado.
- O backend **não** precisa de credencial do Claude: herda o login do usuário em
  `~/.claude/.credentials.json`. Não crie variável para isso. Ver
  [descoberta §2](../../discovery/01-descoberta-claude-agent-sdk.md).

### Configuração que carrega decisão de segurança falha fechada

Algumas variáveis não são preferência: elas movem a fronteira de segurança do produto. Essas têm
**piso ou teto no código**, e valor fora dele **derruba o boot** — não é aviso, não é ajuste
silencioso para o limite.

| Configuração | Restrição | Por quê |
|---|---|---|
| Validade da regra de permissão — default e **teto** | teto obrigatório; pedido acima é recusado com `PERMISSION_RULE_EXPIRY_TOO_LONG` | regra sem validade sobrevive à razão que a criou; teto é o que força a revisão periódica |
| Validade do `deny` — default e **teto** próprios (`RC_PERMISSION_RULE_DENY_DEFAULT_LIFETIME_MS`, `RC_PERMISSION_RULE_DENY_MAX_LIFETIME_MS`) | teto limitado **no código** a cinco anos; default ≤ teto | um `deny` esquecido não expõe nada, mas um "nunca deixe rodar X" sem revisão também envelhece mal; o mesmo invariante do `allow`, com números próprios ([15 · D-04](../../plans/15-rules-management/decisions.md#d-04--deny-sem-validade)) |
| Janela para desfazer uma revogação (`RC_PERMISSION_RULE_RESTORE_WINDOW_MS`) | limitada **no código**; sugestão: 10 minutos | depois dela, restaurar pede o segundo passo de uma criação normal — a janela é o que dispensa, e só enquanto é curta ([15 · D-11](../../plans/15-rules-management/decisions.md#d-11--desfazer-a-revogação)) |
| Intervalo do job de lembrete de expiração, e o seu desligamento (`RC_PERMISSION_RULE_REMINDER_INTERVAL_MS`) | ≥ 1 minuto; desligar é o valor literal `off` — `0`, vazio ou ausente derrubam o boot —, e desligado o boot loga em `warn` | mesmo regime do intervalo de purga da trilha: desligar o lembrete é escolha de configuração, nunca de um número digitado errado ([15 · D-18](../../plans/15-rules-management/decisions.md#d-18--por-onde-o-lembrete-de-expiração-chega)) |
| Janela de retenção da trilha (`RC_AUDIT_RETENTION_DAYS`) | **≥ 90 dias**, o piso que a trigger da tabela também aplica | ver [a trilha](../backend/05-persistence.md#a-trilha-de-auditoria) — piso que se pode baixar por variável de ambiente não é piso |
| Intervalo do job de purga, e o seu desligamento (`RC_AUDIT_PURGE_INTERVAL_MS`) | ≥ 1 minuto; desligar é o valor literal `off` — `0`, vazio ou ausente derrubam o boot —, e desligado o boot loga em `warn` | promessa de retenção não pode morrer em silêncio, nem por um número digitado errado ([03 · D-22](../../plans/03-rules-and-audit/decisions.md#d-22--o-job-o-botão-de-desligar-e-o-que-o-comando-lê)) |
| TTL da sessão ociosa, e o seu desligamento (`RC_SESSION_IDLE_TTL_MS`) | ≥ 1 segundo; desligar é o valor literal `off` — `0`, vazio ou ausente derrubam o boot —, e desligado o boot loga em `warn` | mesmo regime do intervalo de purga acima: desligar o reclamo do subprocesso é escolha de configuração, nunca de um número digitado errado ([05 · D-02](../../plans/05-hardening-operations/decisions.md#d-02--o-que-é-ociosidade)) |
| Janela de step-up do terminal (`RC_TERMINAL_STEP_UP_WINDOW_MS`) | piso 60 s, teto 15 min (a vida do access token) **no código**; fora disso derruba o boot | janela maior que o access token faria "recém-autenticado" sobreviver à própria credencial que provou isso; janela não pode ser desligada — o terminal é a exceção à premissa de permissão, e não há "sem step-up" ([12 · D-02](../../plans/12-integrated-terminal/decisions.md#d-02--como-provar-reautenticação-recente)) |
| Janela de step-up de aprovar aparelho (`RC_DEVICE_APPROVAL_STEP_UP_WINDOW_MS`) | os mesmos piso 60 s e teto 15 min do terminal, **no código**; fora disso derruba o boot; ausente vale 5 min | a mesma razão do terminal, com janela própria: mudar uma não muda a outra ([17 · D-12](../../plans/17-devices/decisions.md#d-12--reautenticar-para-aprovar)) |
| Revogação automática do aparelho inativo (`RC_DEVICE_INACTIVE_REVOKE_DAYS`) | **≥ 7 dias** no código; abaixo derruba o boot; ausente ou vazio é "nunca", o padrão | revogar sozinho o celular reserva é exatamente o que falharia nas férias; piso que se baixa por variável não é piso ([17 · D-09](../../plans/17-devices/decisions.md#d-09--aparelho-inativo)) |
| Terminais por usuário e da instalação (`RC_TERMINAL_MAX_PER_USER`, `RC_TERMINAL_MAX_CONCURRENT`) | piso 1 em ambas; teto de sanidade **no código** (20 e 200) — não a medição final, que a B-11 confirma | um teto que o operador pudesse digitar sem limite nenhum não é teto; os valores da D-06 (5 e 20) são a recomendação em `.env.example`, não o piso/teto ([12 · D-06](../../plans/12-integrated-terminal/decisions.md#d-06--limites-e-ttl)) |

---

## Onde colocar o quê — perguntas frequentes

| Vou criar… | Vai em |
|---|---|
| Um tipo do protocolo WS | `packages/contracts/schema/` |
| Um erro de domínio novo | `backend/src/domain/<domínio>/errors/` **e** no catálogo em [04](04-errors-and-http.md) |
| Um utilitário usado por back e web | `packages/contracts/` só se for contrato; caso contrário **duplique** |
| Um componente de UI reutilizável | `web/src/shared/components/` |
| Uma migration | `backend/src/infrastructure/database/migrations/` |
| Um cenário e2e | `e2e/scenarios/` (o spec em `e2e/specs/`) |
| Um documento de arquitetura | `docs/architecture/<área>/` **e** no índice daquela área |

Sobre duplicar utilitário: um pacote `shared/` genérico entre back e front vira depósito, e
acopla duas coisas que deveriam evoluir separado. `contracts/` existe porque contrato
**precisa** ser único. Helper de string, não.

---

## `engines/` nas três pontas, e o REST no contrato

[Plano 28](../../plans/28-agent-neutral-core/README.md) ([ADR-025](00-decisions.md#adr-025--núcleo-neutro-de-agente-extensões-isoladas-por-motor-nas-três-pontas)).

- Cada ponta tem um anel `engines/<motor>/` e uma composição: `infrastructure/modules/engines/` no
  backend, `web/src/app/engines/index.ts` no web e `mobile/lib/app/engines.dart` no app (vazio, com o lint —
  nenhuma tela de motor existe nele ainda, [D-15](../../plans/28-agent-neutral-core/decisions.md#f0--normas)).
  Ver [12-engines](12-engines.md).
- O pacote `packages/contracts/` gera também os tipos das rotas REST, em `schema/http/`, para
  TypeScript e Dart: as da conversa desde a F1; o resto (arquivos, pastas, regras, auditoria,
  aparelhos, notificações, diagnóstico e as rotas de `engines/claude/`) é a F6, B-48 (D-09 do plano
  28). O schema de uma rota só de um motor mora em `schema/http/engines/<motor>/` — o mesmo anel das
  outras pontas, e o `neutral:check` o isenta pelo mesmo motivo (segmento `engines` no caminho);
  `schema/definitions/` continua achatado, sem esse anel, porque o gerador só lê `$ref` por nome de
  arquivo. O backend fechou a sua metade; falta o web e o mobile trocarem os tipos escritos à mão
  pelos gerados, e o `contracts:check` reprovar uma rota sem schema e um schema sem rota — ainda em
  andamento.
- O vocabulário e o baseline do portão de neutralidade moram em `scripts/`
  (`engine-vocabulary.json`, `engine-neutrality-baseline.json`), ao lado do `render-parity.json`.

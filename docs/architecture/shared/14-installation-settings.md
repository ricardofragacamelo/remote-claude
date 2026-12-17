# Configuração da instalação — as variáveis de ambiente na tela

A seção **Variáveis de ambiente** da tela de configuração mostra todas as variáveis do
[`.env.example`](../../../.env.example). Cada uma aparece com um nome legível, o nome da variável,
uma explicação, o impacto de mudá-la e o valor que vale agora. As que fazem sentido podem ser
trocadas pela própria tela: na hora ou na próxima subida do backend. Decisão em
[ADR-033](00-decisions.md#adr-033--configuração-da-instalação-o-ambiente-é-o-padrão-a-tabela-guarda-o-que-a-tela-trocou).

Este documento é normativo: as regras, a API e a matriz de cenários da entrega. A entrega foi
pedida **sem plano** (2026-12-17), então a matriz que o
[Estágio 0](11-validation-protocol.md#estágio-0--plano-e-matriz-de-cenários) põe em
`docs/plans/<fase>/scenarios.md` mora aqui.

---

## As regras

1. **O ambiente continua valendo para todas as variáveis.** Nenhuma deixa de poder ser definida
   pelo ambiente ou pelo `.env`. Sem linha na tabela, vale o ambiente; sem ambiente, o padrão do
   código.
2. **A precedência é linha de comando > banco de dados > ambiente > padrão do código.**
   - **Linha de comando:** `--set CHAVE=VALOR` (repetível) no comando do backend vence tudo, para
     qualquer variável. É validado na subida como o ambiente: valor inválido ou variável que não
     existe param a subida.
   - **Banco de dados:** `installation_settings` tem uma linha por variável trocada na tela. Enquanto
     a linha existe, ela vence o ambiente. **Restaurar padrão** apaga a linha. Um valor vazio
     guardado (`""`) é uma troca legítima, diferente de "sem linha":
     `RC_WORKFLOW_MAX_TIMEOUT=""` gravado diz "sem teto" mesmo que o `.env` tenha `48h`.
   - **`--env-only`** no comando do backend ignora a tabela inteira, na subida e em execução: vale a
     linha de comando, senão o ambiente. A tela continua gravando e restaurando, e o que ela grava
     fica guardado, valendo só numa subida sem `--env-only`. É o caminho de recuperação quando um
     valor guardado, válido no formato e errado no sentido, tranca todo mundo para fora.
   - A tela mostra **em cada variável, sempre visível** (um selo na própria linha, não só na
     dica), a **origem** do valor que vale: Linha de comando, Banco de dados, Ambiente ou
     Padrão do código. Um valor guardado que não vale, porque a linha de comando ou o `--env-only`
     o encobrem, aparece como "encoberto", com quem o encobre.
   - `pnpm dev` repassa `--set` e `--env-only` ao backend.
3. **Três classes**, fixadas no catálogo do backend por variável:

   | Classe | Quando vale | Quem |
   |---|---|---|
   | `runtime` | na hora, sem reiniciar. Vale para o que **começa** depois da troca; o que já está em andamento segue com o valor com que começou | os limites de workflow, de sessão e de permissão, de terminal, de WebSocket, as retenções e `LOG_LEVEL` |

   O que "começa depois" quer dizer em cada caso: uma sessão aberta segue com o teto de turnos e de
   gasto com que abriu; uma execução de workflow segue com os limites com que foi admitida; um
   pedido de permissão pendente segue com o prazo com que nasceu; uma conexão WebSocket já aberta
   segue com a taxa de frames do seu limitador e com os limites que o `connection.ready` anunciou;
   um terminal aberto segue com o scrollback com que nasceu. Baixar uma capacidade (sessões ou
   terminais ao mesmo tempo) não fecha nada: a próxima abertura espera caber. A validade guardada de
   uma versão de workflow foi calculada contra os tetos de quando foi salva, e só muda ao salvá-la de
   novo. Os jobs de limpeza releem a cadência a cada passada, e um desligado (`off`) volta a olhar a
   cada minuto.
   | `restart` | na próxima subida do backend, que lê a tabela antes de montar a configuração | as demais que só o backend lê |
   | `file` | só pelo ambiente; a tela mostra, não altera | as que precisam existir antes do banco, as que o Compose, os scripts ou o build do web também leem, e a lista de operadores |

   A classe `file` tem um motivo por variável, que a tela mostra:

   | Motivo | Variáveis |
   |---|---|
   | `database` — é o caminho até o próprio banco | `DATABASE_URL`, `RC_POSTGRES_USER`, `RC_POSTGRES_PASSWORD`, `RC_POSTGRES_DB`, `RC_POSTGRES_PORT` |
   | `stack` — o Compose, os scripts ou o build também a leem, e os dois lados divergiriam | `RC_KEYCLOAK_PORT`, `RC_KEYCLOAK_ADMIN`, `RC_KEYCLOAK_ADMIN_PASSWORD`, `RC_BACKEND_PORT`, `RC_WEB_PORT`, `OIDC_ISSUER`, `OIDC_ADDITIONAL_ISSUERS`, `OIDC_CLIENT_ID_WEB`, `RC_INTERNAL_URL`, `RC_EXTERNAL_URL`, `RC_LAN_ADDRESS`, `RC_PUBLIC_URL`, `NODE_ENV`, `RC_WORKSPACE_ALLOWLIST_FILE`, `RC_PID_FILE`, `CLAUDE_CONFIG_DIR`, `CLAUDE_CODE_ENABLE_TASKS` |
   | `authority` — decide quem pode alterar esta própria tela | `RC_OPERATOR_SUBS` |
   | `unread` — está declarada, e nenhuma parte do sistema a lê hoje: trocar não muda nada | `RC_PERMISSION_RULE_REMINDER_INTERVAL_MS` |

4. **Todos veem; só o operador altera.** Qualquer usuário autenticado lê a seção. Gravar e
   restaurar exigem o [operador](08-authentication.md#o-operador) (`RC_OPERATOR_SUBS`).
5. **Segredo nunca sai do backend.** Uma variável marcada `secret` aparece como "definida" ou
   "vazia", nunca com o valor: nem na resposta, nem no log, nem na trilha. Hoje todas as secretas
   são `file`.
6. **Um valor só é gravado se a configuração inteira continuar válida.** O backend monta o
   ambiente efetivo com o valor novo e passa pelo mesmo `loadConfig` da subida, inclusive as regras
   entre variáveis (o padrão de uma regra não passa do máximo, o mínimo de sessões não passa do
   máximo).
7. **Uma linha que deixou de valer não derruba a subida.** Se, na subida, o valor guardado for
   recusado pelo validador (a regra mudou numa versão nova, ou a variável virou `file`), a subida
   descarta essa linha, avisa no log em `warn` e a tela mostra a variável como "recusada na
   subida", com o motivo. A linha só some quando o operador restaura ou grava outro valor.
8. **Toda troca passa pela trilha antes de valer.** Gravar e restaurar escrevem na trilha de
   auditoria (`installationSetting.changed`, `installationSetting.reset`) com a variável, o valor
   de antes e o de depois. Sem a trilha, nada muda (`503`), como na troca do nível de log.
9. **Recuperação.** Um valor `restart` válido no formato mas errado no sentido (uma audiência de
   OIDC que ninguém emite) se desfaz subindo com `--env-only`, entrando e restaurando a variável
   na tela.
10. **`LOG_LEVEL` e a elevação do plano 18.** A tela troca o nível **configurado**. A elevação
    temporária da tela de logs continua sendo relativa a ele: "voltar ao configurado" volta ao
    valor novo. Trocar o configurado para o nível em que o backend já está encerra a elevação.
11. **Gerar o arquivo de ambiente.** A seção monta um `.env` a partir da lista, numa tela de
    prévia com "Copiar" e "Salvar em arquivo". Cada variável sai com o valor que vale **na próxima
    subida**: o guardado pela tela, senão o do ambiente. Uma sem valor sai comentada, com o padrão
    do código (`# CHAVE=padrão`). Um segredo sai vazio, com um comentário pedindo para preenchê-lo,
    porque o valor nunca sai do backend. O arquivo segue a ordem e os grupos do `.env.example`,
    com o nome legível de cada variável como comentário, no idioma da tela.
12. **Os grupos são sanfonas.** Cada grupo do `.env.example` é uma sanfona com o título, a
    contagem e uma explicação curta do grupo, e uma dica (tooltip) com a explicação completa.
13. **A ajuda de cada variável.** Cada linha tem uma dica (tooltip) com "Para que serve" e
    "O que muda no sistema", e a classe com o que ela significa.

---

## Criar uma variável nova

Uma variável de ambiente nova **sempre** aparece nesta seção, do jeito certo. Junto com o
comentário no `.env.example` e o `pnpm env:docs` da [regra 13](../../../AGENTS.md):

0. **Ela já vale pelo ambiente e pela linha de comando** (`--set`), sem nada a fazer: o resto
   desta lista é o que a põe na tela.
1. **Declare no grupo certo do `.env.example`**, que é o grupo em que ela aparece na tela. Um
   assunto novo abre um grupo novo (`# --- Nome ---`), com título nos dois idiomas.
2. **Ponha no catálogo do backend**, na mesma posição do `.env.example`: o catálogo do núcleo, ou
   o da extensão do motor quando só um motor a lê (a regra do
   [núcleo neutro](12-engines.md)).
3. **Escolha a classe pelo que ela é, não pelo que é cômodo:**
   - `file` quando é o caminho até o banco (`database`), quando o Compose, um script ou o build
     também a leem (`stack`), ou quando decide quem altera esta tela (`authority`);
   - `runtime` só se **cada** consumidor lê o valor no momento em que começa algo, nunca uma cópia
     guardada no construtor, e se o que já está em andamento pode seguir com o valor antigo. Um
     teste mostra a troca valendo sem reiniciar;
   - `restart` para todo o resto que só o backend lê.
4. **Marque `secret`** se o valor é senha, token, chave ou carrega um deles (uma URL com senha).
   Um segredo nunca sai do backend, nem para a tela nem para o arquivo gerado.
5. **Valide no esquema do `loadConfig`**, com mínimo, máximo, opções e padrão: a tela tira o tipo,
   os limites e o padrão do código do próprio esquema, e grava só o que ele aceita.
6. **Um grupo novo** precisa do título e da explicação do grupo em `en` e `pt-BR`
   (`envVars.group.<grupo>` e `envVars.groupHelp.<grupo>`).
7. **Escreva os três textos em `en` e `pt-BR`:** o nome legível (sem o nome da variável), o
   "para que serve" (o que controla, a unidade, o que vazio, `0` ou `off` querem dizer) e o
   "o que muda no sistema" (o efeito de subir, baixar ou esvaziar, e o risco). As chaves são
   `envVars.name.<id>`, `envVars.help.<id>` e `envVars.impact.<id>` (no motor,
   `engines.<motor>.envName.<id>` e as irmãs), com `<id>` sendo a variável sem `RC_`, em camelCase.
   Nada de nome de motor nos textos do núcleo.

Os testes do catálogo (S-01 a S-08) e o i18n do web reprovam uma variável que falte em qualquer
um desses lugares, ou que esteja no grupo errado.

---

## A API

Todas as rotas exigem autenticação. Erros no formato de
[04-errors-and-http](04-errors-and-http.md).

| Método e rota | Quem | Resposta |
|---|---|---|
| `GET /api/installation-settings` | todos | `200` com `canEdit`, `tableIgnored` (o backend subiu com `--env-only`), `pendingRestart` (quantas valem só na próxima subida) e `settings[]`: `key`, `id`, `group`, `engine`, `kind`, `apply`, `fileReason`, `secret`, `min`, `max`, `options`, `codeDefault`, `commandLineValue`, `environmentValue`, `storedValue`, `effectiveValue`, `secretSet`, `source` (`commandLine`·`database`·`environment`·`default`), `shadowedBy` (`commandLine`·`envOnly`·`null`), `pending`, `rejectedAtBoot`, `revision`, `updatedAt`, `updatedBy` |
| `PUT /api/installation-settings/:key` | operador | `If-Match` com a `version` lida; corpo `{ value: string }`. `200` com a variável atualizada |
| `DELETE /api/installation-settings/:key` | operador | `If-Match` com a `version` lida. `200` com a variável de volta ao ambiente; sem linha, `200` igual, sem tocar a trilha |

| Código | Status | Quando |
|---|---|---|
| `INVALID_INPUT` | 400 | corpo sem `value` string |
| `FORBIDDEN` | 403 | quem grava ou restaura não é operador (`installationSettings.error.operatorRequired`) |
| `INSTALLATION_SETTING_NOT_FOUND` | 404 | a variável não está no catálogo |
| `PRECONDITION_REQUIRED` | 428 | `PUT` ou `DELETE` sem `If-Match` |
| `INSTALLATION_SETTING_CHANGED` | 412 | outra troca chegou depois da revisão lida (`params.revision`) |
| `INSTALLATION_SETTING_FILE_ONLY` | 422 | a variável é da classe `file` (`params.reason`) |
| `INSTALLATION_SETTING_INVALID` | 422 | o validador recusou (`params.rule`: `format`·`min`·`max`·`option`·`relation`; `params.min`, `params.max`, `params.related`) |
| `SERVICE_UNAVAILABLE` | 503 | a trilha não gravou; nada mudou |

---

## Matriz de cenários

**Dimensões:** eq — equivalência · fron — fronteira · err — erro · est — transição de estado ·
conc — concorrência · idem — idempotência.
**Estado:** ⬜ não escrito · 🟡 escrito, falhando · ✅ passando · ⛔ bloqueado.

### O catálogo

| ID | Cenário | Dimensão | Nível | Erro esperado | Estado |
|---|---|---|---|---|---|
| S-01 | toda variável do `.env.example`, comentada ou não, tem uma entrada no catálogo, e nenhuma entrada do catálogo falta no `.env.example` | eq | unit | — | ✅ |
| S-02 | toda entrada `runtime` ou `restart` é lida pelo backend (`processEnvironment` ou o motor); uma que ninguém lê é `file` com motivo `unread` | err | unit | — | ✅ |
| S-03 | toda variável `file` tem um motivo (`database`·`stack`·`authority`·`unread`), e só elas têm | eq | unit | — | ✅ |
| S-04 | `DATABASE_URL`, `RC_POSTGRES_PASSWORD` e `RC_KEYCLOAK_ADMIN_PASSWORD` são `secret` | eq | unit | — | ✅ |
| S-05 | `RC_OPERATOR_SUBS` é `file` com motivo `authority` | eq | unit | — | ✅ |
| S-06 | os quatro grupos escolhidos são `runtime`: os limites de workflow, os de sessão e de permissão, os de terminal e de WebSocket e as retenções, e `LOG_LEVEL` | eq | unit | — | ✅ |
| S-07 | toda variável tem nome, explicação e impacto em `en` e em `pt-BR`, e nenhuma chave sobra no web | eq | unit | — | ✅ |
| S-08 | o tipo (`number`·`duration`·`boolean`·`option`·`list`·`text`·`path`·`url`) e os limites de cada entrada batem com o esquema do `loadConfig` | fron | unit | — | ✅ |

### A subida

| ID | Cenário | Dimensão | Nível | Erro esperado | Estado |
|---|---|---|---|---|---|
| S-09 | sem nenhuma linha, a configuração é a do ambiente, byte a byte | eq | integração | — | ✅ |
| S-10 | com linhas, elas vencem o ambiente, `runtime` e `restart` | eq | integração | — | ✅ |
| S-11 | uma linha com valor `""` vence um `48h` do ambiente | fron | unit | — | ✅ |
| S-12 | uma linha recusada pelo validador é descartada com `warn`, a subida continua e a variável aparece com `rejectedAtBoot` | err | integração | — | ✅ |
| S-13 | uma linha de uma variável que virou `file` é ignorada com `warn` e aparece recusada | err | unit | — | ✅ |
| S-14 | uma linha de uma variável que saiu do catálogo é ignorada com `warn`, sem aparecer na lista | err | unit | — | ✅ |
| S-15 | duas linhas recusadas que só valem juntas (o padrão e o máximo de uma regra) são descartadas as duas, e as outras seguem | fron | unit | — | ✅ |
| S-16 | o banco fora do ar na leitura das linhas impede a subida, como hoje sem banco | err | integração | — | ✅ |
| S-17 | o log `debug` da leitura traz as chaves e a contagem, nunca o valor de um segredo | eq | unit | — | ✅ |

### Ler a lista

| ID | Cenário | Dimensão | Nível | Erro esperado | Estado |
|---|---|---|---|---|---|
| S-18 | um usuário que não é operador lê a lista inteira, com `canEdit: false` | eq | integração | — | ✅ |
| S-19 | o operador lê com `canEdit: true` | eq | integração | — | ✅ |
| S-20 | sem token, `401` | err | integração | `UNAUTHENTICATED` | ✅ |
| S-21 | `source` é `commandLine`, `database`, `environment` ou `default` conforme de onde vem o valor que vale | eq | unit | — | ✅ |
| S-22 | uma variável `secret` sai com `environmentValue` e `effectiveValue` trocados por `set` ou `empty`, nunca o valor | err | integração | — | ✅ |
| S-23 | uma `restart` gravada mostra `storedValue` novo, `effectiveValue` ainda o antigo e `pending: true`; `pendingRestart` conta | est | integração | — | ✅ |
| S-24 | uma `restart` gravada com o mesmo valor que já vale não fica `pending` | fron | unit | — | ✅ |
| S-25 | a lista vem na ordem e nos grupos do `.env.example` | eq | unit | — | ✅ |

### Gravar

| ID | Cenário | Dimensão | Nível | Erro esperado | Estado |
|---|---|---|---|---|---|
| S-26 | o operador grava uma `runtime`: `200`, `source: database`, e vale na hora | eq | integração | — | ✅ |
| S-27 | o operador grava uma `restart`: `200`, `pending: true`, e o valor em uso não muda | eq | integração | — | ✅ |
| S-28 | quem não é operador grava | err | integração | `FORBIDDEN` | ✅ |
| S-29 | grava uma variável que não existe | err | integração | `INSTALLATION_SETTING_NOT_FOUND` | ✅ |
| S-30 | grava uma `file` (`DATABASE_URL`, `RC_OPERATOR_SUBS`) | err | integração | `INSTALLATION_SETTING_FILE_ONLY` | ✅ |
| S-31 | grava sem `If-Match` | err | integração | `PRECONDITION_REQUIRED` | ✅ |
| S-32 | grava com corpo sem `value`, ou `value` que não é texto | err | integração | `INVALID_INPUT` | ✅ |
| S-33 | grava um número no mínimo e no máximo do esquema: aceito | fron | unit | — | ✅ |
| S-34 | grava um abaixo do mínimo e um acima do máximo | fron | unit | `INSTALLATION_SETTING_INVALID` (`min`, `max`) | ✅ |
| S-35 | grava uma duração mal escrita (`48x`) | err | unit | `INSTALLATION_SETTING_INVALID` (`format`) | ✅ |
| S-36 | grava uma opção fora da lista (`LOG_LEVEL=loud`) | err | unit | `INSTALLATION_SETTING_INVALID` (`option`) | ✅ |
| S-37 | grava um padrão de regra acima do máximo de regra | err | unit | `INSTALLATION_SETTING_INVALID` (`relation`, `params.related`) | ✅ |
| S-38 | grava `""` numa que aceita vazio (`RC_WORKFLOW_MAX_COST_USD`): aceito, "sem teto" | fron | integração | — | ✅ |
| S-39 | grava `""` numa que não aceita vazio (`RC_SESSION_MAX_CONCURRENT`) | fron | unit | `INSTALLATION_SETTING_INVALID` | ✅ |
| S-40 | grava com espaço em volta: o valor é guardado aparado | fron | unit | — | ✅ |
| S-41 | grava um valor de mais de 4 KiB | fron | unit | `INSTALLATION_SETTING_INVALID` (`max`) | ✅ |
| S-42 | a trilha fora: `503`, nada gravado, nada aplicado | err | integração | `SERVICE_UNAVAILABLE` | ✅ |
| S-43 | a trilha leva a variável, o valor de antes e o de depois, e quem trocou | eq | integração | — | ✅ |
| S-44 | o log `debug` da gravação traz a variável e a classe, nunca o valor de um segredo | eq | unit | — | ✅ |
| S-45 | grava o mesmo valor que já está guardado: `200`, a versão não muda, a trilha não ganha linha | idem | integração | — | ✅ |
| S-46 | grava o valor igual ao do ambiente: a linha é guardada (`source: database`), e o ambiente mudar depois não muda o que vale | est | unit | — | ✅ |

### Restaurar

| ID | Cenário | Dimensão | Nível | Erro esperado | Estado |
|---|---|---|---|---|---|
| S-47 | o operador restaura uma `runtime` gravada: a linha some, vale o ambiente na hora | est | integração | — | ✅ |
| S-48 | restaura uma `restart` gravada: a linha some, e a variável fica `pending` até a subida se o valor em uso era o gravado | est | integração | — | ✅ |
| S-49 | restaura uma sem linha: `200`, nada na trilha | idem | integração | — | ✅ |
| S-50 | restaura duas vezes seguidas: a segunda é igual à S-49 | idem | unit | — | ✅ |
| S-51 | quem não é operador restaura | err | integração | `FORBIDDEN` | ✅ |
| S-52 | restaura sem `If-Match` | err | integração | `PRECONDITION_REQUIRED` | ✅ |
| S-53 | restaura uma variável que não existe | err | integração | `INSTALLATION_SETTING_NOT_FOUND` | ✅ |
| S-54 | restaura com a trilha fora: `503`, a linha fica | err | integração | `SERVICE_UNAVAILABLE` | ✅ |
| S-55 | restaurar uma variável cujo ambiente não tem valor volta ao padrão do código (`source: default`) | fron | unit | — | ✅ |
| S-56 | restaurar uma recusada na subida apaga a linha e limpa `rejectedAtBoot` | est | unit | — | ✅ |

### Concorrência

| ID | Cenário | Dimensão | Nível | Erro esperado | Estado |
|---|---|---|---|---|---|
| S-57 | dois operadores gravam a mesma variável com a mesma versão: um vence, o outro recebe `412` com a versão nova | conc | integração | `INSTALLATION_SETTING_CHANGED` | ✅ |
| S-58 | um grava e outro restaura com a mesma versão: um vence, o outro `412` | conc | integração | `INSTALLATION_SETTING_CHANGED` | ✅ |
| S-59 | gravações de variáveis diferentes ao mesmo tempo passam todas, e a configuração em uso fica com as duas | conc | integração | — | ✅ |
| S-60 | duas gravações que só se recusam juntas (padrão e máximo de uma regra, cada uma válida sozinha) não entram as duas: a segunda é validada contra a primeira já gravada | conc | integração | `INSTALLATION_SETTING_INVALID` (`relation`) | ✅ |
| S-61 | um pedido que começou antes de uma troca `runtime` termina com o valor com que começou | conc | unit | — | ✅ |

### Valer na hora (`runtime`)

| ID | Cenário | Dimensão | Nível | Erro esperado | Estado |
|---|---|---|---|---|---|
| S-62 | `RC_WORKFLOW_MAX_COST_USD` gravado: a próxima execução é admitida com o teto novo; a que já corria segue com o dela | est | integração | — | ✅ |
| S-63 | `RC_WORKFLOW_MAX_TIMEOUT` de vazio para `1h`: um workflow que pede `2h` passa a ser recusado ao salvar e ao ativar | est | integração | `WORKFLOW_INVALID` (`aboveCeiling`) | ✅ |
| S-64 | `RC_WORKFLOW_MAX_TIMEOUT` gravado também muda quanto uma pergunta de execução espera | eq | unit | — | ✅ |
| S-65 | `RC_WORKFLOW_MAX_RUNS_PER_HOUR`, `_SESSIONS`, `_VISITS`, `_DEPTH`, `_PARALLEL`: o próximo uso lê o valor novo | eq | unit | — | ✅ |
| S-66 | os tetos de importação e de exportação de workflows e de execuções valem no próximo pedido | eq | integração | — | ✅ |
| S-67 | `RC_SESSION_MAX_CONCURRENT` reduzido abaixo das sessões abertas: nenhuma é fechada, a próxima abertura é recusada até caber | fron | integração | `SESSION_LIMIT_REACHED` | ✅ |
| S-68 | `RC_SESSION_MAX_BUDGET_USD` e `RC_SESSION_MAX_TURNS`: a próxima sessão abre com os valores novos; a aberta segue com os dela (o consumidor já lia o objeto ao vivo; falta o teste dedicado) | est | integração | — | ⬜ |
| S-69 | `RC_SESSION_IDLE_TTL_MS` de `off` para um prazo: o próximo cálculo de ociosidade usa o prazo novo | est | unit | — | ✅ |
| S-70 | `RC_PERMISSION_TIMEOUT_MS` e `RC_QUESTION_TIMEOUT_MS`: o próximo pedido usa o prazo novo; o pendente mantém o dele (o consumidor já lia o objeto ao vivo; falta o teste dedicado) | est | integração | — | ⬜ |
| S-71 | os tempos de vida de regra: a próxima regra criada usa o padrão e o máximo novos | eq | unit | — | ✅ |
| S-72 | `RC_TERMINAL_MAX_PER_USER` reduzido abaixo dos abertos: nenhum fecha, o próximo é recusado | fron | integração | — | ✅ |
| S-73 | `RC_WS_MAX_FRAMES_PER_SECOND` e `RC_WS_MAX_FRAME_BYTES`: valem na próxima janela e no próximo frame, nas conexões já abertas | est | integração | — | ✅ |
| S-74 | `RC_AUDIT_RETENTION_DAYS` e `RC_USAGE_RETENTION_DAYS`: a próxima limpeza usa o valor novo | eq | unit | — | ✅ |
| S-75 | `LOG_LEVEL` gravado muda o nível do backend na hora e o `configured` da tela de logs | eq | integração | — | ✅ |
| S-76 | `LOG_LEVEL` gravado com o backend elevado: a elevação continua, e "voltar ao configurado" vai ao valor novo | est | unit | — | ✅ |
| S-77 | `LOG_LEVEL` gravado no nível em que o backend já está elevado encerra a elevação | fron | unit | — | ✅ |
| S-78 | uma `runtime` restaurada volta ao valor do ambiente na hora, pelo mesmo caminho da gravação | est | integração | — | ✅ |

### Valer na próxima subida (`restart`)

| ID | Cenário | Dimensão | Nível | Erro esperado | Estado |
|---|---|---|---|---|---|
| S-79 | uma `restart` gravada vale depois de reiniciar o backend, e deixa de ser `pending` | est | integração | — | ✅ |
| S-80 | subir com `--env-only` ignora todas as linhas: vale o ambiente, e a lista diz `tableIgnored: true` | est | integração | — | ✅ |
| S-81 | com `--env-only`, gravar guarda a linha e não a aplica, nem uma `runtime`: a variável fica `shadowedBy: envOnly` | est | integração | — | ✅ |

### A linha de comando

| ID | Cenário | Dimensão | Nível | Erro esperado | Estado |
|---|---|---|---|---|---|
| S-125 | `--set CHAVE=VALOR` vence a linha da tabela e o ambiente, e a origem é `commandLine` | eq | unit | — | ✅ |
| S-126 | `--set` repetido para a mesma variável: vale o último | fron | unit | — | ✅ |
| S-127 | `--set CHAVE=` define vazio, diferente de não passar | fron | unit | — | ✅ |
| S-128 | `--set` de uma variável que não existe para a subida, com a variável no erro | err | unit | — | ✅ |
| S-129 | `--set` com valor inválido para a subida, como o ambiente inválido | err | unit | — | ✅ |
| S-130 | `--set` sem `=` para a subida | err | unit | — | ✅ |
| S-131 | `--set` vale também para uma `file` (como o ambiente) | eq | unit | — | ✅ |
| S-132 | gravar na tela uma variável que a linha de comando define: a linha é guardada, nada muda no que vale, e a variável fica `shadowedBy: commandLine` | est | integração | — | ✅ |
| S-133 | `--env-only` e `--set` juntos: vale a linha de comando, senão o ambiente | eq | unit | — | ✅ |
| S-134 | `pnpm dev -- --set CHAVE=VALOR --env-only` chega ao backend com as duas opções | eq | unit | — | ✅ |
| S-135 | cada linha mostra, sempre visível (não só na dica), um selo com a origem do valor — Linha de comando, Banco de dados, Ambiente ou Padrão do código — e o aviso de "encoberto" quando há valor guardado que não vale | eq | integração | — | ✅ |
| S-138 | o filtro por origem ("da linha de comando", "do banco", "do ambiente", "do padrão") | eq | integração | — | ✅ |
| S-136 | com `--env-only`, a tela mostra no topo que a tabela está ignorada | est | integração | — | ✅ |
| S-137 | o log da subida diz quantas variáveis vieram da linha de comando e se a tabela foi ignorada, nunca os valores | eq | unit | — | ✅ |

### O web

| ID | Cenário | Dimensão | Nível | Erro esperado | Estado |
|---|---|---|---|---|---|
| S-82 | a seção "Variáveis de ambiente" aparece na tela de configuração, com a URL própria | eq | integração | — | ✅ |
| S-83 | cada variável mostra o nome legível, o nome da variável (copiável), a explicação, o impacto, o valor que vale e de onde vem | eq | integração | — | ✅ |
| S-84 | cada grupo do `.env.example` é uma sanfona: título, quantas variáveis tem e quantas foram alteradas, e uma explicação curta do grupo no cabeçalho | eq | integração | — | ✅ |
| S-139 | a sanfona abre e fecha pelo mouse e pelo teclado (Enter, Espaço), com `aria-expanded`; "abrir todas" e "fechar todas" | est | integração | — | ✅ |
| S-140 | a dica do grupo (tooltip) explica para que serve o grupo, pelo mouse e pelo foco | eq | integração | — | ✅ |
| S-141 | uma busca ou um filtro abre as sanfonas com resultado e esconde as vazias; limpar volta ao que estava | est | integração | — | ✅ |
| S-142 | todo grupo tem título e explicação em `en` e `pt-BR` | eq | unit | — | ✅ |
| S-85 | a busca acha pelo nome legível, pelo nome da variável e pela explicação, nos dois idiomas | eq | integração | — | ✅ |
| S-86 | os filtros "alteradas", "valem na hora", "na próxima subida", "só no arquivo" e "recusadas" | eq | integração | — | ✅ |
| S-87 | busca sem resultado mostra o estado vazio com "limpar busca" | fron | integração | — | ✅ |
| S-88 | quem não é operador vê tudo só para leitura, com o aviso de que só operadores alteram | est | integração | — | ✅ |
| S-89 | uma `file` mostra o motivo, e nenhum campo para editar | eq | integração | — | ✅ |
| S-90 | um segredo mostra "definida" ou "vazia", nunca o valor | eq | integração | — | ✅ |
| S-91 | o campo segue o tipo: número com unidade e limites, duração, liga-desliga, lista de opções, texto | eq | integração | — | ✅ |
| S-92 | o campo mostra o erro do validador traduzido, com o mínimo, o máximo ou a variável relacionada, e não grava | err | integração | — | ✅ |
| S-93 | gravar uma `runtime` mostra "vale agora"; gravar uma `restart` mostra "vale na próxima subida" e o aviso no topo conta as pendentes | est | integração | — | ✅ |
| S-94 | "Restaurar padrão" pede confirmação, mostrando o valor que volta | est | integração | — | ✅ |
| S-95 | `412` ao gravar: a tela relê a variável, mostra o valor novo de quem trocou e mantém o que a pessoa digitou para tentar de novo | conc | integração | — | ✅ |
| S-96 | `503` ao gravar mostra o erro e não muda o valor mostrado | err | integração | — | ✅ |
| S-97 | um clique duplo em "Salvar" faz um pedido só | idem | integração | — | ✅ |
| S-98 | uma variável recusada na subida mostra o aviso e o motivo | err | integração | — | ✅ |
| S-99 | a ajuda da seção explica as três classes, a precedência (linha de comando > banco > ambiente > padrão) e a recuperação por `--env-only` | eq | integração | — | ✅ |
| S-100 | lista com 157 variáveis responde à busca sem travar (filtro por memória, sem pedido novo) | fron | unit | — | ✅ |
| S-101 | o web loga em `debug` a leitura e a gravação (chave e classe), nunca o valor | eq | unit | — | ✅ |
| S-109 | a dica de cada variável mostra "Para que serve" e "O que muda no sistema", pelo mouse e pelo teclado (foco), e fecha com Esc | eq | integração | — | ✅ |
| S-110 | a dica de uma `file` diz o motivo; a de uma `restart`, que vale na próxima subida | eq | integração | — | ✅ |

### Gerar o arquivo de ambiente

| ID | Cenário | Dimensão | Nível | Erro esperado | Estado |
|---|---|---|---|---|---|
| S-111 | "Gerar arquivo .env" abre a prévia com todas as variáveis, na ordem e nos grupos do `.env.example`, com o nome legível como comentário | eq | integração | — | ✅ |
| S-112 | uma variável guardada pela tela sai com o valor guardado, inclusive uma `restart` ainda pendente; uma da linha de comando sai com o valor dela e um comentário dizendo a origem | eq | unit | — | ✅ |
| S-113 | uma sem linha sai com o valor do ambiente | eq | unit | — | ✅ |
| S-114 | uma sem linha e sem valor no ambiente sai comentada com o padrão do código; sem padrão, `# CHAVE=` | fron | unit | — | ✅ |
| S-115 | um segredo sai `CHAVE=` com o comentário para preencher, nunca o valor | err | unit | — | ✅ |
| S-116 | um valor guardado `""` sai `CHAVE=` sem comentário: é a escolha "vazio", não a falta | fron | unit | — | ✅ |
| S-117 | um valor com espaço, `#` ou aspas sai entre aspas, e o arquivo gerado, lido de volta por `process.loadEnvFile`, dá os mesmos valores. Limite conhecido: um valor com crase **e** os dois tipos de aspas não tem escrita no formato do Node, que não tem escape | fron | unit | — | ✅ |
| S-118 | "Salvar em arquivo" baixa `remote-claude.env` (um navegador recusa nome que começa com ponto e salvaria `env.txt`) com o conteúdo da prévia, em UTF-8 e com quebra de linha `\n`, e a prévia diz para renomear para `.env` | eq | integração | — | ✅ |
| S-119 | "Copiar" põe o conteúdo na área de transferência e avisa; sem permissão de área de transferência, avisa o erro | err | integração | — | ✅ |
| S-120 | a prévia é a mesma para quem não é operador (gerar não altera nada) | est | integração | — | ✅ |
| S-121 | gerar duas vezes seguidas sem troca no meio dá o mesmo arquivo, byte a byte | idem | unit | — | ✅ |
| S-122 | uma troca gravada com a prévia aberta: a prévia se atualiza com a lista relida | conc | integração | — | ✅ |
| S-123 | o web loga em `debug` a geração com a contagem de variáveis, nunca os valores | eq | unit | — | ✅ |

### E2E

| ID | Cenário | Dimensão | Nível | Erro esperado | Estado |
|---|---|---|---|---|---|
| S-102 | o operador abre a seção, busca "custo", grava `RC_WORKFLOW_MAX_COST_USD` e vê "vale agora" e a origem "alterada na tela" | eq | e2e | — | ✅ |
| S-103 | o operador grava uma `restart` e vê a pendência no topo; restaura e a pendência some | est | e2e | — | ✅ |
| S-104 | o operador digita um valor fora do limite e vê o erro traduzido no campo | err | e2e | — | ✅ |
| S-105 | um usuário que não é operador vê a seção só para leitura | est | e2e | — | ✅ |
| S-106 | duas abas gravam a mesma variável: a segunda vê o aviso de que outra pessoa trocou | conc | e2e | — | ✅ |
| S-107 | a seção, a dica e a prévia do arquivo passam no axe, nos dois temas | eq | e2e | — | ✅ |
| S-124 | o operador gera o arquivo, salva e o arquivo baixado tem o valor que acabou de gravar | eq | e2e | — | ✅ |
| S-108 | `pnpm verify:full` sai com 0 | eq | e2e | — | ⬜ |

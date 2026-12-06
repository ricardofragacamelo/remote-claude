# Plano 32 — Decisões em aberto e gaps

Toda decisão que este plano ainda não tomou, e todo gap que impede tomá-la. Existe para
**facilitar a decisão** — e para que nenhuma seja tomada por omissão, que é como um plano acaba
construído sobre uma resposta que ninguém deu.

Plano: [README.md](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Estado:** 🔲 aberta · 🔄 em análise · ✅ decidida · ⛔ travada por terceiro

Decisão em aberto **não** impede planejar; impede **começar a fase** que depende dela.

Os IDs são deste plano. Quando a decisão vem da
[proposta de workflow](../../discovery/02-workflow-de-sessoes.md) (§22), **Resultado** cita
"proposta D-xx". As decididas no planejamento (2026-12-06) seguem a recomendação da proposta,
conferida contra o código; as que divergem dela dizem por quê.

---

## F0 — Normas e contrato

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-01 | Guardar workflow e execução no banco, com módulo `workflow` novo, pede ADR? | — | B-01 | 2026-12-06, no planejamento: **sim**. Muda onde mora uma entidade do produto e cria um módulo com fronteiras novas (barramento, portas para `session`, `permission`, `notification`, `decision`). **ADR-027** (número reservado na reconciliação dos planos 31…37) em [00-decisions](../../architecture/shared/00-decisions.md), citando a decisão do usuário (proposta D-04, D-31) | ✅ |
| D-02 | Onde moram os schemas dos formatos `workflow@1` e `run@1` | — | B-02 | 2026-12-06, no planejamento: **`packages/contracts/schema/formats/`**, pelo mesmo gerador do contrato (TS e Dart). A resposta de `GET /workflow-runs/:id` **é** a forma do `run@1` em JSON, então o app precisa dos tipos; uma fonte só evita dois schemas da mesma coisa (proposta §6.10, §17.5) | ✅ |
| D-03 | Código do `If-Match` que não casa ao salvar uma versão | — | B-03, B-12 | 2026-12-06, no planejamento: **`412 WORKFLOW_CHANGED`**, com `params.currentVersion`, e **`428 PRECONDITION_REQUIRED`** sem o cabeçalho. **Diverge da proposta** (§18 dizia `409`): o repositório já usa `412` para `If-Match` (`FILE_CHANGED`, `PERMISSION_RULE_CHANGED`) — [04-errors-and-http](../../architecture/shared/04-errors-and-http.md). A resposta leva o diff contra a versão atual | ✅ |
| D-04 | Código do arquivo de importação que não se lê como o formato | — | B-03, B-33 | 2026-12-06, no planejamento: **`422 WORKFLOW_IMPORT_UNSUPPORTED`** (`params.reason`: `notYaml`·`unknownFormat`·`futureFormat`·`notWorkflow`), como a importação de regras do plano 15 (`PERMISSION_RULE_IMPORT_UNSUPPORTED`). **Diverge da proposta** (§18 dizia `400`): `400` é payload malformado do pedido, e aqui o pedido está certo e o arquivo é que não serve. Acima do teto é `413 PAYLOAD_TOO_LARGE`; tipo errado, `415 UNSUPPORTED_MEDIA_TYPE` | ✅ |

## F1 — O formato do workflow

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-05 | Linguagem de template e de condição | — | B-07, B-08 | 2026-12-06, no planejamento: **própria e mínima** (proposta D-08) — caminhos, filtros fechados, operadores fechados, sem `if`, laço ou função. Reavaliar CEL se crescer | ✅ |
| D-06 | `matches` (regex) na v1 | — | B-08 | 2026-12-06, no planejamento: **fora da v1** (proposta D-09). O operador é recusado pela validação com `workflow.error.operatorUnavailable` | ✅ |
| D-07 | O schema `workflow@1` conhece desde já todas as ações da proposta, ou cresce por plano? | — | B-06, B-09 | 2026-12-06, no planejamento: **cresce por plano, de forma aditiva**, sem mudar o `@1`. Este plano conhece `manual`, os gatilhos de sessão, `permission.requested`, `tool.completed` e `workflow.runFinished`; e as ações `session.*`, `notify`, `decision.request`, `wait`, `workflow.run`. O 34, o 35 e o 37 acrescentam as deles. Ação ou gatilho desconhecido é `workflow.error.unknownAction`/`unknownTrigger` com o nome — nunca um passo que roda sem fazer nada | ✅ |
| D-08 | Os valores de `permissions` | — | B-06, B-27 | 2026-12-06, no planejamento: **`ask-human` · `rules-then-human` · `rules-only` · `read-only`**. **Diverge da proposta** (§12 dizia `plan`): o modo canônico de só leitura do núcleo é `readOnly` (`PERMISSION_MODES` em `domain/engine/value-objects/permission-mode.value-object.ts`); `plan` é o nome de um motor | ✅ |
| D-09 | O gatilho `files.changed` entra? | — | — | 2026-12-06, no planejamento: **não entra neste plano**, e nenhum dos planos 31…37 o leva. Precisa de uma pasta assistida que vive sem nenhuma tela aberta, e a de hoje (`workspace.watch`) é por connection. Registrado em "Não entra" do [README](README.md), para um plano futuro | ✅ |
| D-10 | Salvar workflow inválido | — | B-09, B-12 | 2026-12-06, no planejamento: **salvar e marcar** (proposta D-16); inválido nunca ativa (`409 WORKFLOW_INVALID` na ativação) | ✅ |

## F2 — Persistência

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-11 | Onde mora o workflow | — | B-11 | 2026-12-06, **decidida pelo usuário**: no banco, com o texto inteiro de cada versão (proposta D-04) | ✅ |
| D-12 | Quais versões guardar | — | B-12 | 2026-12-06, no planejamento: **todas** (proposta D-33). São texto pequeno, e a que uma execução usou não pode sair | ✅ |
| D-13 | Como uma decisão do [plano 31](../31-workflow-decisions/README.md) aponta a execução e o passo | — | B-11, B-28 | 2026-12-06, no planejamento: **tabela de vínculo deste plano**, `workflow_run_decisions (decision_id, run_id, step_seq, step, item_index)`, e não colunas na `decisions` do 31. O módulo `decision` é do núcleo e não pode conhecer `workflow`; o vínculo mora do lado que depende | ✅ |
| D-14 | A tabela de logs de verificação e diagnóstico | — | B-11 | 2026-12-06, no planejamento: **a tabela nasce aqui, vazia** (`workflow_run_logs`, com repositório e cascata); **quem escreve é o 34** (`verify`, `diagnose`), com o teto da proposta D-36, e **quem lê é o 33** (o pacote). Revista no mesmo dia, na reconciliação dos planos 31…37: a primeira redação deixava a tabela para o 34, e o 33, que pode rodar antes dele, ficaria sem ela | ✅ |
| D-15 | O interruptor global é por usuário ou da instalação? | — | B-11, B-14 | 2026-12-06, no planejamento: **por usuário** (`workflow_settings.paused`). Os workflows são de cada usuário (proposta D-28: só o dono responde); um interruptor da instalação pararia o trabalho de outra pessoa | ✅ |

## F3 — Gatilhos

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-16 | `session.origin` padrão do `where` | — | B-17 | 2026-12-06, no planejamento: **`human`** (proposta §6.4, §15.3): gatilho não reage a sessão aberta por workflow sem pedir | ✅ |
| D-17 | `concurrency` padrão | — | B-18 | 2026-12-06, no planejamento: **`skip`** (proposta D-14). `parallel` não entra na v1 (proposta D-10), e o schema o recusa | ✅ |
| D-18 | O que acontece com um evento que casa um gatilho com o interruptor global ligado | — | B-18 | 2026-12-06, no planejamento: **é descartado**, contado e logado em `debug`, nunca enfileirado — religar não dispara de uma vez o que se acumulou na pausa. O disparo **manual** também é recusado (`409 WORKFLOW_PAUSED`) | ✅ |

## F4 — O motor

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-19 | Fonte da verdade da execução | — | B-13, B-19 | 2026-12-06, **decidida pelo usuário**: o banco, do começo ao fim (proposta D-31) | ✅ |
| D-20 | A retenção das execuções (`runs.keep`) | — | — | 2026-12-06, no planejamento: **lida e validada aqui, executada no [plano 33](../33-workflow-run-exchange/README.md)**, que tem o aviso de expiração e a exportação que a acompanha | ✅ |
| D-21 | Retomar sozinho depois de reinício do backend | — | B-22 | 2026-12-06, no planejamento: **nunca neste plano**: a execução cuja sessão morreu fica `interrupted` e espera uma remediação. A retomada automática é do perfil `autonomous`, no [plano 34](../34-workflow-chained-work/README.md) | ✅ |
| D-22 | Como a instalação declara os tetos | — | B-10 | 2026-12-06, no planejamento: **variáveis de ambiente**, com o padrão da tabela do §6.9 da proposta: `RC_WORKFLOW_MAX_DEPTH` (5), `RC_WORKFLOW_MAX_RUNS_PER_HOUR` (60), `RC_WORKFLOW_MAX_TIMEOUT` (48h), `RC_WORKFLOW_MAX_COST_USD` (sem padrão: vazio é sem teto), `RC_WORKFLOW_MAX_SESSIONS` (200), `RC_WORKFLOW_MAX_VISITS` (10). Cada uma com comentário no `.env.example` e entrada pelo `pnpm env:docs` | ✅ |

## F5 — Ações e controles

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-23 | Um workflow pode aprovar permissão de ferramenta? | — | B-27 | 2026-12-06, no planejamento: **não, em caso nenhum** (proposta D-01). Não existe rota nem porta pela qual uma execução resolva um pedido de permissão de ferramenta | ✅ |
| D-24 | `permissions` padrão do `session.start` | — | B-26, B-27 | 2026-12-06, no planejamento: **campo obrigatório, sem padrão**. A proposta (D-02) recomenda `rules-then-human` nos modelos de trabalho, que são do 34; num workflow escrito à mão, quem decide quanta autonomia dar a uma sessão é quem escreve, e o silêncio não decide | ✅ |
| D-25 | Saída estruturada: por sessão ou por turno? Como chega ao motor? | — | B-25, B-26 | 2026-12-06, no planejamento: **por sessão**. No SDK 0.3.277, `outputFormat` é opção do `query()` (`sdk.d.ts`), e o resultado vem em `structured_output` no `result` do turno. A porta ganha a capacidade `structuredOutput` e o `outputSchema` no `AgentSessionStart`; o turno concluído leva `structured` no evento interno da sessão (nunca no WS). `output.schema` só no `session.start`; no `session.prompt`, a saída usa o schema da sessão. `error_max_structured_output_retries` vira `invalidOutput` | ✅ |
| D-26 | O que o agente lê quando `rules-only` nega | — | B-27 | 2026-12-06, no planejamento: **um motivo canônico** (`deniedByPolicy: rulesOnly`), traduzido pelo adapter do motor na frase que o agente lê, como as outras negativas. O núcleo não escreve texto para o agente | ✅ |
| D-27 | Como o motor abre uma decisão e recebe a resposta | — | B-28 | 2026-12-06, no planejamento: **pela `OpenDecision` do [plano 31](../31-workflow-decisions/README.md)**, atrás de uma porta do `workflow` (`DecisionDesk`), e pelo fato `decision.answered` no barramento. Se a forma da `OpenDecision` mudar até lá, a porta absorve (R-04) | ✅ |

## F6 — Troca

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-28 | Como a importação sabe o destino | — | B-33 | 2026-12-06, no planejamento: **o usuário escolhe, com sugestão pelo `name`** (proposta D-34). Id de banco no arquivo prenderia o texto a uma instalação | ✅ |
| D-29 | Como a aba Texto mostra o registro, se o cabeçalho-resumo é do [plano 33](../33-workflow-run-exchange/README.md) (proposta D-39) | — | B-31 | 2026-12-06, no planejamento: **`GET /workflow-runs/:id/text`**, `text/yaml`, gerado pelo codec deste plano **sem** o cabeçalho em comentário. O 33 reusa o codec, acrescenta o cabeçalho no idioma de quem exporta e serve o download pela rota de exportação dele | ✅ |
| D-30 | Tetos da importação de workflow | — | B-33 | 2026-12-06, no planejamento: **256 KiB por `.yaml`**; `.zip` com até **100 entradas**, **2 MiB** compactado e **8 MiB** descompactado (contado ao descompactar, não pelo cabeçalho do zip); **1 000 aliases** YAML por documento. Todos em `RC_WORKFLOW_IMPORT_*`, ajustáveis | ✅ |
| D-31 | Exportar para uma pasta que já tem um arquivo com o mesmo nome | — | B-32 | 2026-12-06, no planejamento: **nunca sobrescreve sem `If-Match`** — a regra do módulo `files` (`409 FILE_EXISTS` com o `currentEtag`, e a tela oferece substituir) | ✅ |

## F7 — Web

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-32 | Com que componente a ativação mostra o diff contra a versão ativa | — | B-36 | 2026-12-06, no planejamento: **o editor de diff do Monaco**, que o web já carrega para o editor (plano 07), em somente leitura; sem versão ativa, o texto inteiro no mesmo editor | ✅ |
| D-33 | Como se cria um workflow antes do editor do [plano 36](../36-workflow-visual-editor/README.md) | — | B-36 | 2026-12-06, no planejamento: **só pela importação** — upload, texto colado ou arquivo de uma pasta permitida. "Novo" abre a importação com o texto colado. O editor é do 36 | ✅ |

## F8 — Mobile

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-34 | O que o app pode ativar | — | B-41 | 2026-12-06, no planejamento: **desligar qualquer um, e religar só a versão que já esteve ativa** — que alguém já revisou. Versão nunca ativada pede ler o texto ou o diff, e isso é no web (proposta §11.4, D-05) | ✅ |

## F9 — E2E

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| — | nenhuma decisão em aberto: a fase usa o que as anteriores decidiram | — | — | — | — |

---

## Ao decidir

1. Marque a linha com ✅ e preencha **Resultado**: a data, a escolha e o que ela muda.
2. Atualize o documento normativo correspondente — ou abra uma
   [ADR](../../architecture/shared/00-decisions.md), quando a decisão muda uma escolha de
   arquitetura. Decisão registrada só aqui é decisão que o resto do repositório não conhece.
3. Rode `pnpm plan progress`: o contador desta tabela sai daqui, no
   [progresso do plano](progress.md) e no [progresso geral](../progress.md).
4. Decisão que **bloqueia** fase sai da tabela de bloqueios do
   [progresso geral](../progress.md) no mesmo momento.

## Convenções

- `D-nn` é sequencial **no plano inteiro** e nunca é reaproveitado — decisão descartada mantém
  o número, com o motivo em **Resultado**.
- Fase sem decisão em aberto **diz isso**, com uma linha própria. Silêncio não é ausência.
- Decisão descoberta durante a execução entra aqui; a mudança que ela causou no plano vai para o
  [progresso](progress.md). Uma é a escolha, a outra é o efeito.

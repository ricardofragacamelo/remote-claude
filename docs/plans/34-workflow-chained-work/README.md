# Plano 34 — Trabalho encadeado

**Objetivo:** levar um trabalho inteiro até o fim em lotes — uma sessão nova por lote, verificada
pelo comando do projeto, corrigida até três vezes, diagnosticada e remediada quando não passa —,
com as decisões antecipadas no pré-voo, as esperas longas sem segurar sessão, e o usuário
acompanhando, decidindo e remediando pelo web e pelo app.

**Critério de conclusão — é um comando, não uma opinião:**

```bash
pnpm verify:full         # portões 1-11, sai com código 0
pnpm test:e2e:mobile     # o e2e do app, que o verify:full não roda (o portão 9 é só o web)
pnpm test:e2e:live       # o lote com a nota de passagem, contra o agente real (B-40)
```

**Depende de:** [plano 31 — Caixa de decisões](../31-workflow-decisions/README.md) (o objeto
decisão, a caixa, o `OpenDecision`, o push e os lembretes) e
[plano 32 — Motor e persistência](../32-workflow-engine/README.md) (o módulo `workflow`, os
formatos `workflow@1` e `run@1`, o banco, o motor, a capacidade `structuredOutput`, os controles e
as remediações genéricas, as telas sem desenho). O schema das ações deste plano já nasce no 32
([32 · D-07](../32-workflow-engine/decisions.md#f1--o-formato-do-workflow)), recusado como
`actionUnavailable` até aqui: este plano registra o executor de cada ação no registro do 32, e só
emenda o schema — de forma aditiva — se a forma de um campo mudar ao implementá-lo. Usa, sem mudar, o que já existe dos planos
[03](../03-rules-and-audit/README.md), [15](../15-rules-management/README.md) (avaliar e conceder
regra — ver R-09), [16](../16-usage-and-cost/README.md) (custo),
[07](../07-explorer-and-editor/README.md) e [25](../25-mobile-file-browser/README.md) (seletores de
arquivo) e [28](../28-agent-neutral-core/README.md) (núcleo neutro).

**Insumo:** [proposta — Workflow de sessões](../../discovery/02-workflow-de-sessoes.md), §9 (o
trabalho encadeado inteiro), §10.5–§10.6 (espera longa e lotes independentes), §11.2–§11.4
(controles, erros, remediações e o app), §12 (`rules-then-human`), §9.10 (modelos) e a semente de
cenários do §20; e a tabela de impacto da
[proposta de múltiplos motores §10.13](../../discovery/03-multiplos-motores-de-agente.md) nas
linhas do §8.5, §9.6, §9.7, §10.5 e §11, que caem aqui. A proposta é o **porquê**; este plano é o
contrato. Onde os dois divergem, vale o plano, e a divergência está em [decisions.md](decisions.md).

Arquivos irmãos: [matriz de cenários](scenarios.md) · [decisões em aberto](decisions.md) ·
[progresso](progress.md).

---

## Por quê

O plano 32 entrega um motor que encadeia passos e abre sessões; ele não sabe levar um trabalho
longo até o fim. É o caso que mais pesa na proposta (UC-01 a UC-04): "implementar fase 1 e 2",
depois, sozinho, "fase 3 e 4", com o dono longe da tela. Quatro escolhas dão forma ao plano:

| Escolha | Por quê |
|---|---|
| **O motor encadeia; quem entende o trabalho é a sessão** ([D-05](decisions.md#f1--nota-de-passagem-e-lotes)) | o motor não lê spec, plano nem checklist: um lote é um texto opaco, e a nota de passagem tem forma fixa. Qualquer formato de trabalho serve, e nenhum parser entra |
| **Evidência, não relato** ([D-09](decisions.md#f2--verificação)) | um lote está pronto quando o comando do projeto **rodou e saiu com 0**, rodado pelo motor sob uma regra que um humano concedeu. Uma sessão manipulada não consegue se declarar pronta |
| **Decidir e remediar tem de ser fácil** | todo erro chega com diagnóstico, remediações como botões e a orientação pré-preenchida; o pré-voo junta as decisões previsíveis numa rodada só, no começo |
| **Esperar não segura sessão** ([D-01](decisions.md#f0--spike-do-estacionamento), [D-24](decisions.md#f5--espera-longa)) | uma decisão de workflow não tem prazo; segurar por horas um subprocesso e uma vaga não é razoável. A sessão é estacionada e reaberta quando a resposta chega — **se o spike da F0 mostrar que dá** |

O spike vem primeiro, sem código de produto, porque o desenho da F5 depende dele, e porque ele é
barato de fazer e caro de errar.

---

## Escopo

### Entra

| | |
|---|---|
| Spike: interromper e fechar uma sessão com pergunta, plano ou permissão pendente, retomar a conversa e responder por prompt; resultado na discovery 01 e no 04a-claude, fixtures para o fake | F0 |
| A nota de passagem, os lotes (`foreach`, `repeat`, planejador com lista aprovada pelo humano), o estado do lote, os eventos de item e o aviso de lote concluído | F1 |
| A porta `CommandRunner`, a verificação sob as regras, o log com teto, o resumo da falha, a verificação final | F2 |
| A correção com `maxVisits`, `noProgress`, os erros de trabalho, o `diagnose`, as remediações de trabalho, os controles por lote e a orientação | F3 |
| A porta `GitPort` (branch, commit, revert, diff, worktree), a política `git`, o pré-voo com as seis checagens e a decisão em lote, os perfis de autonomia, a trava de pasta | F4 |
| A espera longa (`holdFor`, estacionar e reabrir), o tratamento de `rules-then-human`, lotes independentes (`dependsOn`, `blocks: item`) e a conversa que não reabre | F5 |
| Os três modelos do produto, o catálogo e o disparo por formulário, "Personalizar" | F6 |
| Web: a tela Executar, o painel completo da execução, os controles por lote, as remediações, as evidências na caixa | F7 |
| App: Executar, o painel vertical, erros e remediações em botões, a caixa com lista e remediação | F8 |
| E2E: UC-01 a UC-04 pela porta do usuário, no web e no app, e o lote contra o agente real | F9 |

### Não entra

- **Responder perguntas e aprovar planos das sessões automaticamente** (`question.answer`,
  `plan.decide`, a sessão respondedora): é do [plano 35](../35-workflow-auto-answers/README.md).
  Até ele, as linhas do perfil de autonomia que dependem do respondedor valem "humano"
  ([D-21](decisions.md#f4--pré-voo-autonomia-e-git)).
- **O desenho do fluxo** (aba Fluxo, "Retomar daqui" no nó, editor): é do
  [plano 36](../36-workflow-visual-editor/README.md). Aqui, `resumeFrom` se escolhe na linha do
  tempo ([D-30](decisions.md#f7--web)), e `editAndResume` passa por exportar, editar e importar
  ([D-16](decisions.md#f3--erros-e-remediação)).
- **Exportar e importar execuções** (pacote com os logs, Markdown): é do
  [plano 33](../33-workflow-run-exchange/README.md). Este plano escreve os logs e os itens no
  registro; o 33 os leva para fora.
- **Email, webhook e agendamento:** [plano 37](../37-workflow-mail-webhook-schedule/README.md).
- **Paralelismo** — lotes rodando ao mesmo tempo (proposta D-10). Lotes independentes continuam
  sequenciais: um lote bloqueado deixa o seguinte começar, nunca dois ao mesmo tempo.
- **Parser de formato de trabalho** (spec, plano, checklist) e **integração nativa com
  rastreadores**: o motor não lê o material (proposta D-19, §23).
- **`git push`, pull request e merge:** do humano, a partir do resumo.
- **Comando de shell arbitrário como passo:** o motor só roda o comando de verificação, e só o que
  uma regra concedida por um humano autoriza.

---

## Fases

Cada fase é um **arquivo próprio**, com suas tarefas detalhadas, cenários cobertos e critério
de conclusão. A ordem é dependência, não preferência — uma fase só começa com a anterior
verde. As exceções declaradas: **F6** depende só da F4 e pode correr ao lado da F5; **F7** e
**F8** dependem de F5 e F6, e correm em qualquer ordem entre si. A **F5** não começa sem a D-01, a
D-02 e a D-24 decididas pelo spike da F0.

| Fase | Arquivo | Entrega | Tarefas | Estado |
|---|---|---|---|---|
| F0 | [Spike do estacionamento](F0-spike-parking.md) | o que acontece ao interromper e retomar com uma chamada pendente, medido e registrado; fixtures para o fake | B-01…B-02 | ✅ |
| F1 | [Nota de passagem e lotes](F1-handoff-and-batches.md) | `handoff`, estado do lote, `foreach`, `repeat`, planejador, eventos e aviso de item | B-03…B-09 | ✅ |
| F2 | [Verificação](F2-verify.md) | `CommandRunner`, verificação sob as regras, log com teto, resumo, verificação final | B-10…B-13 | ✅ |
| F3 | [Erros e remediação](F3-errors-and-remediation.md) | correção, `noProgress`, erros de trabalho, `diagnose`, remediações, controles por lote | B-14…B-18 | ✅ |
| F4 | [Pré-voo, autonomia e git](F4-preflight-autonomy-git.md) | `GitPort`, política `git`, trava de pasta, `preflight`, perfis de autonomia | B-19…B-22 | ✅ |
| F5 | [Espera longa](F5-long-wait.md) | `holdFor`, estacionar e reabrir, `rules-then-human`, lotes independentes, conversa que não reabre | B-23…B-26 | ✅ |
| F6 | [Modelos](F6-templates.md) | os três modelos, o catálogo, o disparo por formulário, "Personalizar" | B-27…B-29 | ✅ |
| F7 | [Web](F7-web.md) | Executar, painel completo, controles por lote, remediações, evidências | B-30…B-33 | ✅ |
| F8 | [App](F8-mobile.md) | Executar, painel vertical, remediações, caixa com lista e remediação | B-34…B-36 | ✅ |
| F9 | [E2E](F9-e2e.md) | UC-01…UC-04 pela porta do usuário, no web, no app e contra o agente real | B-37…B-40 | ✅ |

Legenda: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada

O andamento real fica em [progress.md](progress.md) — esta tabela é o índice, não o diário.

---

## Rastreio

Requisito → tarefa → documento normativo → cenários. **Nenhuma linha sem cenário.**

| Requisito | Tarefas | Documento normativo | Cenários |
|---|---|---|---|
| Interromper e retomar com uma chamada pendente tem comportamento conhecido e registrado | B-01, B-02 | [discovery 01](../../discovery/01-descoberta-claude-agent-sdk.md) · [backend/04a-claude](../../architecture/backend/04a-claude.md) | S-01…S-04 |
| Itens, nota de passagem e eventos de item no contrato e nas normas | B-03 | [05-websocket-protocol](../../architecture/shared/05-websocket-protocol.md) · [shared/02-i18n](../../architecture/shared/02-i18n.md) | S-05…S-07 |
| Toda sessão de lote devolve uma nota de forma fixa, validada | B-04 | [shared/12-engines](../../architecture/shared/12-engines.md) | S-08…S-15 |
| O lote tem estado próprio, com transições guardadas | B-05 | [backend/05-persistence](../../architecture/backend/05-persistence.md) | S-16…S-20 |
| Lotes por lista explícita | B-06 | [backend/03-modules](../../architecture/backend/03-modules.md) | S-21…S-27 |
| Lotes até concluir | B-07 | [backend/03-modules](../../architecture/backend/03-modules.md) | S-28…S-32 |
| Lotes por planejador, com a lista aprovada pelo humano | B-08 | [backend/03-modules](../../architecture/backend/03-modules.md) | S-33…S-37 |
| Lote concluído avisa, sem conteúdo do agente no push | B-09 | [backend/03 §notification](../../architecture/backend/03-modules.md) | S-38…S-41 |
| O comando de verificação roda pela porta, no lugar certo, com teto | B-10 | [backend/01-clean-architecture](../../architecture/backend/01-clean-architecture.md) · [shared/03-logging](../../architecture/shared/03-logging.md) | S-42…S-48 |
| Só roda o que uma regra concedida por humano autoriza | B-11 | [backend/04-engine-integration](../../architecture/backend/04-engine-integration.md) | S-49…S-56 |
| Verificar decide pelo código de saída, guarda o log e resume a falha | B-12 | [backend/05-persistence](../../architecture/backend/05-persistence.md) | S-57…S-64 |
| Verificação final e trilha | B-13 | [backend/03-modules](../../architecture/backend/03-modules.md) | S-65…S-67 |
| Correção com tentativas contadas, e sem progresso escala | B-14 | [04-errors-and-http](../../architecture/shared/04-errors-and-http.md) | S-68…S-75 |
| O diagnóstico explica sem corrigir | B-15 | [shared/12-engines](../../architecture/shared/12-engines.md) | S-76…S-81 |
| As remediações de trabalho | B-16 | [04-errors-and-http](../../architecture/shared/04-errors-and-http.md) | S-82…S-93 |
| Controles por lote e orientação | B-17 | [05-websocket-protocol](../../architecture/shared/05-websocket-protocol.md) | S-94…S-100 |
| Erro escalado vira decisão com as remediações | B-18 | [05-websocket-protocol](../../architecture/shared/05-websocket-protocol.md) | S-101…S-104 |
| Git pela porta, sem push | B-19 | [backend/01-clean-architecture](../../architecture/backend/01-clean-architecture.md) | S-105…S-111 |
| Branch, commit por lote, reverter, worktree e trava de pasta | B-20 | [backend/03-modules](../../architecture/backend/03-modules.md) | S-112…S-120 |
| O pré-voo antecipa as decisões numa rodada só | B-21 | [backend/03-modules](../../architecture/backend/03-modules.md) | S-121…S-130 |
| Os perfis de autonomia decidem quem decide | B-22 | [backend/03-modules](../../architecture/backend/03-modules.md) | S-131…S-138 |
| Decisão de sessão de workflow não vence no prazo da permissão | B-23 | [05 §permissão](../../architecture/shared/05-websocket-protocol.md#o-fluxo-de-permissão) · [13-environment-variables](../../architecture/shared/13-environment-variables.md) | S-139…S-143 |
| Estacionar e reabrir | B-24 | [backend/04a-claude](../../architecture/backend/04a-claude.md) · [shared/12-engines](../../architecture/shared/12-engines.md) | S-144…S-152 |
| Lotes independentes seguem enquanto um espera | B-25 | [backend/03-modules](../../architecture/backend/03-modules.md) | S-153…S-158 |
| Conversa estacionada que não reabre, e o diagnóstico da instalação | B-26 | [plano 18](../18-logs-and-diagnostics/README.md) | S-159…S-161 |
| Os modelos do produto são workflows válidos e confiáveis | B-27 | [shared/02-i18n](../../architecture/shared/02-i18n.md) | S-162…S-166 |
| Disparar um modelo por formulário | B-28 | [04-errors-and-http](../../architecture/shared/04-errors-and-http.md) | S-167…S-173 |
| Personalizar um modelo | B-29 | [backend/05-persistence](../../architecture/backend/05-persistence.md) | S-174…S-176 |
| Web: Executar | B-30 | [web/03-ui-system](../../architecture/web/03-ui-system.md) · [web/04-state-and-data](../../architecture/web/04-state-and-data.md) | S-177…S-180 |
| Web: o painel completo | B-31 | [web/03-ui-system](../../architecture/web/03-ui-system.md) | S-181…S-187 |
| Web: controles por lote, remediações e evidências | B-32 | [web/03-ui-system](../../architecture/web/03-ui-system.md) | S-188…S-195 |
| Web: ajuda, teclado e acessibilidade | B-33 | [web/03-ui-system](../../architecture/web/03-ui-system.md) | S-196…S-198 |
| App: Executar | B-34 | [mobile/04-ui](../../architecture/mobile/04-ui.md) | S-199…S-201 |
| App: o painel vertical e as remediações | B-35 | [mobile/04-ui](../../architecture/mobile/04-ui.md) · [mobile/03-state-and-data](../../architecture/mobile/03-state-and-data.md) | S-202…S-207 |
| App: a caixa com lista, remediação e evidências | B-36 | [mobile/04-ui](../../architecture/mobile/04-ui.md) | S-208…S-210 |
| Fixtures e projeto de teste | B-37 | [shared/06-testing-strategy](../../architecture/shared/06-testing-strategy.md) | S-211, S-212 |
| Tudo pela porta do usuário, no web | B-38 | [06-testing-strategy](../../architecture/shared/06-testing-strategy.md#e2e--o-sistema-inteiro-pela-porta-do-usuário) | S-213…S-220 |
| Tudo pela porta do usuário, no app | B-39 | [mobile/06-testing](../../architecture/mobile/06-testing.md) | S-221…S-224 |
| A nota de passagem com o agente real | B-40 | [06-testing-strategy](../../architecture/shared/06-testing-strategy.md) | S-225, S-226 |

Detalhe de cada `S-nn` em [scenarios.md](scenarios.md).

---

## Árvore resultante

```
backend/src/
├── domain/workflow/
│   ├── value-objects/handoff.ts              a nota de passagem, forma fixa
│   ├── value-objects/work-item.ts            o lote e o seu estado
│   ├── value-objects/autonomy-profile.ts     a tabela do §9.7 como dado
│   ├── services/no-progress.ts               duas falhas iguais, `remaining` que não diminui
│   ├── services/failure-summary.ts           as linhas de falha de um log
│   └── services/item-dependencies.ts         `dependsOn` e o padrão conservador
├── application/workflow/
│   ├── ports/command-runner.port.ts
│   ├── ports/git.port.ts
│   ├── actions/{foreach,repeat,plan-batches,verify,diagnose,preflight}.ts
│   ├── remediations/                         retryWithGuidance, skipItem, takeOver, resumeFrom,
│   │                                         grantRuleAndRetry, editAndResume
│   ├── parking/                              holdFor, estacionar, reabrir
│   └── templates/                            os três modelos e o catálogo
├── adapter/outbound/process/                 command-runner sobre o ProcessRunner
├── adapter/outbound/git/                     git-cli.adapter (status, branch, commit, revert, diff, worktree)
└── infrastructure/database/migrations/       itens, dependências, esperas estacionadas
web/src/features/workflow/                    Executar, painel completo, controles, remediações
web/src/features/decisions/                   tipo `list`, remediação como `single`, evidências log e diff
mobile/lib/features/workflow/                 Executar, painel vertical, remediações
mobile/lib/features/decisions/                os mesmos tipos e evidências
backend/test/fakes/agent-sdk/fixtures/        handoff-turn, fix-turn, diagnosis-turn, planner-turn,
                                              review-turn, park-*.json
e2e/fixtures/workflow.ts                      o projeto de teste, montado na pasta de e2e, com a
                                              verificação controlada
e2e/specs/workflow-chained-*.spec.ts · e2e/smoke-live/  os e2e do web e o lote contra o agente real
```

Os nomes das pastas `features/workflow` e `features/decisions` são os que os planos
[32](../32-workflow-engine/README.md) e [31](../31-workflow-decisions/README.md) criarem; este
plano estende as pastas deles, não abre outras.

---

## Riscos e decisões em aberto

| # | Assunto | Estado |
|---|---|---|
| R-01 | **O spike mostra que estacionar perde a chamada ou corrompe a conversa** (um `tool_use` sem resultado que o histórico não lê, ou o agente que não refaz a chamada). Mitigação: a F5 só começa com a D-01 decidida; o recuo é encerrar a sessão depois do `holdFor` e rodar o lote de novo numa sessão nova quando a resposta chega ([D-24](decisions.md#f5--espera-longa)) | **fechado** — o spike aprovou (discovery 01 §16) |
| R-02 | **O modelo não coopera com a saída estruturada** e a nota de passagem volta inválida. Mitigação: `invalidOutput` com `retry`, cenário S-11; o lote contra o agente real (B-40) mede a taxa | **fechado** |
| R-03 | **O comando de verificação é shell no projeto do usuário.** Mitigação: só roda o que uma regra concedida por humano autoriza, avaliado pela mesma gramática de uma chamada do agente ([D-10](decisions.md#f2--verificação)); o log nunca vai para o log de I/O | **fechado** |
| R-04 | **O log de verificação traz segredo** impresso por um teste. Mitigação: fica no registro do usuário, com teto; a exportação avisa (plano 33) | **aceito** |
| R-05 | **Execução longa esgota as vagas de sessão** (`RC_SESSION_MAX_CONCURRENT`). Mitigação: uma sessão por vez por execução, estacionamento libera a vaga, `noCapacity` espera | **fechado** |
| R-06 | **Git briga com o usuário** editando a mesma pasta. Mitigação: árvore suja vira decisão no pré-voo, trava de pasta, worktree opcional ([D-18](decisions.md#f4--pré-voo-autonomia-e-git), [D-19](decisions.md#f4--pré-voo-autonomia-e-git)) | **fechado** |
| R-07 | **As fronteiras com o 31 e o 32 se movem** (tabela de logs, eventos de item, tipos de pergunta da caixa, `permissions` no `session.start`). Mitigação: as suposições estão escritas nas tasks (B-03, B-12, B-23, B-32); a F1 começa relendo os dois planos fechados | **fechado** |
| R-08 | **A estimativa de custo do pré-voo erra**. Mitigação: só avisa, nunca decide; sem histórico, não estima ([D-23](decisions.md#f4--pré-voo-autonomia-e-git)) | **aceito** |
| R-09 | **O plano 15 está ⛔** — só pela B-19 (lembrete por push). Avaliar e conceder regra (`EvaluatePermissionUseCase`, `GrantPermissionRuleUseCase`) já existem e são o que este plano usa. O teto de validade cobre uma execução de 48 h: "durante a execução" é escopo `project` com validade igual ao `timeout` ([D-12](decisions.md#f2--verificação)) | **fechado** |
| R-10 | **O e2e é longo** (lotes, correções, estacionamento). Mitigação: `holdFor` e prazos curtos por variável no e2e, projeto de teste de verificação instantânea, fixtures roteirizadas | **aceito** |
| R-11 | **Outra sessão na mesma árvore** roda `verify` ao mesmo tempo (memória do projeto). Mitigação: conferir os processos antes de cada `pnpm verify` | **aceito** |

---

## Como executar este plano

Sob o [protocolo de validação](../../architecture/shared/11-validation-protocol.md):

1. **Estágio 0** — revise a [matriz de cenários](scenarios.md) antes de começar, e feche as
   decisões 🔲 de [decisions.md](decisions.md) que bloqueiam a fase. A F5 espera o spike.
2. Uma fase por vez, em ordem. Fase é a unidade do ciclo de validação.
3. Ao fim de cada fase: `pnpm verify`. Vermelho → corrige e **reinicia do primeiro portão**.
4. Registre cada ciclo em [progress.md](progress.md).
5. Três ciclos sem progresso no mesmo portão → **pare e escale**.

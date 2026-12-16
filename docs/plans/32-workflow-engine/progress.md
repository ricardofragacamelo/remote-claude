# Plano 32 — Progresso

Onde estamos, e o histórico de validação. O [plano](README.md) é o contrato; **este arquivo é
o diário**. Não misture: plano que vira diário perde a função de contrato.

Os contadores abaixo são recalculados por `pnpm plan progress`, que na mesma execução atualiza
o [progresso geral](../progress.md). Não os mantenha à mão.

---

## Estado atual

**Fase corrente:** nenhuma — plano concluído
**Última atualização:** 2026-12-16
**Bloqueios:** nenhum — o [plano 31](../31-workflow-decisions/README.md), de que a F5 depende, está concluído.

```
F0 ████████████████████ 100%   ✅ concluída
F1 ████████████████████ 100%   ✅ concluída
F2 ████████████████████ 100%   ✅ concluída
F3 ████████████████████ 100%   ✅ concluída
F4 ████████████████████ 100%   ✅ concluída
F5 ████████████████████ 100%   ✅ concluída
F6 ████████████████████ 100%   ✅ concluída
F7 ████████████████████ 100%   ✅ concluída
F8 ████████████████████ 100%   ✅ concluída
F9 ████████████████████ 100%   ✅ concluída
```

---

## Tarefas

🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada

| Fase | Tarefas | Concluídas | Estado |
|---|---|---|---|
| [F0](F0-norms.md) | B-01…B-04 | 4/4 | ✅ |
| [F1](F1-format.md) | B-05…B-10 | 6/6 | ✅ |
| [F2](F2-persistence.md) | B-11…B-14 | 4/4 | ✅ |
| [F3](F3-triggers.md) | B-15…B-18, B-48 | 5/5 | ✅ |
| [F4](F4-engine.md) | B-19…B-24 | 6/6 | ✅ |
| [F5](F5-actions-and-controls.md) | B-25…B-30 | 6/6 | ✅ |
| [F6](F6-exchange.md) | B-31…B-34 | 4/4 | ✅ |
| [F7](F7-web.md) | B-35…B-39 | 5/5 | ✅ |
| [F8](F8-mobile.md) | B-40…B-43 | 4/4 | ✅ |
| [F9](F9-e2e.md) | B-44…B-47 | 4/4 | ✅ |
| **Total** | **B-01…B-48** | **48/48** | ✅ |

---

## Cenários

| | Total | ⬜ | 🟡 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Matriz](scenarios.md) | 277 | 0 | 0 | 277 | 0 |

---

## Decisões

Decisão em aberto impede **começar** a fase que depende dela — ver
[decisions.md](decisions.md).

| | Total | 🔲 | 🔄 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Decisões](decisions.md) | 85 | 0 | 0 | 85 | 0 |

---

## Histórico de validação

Um registro por **ciclo**, conforme o
[Estágio 3 do protocolo](../../architecture/shared/11-validation-protocol.md#estágio-3--loop-de-correção).

| # | Data | Fase | Portão que falhou | Causa | Correção | Resultado |
|---|---|---|---|---|---|---|
| 1 | 2026-12-07 | F0 | 5 · duplicação | os schemas novos repetiam blocos inteiros (o enum de estado, custo, posição, validação, a cabeça da versão) e os dois listadores de `contracts-io.mjs` eram cópias; e o clone das jobs da caixa do 31 (`decision-jobs.ts`), que este acréscimo empurrou acima do limiar 0 | definições compartilhadas (`workflow-run-cost`, `-position`, `workflow-check`, `workflow-version-head`), `run-control` passa a levar o `WorkflowRunSummary`, `schemasIn` comum, e uma base `DecisionSweepJob` para as três jobs da caixa | reinício do portão 1 |
| 2 | 2026-12-07 | F0 | 7 · cobertura (integração do backend) | `drizzle-audit-invocation.reader.spec.ts` (plano 14): o lote de 10 000 linhas com o input de um Write passou do `statement_timeout` de 10 s do pool sob a suíte inteira — a família de carga conhecida, fora deste plano | lotes de 2 500 linhas (`BATCH`), as mesmas 100 000 no fim; passa isolado | reinício do portão 1 |
| 3 | 2026-12-07 | F0 | 7 · cobertura (app) | `failure_messages.dart` em 85,5 % de linhas: os doze casos `workflow.error.*` da D-36 entraram sem teste | teste das doze frases, em inglês e português, contra a tradução da chave | reinício do portão 1 |
| 4 | 2026-12-07 | F0 | — | — | — | ✅ `pnpm verify` verde (portões 1–7; o 7 em 1 327 s, perto do teto de 30 min) |
| 5 | 2026-12-07 | F1 | 7 · cobertura (integração do backend) | `session-changes.spec.ts` S-118 (plano 07): o teste sem margem ajustável da família de carga, fora deste plano | nenhuma — passa isolado (2/2), como a memória do projeto registra | reinício do portão 1 |
| 6 | 2026-12-07 | F1 | — | — | — | ✅ `pnpm verify` verde (portões 1–7) |
| 7 | 2026-12-07 | F2 | 5 · duplicação | colunas `id`/`user_id` repetidas nas tabelas do workflow (e iguais às de `audit_saved_views`), a assinatura de `list` repetida entre porta e adapter, e as entradas do formulário montadas duas vezes (domínio e esboço) | `owned()` no schema, `RunListQuery` e o `inputsOf` do domínio reaproveitado no esboço | reinício do portão 1 |
| 8 | 2026-12-07 | F2 | 7 · cobertura (integração do backend) | `drizzle-session-origin.repository.spec.ts` fixa as colunas de `session_origins`, e a B-11 acrescentou as quatro da origem | o teste ganha `origin_kind`, `workflow_run_id`, `item_index` e `depth` — ainda procedência, nunca conteúdo | reinício do portão 1 |
| 9 | 2026-12-07 | F2 | 7 · cobertura (backend) | `workflows.schema.ts` em 70 % de linhas e 56 % de funções: os índices, as checagens e as chaves estrangeiras do Drizzle são funções que só rodam quando alguém lê a configuração da tabela | `workflows.schema.spec.ts` lê a configuração de cada tabela (nomes, cascatas, índices, checagens, `bytea`), como o teste do schema do MCP | reinício do portão 1 |
| 10 | 2026-12-07 | F2 | 7 · cobertura (integração do backend) | `session-changes.spec.ts` S-118 de novo — o teste de carga sem margem ajustável, fora deste plano | nenhuma — passa isolado | reinício do portão 1 |
| 11 | 2026-12-07 | F2 | — | — | — | ✅ `pnpm verify` verde (portões 1–7) |
| 12 | 2026-12-07 | F3 | — | — | — | ✅ `pnpm verify` verde (portões 1–7), de primeira |
| 13 | 2026-12-07 | F4 | 5 · duplicação | seis clones: as três contagens do repositório de execuções, os imports dos dois controllers, os dois ouvintes de fato de sessão, os dois `.catch` do executor e o `forget` copiado do aviso de decisão | um `count(operation, condition)` privado no repositório, imports reordenados, `ofRun` nos ouvintes, `unattended` no executor e o `forgetRefused` chamado em linha | reinício do portão 1 |
| 14 | 2026-12-07 | F4 | 7 · cobertura (integração e backend) | os testes de migration antigos (`diagnostics-kinds`, `usage`, `decisions`) regravam todos os tipos de auditoria e esbarraram na CHECK da 0042; e `run-executor.ts` em 87,6 % de branches | os três testes excluem os tipos `workflow.*` que nasceram depois deles; `run-executor-edges.spec.ts` cobre as bordas (handler ausente, escrita perdida, limite de sessões, prazo de passo já vencido) — 92,57 % | reinício do portão 1 |
| 15 | 2026-12-07 | F4 | 7 · cobertura (backend) | `push-message.entity.ts` em 88,88 % de branches: os `?? ''` da tag do aviso `workflowRun` nunca caem | a tag montada com `join(':')`, sem ramo | reinício do portão 1 |
| 16 | 2026-12-07 | F4 | — | — | — | ✅ `pnpm verify` verde (portões 1–7; o 7 em 1 385 s) |
| 17 | 2026-12-07 | F5 | 5 · duplicação | três clones: a checagem de número/booleano/texto (inputs de execução e saída estruturada), a resposta automática em nome do dono (modo, só-leitura e a política da sessão) e o construtor do handler `workflow.watch` igual ao de `workspace.watch` | `scalarHolds` no domínio, `ownerAnswer` no `permission`, dependências agrupadas no handler | reinício do portão 1 |
| 18 | 2026-12-07 | F5 | 7 · cobertura (integração do backend) | `session-changes.spec.ts` S-118 (plano 07): o teste de carga sem margem ajustável, fora deste plano | nenhuma — passa isolado (23/23) | reinício do portão 1 |
| 19 | 2026-12-07 | F5 | 7 · cobertura (backend) | ramos abaixo de 90 % em `session-actions`, `flow-actions`, `action-fields`, `workflow-run.record` e `workflow-run.controller`: `?? ''` defensivos de campos que o formato exige e bordas sem teste | `requiredText`/`requiredRaw` (falham o passo com `MissingFieldError`), `action-edges.spec.ts`, bordas do `run@1` e o filtro por `workflowId` na listagem | reinício do portão 1 |
| 20 | 2026-12-07 | F5 | — | — | — | ✅ `pnpm verify` verde (portões 1–7; o 7 em 1 386 s) |
| 21 | 2026-12-07 | F6 | 6 · unit | dois testes antigos fixam listas exatas: as variáveis que o backend lê (sem as cinco `RC_WORKFLOW_IMPORT_*`) e os motivos de recusa da importação (sem `unsafeEntry`) | as listas atualizadas, a das variáveis em ordem alfabética | reinício do portão 1 |
| 22 | 2026-12-07 | F6 | 7 · cobertura (backend) | `import-upload.reader`, `files-module.workflow-files` e `zip.workflow-archives` abaixo de 90 %: uma checagem de nome inalcançável (o `yauzl` recusa antes) e bordas sem teste | a checagem removida (o motivo vem do erro do `yauzl`), testes de entrada com método desconhecido, dados corrompidos, parte multipart extra e corpo cortado | reinício do portão 1 |
| 23 | 2026-12-07 | F6 | 6 · unit | o corpo multipart cortado também emite o erro pela parte do arquivo, que ninguém escutava — um erro não tratado no vitest | o leitor escuta o erro da parte e recusa uma vez só | reinício do portão 1 |
| 24 | 2026-12-07 | F6 | — | — | — | ✅ `pnpm verify` verde (portões 1–7; o 7 em 1 406 s) |
| 25 | 2026-12-07 | F7 | 1 · formatação | `web/src/shared/api/api.ts` fora do Prettier depois de `BytesOptions` ganhar `method` e `body` | `prettier --write` | reinício do portão 1 |
| 26 | 2026-12-07 | F7 | 3 · tipos | o teste de integração do repositório de execuções lia `after.steps` sem checar o `null` que a transição pode devolver | `after?.steps` | reinício do portão 1 |
| 27 | 2026-12-07 | F7 | 6 · unit | `global-navigation.spec.ts` (plano 06) fixa a lista exata da navegação, sem a entrada nova `workflows` | a lista, os `href` e as seções acesas com `/workflows` | reinício do portão 1 |
| 28 | 2026-12-07 | F7 | 7 · cobertura (integração do backend) | `question.gateway.spec.ts` S-42 (plano 31): sob carga a sessão falsa já pediu o plano seguinte antes do `session.attach`, e o reenvio traz os dois pedidos abertos — o teste pegava o primeiro | o teste procura a pergunta pelo `requestId`, não pela ordem | reinício do portão 1 |
| 29 | 2026-12-07 | F7 | 7 · cobertura (web) | `AppFrame.spec.tsx` S-89 (plano 06) lista as entradas da navegação sem `workflows` | a entrada na lista | reinício do portão 1 |
| 30 | 2026-12-07 | F7 | — | — | — | ✅ `pnpm verify` verde (portões 1–7; o 7 em 1 424 s) |
| 31 | 2026-12-07 | F8 | — | — | — | ✅ `pnpm verify` verde (portões 1–7; o 7 em 1 410 s), de primeira — antes do portão, o `lint:dup` local achou 16 clones em Dart e um no schema, desfeitos por extração (`SocketFeed`, `LiveRead`, `WorkflowScreen`, a definição `workflow-activation`) |
| 32 | 2026-12-07 | F9 | 9 · e2e | 02·S-53 (plano 02) caiu sob carga: o telefone tinha 62 eventos, o navegador 61 — o backend enviou 62 aos dois (log `ws.outbound`); o `expect.poll(...).toBe(timelineOf(web).length)` lia o tamanho do navegador **uma vez**, antes do `session.statusChanged` que segue o fim do turno chegar a ele | a S-53 espera esse status nos **dois** sockets (seq maior que o do `turn.completed`) antes de comparar; 5/5 sozinha | portões 1–8 verdes (o 7 em 1 436 s); recomeça do portão 1 |
| 33 | 2026-12-07 | F9 (`verify:full`) | — | — | — | ✅ `pnpm verify:full` verde, os onze portões (cobertura em 1 415 s; e2e do web 279/279 em 957 s). O e2e do app à parte: 53/55 na volta inteira — caíram o 17·S-116 (a permissão de push lida `notAsked` antes do login e registrada `denied`, a mesma corrida do emulador que o plano 31 já anotou) e o 28·S-125 (o nome padrão do agente antes do catálogo, conhecido); os dois verdes sozinhos (`devices_test` e `engine_neutral_test`, 5/5). Os testes do app deste plano (`workflow_test`, S-229…S-232) passaram na volta inteira |
| 34 | 2026-12-16 | F1, F3 (mudança depois do fechamento) | — (pedido do usuário: sem custo ou tempo informado, sem limite) | os padrões de US$ 2, 30m, 12h e 48h e o orçamento obrigatório dos modelos | D-84: os dois limites sem padrão nas três pontas; S-260 a S-267 verdes | ✅ verde no `pnpm verify:full` do fechamento do [plano 40](../40-workflow-canvas-editing/progress.md) (ciclo 28) |
| 35 | 2026-12-16 | F7 (mudança depois do fechamento) | — (achado pelo usuário: a lista de workflows com quatro ou cinco botões por linha e sem como excluir) | a B-36 desenhou cada ação como um botão, sem os componentes de tabela das outras telas | D-85: um botão por linha, o resto no `⋯`, chip de estado, barra da seleção e excluir; S-268 a S-277 verdes. O S-277 veio do `pnpm dev:public`: a lista pedida enquanto o backend subia recebia o 502 do servidor web e dizia "Algo deu errado do nosso lado", sem "tentar de novo" | ✅ verde no `pnpm verify:full` do fechamento do [plano 40](../40-workflow-canvas-editing/progress.md) (ciclo 28) |

---

## Decisões tomadas durante a execução

Decisão que altera o plano entra aqui **e** no documento normativo correspondente.

| Data | Decisão | Motivo | Afetou |
|---|---|---|---|
| 2026-12-06 | As 32 decisões tomadas no planejamento apresentadas ao usuário, uma a uma; 24 confirmadas, oito mudadas: D-06 (`matches` com RE2), D-07 (o schema nasce inteiro), D-08 e D-23 (perfil `auto` com a lista `allow`), D-09 (`files.changed` entra), D-16 (`origin: any` por padrão), D-17 (`parallel` com `maxParallel`) e D-18 (a fila da pausa) | decisão do usuário, antes de qualquer fase começar | tarefa nova B-48 (F3); B-01, B-02, B-06, B-08, B-09, B-10, B-11, B-14, B-17, B-18 e B-27 emendadas; cenários S-235…S-259 novos e S-02, S-05, S-14, S-15, S-27, S-39, S-40, S-84, S-85, S-86, S-138, S-189 e S-228 revistos; R-05 revisto e R-10…R-12 novos; quatro variáveis novas (`RC_WORKFLOW_MAX_PARALLEL`, `_MAX_WATCHERS`, `_HELD_MAX`, `_HELD_TTL`); `WORKFLOW_PAUSED` sai e entram `WORKFLOW_HELD_QUEUE_FULL` e `WORKFLOW_WATCH_LIMIT`. Fora do plano: 34 (README), 35 (README, F2, D-09), 36 (F1, catálogo com `available`) e 37 (F0) |

---

## Escopo reduzido ou adiado

Tirar coisa do escopo é decisão legítima; **omitir que tirou, não**.

| Data | O que saiu | Por quê | Para onde foi |
|---|---|---|---|
| 2026-12-07 | A tela do S-226: a segunda aba mostrando o diff do `412` | o web não tem editor de texto de workflow até o plano 36 (D-33); o comportamento é provado pela API no e2e ([D-75](decisions.md#f9--e2e)) | [plano 36](../36-workflow-visual-editor/README.md) |

---

## Riscos — acompanhamento

Riscos do [plano](README.md#riscos-e-decisões-em-aberto).

| # | Risco | Estado | Observação |
|---|---|---|---|
| R-01 | O plano é o maior da série | 🔲 aberto | — |
| R-02 | Saída estruturada é por sessão, não por turno | 🔲 aberto | — |
| R-03 | O modelo não devolve a saída no schema | 🔲 aberto | — |
| R-04 | O 31 ainda não existe, e a `OpenDecision` pode mudar | 🔲 aberto | — |
| R-05 | Fatos da sessão disparando workflows em laço | 🔲 aberto | — |
| R-06 | Executor e controle concorrendo pela mesma execução | ✅ mitigado | F4: uma fila por execução no processo (`exclusive`) e a transição guardada por `row_version` (D-40). F5: os controles e o interruptor global passam pela mesma fila; pausa e parada esperam o ponto seguro (D-55), e dois controles juntos terminam coerentes (S-150) |
| R-07 | Arquivo importado hostil | ✅ mitigado | F6: tetos em `RC_WORKFLOW_IMPORT_*`, o tamanho descompactado contado ao descompactar, entradas com `..` ou absolutas recusando o arquivo inteiro, a bomba de aliases recusada antes de expandir, e nada gravado quando um arquivo é recusado (D-61, S-175…S-180) |
| R-08 | Sessões de workflow ocupando as vagas da instalação | 🔲 aberto | — |
| R-09 | Outra sessão na mesma árvore rodando `verify` | 🔲 aberto | — |
| R-10 | Aprovação automática larga demais (perfil `auto`) | 🔄 mitigado | F5: a lista exige escopo por item, cada parte de um comando composto precisa casar, o caminho é normalizado e precisa ficar na pasta, a lista congela ao abrir e o `readOnly` vence (D-50, S-240, S-242…S-244) |
| R-11 | Observadores de pasta esgotando os watches do sistema | 🔲 aberto | — |
| R-12 | A fila da pausa disparando uma rajada ao despausar | 🔲 aberto | — |

---

## Como atualizar

1. Ao **começar** uma fase: estado → 🔄 aqui e no [índice do plano](README.md#fases).
2. Ao **concluir** uma tarefa: marque a task com ✅ no arquivo da fase e rode `pnpm plan progress`
   — ele reescreve os contadores **deste** arquivo e os do [progresso geral](../progress.md).
   Progresso de fase é registrado nos dois lugares, sempre.
3. A cada **ciclo de correção**: uma linha no histórico de validação.
4. Ao **concluir** uma fase: 🔄 → ✅, somente com `pnpm verify` verde.
5. Ao **concluir o plano**, ou ao mover escopo para outro: uma linha no histórico do
   [progresso geral](../progress.md) — é ele que responde em que pé o projeto está.
6. Ao **bloquear**: ⛔ com o motivo, e escale — não fique em três ciclos sem progresso. Bloqueio
   que impede uma fase de começar entra também na tabela de decisões em aberto do
   [progresso geral](../progress.md).

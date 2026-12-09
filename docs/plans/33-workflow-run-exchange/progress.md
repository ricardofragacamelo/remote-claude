# Plano 33 — Progresso

Onde estamos, e o histórico de validação. O [plano](README.md) é o contrato; **este arquivo é
o diário**. Não misture: plano que vira diário perde a função de contrato.

Os contadores abaixo são recalculados por `pnpm plan progress`, que na mesma execução atualiza
o [progresso geral](../progress.md). Não os mantenha à mão.

---

## Estado atual

**Fase corrente:** nenhuma — plano concluído
**Última atualização:** 2026-12-08
**Bloqueios:** nenhum — os planos [31](../31-workflow-decisions/README.md) e [32](../32-workflow-engine/README.md) estão concluídos, e as decisões em aberto foram tomadas em 2026-12-08 (D-19, D-22, D-23)

```
F0 ████████████████████ 100%   ✅ concluída
F1 ████████████████████ 100%   ✅ concluída
F2 ████████████████████ 100%   ✅ concluída
F3 ████████████████████ 100%   ✅ concluída
F4 ████████████████████ 100%   ✅ concluída
F5 ████████████████████ 100%   ✅ concluída
```

---

## Tarefas

🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada

| Fase | Tarefas | Concluídas | Estado |
|---|---|---|---|
| [F0](F0-norms.md) | B-01…B-04 | 4/4 | ✅ |
| [F1](F1-run-export.md) | B-05…B-11 | 7/7 | ✅ |
| [F2](F2-run-import.md) | B-12…B-18 | 7/7 | ✅ |
| [F3](F3-web.md) | B-19…B-23 | 5/5 | ✅ |
| [F4](F4-mobile.md) | B-24…B-27 | 4/4 | ✅ |
| [F5](F5-e2e.md) | B-28…B-30 | 3/3 | ✅ |
| **Total** | **B-01…B-30** | **30/30** | ✅ |

---

## Cenários

| | Total | ⬜ | 🟡 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Matriz](scenarios.md) | 154 | 0 | 0 | 154 | 0 |

---

## Decisões

Decisão em aberto impede **começar** a fase que depende dela — ver
[decisions.md](decisions.md).

| | Total | 🔲 | 🔄 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Decisões](decisions.md) | 46 | 0 | 0 | 46 | 0 |

---

## Histórico de validação

Um registro por **ciclo**, conforme o
[Estágio 3 do protocolo](../../architecture/shared/11-validation-protocol.md#estágio-3--loop-de-correção).

| # | Data | Fase | Portão que falhou | Causa | Correção | Resultado |
|---|---|---|---|---|---|---|
| 1 | 2026-12-08 | F0 | 1 — formatação | dois arquivos de erro novos escritos sem o prettier | `prettier --write` | ✗ → ciclo 2 |
| 2 | 2026-12-08 | F0 | 5 — duplicação | três clones entre os schemas novos e os do 32 (as contagens, o `workflow` do pacote, o corpo do evento) | `definitions/workflow-run-counts.schema.json` compartilhada; o pacote e o evento com forma própria | ✗ → ciclo 3 |
| 3 | 2026-12-08 | F0 | — | — | — | ✅ portões 1–7 verdes |
| 4 | 2026-12-08 | F1 | 6 — unit | `process-environment.spec` lista as variáveis em ordem; as duas novas fora dela | inseridas na ordem | ✗ → ciclo 5 |
| 5 | 2026-12-08 | F1 | 7 — cobertura | seis arquivos novos abaixo de 90 % (ramos de falha sem teste, dois ramos impossíveis) | testes da falha do snapshot, do arquivo cortado, das decisões e das bordas do relatório; os ramos impossíveis viraram asserções documentadas (FK, CHECK) e o leitor de log lê pelo tamanho guardado | ✗ → ciclo 6 |
| 6 | 2026-12-08 | F1 | 7 — cobertura | `question.gateway.spec` S-45 (fora do plano): a pergunta expirou em 1,5 s antes da resposta do teste, sob a carga da cobertura; passa sozinho | prazo da suíte 1,5 s → 5 s, e a extensão 3 s → 8 s (tem de passar o prazo para mudá-lo) | ✗ → ciclo 7 |
| 7 | 2026-12-08 | F1 | — | — | — | ✅ portões 1–7 verdes |
| 8 | 2026-12-08 | F2 | 7 — cobertura | o store da importação com ramos impossíveis (ids sempre dados, chave única só a do pacote) e sem caso de remediação, lote e posição; o schema sem o caso "sem decisões" | ramos impossíveis viraram asserções documentadas; casos de integração com remediação, resposta, lote e posição; spec do `AjvRunSchema` | ✗ → ciclo 9 |
| 9 | 2026-12-08 | F2 | 7 — cobertura | S-81 comparava a pasta temporária da máquina inteira, onde outros testes paralelos escrevem | o teste aponta o `TMPDIR` deste worker para uma pasta vazia só dele durante o pedido | ✗ → ciclo 10 |
| 10 | 2026-12-08 | F2 | 7 — cobertura | dois testes fora do plano, sob carga (load ~12): `diag-logs.gateway` S-129 (ida e volta 2,6 s contra um teto de 2 s) e o web `AuditViews` S-103 (um `post` a mais); os dois passam sozinhos | o teto de S-129 passou a 5 s — um socket preso não responderia —; S-103 sem margem de tempo a ajustar, registrado como da família de carga | ✗ → ciclo 11 |
| 11 | 2026-12-08 | F2 | 7 — cobertura | S-22 (deste plano) inseria 25 MiB por comando e passou o `statement_timeout` de 10 s do pool sob carga | os mesmos 100 MiB em vinte logs de 5 MiB | ✗ → ciclo 12 |
| 12 | 2026-12-08 | F2 | — | — | — | ✅ portões 1–7 verdes |
| 13 | 2026-12-08 | F3 | 6 — unit | chaves do web com quatro segmentos; o catálogo aceita três | achatadas (`workflow.runImportRule.*`, `workflow.runImported.*`, `formatYaml`…), no código, nos testes e no desenho da B-04 | ✗ → ciclo 14 |
| 14 | 2026-12-08 | F3 | 7 — cobertura | `WorkflowsRoute.tsx`: o "abrir a conversa" da rota sem teste | teste da rota abrindo a conversa de uma importada no workbench | ✗ → ciclo 15 |
| 15 | 2026-12-08 | F3 | — | — | — | ✅ portões 1–7 verdes |
| 16 | 2026-12-08 | F4 | 5 — duplicação | a assinatura do export repetida na interface e na implementação do data source, a chamada do `_summary` nos dois leitores, a faixa de compartilhar parecida com a do PDF, e dois clones do web que antes ficavam abaixo do limite | um record `RunExportTarget`, os argumentos do `_summary` reordenados, props nomeadas no diálogo de importar, a ordem dos imports e a faixa refeita | ✗ → ciclo 17 |
| 17 | 2026-12-08 | F4 | 7 — cobertura | `workflow_providers.dart` a 50 % de linhas: o provider de compartilhar só era lido trocado por um fake | o teste de montagem (`providers_test.dart`) lê o `shareRunProvider` de verdade | ✗ → ciclo 18 |
| 18 | 2026-12-08 | F4 | 7 — cobertura | o S-118 do backend (`session-changes.spec.ts`, fora do plano), o não determinístico conhecido: um arquivo reescrito lido no meio | nenhuma no plano — portão refeito do 1, o gap do ciclo 17 já fechado | ✗ → ciclo 19 |
| 19 | 2026-12-08 | F4 | — | — | — | ✅ portões 1–7 verdes |
| 20 | 2026-12-08 | F5 (`verify:full`) | 1 — formatação | o Prettier queria aspas simples no `alone.run.yaml` gerado, que o `--check` compara byte a byte | a pasta `e2e/fixtures/workflow-runs/` no `.prettierignore`, como o `protocol.ts` gerado: quem a guarda é o `--check` (S-142) | ✗ → ciclo 21 |
| 21 | 2026-12-08 | F5 (`verify:full`) | 2 — lint | `fixtureRecord` com complexidade 13 (máx. 10): um ternário por campo que muda entre terminada e em andamento | as duas formas em constantes (`ENDED`, `IN_COURSE`) e a decisão aberta em `OPEN_DECISION`; os bytes não mudam (`--check` verde) | ✗ → ciclo 22 |
| 22 | 2026-12-08 | F5 (`verify:full`) | 5 — duplicação | os ganchos de esquecer workflows e o `said` iguais aos do e2e do 32; o caminho até a tela de execuções igual ao do e2e do app do 32; o preparo de S-151 e S-154 repetido | `withNoWorkflows` e `said` em `e2e/fixtures/workflows.ts`; `toTheRuns` num robô novo (`integration_test/support/workflow_robot.dart`), usado pelos dois testes do app; `aRunOnItsPanel` no teste do 33 | ✗ → ciclo 23 |
| 23 | 2026-12-08 | F5 (`verify:full`) | 9 — e2e | 32·S-224 (fora do plano): o pause chegou 10,4 s depois do início, depois da primeira espera de 10 s; 281/282 verdes | a primeira espera do `wait-twice` a 20 s ([D-46](decisions.md#f5--e2e)); sozinho, 4/4 antes da mudança | ✗ → ciclo 24 |
| 24 | 2026-12-08 | F5 (`verify:full`) | 9 — e2e | 33·S-148: a contagem de antes lida com a lista ainda carregando (0), e a de depois com as 11 execuções da suíte inteira; sozinho, a lista começava vazia; 32·S-224 verde; 283/284 verdes | a contagem espera a primeira linha (S-145 deixa uma execução importada); sozinho, 7/7 | ✗ → ciclo 25 |
| 25 | 2026-12-08 | F5 (`verify:full`) | 8 — integração | `diag-logs.gateway.spec` S-45 (fora do plano, do 18): o `diag.pong` do meio da rajada chegou em 2,23 s, teto de 2 s, sob a carga da suíte inteira; 2631/2632 verdes | o teto 2 s → 5 s, como o outro ida-e-volta do mesmo arquivo na F2 (ciclo 10): um canal que a rajada sufocasse não responderia; sozinho, 14/14 | ✗ → ciclo 26 |
| 26 | 2026-12-08 | F5 (`verify:full`) | — | — | — | ✅ portões 1–11 verdes |
| 27 | 2026-12-08 | F5 (`pnpm test:e2e:mobile`) | e2e do app | 57/58: os 3 do 33 (S-151…S-154) e os 4 do 32 verdes; 28·S-125 (fora do plano) vermelho — a corrida conhecida do nome do agente padrão no composer enquanto o motor da sessão é desconhecido | nenhuma mudança: sozinho, verde (1/1) | ✅ |

---

## Decisões tomadas durante a execução

Decisão que altera o plano entra aqui **e** no documento normativo correspondente.

| Data | Decisão | Motivo | Afetou |
|---|---|---|---|
| 2026-12-08 | D-24…D-28 (layout do pacote no backend/03, status da recusa por pacote, `existing` único, `x-route` com o controller, campos opcionais no `run@1`) | o que o 32 entregou e o que o gerador de contrato expressa | F0, F2, F3 |
| 2026-12-08 | D-43…D-45 (uma pasta só de pacotes de teste, o teto de exportação baixado no stack de teste, o cancelamento do e2e do app antes do primeiro byte) | o app não tem o repositório; 200 execuções seriam lentas; o download de uma execução do exemplo termina antes de um toque | F5 |

---

## Escopo reduzido ou adiado

Tirar coisa do escopo é decisão legítima; **omitir que tirou, não**.

| Data | O que saiu | Por quê | Para onde foi |
|---|---|---|---|
| — | — | — | — |

---

## Riscos — acompanhamento

Riscos do [plano](README.md#riscos-e-decisões-em-aberto).

| # | Risco | Estado | Observação |
|---|---|---|---|
| R-01 | O 32 entrega a persistência diferente do que este plano supõe | 🔄 em mitigação | conferido na B-02: `workflow_id` anulável e `origin` já existem; o ponto único de controle entra no domínio (D-23, B-16) |
| R-02 | Tetos escolhidos antes de existir um pacote real | 🔲 aberto | medir quando o 34 fechar |
| R-03 | Zip bomb, zip slip, link simbólico | 🔲 aberto | B-12, fixtures da B-28 |
| R-04 | Log exportado leva um segredo | ✅ aceito | aviso e trilha; filtro fora |
| R-05 | Markdown colado executa marcação do agente | 🔲 aberto | B-08 |
| R-06 | Pacote grande na memória do navegador | 🔲 aberto | depende da medida do R-02 |
| R-07 | Caixa e lembretes do 31 veem decisões importadas | 🔲 aberto | filtro no repositório, S-100, S-101 |
| R-08 | Compartilhar do app depende do manifest | ✅ fechado | D-19: o canal e o FileProvider do plano 18 já existem; sem mudança de manifest |
| R-09 | Outra sessão rodando `verify` na mesma árvore | 🔲 aberto | `ps` antes de cada `pnpm verify` |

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

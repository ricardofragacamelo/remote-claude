# Plano 31 — Progresso

Onde estamos, e o histórico de validação. O [plano](README.md) é o contrato; **este arquivo é
o diário**. Não misture: plano que vira diário perde a função de contrato.

Os contadores abaixo são recalculados por `pnpm plan progress`, que na mesma execução atualiza
o [progresso geral](../progress.md). Não os mantenha à mão.

---

## Estado atual

**Fase corrente:** nenhuma — plano concluído (F0 e F1 fechadas juntas, [D-27](decisions.md#f0--normas-e-contrato))
**Última atualização:** 2026-12-06
**Bloqueios:** nenhum — as decisões estão todas fechadas (a D-19 tira a B-17 da espera do [plano 30](../30-mobile-side-menu/README.md)), e as dependências (24, 28, 14, 17) estão concluídas.

```
F0 ████████████████████ 100%   ✅ concluída
F1 ████████████████████ 100%   ✅ concluída
F2 ████████████████████ 100%   ✅ concluída
F3 ████████████████████ 100%   ✅ concluída
F4 ████████████████████ 100%   ✅ concluída
```

---

## Tarefas

🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada

| Fase | Tarefas | Concluídas | Estado |
|---|---|---|---|
| [F0](F0-norms.md) | B-01…B-03 | 3/3 | ✅ |
| [F1](F1-decision-backend.md) | B-04…B-11 | 8/8 | ✅ |
| [F2](F2-web.md) | B-12…B-15 | 4/4 | ✅ |
| [F3](F3-mobile.md) | B-16…B-19 | 4/4 | ✅ |
| [F4](F4-e2e.md) | B-20…B-22 | 3/3 | ✅ |
| **Total** | **B-01…B-22** | **22/22** | ✅ |

---

## Cenários

| | Total | ⬜ | 🟡 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Matriz](scenarios.md) | 104 | 0 | 0 | 104 | 0 |

---

## Decisões

Decisão em aberto impede **começar** a fase que depende dela — ver
[decisions.md](decisions.md).

| | Total | 🔲 | 🔄 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Decisões](decisions.md) | 38 | 0 | 0 | 38 | 0 |

---

## Histórico de validação

Um registro por **ciclo**, conforme o
[Estágio 3 do protocolo](../../architecture/shared/11-validation-protocol.md#estágio-3--loop-de-correção).

| # | Data | Fase | Portão que falhou | Causa | Correção | Resultado |
|---|---|---|---|---|---|---|
| 1 | 2026-12-06 | F0+F1 | 2 — lint | o gerador de TypeScript emitia uma interface vazia para o payload sem campo de `decision.follow` (`no-empty-object-type`) | o gerador emite `Readonly<Record<string, never>>` para o payload sem campo, com teste ([D-29](decisions.md#f0--normas-e-contrato)) | ✗ → ciclo 2 |
| 2 | 2026-12-06 | F0+F1 | 7 — coverage | dois motivos fora do código do plano: o `plan.mjs progress` reprovou este arquivo (a "Fase corrente" dizia "não iniciado" com 11 tarefas feitas) e o S-58 do `run-e2e-local` achou em `/tmp` a allowlist de um e2e interrompido às 06:49, antes desta sessão | "Fase corrente" escrita; as sobras do e2e antigo removidas de `/tmp` | ✗ → ciclo 3 |
| 3 | 2026-12-06 | F0+F1 | 7 — coverage | os specs das migrations 0036 e 0037 enumeram os tipos da trilha e não conheciam o `decision.answered` (o 0037 reaplicado sobre a base com a linha dele recusava a própria CHECK); e o S-67 do plano 14 (o plano do `EXPLAIN` com cem mil linhas) mudava de execução para execução, porque o `ANALYZE` amostrava 30 mil das 100 mil linhas | o tipo novo nas listas de "tipos de migrations posteriores" dos dois specs; o setup do S-67 sobe o `statistics target` da coluna para 1000, e o `ANALYZE` lê a tabela inteira; e um spec da migration 0040 (todo tipo aceito, as CHECKs, idempotência) | ✗ → ciclo 4 |
| 4 | 2026-12-06 | F0+F1 | — | — | — | ✅ `pnpm verify` verde (portões 1–7; cobertura em 1310 s) |
| 5 | 2026-12-06 | F2 | 7 — coverage | `web/src/features/decisions/services/decision.service.ts` com 88,46 % de branches na suíte inteira: a recomendação sem `option` e a resposta lida sem texto nem "Outro" não tinham caso | um caso de unidade para os dois; o arquivo vai a 100 % | ✗ → ciclo 6 |
| 6 | 2026-12-06 | F2 | — | — | — | ✅ `pnpm verify` verde (portões 1–7; cobertura em 1312 s) |
| 7 | 2026-12-06 | F3 | — | — | — | ✅ `pnpm verify` verde (portões 1–7; cobertura em 1296 s) |
| 8 | 2026-12-06 | F4 (`verify:full`) | 7 — coverage | o S-118 do plano 08 (`session-changes.spec.ts`, ler um arquivo enquanto ele é renomeado 40 vezes) devolveu `403` numa das 20 leituras — o teste de tempo que já falhava sob carga (memória do projeto), fora do código deste plano, que não toca o backend de arquivos | nenhuma no código; o portão completo rodado de novo desde o portão 1 | ✗ → ciclo 9 |
| 9 | 2026-12-06 | F4 (`verify:full`) | 9 — e2e | dois specs: o S-97 deste plano — o backend da pilha de limites, no mesmo banco, fechou a decisão pelo prazo e a anunciou no barramento dele, e a tela aberta nunca soube; e o S-149 do plano 14, cujo `invocationsOf` sondava a trilha antes de a sessão ter linha nela e quebrava no `403` ("de outra pessoa") em vez de sondar de novo | [D-37](decisions.md#f4--e2e): `RC_DECISION_TICK_MS`, `off` na pilha de limites e `5000` na principal; o ajudante do plano 14 lê o `403` da sessão ainda sem linha como "nada ainda". Os dois specs verdes sozinhos (17/17) | ✗ → ciclo 10 |
| 10 | 2026-12-06 | F4 (`verify:full`) | 9 — e2e | o portão parado no teto de 15 min: rodado sozinho, o `pnpm test:e2e` deu **271/271** em 14,5 min de suíte; com a pilha em volta, passou do teto, e o `spawnSync` o matou antes de a suíte imprimir o relatório | [D-38](decisions.md#f4--e2e): teto de 30 min para o portão 9, e o portão parado no teto dito como tal | ✗ → ciclo 11 |
| 11 | 2026-12-06 | F4 (`verify:full`) | 3 — types | o ajudante novo do `verify.mjs` sem o tipo do parâmetro no JSDoc | `@param` do `GateOutcome` | ✗ → ciclo 12 |
| 12 | 2026-12-06 | F4 (`verify:full`) | — | — | — | ✅ `pnpm verify:full` verde, os onze portões (cobertura em 1318 s; e2e do web 271/271 em 902 s). O e2e do app à parte: 48/51 na primeira volta — o 17·S-116 (a permissão de push do emulador lida `denied`), o 28·S-125 (o rascunho com o nome padrão antes do catálogo) e o 05·S-79 (a corrida da renovação, já conhecida) —, os três verdes sozinhos (11/11) |
| 13 | 2026-12-06 | F4 (`test:e2e:mobile`) | — | o e2e do app inteiro de novo: **50/51** — os dois deste plano (S-95, S-96) verdes nas duas voltas; caiu só o 28·S-125, que caiu também na primeira volta. Sozinho ele passa, e logo depois do `decision_inbox` passou em 2 de 3 voltas (a terceira nem começou: o emulador não subiu). O texto que o reprova é o placeholder do compositor com o nome **padrão** do agente ("Ask Claude Code…"), que o `ChatComposer` usa enquanto o `facts.engine` da sessão é `null` — código do plano 28 que este plano não toca | nenhuma: intermitente e fora do plano, registrado como o 05·S-79; fica para o dono do plano 28 | ⚠️ |

---

## Decisões tomadas durante a execução

Decisão que altera o plano entra aqui **e** no documento normativo correspondente.

| Data | Decisão | Motivo | Afetou |
|---|---|---|---|
| — | — | — | — |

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
| R-01 | Segundo caminho de resposta para permissão | 🔲 aberto | — |
| R-02 | Registro de pedidos em memória | ✅ aceito | a projeção some com o processo, como o pedido |
| R-03 | Nenhum produtor real de decisão `explicit` até o plano 32 | 🔲 aberto | — |
| R-04 | Plano 30 aberto (menu lateral do app) | ✅ fechado | D-19: a B-17 usa o menu que já está no código |
| R-05 | Cliente sem assinatura perde decisão nova até reler | 🔲 aberto | — |
| R-06 | Cliente antigo diante de `kind` novo | 🔲 aberto | — |
| R-07 | Outra sessão rodando o verify na mesma árvore | 🔲 aberto | — |
| R-08 | Jobs de lembrete e prazo contra a resposta humana | 🔲 aberto | — |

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

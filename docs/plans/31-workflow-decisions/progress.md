# Plano 31 — Progresso

Onde estamos, e o histórico de validação. O [plano](README.md) é o contrato; **este arquivo é
o diário**. Não misture: plano que vira diário perde a função de contrato.

Os contadores abaixo são recalculados por `pnpm plan progress`, que na mesma execução atualiza
o [progresso geral](../progress.md). Não os mantenha à mão.

---

## Estado atual

**Fase corrente:** F4 — E2E (F0 e F1 fechadas juntas, [D-27](decisions.md#f0--normas-e-contrato); F2 e F3 fechadas)
**Última atualização:** 2026-12-06
**Bloqueios:** nenhum — as decisões estão todas fechadas (a D-19 tira a B-17 da espera do [plano 30](../30-mobile-side-menu/README.md)), e as dependências (24, 28, 14, 17) estão concluídas.

```
F0 ████████████████████ 100%   ✅ concluída
F1 ████████████████████ 100%   ✅ concluída
F2 ████████████████████ 100%   ✅ concluída
F3 ████████████████████ 100%   ✅ concluída
F4 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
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
| [F4](F4-e2e.md) | B-20…B-22 | 0/3 | 🔲 |
| **Total** | **B-01…B-22** | **19/22** | 🔄 |

---

## Cenários

| | Total | ⬜ | 🟡 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Matriz](scenarios.md) | 104 | 10 | 0 | 94 | 0 |

---

## Decisões

Decisão em aberto impede **começar** a fase que depende dela — ver
[decisions.md](decisions.md).

| | Total | 🔲 | 🔄 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Decisões](decisions.md) | 34 | 0 | 0 | 34 | 0 |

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

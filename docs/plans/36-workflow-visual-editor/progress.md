# Plano 36 — Progresso

Onde estamos, e o histórico de validação. O [plano](README.md) é o contrato; **este arquivo é
o diário**. Não misture: plano que vira diário perde a função de contrato.

Os contadores abaixo são recalculados por `pnpm plan progress`, que na mesma execução atualiza
o [progresso geral](../progress.md). Não os mantenha à mão.

---

## Estado atual

**Fase corrente:** nenhuma — plano não iniciado
**Última atualização:** 2026-12-06
**Bloqueios:** o [plano 32](../32-workflow-engine/README.md) ainda não começou (a F0 espera por ele); a F4 espera também o [plano 34](../34-workflow-chained-work/README.md) e, para a B-26, o [plano 33](../33-workflow-run-exchange/README.md); a [D-02](decisions.md#f0--normas-adr-e-contrato) (licença da biblioteca de layout) bloqueia a B-01

```
F0 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
F1 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
F2 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
F3 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
F4 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
F5 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
F6 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
```

---

## Tarefas

🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada

| Fase | Tarefas | Concluídas | Estado |
|---|---|---|---|
| [F0](F0-norms.md) | B-01…B-04 | 0/4 | 🔲 |
| [F1](F1-canvas.md) | B-05…B-09 | 0/5 | 🔲 |
| [F2](F2-yaml-sync.md) | B-10…B-14 | 0/5 | 🔲 |
| [F3](F3-editor-tools.md) | B-15…B-21 | 0/7 | 🔲 |
| [F4](F4-run-flow.md) | B-22…B-26 | 0/5 | 🔲 |
| [F5](F5-mobile-flow.md) | B-27…B-30 | 0/4 | 🔲 |
| [F6](F6-e2e.md) | B-31…B-33 | 0/3 | 🔲 |
| **Total** | **B-01…B-33** | **0/33** | 🔲 |

---

## Cenários

| | Total | ⬜ | 🟡 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Matriz](scenarios.md) | 160 | 160 | 0 | 0 | 0 |

---

## Decisões

Decisão em aberto impede **começar** a fase que depende dela — ver
[decisions.md](decisions.md).

| | Total | 🔲 | 🔄 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Decisões](decisions.md) | 16 | 4 | 0 | 12 | 0 |

---

## Histórico de validação

Um registro por **ciclo**, conforme o
[Estágio 3 do protocolo](../../architecture/shared/11-validation-protocol.md#estágio-3--loop-de-correção).

| # | Data | Fase | Portão que falhou | Causa | Correção | Resultado |
|---|---|---|---|---|---|---|
| — | — | — | — | — | — | *(sem ciclos ainda)* |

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
| R-01 | licença EPL-2.0 do `elkjs` (D-02) | 🔲 aberto | — |
| R-02 | a ida e volta pela lib `yaml` reformata o texto não tocado | 🔲 aberto | — |
| R-03 | o chunk do editor engorda | 🔲 aberto | — |
| R-04 | validar a cada tecla pesa e reordena respostas | 🔲 aberto | — |
| R-05 | grafo grande lento e ilegível (D-07) | 🔲 aberto | — |
| R-06 | o plano 34 não fecha a tempo para a F4 | 🔲 aberto | — |
| R-07 | o desenho diverge entre web e app | 🔲 aberto | — |
| R-08 | canvas que só se usa com mouse | 🔲 aberto | — |
| R-09 | o contrato do plano 32 muda depois que este começar | 🔲 aberto | — |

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

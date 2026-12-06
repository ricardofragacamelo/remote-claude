# Plano 32 — Progresso

Onde estamos, e o histórico de validação. O [plano](README.md) é o contrato; **este arquivo é
o diário**. Não misture: plano que vira diário perde a função de contrato.

Os contadores abaixo são recalculados por `pnpm plan progress`, que na mesma execução atualiza
o [progresso geral](../progress.md). Não os mantenha à mão.

---

## Estado atual

**Fase corrente:** nenhuma — plano não iniciado
**Última atualização:** 2026-12-06
**Bloqueios:** a F5 espera o [plano 31 — Caixa de decisões](../31-workflow-decisions/README.md) concluído (a `OpenDecision` e a caixa). F0…F4 podem começar antes.

```
F0 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
F1 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
F2 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
F3 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
F4 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
F5 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
F6 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
F7 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
F8 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
F9 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
```

---

## Tarefas

🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada

| Fase | Tarefas | Concluídas | Estado |
|---|---|---|---|
| [F0](F0-norms.md) | B-01…B-04 | 0/4 | 🔲 |
| [F1](F1-format.md) | B-05…B-10 | 0/6 | 🔲 |
| [F2](F2-persistence.md) | B-11…B-14 | 0/4 | 🔲 |
| [F3](F3-triggers.md) | B-15…B-18 | 0/4 | 🔲 |
| [F4](F4-engine.md) | B-19…B-24 | 0/6 | 🔲 |
| [F5](F5-actions-and-controls.md) | B-25…B-30 | 0/6 | 🔲 |
| [F6](F6-exchange.md) | B-31…B-34 | 0/4 | 🔲 |
| [F7](F7-web.md) | B-35…B-39 | 0/5 | 🔲 |
| [F8](F8-mobile.md) | B-40…B-43 | 0/4 | 🔲 |
| [F9](F9-e2e.md) | B-44…B-47 | 0/4 | 🔲 |
| **Total** | **B-01…B-47** | **0/47** | 🔲 |

---

## Cenários

| | Total | ⬜ | 🟡 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Matriz](scenarios.md) | 234 | 234 | 0 | 0 | 0 |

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
| R-01 | O plano é o maior da série | 🔲 aberto | — |
| R-02 | Saída estruturada é por sessão, não por turno | 🔲 aberto | — |
| R-03 | O modelo não devolve a saída no schema | 🔲 aberto | — |
| R-04 | O 31 ainda não existe, e a `OpenDecision` pode mudar | 🔲 aberto | — |
| R-05 | Fatos da sessão disparando workflows em laço | 🔲 aberto | — |
| R-06 | Executor e controle concorrendo pela mesma execução | 🔲 aberto | — |
| R-07 | Arquivo importado hostil | 🔲 aberto | — |
| R-08 | Sessões de workflow ocupando as vagas da instalação | 🔲 aberto | — |
| R-09 | Outra sessão na mesma árvore rodando `verify` | 🔲 aberto | — |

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

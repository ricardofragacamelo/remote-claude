# Plano 33 — Progresso

Onde estamos, e o histórico de validação. O [plano](README.md) é o contrato; **este arquivo é
o diário**. Não misture: plano que vira diário perde a função de contrato.

Os contadores abaixo são recalculados por `pnpm plan progress`, que na mesma execução atualiza
o [progresso geral](../progress.md). Não os mantenha à mão.

---

## Estado atual

**Fase corrente:** nenhuma — plano não iniciado
**Última atualização:** 2026-12-08
**Bloqueios:** nenhum — os planos [31](../31-workflow-decisions/README.md) e [32](../32-workflow-engine/README.md) estão concluídos, e as decisões em aberto foram tomadas em 2026-12-08 (D-19, D-22, D-23)

```
F0 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
F1 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
F2 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
F3 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
F4 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
F5 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
```

---

## Tarefas

🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada

| Fase | Tarefas | Concluídas | Estado |
|---|---|---|---|
| [F0](F0-norms.md) | B-01…B-04 | 0/4 | 🔲 |
| [F1](F1-run-export.md) | B-05…B-11 | 0/7 | 🔲 |
| [F2](F2-run-import.md) | B-12…B-18 | 0/7 | 🔲 |
| [F3](F3-web.md) | B-19…B-23 | 0/5 | 🔲 |
| [F4](F4-mobile.md) | B-24…B-27 | 0/4 | 🔲 |
| [F5](F5-e2e.md) | B-28…B-30 | 0/3 | 🔲 |
| **Total** | **B-01…B-30** | **0/30** | 🔲 |

---

## Cenários

| | Total | ⬜ | 🟡 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Matriz](scenarios.md) | 154 | 154 | 0 | 0 | 0 |

---

## Decisões

Decisão em aberto impede **começar** a fase que depende dela — ver
[decisions.md](decisions.md).

| | Total | 🔲 | 🔄 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Decisões](decisions.md) | 23 | 0 | 0 | 23 | 0 |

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
| R-01 | O 32 entrega a persistência diferente do que este plano supõe | 🔲 aberto | conferido na B-02 |
| R-02 | Tetos escolhidos antes de existir um pacote real | 🔲 aberto | medir quando o 34 fechar |
| R-03 | Zip bomb, zip slip, link simbólico | 🔲 aberto | B-12, fixtures da B-28 |
| R-04 | Log exportado leva um segredo | ✅ aceito | aviso e trilha; filtro fora |
| R-05 | Markdown colado executa marcação do agente | 🔲 aberto | B-08 |
| R-06 | Pacote grande na memória do navegador | 🔲 aberto | depende da medida do R-02 |
| R-07 | Caixa e lembretes do 31 veem decisões importadas | 🔲 aberto | filtro no repositório, S-100, S-101 |
| R-08 | Compartilhar do app depende do manifest | 🔲 aberto | D-19, conferência com `pnpm dev:mobile` |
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

# Plano 35 — Progresso

Onde estamos, e o histórico de validação. O [plano](README.md) é o contrato; **este arquivo é
o diário**. Não misture: plano que vira diário perde a função de contrato.

Os contadores abaixo são recalculados por `pnpm plan progress`, que na mesma execução atualiza
o [progresso geral](../progress.md). Não os mantenha à mão.

---

## Estado atual

**Fase corrente:** [F1 — A porta de resposta](F1-answer-port.md)
**Última atualização:** 2026-12-12
**Bloqueios:** o plano começa com o [32 — Motor e persistência](../32-workflow-engine/README.md)
concluído (F0…F3, F5, F6) e a F4 com o [34 — Trabalho encadeado](../34-workflow-chained-work/README.md)
concluído. Nenhuma decisão em aberto: D-17 e D-25 decididas pelo usuário em 2026-12-12.

```
F0 ████████████████████ 100%   ✅ concluída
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
| [F0](F0-norms.md) | B-01…B-03 | 3/3 | ✅ |
| [F1](F1-answer-port.md) | B-04…B-08 | 0/5 | 🔲 |
| [F2](F2-fixed-answer.md) | B-09…B-12 | 0/4 | 🔲 |
| [F3](F3-responder.md) | B-13…B-16 | 0/4 | 🔲 |
| [F4](F4-profiles.md) | B-17…B-20 | 0/4 | 🔲 |
| [F5](F5-clients.md) | B-21…B-24 | 0/4 | 🔲 |
| [F6](F6-e2e.md) | B-25…B-27 | 0/3 | 🔲 |
| **Total** | **B-01…B-27** | **3/27** | 🔄 |

---

## Cenários

| | Total | ⬜ | 🟡 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Matriz](scenarios.md) | 122 | 117 | 0 | 5 | 0 |

---

## Decisões

Decisão em aberto impede **começar** a fase que depende dela — ver
[decisions.md](decisions.md).

| | Total | 🔲 | 🔄 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Decisões](decisions.md) | 27 | 0 | 0 | 27 | 0 |

---

## Histórico de validação

Um registro por **ciclo**, conforme o
[Estágio 3 do protocolo](../../architecture/shared/11-validation-protocol.md#estágio-3--loop-de-correção).

| # | Data | Fase | Portão que falhou | Causa | Correção | Resultado |
|---|---|---|---|---|---|---|
| 1 | 2026-12-12 | F0 | 2. lint | variável desestruturada sem uso no teste de contrato (S-04) | o campo é tirado com `Object.fromEntries` | 🔴 → reinício do portão 1 |
| 2 | 2026-12-12 | F0 | 7. coverage (web) | bomba de data fora do plano: `RuleDetailPanel.spec.tsx` (plano 15) encurta para "7 dias a partir de agora" uma regra que expira em 2026-12-19 — a partir de hoje, 7 dias passam do vencimento e o diálogo não aplica; falha sozinho também | o spec fixa só o `Date` em 2026-09-20 (`vi.useFakeTimers({ toFake: ['Date'] })`) | 🔴 → reinício do portão 1 |
| 3 | 2026-12-12 | F0 | — | — | — | ✅ `pnpm verify` verde (portões 1–7) |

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
| R-01 | Injeção de prompt pela pergunta, no respondedor | 🔲 aberto | — |
| R-02 | Um revisor aprova um plano ruim | 🔲 aberto | — |
| R-03 | O respondedor ocupa vaga de sessão e custa (ligado à D-17) | 🔲 aberto | D-17 decidida: teto próprio 2 + limite global, espera dentro do `respondWithin` |
| R-04 | Corrida entre o humano e o workflow no mesmo pedido | 🔲 aberto | — |
| R-05 | Laço: a pergunta do respondedor dispara outro workflow | 🔲 aberto | — |
| R-06 | O fake SDK não devolve saída estruturada (ligado à D-25) | ✅ mitigado | o gravador grava com `outputFormat` desde o 34; D-25 decidida |
| R-07 | Os perfis do 34 mudam de forma antes da F4 | 🔲 aberto | — |
| R-08 | O prazo da pergunta corre enquanto o workflow responde | 🔲 aberto | — |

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

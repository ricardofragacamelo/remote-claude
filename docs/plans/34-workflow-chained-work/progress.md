# Plano 34 — Progresso

Onde estamos, e o histórico de validação. O [plano](README.md) é o contrato; **este arquivo é
o diário**. Não misture: plano que vira diário perde a função de contrato.

Os contadores abaixo são recalculados por `pnpm plan progress`, que na mesma execução atualiza
o [progresso geral](../progress.md). Não os mantenha à mão.

---

## Estado atual

**Fase corrente:** F1 — nota de passagem e lotes
**Última atualização:** 2026-12-10
**Bloqueios:** nenhum — os planos 31 e 32 estão concluídos, e o spike da F0 fechou D-01, D-02 e D-24 (2026-12-10)

```
F0 ████████████████████ 100%   ✅ concluída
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
| [F0](F0-spike-parking.md) | B-01, B-02 | 2/2 | ✅ |
| [F1](F1-handoff-and-batches.md) | B-03…B-09 | 0/7 | 🔲 |
| [F2](F2-verify.md) | B-10…B-13 | 0/4 | 🔲 |
| [F3](F3-errors-and-remediation.md) | B-14…B-18 | 0/5 | 🔲 |
| [F4](F4-preflight-autonomy-git.md) | B-19…B-22 | 0/4 | 🔲 |
| [F5](F5-long-wait.md) | B-23…B-26 | 0/4 | 🔲 |
| [F6](F6-templates.md) | B-27…B-29 | 0/3 | 🔲 |
| [F7](F7-web.md) | B-30…B-33 | 0/4 | 🔲 |
| [F8](F8-mobile.md) | B-34…B-36 | 0/3 | 🔲 |
| [F9](F9-e2e.md) | B-37…B-40 | 0/4 | 🔲 |
| **Total** | **B-01…B-40** | **2/40** | 🔄 |

---

## Cenários

| | Total | ⬜ | 🟡 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Matriz](scenarios.md) | 226 | 222 | 0 | 4 | 0 |

---

## Decisões

Decisão em aberto impede **começar** a fase que depende dela — ver
[decisions.md](decisions.md).

| | Total | 🔲 | 🔄 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Decisões](decisions.md) | 31 | 0 | 0 | 31 | 0 |

---

## Histórico de validação

Um registro por **ciclo**, conforme o
[Estágio 3 do protocolo](../../architecture/shared/11-validation-protocol.md#estágio-3--loop-de-correção).

| # | Data | Fase | Portão que falhou | Causa | Correção | Resultado |
|---|---|---|---|---|---|---|
| 1 | 2026-12-10 | F0 | 1 — formatação | os quatro arquivos novos do spike escritos sem o Prettier | `prettier --write` | ✗ → ciclo 2 |
| 2 | 2026-12-10 | F0 | 3 — tipos | o `answered` do kit do spike tipado com `unknown`, e o `answeredWithFirstOptions` pede um registro (a complexidade do lint, vista no mesmo ciclo antes do portão, também corrigida: `readBack` e `writtenBy` extraídos, `chosenRecordings` por um `named`) | o tipo do kit corrigido | ✗ → ciclo 3 |
| 3 | 2026-12-10 | F0 | — | — | — | ✅ portões 1–7 verdes (cobertura 1502 s) |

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
| R-01 | O spike reprova o estacionamento | ✅ fechado | o spike aprovou (discovery 01 §16); D-01, D-02, D-24 ✅ |
| R-02 | O modelo não coopera com a saída estruturada | 🔲 aberto | medido pela B-40 |
| R-03 | O comando de verificação é shell no projeto do usuário | 🔲 aberto | — |
| R-04 | O log de verificação traz segredo | 🔲 aberto | — |
| R-05 | Execução longa esgota as vagas de sessão | 🔲 aberto | — |
| R-06 | Git briga com o usuário na mesma pasta | 🔲 aberto | — |
| R-07 | As fronteiras com o 31 e o 32 se movem | 🔲 aberto | reler os dois ao começar a F1 |
| R-08 | A estimativa de custo do pré-voo erra | aceito | só avisa |
| R-09 | O plano 15 está ⛔ | 🔲 aberto | avaliar e conceder regra já existem; a validade cabe no teto (D-12 ✅) |
| R-10 | O e2e é longo | 🔲 aberto | — |
| R-11 | Outra sessão na mesma árvore roda `verify` | 🔲 aberto | — |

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

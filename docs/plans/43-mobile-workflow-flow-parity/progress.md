# Plano 43 — Progresso

Onde estamos, e o histórico de validação. O [plano](README.md) é o contrato; **este arquivo é
o diário**. Não misture: plano que vira diário perde a função de contrato.

Os contadores abaixo são recalculados por `pnpm plan progress`, que na mesma execução atualiza
o [progresso geral](../progress.md). Não os mantenha à mão.

---

## Estado atual

**Fase corrente:** nenhuma — plano não iniciado
**Última atualização:** 2026-12-17
**Bloqueios:** depende do plano 42 concluído (a ordem dos planos é dependência)

```
F0 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
F1 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
F2 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
F3 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
```

---

## Tarefas

🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada

| Fase | Tarefas | Concluídas | Estado |
|---|---|---|---|
| [F0](F0-norms.md) | B-01, B-02 | 0/2 | 🔲 |
| [F1](F1-drawing.md) | B-03…B-07 | 0/5 | 🔲 |
| [F2](F2-navigation-and-layers.md) | B-08…B-11 | 0/4 | 🔲 |
| [F3](F3-e2e.md) | B-12, B-13 | 0/2 | 🔲 |
| **Total** | **B-01…B-13** | **0/13** | 🔲 |

---

## Cenários

| | Total | ⬜ | 🟡 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Matriz](scenarios.md) | 72 | 72 | 0 | 0 | 0 |

---

## Decisões

Decisão em aberto impede **começar** a fase que depende dela — ver
[decisions.md](decisions.md).

| | Total | 🔲 | 🔄 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Decisões](decisions.md) | 11 | 0 | 0 | 11 | 0 |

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
| 2026-12-17 | [D-11](decisions.md#f2--navegação-e-camadas): ajuste ao trabalho feito sem plano no mesmo dia — a folha do nó mostra também a divisão por agente das estatísticas, que o plano 42 passou a mandar (ADR-034, 42 · D-16); nada mais muda, porque o app não escolhe agente num workflow | pedido do usuário: conferir os planos não executados depois do trabalho sem plano de 2026-12-17 | D-08, B-10; S-72 novo |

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
| R-01 | o app diverge do web no que mostra | 🔲 aberto | o mapa de paridade (B-01) lista cada elemento do desenho web e o equivalente no app, e o `render-parity.json` ganha as chaves novas |
| R-02 | a linha do tempo de um lote grande trava a rolagem | 🔲 aberto | a lista é preguiçosa (`ListView.builder`) e agrupa acima de 200 linhas, como no web |
| R-03 | as cores de categoria reprovam o contraste no tema do sistema | 🔲 aberto | os tokens nascem do `ColorScheme`, com o teste de contraste nos dois temas |
| R-04 | o e2e do app fica mais lento ou intermitente | 🔲 aberto | os testes novos entram no `workflow_flow_test.dart` existente, sobre os workflows já semeados, sem esperas por tempo |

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

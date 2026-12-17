# Plano 44 — Progresso

Onde estamos, e o histórico de validação. O [plano](README.md) é o contrato; **este arquivo é
o diário**. Não misture: plano que vira diário perde a função de contrato.

Os contadores abaixo são recalculados por `pnpm plan progress`, que na mesma execução atualiza
o [progresso geral](../progress.md). Não os mantenha à mão.

---

## Estado atual

**Fase corrente:** nenhuma — plano não iniciado
**Última atualização:** 2026-12-17
**Bloqueios:** depende do plano 43 concluído (a ordem dos planos é dependência)

```
F0 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
F1 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
F2 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
F3 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
F4 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
```

---

## Tarefas

🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada

| Fase | Tarefas | Concluídas | Estado |
|---|---|---|---|
| [F0](F0-norms.md) | B-01, B-02 | 0/2 | 🔲 |
| [F1](F1-backend.md) | B-03…B-06 | 0/4 | 🔲 |
| [F2](F2-web.md) | B-07…B-10 | 0/4 | 🔲 |
| [F3](F3-app.md) | B-11, B-12 | 0/2 | 🔲 |
| [F4](F4-e2e.md) | B-13, B-14 | 0/2 | 🔲 |
| **Total** | **B-01…B-14** | **0/14** | 🔲 |

---

## Cenários

| | Total | ⬜ | 🟡 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Matriz](scenarios.md) | 92 | 92 | 0 | 0 | 0 |

---

## Decisões

Decisão em aberto impede **começar** a fase que depende dela — ver
[decisions.md](decisions.md).

| | Total | 🔲 | 🔄 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Decisões](decisions.md) | 9 | 0 | 0 | 9 | 0 |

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
| 2026-12-17 | [D-09](decisions.md#f0--normas-e-contrato): ajuste ao trabalho feito sem plano no mesmo dia — começar de um modelo pede agente, modelo e esforço, no web e no app, e os pedidos aceitam `model` e `effort` (ADR-034); a galeria abre o "Descrever o que quero" que já existe (ADR-032 e a emenda) e mantém Importar; a barra entra no `WorkflowsToolbar` existente; as etiquetas do editor ficam fora do formulário do texto (ADR-035); `/workflows/run` no `page-never-scrolls` (regra 15) | pedido do usuário: conferir os planos não executados depois do trabalho sem plano de 2026-12-17, para a próxima execução não refazer nem contradizer | [README](README.md), D-01, D-07; B-02, B-03, B-07, B-08, B-09, B-12, B-13; S-41; S-88…S-92 novos |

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
| R-01 | a busca e o filtro no servidor e no cliente divergem | 🔲 aberto | uma regra só: o filtro é do servidor (D-04), e os dois clientes só montam a consulta |
| R-02 | a etiqueta vira texto livre sem controle (variações de caixa e acento) | 🔲 aberto | etiqueta é normalizada (minúscula, sem espaço nas pontas, até 32 caracteres, até 10 por workflow), e o completar sugere as que já existem |
| R-03 | duplicar leva o estado ativo, as execuções ou os casos de teste de outro workflow | 🔲 aberto | duplicar copia só o texto da última versão como v1 inativa, e os casos de teste do plano 42 (D-05) |
| R-04 | a miniatura pesa na galeria | 🔲 aberto | o desenho do modelo é calculado uma vez por versão do produto e guardado em memória, e a miniatura é o mesmo componente de desenho só de lei |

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

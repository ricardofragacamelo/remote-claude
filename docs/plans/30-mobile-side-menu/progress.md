# Plano 30 — Progresso

Onde estamos, e o histórico de validação. O [plano](README.md) é o contrato; **este arquivo é
o diário**. Não misture: plano que vira diário perde a função de contrato.

Os contadores abaixo são recalculados por `pnpm plan progress`, que na mesma execução atualiza
o [progresso geral](../progress.md). Não os mantenha à mão.

---

## Estado atual

**Fase corrente:** F1 — E2e: B-06 entregue (conferida em 2026-12-17, [D-06](decisions.md#f1--e2e)); falta a B-07, o portão completo
**Última atualização:** 2026-12-17
**Bloqueios:** nenhum. O portão 7 caía nos testes do terminal real do backend com a máquina carregada (ciclos 2 e 3, escalado em 2026-11-30); os `pnpm verify:full` dos planos fechados depois disso passaram verdes

```
F0 ████████████████████ 100%   ✅ concluída
F1 ██████████░░░░░░░░░░  50%   🔄 em andamento
```

---

## Tarefas

🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada

| Fase | Tarefas | Concluídas | Estado |
|---|---|---|---|
| [F0](F0-menu.md) | B-01…B-05 | 5/5 | ✅ |
| [F1](F1-e2e.md) | B-06, B-07 | 1/2 | 🔄 |
| **Total** | **B-01…B-07** | **6/7** | 🔄 |

---

## Cenários

| | Total | ⬜ | 🟡 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Matriz](scenarios.md) | 21 | 1 | 0 | 20 | 0 |

---

## Decisões

Decisão em aberto impede **começar** a fase que depende dela — ver
[decisions.md](decisions.md).

| | Total | 🔲 | 🔄 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Decisões](decisions.md) | 6 | 0 | 0 | 6 | 0 |

---

## Histórico de validação

Um registro por **ciclo**, conforme o
[Estágio 3 do protocolo](../../architecture/shared/11-validation-protocol.md#estágio-3--loop-de-correção).

| # | Data | Fase | Portão que falhou | Causa | Correção | Resultado |
|---|---|---|---|---|---|---|
| 1 | 2026-11-30 | F0 | 7 — coverage (o `gates.spec.mjs` do `i18n-check`) | o par `sessions.menu.open ↔ sessionMenuOpen` do `scripts/i18n-shared.json` apontava para a chave que a B-04 tirou | o par saiu do mapa, com o motivo no `$comment` | ✅ o i18n passou; 7 caiu por outro motivo (ciclo 2) |
| 2 | 2026-11-30 | F0 | 7 — coverage (backend) | `node-pty.adapter.spec.ts` · "resizes the pty" esperou 3 s pelo `stty size` com a máquina carregada; o backend não foi tocado pelo plano, e o spec sozinho passou 3 vezes em 3 | nenhuma — instabilidade de carga | ❌ caiu de novo (ciclo 3) |
| 3 | 2026-11-30 | F0 | 7 — coverage (backend) | o mesmo `node-pty` e dois do `shell-integration.spec.ts` (S-122, S-117: uma marca a menos); load average 21–32 em 12 núcleos durante a execução, por processos fora deste plano, e todos os portões 2× mais lentos. Os specs do terminal sozinhos: 45/45, duas vezes | nenhuma — **escalado ao usuário**: três ciclos no portão 7, dois sem progresso pela mesma instabilidade | ⛔ parado |

---

## Decisões tomadas durante a execução

Decisão que altera o plano entra aqui **e** no documento normativo correspondente.

| Data | Decisão | Motivo | Afetou |
|---|---|---|---|
| 2026-11-30 | D-05 mudou: o `SideMenu` guarda que já fechou | o `isDrawerOpen` continua verdadeiro durante a animação de saída — o S-07 falhou com a ação feita duas vezes | `core/widgets/side_menu.dart` |
| 2026-12-17 | [D-06](decisions.md#f1--e2e): a B-06 já estava entregue desde o commit da F0 (o robô do menu em oito e2e do app, verdes no fechamento do plano 41); falta só a B-07. O trabalho feito sem plano no dia não muda este plano | conferência dos planos não executados depois do trabalho sem plano de 2026-12-17, pedida pelo usuário | B-06; S-19, S-20 |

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
| R-01 | Toque duplo num item tirava a tela | ✅ mitigado | D-05; S-07 no nível de widget |
| R-02 | E2e que tocavam um tooltip da barra que saiu | 🔄 em andamento | B-06 trocou todos pelo robô do menu; falta rodar no emulador |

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

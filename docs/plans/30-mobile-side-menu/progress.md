# Plano 30 — Progresso

Onde estamos, e o histórico de validação. O [plano](README.md) é o contrato; **este arquivo é
o diário**. Não misture: plano que vira diário perde a função de contrato.

Os contadores abaixo são recalculados por `pnpm plan progress`, que na mesma execução atualiza
o [progresso geral](../progress.md). Não os mantenha à mão.

---

## Estado atual

**Fase corrente:** F0 — Menu
**Última atualização:** 2026-11-30
**Bloqueios:** o portão 7 cai nos testes do terminal real do backend quando a máquina está carregada (ciclos 2 e 3); escalado ao usuário em 2026-11-30

```
F0 ████████████████████ 100%   ✅ concluída
F1 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
```

---

## Tarefas

🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada

| Fase | Tarefas | Concluídas | Estado |
|---|---|---|---|
| [F0](F0-menu.md) | B-01…B-05 | 5/5 | ✅ |
| [F1](F1-e2e.md) | B-06, B-07 | 0/2 | 🔲 |
| **Total** | **B-01…B-07** | **5/7** | 🔄 |

---

## Cenários

| | Total | ⬜ | 🟡 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Matriz](scenarios.md) | 21 | 3 | 0 | 18 | 0 |

---

## Decisões

Decisão em aberto impede **começar** a fase que depende dela — ver
[decisions.md](decisions.md).

| | Total | 🔲 | 🔄 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Decisões](decisions.md) | 5 | 0 | 0 | 5 | 0 |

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

# Plano 38 — Progresso

Onde estamos, e o histórico de validação. O [plano](README.md) é o contrato; **este arquivo é
o diário**. Não misture: plano que vira diário perde a função de contrato.

Os contadores abaixo são recalculados por `pnpm plan progress`, que na mesma execução atualiza
o [progresso geral](../progress.md). Não os mantenha à mão.

---

## Estado atual

**Fase corrente:** F4 — e2e
**Última atualização:** 2026-12-14
**Bloqueios:** nenhum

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
| [F0](F0-norms.md) | B-01…B-04 | 4/4 | ✅ |
| [F1](F1-builder-session.md) | B-05…B-07 | 3/3 | ✅ |
| [F2](F2-conversation.md) | B-08…B-11 | 4/4 | ✅ |
| [F3](F3-web-panel.md) | B-12…B-16 | 5/5 | ✅ |
| [F4](F4-e2e.md) | B-17, B-18 | 0/2 | 🔲 |
| **Total** | **B-01…B-18** | **16/18** | 🔄 |

---

## Cenários

| | Total | ⬜ | 🟡 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Matriz](scenarios.md) | 88 | 5 | 0 | 83 | 0 |

---

## Decisões

Decisão em aberto impede **começar** a fase que depende dela — ver
[decisions.md](decisions.md).

| | Total | 🔲 | 🔄 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Decisões](decisions.md) | 28 | 0 | 0 | 28 | 0 |

---

## Histórico de validação

Um registro por **ciclo**, conforme o
[Estágio 3 do protocolo](../../architecture/shared/11-validation-protocol.md#estágio-3--loop-de-correção).

| # | Data | Fase | Portão que falhou | Causa | Correção | Resultado |
|---|---|---|---|---|---|---|
| 1 | 2026-12-14 | F0 | 4 — arquitetura | `no-orphans`: o `language-guide.ts` ainda não tinha quem o importasse (a montagem do contexto é da F1) | o barril `application/workflow/builder/index.ts`, exportado pelo do `workflow` | ❌ |
| 2 | 2026-12-14 | F0 | — | — | — | ✅ `pnpm verify` exit 0 (o portão 7 em 1 769 s; o teto dele é 45 min desde o 36 · D-27) |
| 3 | 2026-12-14 | F1 | — | — | — | ✅ `pnpm verify` exit 0 (antes, nas checagens: complexidade de `launch` e `shortcutsHold`, e o clone dos dois adaptadores de sessão — o `SessionDriver` comum) |
| 4 | 2026-12-14 | F2 | 7 — cobertura | `test/unit/scripts/parking-spike.spec.mjs` (plano 34) estourou o prazo padrão de 5 s: 2 s sozinho, 9,3 s com os testes de scripts da raiz rodando ao lado das builds do portão 7 — nenhuma linha do plano 38 no caminho | o prazo próprio de 30 s no arquivo, com o motivo, como `plumbing` e `verify-run` já têm | ❌ |
| 5 | 2026-12-14 | F2 | — | — | — | ✅ `pnpm verify` exit 0 |
| 6 | 2026-12-14 | F3 | — | — | — | ✅ `pnpm verify` exit 0 |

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
| R-01 | contexto grande (esquema de ~40 KB) | 🔲 aberto | vai inteiro só no primeiro turno (D-10) |
| R-02 | o modelo inventa campo ou ação | 🔲 aberto | laço de validação (D-05) |
| R-03 | injeção por arquivo da pasta | 🔲 aberto | somente leitura; nada aplicado sem o clique |
| R-04 | motor sem saída estruturada ou somente leitura | 🔲 aberto | 409 traduzido no painel (D-14) |
| R-05 | a sessão ocupa vaga no teto | 🔲 aberto | uma conversa por aba, encerrada ao sair (D-12) |
| R-06 | o guia envelhece | 🔲 aberto | teste do guia contra o esquema (S-08) |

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

# Plano 41 — Progresso

Onde estamos, e o histórico de validação. O [plano](README.md) é o contrato; **este arquivo é
o diário**. Não misture: plano que vira diário perde a função de contrato.

Os contadores abaixo são recalculados por `pnpm plan progress`, que na mesma execução atualiza
o [progresso geral](../progress.md). Não os mantenha à mão.

---

## Estado atual

**Fase corrente:** nenhuma — plano não iniciado
**Última atualização:** 2026-12-15
**Bloqueios:** depende do plano 40 concluído (a ordem dos planos é dependência)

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
| [F1](F1-backend.md) | B-03…B-07 | 0/5 | 🔲 |
| [F2](F2-in-the-editor.md) | B-08…B-11 | 0/4 | 🔲 |
| [F3](F3-beyond-the-editor.md) | B-12…B-15 | 0/4 | 🔲 |
| [F4](F4-e2e.md) | B-16, B-17 | 0/2 | 🔲 |
| **Total** | **B-01…B-17** | **0/17** | 🔲 |

---

## Cenários

| | Total | ⬜ | 🟡 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Matriz](scenarios.md) | 94 | 94 | 0 | 0 | 0 |

---

## Decisões

Decisão em aberto impede **começar** a fase que depende dela — ver
[decisions.md](decisions.md).

| | Total | 🔲 | 🔄 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Decisões](decisions.md) | 13 | 0 | 0 | 13 | 0 |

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
| R-01 | um anexo com `@` lê um arquivo fora da pasta da conversa, ou um segredo | 🔲 aberto | o anexo passa pela mesma política de pastas das sessões (allowlist e caminho resolvido dentro da pasta) e pela lista de arquivos sensíveis d |
| R-02 | a explicação de uma falha leva dados de outra pessoa | 🔲 aberto | a conversa de uma execução só abre para o dono da execução, e o contexto leva o erro e o diagnóstico daquela execução, nunca o log inteiro |
| R-03 | a revisão vira um texto solto que ninguém lê | 🔲 aberto | os achados são estruturados (gravidade, passo, texto), aparecem na revisão da ativação e levam ao passo no editor |
| R-04 | a proposta no desenho engana sobre o que muda | 🔲 aberto | a comparação é por nome de passo e pelo corpo de cada um. Um passo renomeado aparece como removido e adicionado, e a legenda diz isso |
| R-05 | o custo de abrir uma sessão por clique (pedidos prontos, revisão) | 🔲 aberto | a conversa do editor é reaproveitada: um pedido pronto é um turno da conversa aberta, não uma sessão nova. A revisão e a falha abrem uma con |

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

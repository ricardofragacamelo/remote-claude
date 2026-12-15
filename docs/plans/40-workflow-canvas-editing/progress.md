# Plano 40 — Progresso

Onde estamos, e o histórico de validação. O [plano](README.md) é o contrato; **este arquivo é
o diário**. Não misture: plano que vira diário perde a função de contrato.

Os contadores abaixo são recalculados por `pnpm plan progress`, que na mesma execução atualiza
o [progresso geral](../progress.md). Não os mantenha à mão.

---

## Estado atual

**Fase corrente:** F2 — gestos no desenho
**Última atualização:** 2026-12-15
**Bloqueios:** depende do plano 39 concluído (a ordem dos planos é dependência)

```
F0 ████████████████████ 100%   ✅ concluída
F1 ████████████████████ 100%   ✅ concluída
F2 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
F3 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
F4 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
```

---

## Tarefas

🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada

| Fase | Tarefas | Concluídas | Estado |
|---|---|---|---|
| [F0](F0-norms.md) | B-01…B-03 | 3/3 | ✅ |
| [F1](F1-backend.md) | B-04…B-06 | 3/3 | ✅ |
| [F2](F2-canvas-gestures.md) | B-07…B-13 | 0/7 | 🔲 |
| [F3](F3-modes-and-views.md) | B-14…B-21 | 0/8 | 🔲 |
| [F4](F4-e2e.md) | B-22, B-23 | 0/2 | 🔲 |
| **Total** | **B-01…B-23** | **6/23** | 🔄 |

---

## Cenários

| | Total | ⬜ | 🟡 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Matriz](scenarios.md) | 112 | 88 | 0 | 24 | 0 |

---

## Decisões

Decisão em aberto impede **começar** a fase que depende dela — ver
[decisions.md](decisions.md).

| | Total | 🔲 | 🔄 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Decisões](decisions.md) | 18 | 0 | 0 | 18 | 0 |

---

## Histórico de validação

Um registro por **ciclo**, conforme o
[Estágio 3 do protocolo](../../architecture/shared/11-validation-protocol.md#estágio-3--loop-de-correção).

| # | Data | Fase | Portão que falhou | Causa | Correção | Resultado |
|---|---|---|---|---|---|---|
| 1 | 2026-12-15 | F0, F1 | — | — | — | ✅ `pnpm verify` exit 0 (o portão 7 em 1 877 s) |

---

## Decisões tomadas durante a execução

Decisão que altera o plano entra aqui **e** no documento normativo correspondente.

| Data | Decisão | Motivo | Afetou |
|---|---|---|---|
| 2026-12-15 | F0 e F1 fecham juntas, num `pnpm verify` só | o contrato da F0 declara `GET /workflow-patterns`, e a checagem de rotas reprova enquanto o controller da F1 não existe | F0, F1 |
| 2026-12-15 | as posições das notas no **grafo** são inteiras; no texto continuam `number` | o gerador de contrato não aceita `number`, e as posições dos nós no grafo já são inteiras (arredondadas pelo backend) | B-02, S-06 |
| 2026-12-15 | a nota repetida é aviso sem correção, e a posição que não é número é erro de esquema ([D-18](decisions.md#f1--backend)) | o ajv recusa `.nan` como `number`; tirar um item de lista não é correção de campo | B-06, S-22, S-23 |
| 2026-12-15 | o contexto `workflowEditor` liga pelo foco (`useFocusKeyContext`), não pela montagem | os contextos de antes eram por montagem; o do editor vale só com o foco no canvas ou na paleta (D-03) | B-03, S-09 |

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
| R-01 | um gesto reescreve linhas que não são dele (comentários, aspas, ordem) | 🔲 aberto | cada gesto é uma operação de `workflow-document.ts`, que só troca as linhas de que trata; os testes comparam byte a byte o resto do texto |
| R-02 | colar de outro workflow traz um `next` para um passo que não existe | 🔲 aberto | a colagem renomeia o que colide e corta as ligações para fora do que foi copiado; o passo colado nunca aponta para um nome inexistente |
| R-03 | o histórico com rótulo diverge do desfazer do editor de texto | 🔲 aberto | o histórico é uma camada de rótulos sobre a pilha do próprio modelo; voltar a um ponto é desfazer N vezes, nunca restaurar um texto guardado |
| R-04 | exportar imagem pesa no pacote do editor | 🔲 aberto | a biblioteca de imagem é carregada sob demanda, e o orçamento do `editor-bundle` é medido na B-19 |
| R-05 | as notas e a direção quebram o desenho de um texto antigo | 🔲 aberto | as duas são opcionais, e o backend ignora no `layout` toda chave que não é nome de passo |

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

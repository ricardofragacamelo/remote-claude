# Plano 29 — Fontes externas de marketplace — Progresso

Onde estamos, e o histórico de validação. O [plano](README.md) é o contrato; **este arquivo é
o diário**. Não misture: plano que vira diário perde a função de contrato.

Os contadores abaixo são recalculados por `pnpm plan progress`, que na mesma execução atualiza
o [progresso geral](../progress.md). Não os mantenha à mão.

---

## Estado atual

**Fase corrente:** nenhuma — **plano concluído em 2026-11-29**, com as 11 tarefas e os 49 cenários cobertos; F0…F3 implementadas juntas e validadas por um `pnpm verify:full` só ([D-13](decisions.md)), verde no ciclo 7 do histórico de validação abaixo
**Última atualização:** 2026-11-29
**Bloqueios:** nenhum

```
F0 ████████████████████ 100%   ✅ concluída
F1 ████████████████████ 100%   ✅ concluída
F2 ████████████████████ 100%   ✅ concluída
F3 ████████████████████ 100%   ✅ concluída
```

---

## Tarefas

🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada

| Fase | Tarefas | Concluídas | Estado |
|---|---|---|---|
| [F0](F0-contract.md) | B-01, B-02 | 2/2 | ✅ |
| [F1](F1-backend.md) | B-03…B-07 | 5/5 | ✅ |
| [F2](F2-web.md) | B-08, B-09 | 2/2 | ✅ |
| [F3](F3-e2e.md) | B-10, B-11 | 2/2 | ✅ |
| **Total** | **B-01…B-11** | **11/11** | ✅ |

---

## Cenários

| | Total | ⬜ | 🟡 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Matriz](scenarios.md) | 49 | 0 | 0 | 49 | 0 |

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
| 1 | 2026-11-29 | F3 (`test:e2e plugin-marketplace`, antes do `verify:full`) | e2e | os três testes paravam no seletor de marketplace: o `getByLabel('Marketplace', exact)` não casa, porque o Chromium soma ao nome do `<select>` dentro do `<label>` o texto da opção escolhida | o spec acha o `select` pelo começo do texto do `label`, como o `claude-settings.spec.ts` já fazia | ✅ 3/3 |
| 2 | 2026-11-29 | plano (`verify:full`) | 1 — formatação | `test/unit/scripts/e2e-marketplace.spec.mjs` editado depois da última passada do prettier (a raiz válida do teste da allowlist) | prettier no arquivo; `pnpm format:check` limpo | reinício do portão 1 |
| 3 | 2026-11-29 | plano (`verify:full`) | 3 — tipos | `scripts/lib/e2e-marketplace.mjs` e o teste dele sem os tipos JSDoc que o `checkJs` da raiz exige (parâmetros `any` implícitos, `parsed.data` possivelmente indefinido) | JSDoc nos parâmetros e retornos; `pnpm typecheck` limpo | reinício do portão 1 |
| 4 | 2026-11-29 | plano (`verify:full`) | 4 — arquitetura | ciclo de import: `external-git-checkout.ts` pegava o tipo `GitCommand` de `git-marketplace-plugin-source.ts`, que importa o checkout | `GitCommand` e `runGit` num módulo próprio, `git-command.ts`, reexportados pela fonte do marketplace; `lint:arch` sem violação | reinício do portão 1 |
| 5 | 2026-11-29 | plano (`verify:full`) | 6 — unit (`env-example.spec.mjs`) | o fixture do e2e lia `RC_E2E_MARKETPLACE_EXTERNAL_*` direto de `process.env`, e toda leitura direta tem de estar no `.env.example` — essas são do `e2e/.env` gerado, não da configuração | o marketplace vira um grupo opcional do `E2eEnvironment` (`e2e/fixtures/environment.ts`), lido como o da pilha de limites | reinício do portão 1 |
| 6 | 2026-11-29 | plano (`verify:full`) | 6 — unit (web, `claude-engine-help.spec.ts`) | a ajuda dos plugins ganhou a entrada `claude-plugin-sources` (B-09), e o teste que lista as entradas da seção não | o teste lista as três e prova o conteúdo da nova (commit exato, nunca executa, `RC_PLUGIN_SOURCE_SCHEMES`), em `en` e `pt-BR`; a suíte unitária web inteira, 3 769, verde antes de reiniciar | reinício do portão 1 |
| 7 | 2026-11-29 | plano (`verify:full`) | — | ✅ `pnpm verify:full` verde (onze portões): unit — raiz 1 527, backend 7 256, web 3 769 —; integração 135 + 2 279 + 1 + 2 189; e2e web 251 passaram, o `plugin-marketplace` incluído | — | plano pronto |

---

## Decisões tomadas durante a execução

Decisão que altera o plano entra aqui **e** no documento normativo correspondente.

| Data | Decisão | Motivo | Afetou |
|---|---|---|---|
| 2026-11-29 | D-09…D-12 — `ref` torto não instala, `.git` da busca removido, caminho absoluto recusado, `swap` que falha limpa o que preparou | achados escrevendo os testes (o agente da F1) e lendo o S-38 | B-03, B-04, B-07 |
| 2026-11-29 | D-13 — um `verify:full` para as quatro fases | as fases correram em paralelo | fechamento |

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
| R-01 | Repositório de terceiro grande demais para o teto de tempo | 🔲 aberto | D-07: 60 s, e falha limpa |
| R-02 | Repositório externo anda sem o catálogo andar | ✅ aceito | D-03: o catálogo fixa o `sha` e é a fonte da verdade |
| R-03 | URL do catálogo abrindo transporte local ou injetando opção no `git` | 🔲 aberto | D-04; S-25…S-33 |
| R-04 | `sha` publicado que o servidor não serve mais | 🔲 aberto | S-20 |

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

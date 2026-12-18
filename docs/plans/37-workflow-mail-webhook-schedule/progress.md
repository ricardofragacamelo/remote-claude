# Plano 37 — Progresso

Onde estamos, e o histórico de validação. O [plano](README.md) é o contrato; **este arquivo é
o diário**. Não misture: plano que vira diário perde a função de contrato.

Os contadores abaixo são recalculados por `pnpm plan progress`, que na mesma execução atualiza
o [progresso geral](../progress.md). Não os mantenha à mão.

---

## Estado atual

**Fase corrente:** F0 concluída em 2026-12-18 (`pnpm verify` verde no ciclo 1); a próxima é a F1 — Email (F1, F2 e F3 dependem só da F0)
**Última atualização:** 2026-12-18
**Bloqueios:** nenhum. Dependia do [plano 32](../32-workflow-engine/README.md) e do
[plano 33](../33-workflow-run-exchange/README.md), os dois concluídos; as decisões em aberto foram
respondidas pelo usuário em 2026-12-18 — ver [decisions.md](decisions.md).

```
F0 ████████████████████ 100%   ✅ concluída
F1 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
F2 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
F3 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
F4 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
F5 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
```

---

## Tarefas

🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada

| Fase | Tarefas | Concluídas | Estado |
|---|---|---|---|
| [F0](F0-norms.md) | B-01…B-03 | 3/3 | ✅ |
| [F1](F1-mail.md) | B-04…B-07 | 0/4 | 🔲 |
| [F2](F2-webhook.md) | B-08…B-10 | 0/3 | 🔲 |
| [F3](F3-schedule.md) | B-11…B-14 | 0/4 | 🔲 |
| [F4](F4-clients.md) | B-15…B-17 | 0/3 | 🔲 |
| [F5](F5-e2e.md) | B-18…B-20 | 0/3 | 🔲 |
| **Total** | **B-01…B-20** | **3/20** | 🔄 |

---

## Cenários

| | Total | ⬜ | 🟡 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Matriz](scenarios.md) | 127 | 123 | 0 | 4 | 0 |

---

## Decisões

Decisão em aberto impede **começar** a fase que depende dela — ver
[decisions.md](decisions.md).

| | Total | 🔲 | 🔄 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Decisões](decisions.md) | 26 | 0 | 0 | 26 | 0 |

---

## Histórico de validação

Um registro por **ciclo**, conforme o
[Estágio 3 do protocolo](../../architecture/shared/11-validation-protocol.md#estágio-3--loop-de-correção).

| # | Data | Fase | Portão que falhou | Causa | Correção | Resultado |
|---|---|---|---|---|---|---|
| 1 | 2026-12-18 | F0 | — | — | — | ✅ `pnpm verify` verde de primeira (portões 1-7; cobertura: 481 arquivos no limiar, 99,1 % das linhas) |

---

## Decisões tomadas durante a execução

Decisão que altera o plano entra aqui **e** no documento normativo correspondente.

| Data | Decisão | Motivo | Afetou |
|---|---|---|---|
| 2026-12-17 | [D-22](decisions.md#f0--normas-e-contrato): ajuste ao trabalho feito sem plano no mesmo dia — variáveis novas também na tela de configuração (ADR-033, regras 13 e 14), o SMTP editado em "Variáveis de ambiente", nenhuma interface nova de agenda (o editor já tem o construtor de cron e o fuso, ADR-035), os formulários das ações pelo catálogo, as seções novas no `page-never-scrolls` (regra 15); a [D-13](decisions.md#f3--agendamento) passa a recomendar o fuso opcional | pedido do usuário: conferir os planos não executados depois do trabalho sem plano de 2026-12-17, para a próxima execução não refazer nem contradizer | [README](README.md), B-02, B-03, B-11, B-12, B-15, B-16, B-18, B-19; S-04, S-69; S-115…S-117 novos |
| 2026-12-18 | As 13 decisões em aberto respondidas pelo usuário, e a [D-23](decisions.md#f1--email) nova. Contra a recomendação: email em HTML sanitizado com parte em texto e a execução no corpo e anexada (D-08, D-23); um reenvio da entrega incerta com o mesmo `Message-ID`/`Idempotency-Key` (D-16); endereço privado vale se listado, com conexão no IP resolvido e sem o campo `private` (D-10); redirecionamento seguido dentro da allowlist, até 3 saltos (D-11); o corpo completo da resposta como saída, até o teto, como campo de conteúdo (D-12) | pedido do usuário: fechar os gaps do plano em perguntas interativas | [README](README.md) (escopo, R-01, R-03, R-10 e R-11 novos), B-02, B-03, B-05, B-06, B-08, B-09, B-10, B-15, B-18; S-26, S-30, S-41, S-50, S-51, S-53, S-55, S-58, S-63, S-64, S-95, S-105, S-108; S-118…S-127 novos |
| 2026-12-18 | F0: [D-24](decisions.md#f0--normas-e-contrato) (o que o 32 oferece e como cada fase encaixa), [D-25](decisions.md#f0--normas-e-contrato) (o contrato: `http/` em vez de `responses/`, `x-route` com a rota, cabeçalhos como lista de nomes, o bloco `schedule` opcional com a mudança `rescheduled`, `deliveryFailed` em `params`, `method` `POST`·`PUT`, `includeContent` no `webhook.call`), [D-26](decisions.md#f0--normas-e-contrato) (a `url` do webhook como tipo de campo novo na F4), [D-27](decisions.md#f0--normas-e-contrato) (as variáveis entram já, como `unread`, e cada fase as liga com o consumidor; o intervalo do agendamento no grupo Workflows), [D-28](decisions.md#f1--email) (o idioma do disparo e da ativação, gravados na F1). A ADR-031 estava livre e foi usada | a F0 confere o 32 antes de emendar (R-06), e fixa o contrato e as variáveis para F1, F2 e F3 correrem em paralelo | [README](README.md) (árvore, R-06), B-02, B-03, B-06, B-13, B-16; S-03, S-04; notas em F1…F4 |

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
| R-06 | Dependência do plano 32 | ✅ mitigado | Conferido em 2026-12-18, na B-01: o registro de ações (`WorkflowActionRegistry`), o disparo idempotente (`WorkflowTriggers.onFact` → `WorkflowAdmission.admit`, chave de `workflow_trigger_keys`) e o gancho de ativação (`WorkflowActivations`) existem; o registro de validadores por ação, a visita no `ActionContext` e o idioma gravado não — [D-24](decisions.md#f0--normas-e-contrato), [D-28](decisions.md#f1--email) |
| R-08 | Idioma do email numa execução sem cliente | 🔲 aberto | O 32 não grava o idioma (`workflow_runs.locale` sempre `null`, sem coluna na ativação): a F1 grava os dois ([D-28](decisions.md#f1--email)) |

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

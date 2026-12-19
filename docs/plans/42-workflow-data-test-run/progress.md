# Plano 42 — Progresso

Onde estamos, e o histórico de validação. O [plano](README.md) é o contrato; **este arquivo é
o diário**. Não misture: plano que vira diário perde a função de contrato.

Os contadores abaixo são recalculados por `pnpm plan progress`, que na mesma execução atualiza
o [progresso geral](../progress.md). Não os mantenha à mão.

---

## Estado atual

**Fase corrente:** nenhuma — plano não iniciado
**Última atualização:** 2026-12-19
**Bloqueios:** nenhum — os planos 40 e 41 estão concluídos e as 17 decisões tomadas; pode começar pela F0

```
F0 ░░░░░░░░░░░░░░░░░░░░   0%   🔲 não iniciada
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
| [F0](F0-norms.md) | B-01, B-02 | 0/2 | 🔲 |
| [F1](F1-backend-test.md) | B-03…B-06 | 0/4 | 🔲 |
| [F2](F2-backend-run.md) | B-07, B-08 | 0/2 | 🔲 |
| [F3](F3-web-data-test.md) | B-09…B-14 | 0/6 | 🔲 |
| [F4](F4-web-run-versions.md) | B-15…B-22 | 0/8 | 🔲 |
| [F5](F5-e2e.md) | B-23, B-24 | 0/2 | 🔲 |
| **Total** | **B-01…B-24** | **0/24** | 🔲 |

---

## Cenários

| | Total | ⬜ | 🟡 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Matriz](scenarios.md) | 151 | 151 | 0 | 0 | 0 |

---

## Decisões

Decisão em aberto impede **começar** a fase que depende dela — ver
[decisions.md](decisions.md).

| | Total | 🔲 | 🔄 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Decisões](decisions.md) | 17 | 0 | 0 | 17 | 0 |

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
| 2026-12-17 | [D-16](decisions.md#f0--normas-e-contrato): ajuste ao trabalho feito sem plano no mesmo dia — o completar e o "Inserir um valor" que já existem nos campos (ADR-035) passam a ler o escopo do backend, sem um segundo inseridor; o passo da execução grava o agente efetivo, as estatísticas se dividem por agente e a estimativa usa só o histórico do agente de hoje (ADR-034); o painel Permissões mostra agente, modelo e esforço; as vistas novas no `page-never-scrolls` (regra 15) | pedido do usuário: conferir os planos não executados depois do trabalho sem plano de 2026-12-17, para a próxima execução não refazer nem contradizer | [README](README.md), D-06, D-07, D-10, D-12; B-02, B-07, B-09, B-10, B-16, B-17, B-18, B-23; S-135…S-139 novos |
| 2026-12-19 | [D-17](decisions.md#f0--normas-e-contrato): as lacunas depois do plano 37 e da conferência do código, respondidas pelo usuário — a `workflow_activations` reusada (já existe desde a `0041`); email, webhook e agendamento no painel Permissões e na revisão da ativação; a falha simulada de uma entrega pergunta a remediação; o grupo Disparo no escopo; Executar sempre manual; filtros de versão e gatilho nas estatísticas; quatro avisos novos; `testCases` opcional na exportação | o plano foi escrito antes do 37 entrar no código; perguntas ao usuário | D-01, D-03, D-04, D-05, D-06, D-07, D-08, D-11, D-12; B-01…B-08, B-15…B-18, B-20; S-140…S-151 novos |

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
| R-01 | o rascunho no navegador guarda algo que não devia, ou volta por cima de uma versão nova | 🔲 aberto | o rascunho guarda só o texto do workflow, por usuário e workflow, com a versão de base. Se a base não é mais a última, ele é oferecido com o |
| R-02 | as estatísticas por passo pesam no banco | 🔲 aberto | uma consulta agregada sobre as últimas N execuções terminadas (N ≤ 50), com índice por workflow e nome de passo, medida no teste de integraç |
| R-03 | voltar à versão anterior ativa uma versão que ninguém revisou | 🔲 aberto | o clique abre a revisão da ativação dessa versão (diff e permissões), e só a confirmação ativa |
| R-04 | simular falha no dry-run se confunde com uma falha de verdade | 🔲 aberto | o resultado do dry-run marca o passo como "falha simulada", com a marca própria no desenho |
| R-05 | a estimativa de custo parece uma promessa | 🔲 aberto | ela vem como faixa ("entre X e Y, pelas últimas N execuções"), diz quantos passos ficaram sem histórico e nunca aparece sem execuções anteri |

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

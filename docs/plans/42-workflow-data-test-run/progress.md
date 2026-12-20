# Plano 42 — Progresso

Onde estamos, e o histórico de validação. O [plano](README.md) é o contrato; **este arquivo é
o diário**. Não misture: plano que vira diário perde a função de contrato.

Os contadores abaixo são recalculados por `pnpm plan progress`, que na mesma execução atualiza
o [progresso geral](../progress.md). Não os mantenha à mão.

---

## Estado atual

**Fase corrente:** — plano concluído em 2026-12-20 (`pnpm verify:full` verde no ciclo 8 e `pnpm test:e2e:mobile` 70/70)
**Última atualização:** 2026-12-20
**Bloqueios:** nenhum

```
F0 ████████████████████ 100%   ✅ concluída
F1 ████████████████████ 100%   ✅ concluída
F2 ████████████████████ 100%   ✅ concluída
F3 ████████████████████ 100%   ✅ concluída
F4 ████████████████████ 100%   ✅ concluída
F5 ████████████████████ 100%   ✅ concluída
```

---

## Tarefas

🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada

| Fase | Tarefas | Concluídas | Estado |
|---|---|---|---|
| [F0](F0-norms.md) | B-01, B-02 | 2/2 | ✅ |
| [F1](F1-backend-test.md) | B-03…B-06 | 4/4 | ✅ |
| [F2](F2-backend-run.md) | B-07, B-08 | 2/2 | ✅ |
| [F3](F3-web-data-test.md) | B-09…B-14 | 6/6 | ✅ |
| [F4](F4-web-run-versions.md) | B-15…B-22 | 8/8 | ✅ |
| [F5](F5-e2e.md) | B-23, B-24 | 2/2 | ✅ |
| **Total** | **B-01…B-24** | **24/24** | ✅ |

---

## Cenários

| | Total | ⬜ | 🟡 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Matriz](scenarios.md) | 151 | 0 | 0 | 151 | 0 |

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
| 1 | 2026-12-19 | F0–F2 | 7 (cobertura) — o backend parou num teste | `workflows.migration.spec.ts` (S-44 do plano 32) lista as tabelas `workflow_*` e não conhecia a `workflow_test_cases` da `0060` | a tabela entra na lista do teste | vermelho → reinício do portão 1 |
| 2 | 2026-12-19 | F0–F2 | 7 (cobertura) — funções de `workflows.schema.ts` em 87,9 % | a tabela `workflow_test_cases` acrescentou callbacks do Drizzle que nenhum teste lia, e o arquivo já passava raspando com as tabelas dos planos 34 e 37 | o spec do schema lê a tabela nova, o índice das estatísticas, a coluna do agente e as tabelas de lotes, entregas e agendamentos | vermelho → reinício do portão 1 |
| 3 | 2026-12-19 | F0–F2 | — | — | — | `pnpm verify` verde (portões 1–7; cobertura 1 836 s): F0, F1 e F2 fechadas |
| 4 | 2026-12-19 | F3 | — | — | — | `pnpm verify` verde no primeiro ciclo (portões 1–7; cobertura 1 814 s): F3 fechada |
| 5 | 2026-12-19 | F4 | — | — | — | `pnpm verify` verde no primeiro ciclo (portões 1–7; cobertura 1 841 s): F4 fechada |
| 6 | 2026-12-19 | F5 | 9 (e2e) — 356 passaram, 2 falharam | S-221 (plano 32): a prévia da importação diz "Valid · 1 warning(s)" desde os avisos de boas práticas; S-107 (plano 40): a lista do "+" virada para cima cobria o botão, e a soltura do clique escolhia o primeiro item | o S-221 aceita os avisos; a lista se ancora na caixa inteira do "+" (D-26) — os dois specs verdes sozinhos | vermelho → reinício do portão 1 |
| 7 | 2026-12-19 | F5 | 9 (e2e) — 369 passaram, 1 falhou | S-228 (plano 32) achou cinco execuções "Say hello": o S-139 semeava o `say-hello` e o executava, e as execuções ficam depois que o workflow é apagado | o workflow semeado do S-139 tem nome próprio ("Never scrolls"); `page-never-scrolls` e `workflow-engine` verdes juntos, na ordem do portão | vermelho → reinício do portão 1 |
| 8 | 2026-12-19 | F5 | — | — | — | `pnpm verify:full` verde (portões 1–11; cobertura 1 961 s, integração 1 159 s, e2e 370 passaram em 1 354 s) |
| 9 | 2026-12-20 | F5 | — | — | — | `pnpm test:e2e:mobile` 70/70 (a primeira tentativa caiu com a sessão; a stack, o emulador e os arquivos dela removidos antes de rodar de novo): plano concluído |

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

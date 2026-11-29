# Plano 16 — Progresso

Onde estamos, e o histórico de validação. O [plano](README.md) é o contrato; **este arquivo é
o diário**. Não misture: plano que vira diário perde a função de contrato.

Os contadores abaixo são recalculados por `pnpm plan progress`, que na mesma execução atualiza
o [progresso geral](../progress.md). Não os mantenha à mão.

---

## Estado atual

**Fase corrente:** nenhuma — **plano concluído em 2026-11-29**, com as 33 tarefas e os 123 cenários cobertos; o `pnpm verify:full` de fechamento saiu verde no ciclo 12 do histórico de validação abaixo
**Última atualização:** 2026-11-29
**Bloqueios:** nenhum — o [28](../28-agent-neutral-core/README.md), o [27](../27-conversation-losses/README.md) e o [06](../06-workbench/README.md) estão concluídos ([D-16](decisions.md#d-16--ajuste-às-diretivas-do-plano-28)) e as decisões estão todas tomadas (2026-11-29); a F0 pode começar

```
F0 ████████████████████ 100%   ✅ concluída
F1 ████████████████████ 100%   ✅ concluída
F2 ████████████████████ 100%   ✅ concluída
F3 ████████████████████ 100%   ✅ concluída
F4 ████████████████████ 100%   ✅ concluída
```

---

## Tarefas

🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada

| Fase | Tarefas | Concluídas | Estado |
|---|---|---|---|
| [F0](F0-contract.md) | B-01…B-04 | 4/4 | ✅ |
| [F1](F1-usage-backend.md) | B-06…B-13 | 8/8 | ✅ |
| [F2](F2-usage-screen.md) | B-05, B-14…B-22 | 10/10 | ✅ |
| [F3](F3-budgets.md) | B-23…B-29 | 7/7 | ✅ |
| [F4](F4-e2e.md) | B-30…B-33 | 4/4 | ✅ |
| **Total** | **B-01…B-33** | **33/33** | ✅ |

---

## Cenários

| | Total | ⬜ | 🟡 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Matriz](scenarios.md) | 123 | 0 | 0 | 123 | 0 |

---

## Decisões

Decisão em aberto impede **começar** a fase que depende dela — ver
[decisions.md](decisions.md).

| | Total | 🔲 | 🔄 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Decisões](decisions.md) | 38 | 0 | 0 | 38 | 0 |

---

## Histórico de validação

Um registro por **ciclo**, conforme o
[Estágio 3 do protocolo](../../architecture/shared/11-validation-protocol.md#estágio-3--loop-de-correção).

| # | Data | Fase | Portão que falhou | Causa | Correção | Resultado |
|---|---|---|---|---|---|---|
| 1 | 2026-11-29 | F0 | 2 — lint | complexidade acima de 10 em `modelOf` (`engine-baseline.ts`), `turnDelta` e em dois callbacks de teste (cada `?.`/`??` conta) | extraídos `storedCostOf`/`storedBasisOf`, `exactDeltas` e auxiliares de teste | reinício do portão 1 |
| 2 | 2026-11-29 | F0 | 5 — duplicação | `recordOf` repetido no anel do Claude; colunas de `usage_budgets` na mesma ordem das de `permission_rules`; escopo do orçamento repetido no alerta | `recordOf` exportado de `turn-delta.ts` sobre o `isRecord` do domínio; colunas reordenadas; o alerta passa a levar o orçamento inteiro (`budget: UsageBudget`) | reinício do portão 1 |
| 3 | 2026-11-29 | F0 | 7 — cobertura (integração dentro do portão) | o teste de idempotência da `0036` reaplicava a `0036` depois de todas as migrações, e a `0037` acrescenta tipos que a `0036` não conhece | o teste da `0036` aplica só até ela; "todo tipo que o domínio conhece" foi para o teste da migração mais recente (`0037`) | reinício do portão 1 |
| 4 | 2026-11-29 | F0 | 7 — cobertura | `usage.schema.ts` abaixo de 90 %: as duas `.references(() => …)` nunca são chamadas (a migração SQL é o schema de registro) | referências tiradas do schema Drizzle; a chave estrangeira continua na `0037` | reinício do portão 1 |
| 5 | 2026-11-29 | F0 | — | — | — | ✅ `pnpm verify` verde (1…7); `pnpm docs:check` verde |
| 6 | 2026-11-29 | F1+F2 (D-31) | 7 — cobertura | `usage.controller.ts` com 76,9 % de ramos: os testes HTTP sempre mandavam os mesmos filtros, e os `?? null` dos opcionais nunca caíam no lado nulo | teste unitário do controller com consultas mínimas e completas (100 % nas quatro dimensões) | reinício do portão 1 |
| 7 | 2026-11-29 | F1+F2 | 1 — formatação | o teste novo foi formatado de dentro de `backend/`, sem a configuração da raiz | `prettier --write` pela raiz | reinício do portão 1 |
| 8 | 2026-11-29 | F1+F2 | 7 — cobertura (integração dos scripts) | `run-e2e-local.spec.mjs`: o `compose up` efêmero não subiu Postgres e Keycloak sob a carga do portão; isolado, o mesmo spec passa 8/8 | nenhuma mudança de código — instabilidade de infraestrutura | reinício do portão 1 |
| 9 | 2026-11-29 | F1+F2 | — | — | — | ✅ `pnpm verify` verde (1…7) |
| 10 | 2026-11-29 | F3 | — | — | — | ✅ `pnpm verify` verde (1…7) no primeiro ciclo; o defeito do `PATCH` sem unidade (D-38) foi achado e corrigido pelos testes antes do portão |
| 11 | 2026-11-29 | plano (`verify:full`) | 8 — integração | a carga de 100 001 turnos do teste de teto do CSV (S-51) estourou o `statement_timeout` do pool sob a carga do portão (no portão 7 tinha passado) | a carga em massa dos testes roda numa transação com `SET LOCAL statement_timeout = 0`, como a do teste de volume do S-44 | reinício do portão 1 |
| 12 | 2026-11-29 | plano (`verify:full`) | — | ✅ `pnpm verify:full` verde (onze portões): integração 135 + 2 266 + 1 + 2 178 testes, e2e web 248 passaram sem flaky | — | plano pronto |
| 13 | 2026-11-29 | plano (`test:e2e:mobile`, fora do `verify:full`) | e2e do app | 45 de 48: 22·S-128/S-129 (a R-12 do plano 13 — o teste procurava o texto do aviso que o app recolhe numa linha desde `c067fa2`) e S-61 do `vertical_slice` (o item "Diagnóstico deste telefone" saiu do que a lista construiu entre a rolagem e o toque, com as verificações ainda chegando); o 05·S-79 passou | os dois testes corrigidos: o `live_history` confere a linha e o texto na folha que ela abre; o `vertical_slice` rola e toca de novo até a tela abrir. Nada do plano 16 envolvido | ✅ suíte inteira 48/48, o S-79 incluído, sem sonda |

---

## Decisões tomadas durante a execução

Decisão que altera o plano entra aqui **e** no documento normativo correspondente.

| Data | Decisão | Motivo | Afetou |
|---|---|---|---|
| 2026-10-10 | [D-16](decisions.md#d-16--ajuste-às-diretivas-do-plano-28): o plano nasce sobre o núcleo neutro do 28 — conversa `{ engine, id }`, `usage` canônico, `outcome` do 27, limites da conta e assinatura na extensão `engines/claude/`, orçamento em US$ só com `cost: 'usd'` | pedido do usuário: ajustar os planos não executados às diretivas do [plano 28](../28-agent-neutral-core/README.md) (isolamento, regras pelo dialeto, contrato canônico) | README (dependências, árvore), B-02…B-07, B-11, B-15, B-19, B-21…B-23, B-26; D-01, D-02, D-09 (texto); S-15, S-23, S-43, S-54, S-70, S-83, S-92. 2026-10-10 (revisão dos gaps do 28): `reasoningTokens?` e `webSearches?` no `usage` canônico (28 · D-17), o corte condicional não vale; rotas com tipo em `packages/contracts/schema/http/` (28 · D-09) — README (árvore), D-16, B-03, B-04, B-06 |
| 2026-11-29 | [D-17…D-25](decisions.md#f0--contrato), na execução da F0: S-07 medido nas fixtures reais já gravadas, sem gravação nova; o uso por modelo sai do adapter por callback, fora do contrato WS; a B-05 vai para a F2; os schemas HTTP entram com os controllers; razões como porcentagens inteiras; `seen_at` no lugar de `usage_alert_views` | o usuário pediu o plano inteiro sem intervenção | B-02, B-03, B-04, B-05 (movida para a F2), S-06 (com a B-05), colunas `tokens_*` da `0037` (o `neutral:check` recusa os nomes da API da Anthropic, `input_tokens`/`output_tokens`) |
| 2026-11-29 | D-01…D-15 decididas — treze pela recomendação; [D-07](decisions.md#d-07--retenção) em 90 dias (default `90` de `RC_USAGE_RETENTION_DAYS`, não 400) e [D-09](decisions.md#d-09--limites-de-uso-da-conta-fonte-transporte-e-quem-vê) revista: duas fontes (`rate_limit_event` + API experimental, como já implementado) e estado persistido em `claude_rate_limits` | resposta do usuário às decisões em aberto, uma a uma | decisions.md (tabelas e notas de D-02, D-07, D-09); B-11 (texto das fontes); B-12 herda o default pela D-07 |

---

## Escopo reduzido ou adiado

Tirar coisa do escopo é decisão legítima; **omitir que tirou, não**.

| Data | O que saiu | Por quê | Para onde foi |
|---|---|---|---|
| 2026-11-29 | o aviso, na tela de orçamentos, de que a pasta de um orçamento saiu da allowlist (parte final da [D-15](decisions.md#d-15--orçamento-de-pasta-alcance-e-convivência)) | o web não tem uma consulta barata da allowlist por orçamento; o orçamento continua contando o histórico, como a D-15 manda — só o aviso não aparece | pendência para um plano que exponha a allowlist por pasta ao cliente |
| 2026-11-29 | os filtros da aba de orçamentos (escopo, estado) na URL | ficam no estado da tela para não mudar o contrato de busca da F2; a aba em si está na URL | sem destino — reavaliar se alguém pedir o link de um filtro |
| 2026-11-29 | o nome da pasta no toast do alerta de um orçamento de pasta | o catálogo de notificações só aceita `period`, `threshold`, `spent`, `limit` (a pasta é texto do usuário guardado no histórico de notificações) | sem destino |
| 2026-11-29 | a medição do bundle antes e depois da rota `/usage` (pedida pela D-11) | a D-26 trocou o Recharts pelo SVG próprio — nenhuma dependência nova entra no bundle, e a rota é carregada sob demanda | sem destino |
| 2026-10-10 | tokens de pensamento e buscas web por turno (condicional: só saem se o `usage` canônico do 28 · F4 não os tiver) | o núcleo grava só as categorias do `usage` canônico ([D-16](decisions.md#d-16--ajuste-às-diretivas-do-plano-28)) | voltam como colunas anuláveis quando o `usage` canônico ganhar a categoria. 2026-10-10: não vale — o 28 · D-17 pôs `reasoningTokens?` e `webSearches?` no `usage` canônico |

---

## Riscos — acompanhamento

Riscos do [plano](README.md#riscos-e-decisões-em-aberto).

| # | Risco | Estado | Observação |
|---|---|---|---|
| R-01 | Custo publicado hoje a partir do segundo turno é o acumulado | 🔲 aberto | corrigido na B-07; o plano 08 recebe nota (ver abaixo) |
| R-02 | Semântica de `modelUsage`/`total_cost_usd` muda entre versões do SDK | 🔲 aberto | fixtures reais na B-02; S-07 quebra primeiro |
| R-03 | Orçamento é limite suave e pode surpreender quem espera teto rígido | 🔲 aberto | ajuda e recusa explicam; teto por sessão continua ([D-12](decisions.md#d-12--o-que-acontece-quando-o-orçamento-estoura)) |
| R-04 | Agregação na leitura fica lenta com o volume | 🔲 aberto | medir na B-09 (S-44) |
| R-05 | Uso por pasta revela atividade de outra pessoa | 🔲 aberto | S-40…S-43, S-119 |
| R-06 | Falha ao gravar uso faz o orçamento contar menos | 🔲 aberto | admissão fecha com orçamento bloqueante (S-104) |
| R-07 | Primeiro turno após fork de conversa externa sem custo separável | 🔲 aberto | gravado como custo desconhecido (S-22) |
| R-08 | F2 e F3 dependem da moldura, navegação, notificações e status bar do plano 06 | 🔲 aberto | F0 e F1 podem andar antes |

### Notas a outros planos (registradas aqui, não editadas lá)

- **Plano 08:** o `turn.completed.costUsd` que ele soma para o custo da sessão passa a ser o do turno
  (B-07). Antes da B-07, somar os `costUsd` de uma sessão conta os turnos anteriores de novo.
- **Plano 05:** a exposição do `rate_limit_event`, atribuída a ele no ciclo 26 do plano 01, é feita
  por este plano na B-11, sem evento WS novo.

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

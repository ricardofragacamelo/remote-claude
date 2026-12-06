# Plano 14 — Progresso

Onde estamos, e o histórico de validação. O [plano](README.md) é o contrato; **este arquivo é
o diário**. Não misture: plano que vira diário perde a função de contrato.

Os contadores abaixo são recalculados por `pnpm plan progress`, que na mesma execução atualiza
o [progresso geral](../progress.md). Não os mantenha à mão.

---

## Estado atual

**Fase corrente:** nenhuma — plano concluído em 2026-12-06 (F0…F2 em 2026-12-05, F3 e F4 em 2026-12-06); `pnpm verify:full` verde nos onze portões, 264/264 no e2e web; `pnpm test:e2e:mobile` verde à parte, 49/49 (a primeira execução foi interrompida com a sessão e deixou emulador e stack órfãos, removidos antes da segunda)
**Última atualização:** 2026-12-06
**Bloqueios:** nenhum. As dependências (planos 03, 06 e 28) estão concluídas, e as decisões D-01…D-14 foram respondidas em 2026-12-05.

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
| [F0](F0-contract.md) | B-01…B-06 | 6/6 | ✅ |
| [F1](F1-trail-backend.md) | B-07…B-15 | 9/9 | ✅ |
| [F2](F2-trail-screen.md) | B-16…B-25 | 10/10 | ✅ |
| [F3](F3-events-and-export.md) | B-26…B-34 | 9/9 | ✅ |
| [F4](F4-e2e.md) | B-35…B-38 | 4/4 | ✅ |
| **Total** | **B-01…B-38** | **38/38** | ✅ |

---

## Cenários

| | Total | ⬜ | 🟡 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Matriz](scenarios.md) | 162 | 0 | 0 | 162 | 0 |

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
| 1 | 2026-12-05 | F0 | 7 — cobertura | `node-pty.adapter.spec.ts` ("resizes the pty… `stty size`") esgotou o prazo de 3 s do próprio `waitFor`, com a máquina cheia do resto da cobertura — passa 3/3 sozinho; nada da F0 | o prazo padrão do `waitFor` daquele spec foi a 10 s: é um poll, e o prazo só pesa quando algo está errado | reinício do portão 1 — verde nos 7 portões (cobertura em 1292 s) |
| 2 | 2026-12-05 | F1 | 7 — cobertura | `drizzle-audit-invocation.reader.spec.ts`: o `INSERT … generate_series` de 60 mil linhas passou dos 10 s do `statement_timeout` do pool (57014) com a cobertura inteira dividindo o banco — o mesmo padrão já registrado no plano 15 | as inserções da fixture grande vão em lotes de 10 mil linhas | reinício do portão 1 |
| 3 | 2026-12-05 | F1 | 7 — cobertura | oito arquivos novos abaixo de 90 % em ramos ou funções: filtros por ferramenta, `toolUseId` e `ruleId` e a busca na ordenação por duração sem teste, a paginação que retoma dentro das invocações sem chave, e ramos defensivos que nunca acontecem (o agregado sem linha, o `min` nulo de um grupo) | testes para cada caso real; os ramos impossíveis saíram do código em vez de ganhar teste | reinício do portão 1 |
| 4 | 2026-12-05 | F1 | 7 — cobertura | `push.flow.spec.ts` (S-61), que não foi tocado, esperou o push por 2 s com a suíte inteira sob cobertura e desistiu; sozinho, passa três vezes em três | o teto padrão do `waitFor` dos testes de integração sobe para 10 s — a espera termina quando o fato acontece, então só um teste que falha leva mais | reinício do portão 1 |
| 5 | 2026-12-05 | F2 | 5 — duplicação | catorze clones novos: dentro da tela (as células de cabeçalho, o botão da linha, os chips, a leitura do detalhe no painel e na página, as duas consultas de uma visão), contra telas parecidas (os imports do serviço do log e do desfazer, os comandos dos aparelhos, o chip de filtro das regras, a rota do assistente de regra, o esquema do `diag.logs.reset`) e entre os dois gravadores da trilha | cada repetição virou uma peça só (`COLUMNS`, `RowButton`, `Chip`, `InvocationReading`, `firstWhere`, `AuditItemFrame`, `AUDIT_COMMANDS`, `AuditNotifier`); o que só se parecia por acaso mudou de forma | reinício do portão 1 |
| 6 | 2026-12-05 | F2 | 7 — cobertura | `drizzle-audit-trail.reader.spec.ts` (S-28, do plano 03): o `INSERT … generate_series` de 40 mil linhas passou dos 10 s do `statement_timeout` com a suíte inteira sob cobertura — o mesmo padrão do ciclo 2, agora mais caro com o índice de trigramas da F1 | a fixture grande também vai em lotes de 10 mil linhas | reinício do portão 1 |
| 7 | 2026-12-05 | F2 | 7 — cobertura | `useAuditDetail.ts` a 75 % em ramos (o `id` nulo que só o painel antigo passava) e `shared/lib/local-input.ts` a 85 %, que só o formulário apagado da trilha antiga exercitava | o hook recebe sempre um id; `localInputOf` ganhou o próprio teste de unidade | reinício do portão 1 |
| 8 | 2026-12-06 | F2 | 7 — cobertura | `session-changes.spec.ts` (S-118 do plano 08), não tocado, falhou uma vez sob a suíte inteira; sozinho passa três vezes em três — o mesmo teste já registrado como não determinístico (vinte leituras HTTP reais contra quarenta reescritas concorrentes, sem margem ajustável) | nenhuma mudança de código | reinício do portão 1 |
| 9 | 2026-12-06 | F2 | 7 — cobertura | `shared/components/markdown/Markdown.tsx`, não tocado, a 87,5 % em ramos — a oscilação já conhecida desse arquivo; a cobertura do web rodada sozinha passou inteira (6036 testes, nenhum limiar abaixo) | nenhuma mudança de código | reinício do portão 1 |
| 10 | 2026-12-06 | F2 | 7 — cobertura | de novo `Markdown.tsx` a 87,5 % (28/32 ramos): os três ramos perdidos são o primeiro `if` de `Anchor` e de `Image` e o da imagem relativa. Os testes que os cobrem existem e passam; rodados sozinhos, com as specs que carregam o arquivo por `lazy()`, dão 96,87 % — a perda só aparece na suíte inteira | a escolha por tipo de URL saiu de dentro de `Anchor` e `Image` (que só rodam para um texto com link ou imagem) para uma tabela montada uma vez por host no `Markdown`, que todo render chama: os dois ficam sem ramo; 20 ramos no arquivo, 95 % sozinho | reinício do portão 1 |
| 11 | 2026-12-06 | F3 | 3 — tipos | o teste da raiz que compara os tipos de fato do domínio com o registro do web (S-05) deixava sem tipo o parâmetro do seu `read` — o `tsc` da raiz confere os `.mjs` pelo JSDoc | `@param {string}` no JSDoc | reinício do portão 1 |
| 12 | 2026-12-06 | F3 | 7 — cobertura | o portão de segredos (`gitleaks` sobre o histórico) leu como chave de API a chave de idempotência inventada `key-12345678` do teste das visões salvas (S-103), já no commit da F2 | o valor exato entra na lista de permissão do `.gitleaks.toml`, comentado | reinício do portão 1 |
| 13 | 2026-12-06 | F4 (`verify:full`) | 7 — cobertura | o teste da raiz que roda `pnpm plan progress` sobre todos os planos (`cli.spec.mjs`) reprovou: com 38/38 tarefas e 162/162 cenários, o plano conta como concluído, e o histórico do progresso geral não tinha a linha "Plano 14 … concluído" | a linha entra no histórico | reinício do portão 1 |
| 14 | 2026-12-06 | F4 (`verify:full`) | 8 — integração | `shell-integration.spec.ts` (plano 12, S-118), não tocado: um zsh de verdade não respondeu dentro dos 5 s da espera do próprio teste com a suíte de integração inteira rodando; sozinho, passa três vezes em três | o teto da espera sobe para 15 s — ela termina quando a saída aparece | reinício do portão 1 |
| 15 | 2026-12-06 | F4 (`verify:full`) | 7 — cobertura | de novo `session-changes.spec.ts` (S-118 do plano 08), o teste não determinístico do ciclo 8: uma das vinte leituras concorrentes rejeitou, e o `allSettled` só dizia "rejected". Seis cópias em paralelo, sozinhas, passaram as seis | a asserção passa a dizer o motivo da leitura que falhou, para a próxima vez não ser cega; nenhuma outra mudança | reinício do portão 1 |

---

## Decisões tomadas durante a execução

Decisão que altera o plano entra aqui **e** no documento normativo correspondente.

| Data | Decisão | Motivo | Afetou |
|---|---|---|---|
| 2026-10-10 | O plano nasce sobre o núcleo neutro do [plano 28](../28-agent-neutral-core/README.md): o que é do Claude no adapter `engines/claude/`, a conversa como `engine` + `conversation_id`, a ferramenta pelo `kind`/`label`/`subject`, o diff e o alcance da regra pelo backend, `{agent}` no texto ([D-15](decisions.md#d-15--o-núcleo-neutro-do-plano-28)). 2026-10-10 (revisão dos gaps do 28): a regra é a da gramática canônica, e a parte que casou vem do domínio de `permission`, não do `RuleDialect`; os kinds de extensão são `engine.*`, com o motor no payload, nunca `claude.*`; as rotas novas nascem em `packages/contracts/schema/http/` | pedido do usuário: ajustar os planos não executados às diretivas de isolamento, de regras e de canonicidade do 28 | README (dependência, rastreio, árvore); B-01…B-03, B-06…B-10, B-12, B-16…B-21, B-25…B-29, B-31, B-34; D-04, D-08, D-09, D-13; S-21, S-41, S-52, S-65, S-72…S-75, S-112, S-123, S-124, S-131. Na revisão: [28 · D-09, D-10, D-11, D-18](../28-agent-neutral-core/decisions.md#f5--permissão-pelo-dialeto) contra a recomendação que o ajuste supôs; README (dependência, rastreio, árvore); B-03, B-06, B-26, B-29; D-15; S-124; nasce S-152 |
| 2026-12-05 | B-14 medida antes de escolher o índice: 100 mil linhas realistas, tabela 53 MB e índice de trigramas 16 MB; termo raro 2,5 ms pelo índice, termo comum 0,6 ms pelo índice do dono ([D-21](decisions.md#decididas-na-execução)) | a D-08 mandava medir antes | B-14 |
| 2026-12-05 | As 14 decisões em aberto (D-01…D-14) respondidas pelo usuário: onze seguem a recomendação; três não — a D-06 grava também o IP de quem respondeu (mostrado no detalhe), a D-11 ordena por duração, `kind`, pasta e momento ascendente (keyset `(chave, seq)` sob teto de `seq`, sem reabrir a D-06 do 03), a D-12 troca a consulta de 15 s por um stream WebSocket de trilha | pedido do usuário | B-09, B-10, B-13, B-19, B-24, B-25, B-30; README (a ordenação sai do fora de escopo); S-24, S-107, S-108 reescritos e S-153…S-162 novos; a B-24 vira mudança de contrato nas três pontas |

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
| R-01 | A migration toca a tabela mais protegida do produto | 🔲 aberto | só colunas anuláveis sem default, nenhum `UPDATE`, triggers intactas; S-14…S-16 |
| R-02 | O desfecho pode vazar conteúdo (`tool_response`, `stderr`) | 🔲 aberto | grava só status, duração e código; S-10 planta um segredo |
| R-03 | A exportação é superfície nova de vazamento | 🔲 aberto | ADR antes da task (B-30), teto, CSV neutralizado, exportação auditada |
| R-04 | Agregação sobre tabela que só cresce | 🔲 aberto | plano de execução com 100 mil linhas (S-36, S-67); medição da busca registrada aqui na B-14 |
| R-05 | Tentação de copiar o título da conversa para o banco | 🔲 aberto | lido na hora pelo `transcript`; `lint:arch` reprova (S-26) |
| R-06 | "Não concluiu" dito para tool que ainda roda | 🔲 aberto | estado da sessão viva perguntado na hora (D-05); S-32 |
| R-07 | Planos 06, 08, 15 e 17 escritos em paralelo | 🔲 aberto | cada vínculo tem caminho que funciona sem o outro plano; a moldura do 06 é dependência da F2 |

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

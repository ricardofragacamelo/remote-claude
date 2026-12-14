# F0 — Normas, ADR e contrato

Plano: [38 — Assistente de construção de workflow](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** planos 35 e 36 concluídos, e das decisões da [F0](decisions.md#f0--normas-adr-e-contrato), todas decididas.
**Entrega:** as decisões numa ADR, as normas que dizem como a sessão de construção abre e o que ela
recebe, o contrato nas três pontas, e o guia da linguagem que o prompt leva.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-01 — ADR-032 ✅

A **ADR-032** em [00-decisions](../../architecture/shared/00-decisions.md): o assistente roda no agente
local por uma sessão de origem `builder` (D-01, D-06), somente leitura na pasta escolhida, sem os
servidores MCP da pessoa e sem disparar gatilho; a saída estruturada `{reply, yaml}` (D-09); o laço
de validação do backend no lugar de uma ferramenta do produto, e por que (ADR-018, D-04, D-05); nada
entra no texto sem o clique (D-02); a conversa em memória (D-07).

### B-02 — Normas emendadas ✅

- [backend/04-engine-integration](../../architecture/backend/04-engine-integration.md): a origem
  `builder`, o que ela não recebe (MCP, gatilho), a montagem do contexto e o laço.
- [12-engines](../../architecture/shared/12-engines.md): o assistente exige `structuredOutput` e
  `readOnly`, como o respondedor.
- [web/03-ui-system](../../architecture/web/03-ui-system.md): o painel "Assistente" do editor e a
  proposta com diff.

### B-03 — Contrato ✅

Esquemas em `packages/contracts`: o corpo de abrir (`workspace`, `model` opcional, `locale`), o de
turno (`prompt`, `yaml`), a conversa (estado, rodada, turnos, propostas com `valid`, erros e
grafo), e a origem `builder` em `session.started` (nenhum frame novo, D-08). Tipos gerados no
backend, no web e no app (`protocol.g.dart`); [05-websocket-protocol](../../architecture/shared/05-websocket-protocol.md)
e o teste de contrato da raiz atualizados. Os códigos novos (`WORKFLOW_BUILDER_NOT_FOUND`,
`WORKFLOW_BUILDER_BUSY`, `WORKFLOW_BUILDER_ENDED`, `WORKFLOW_BUILDER_OUTPUT_INVALID`) no catálogo
de erros e nas traduções. Os envelopes HTTP com `x-route` entram na F2, com as rotas — o portão de
contrato recusa um `x-route` que nenhuma rota registra (D-18); o corpo das rotas é conferido pelo zod do
backend (`workflow-builder.dto.ts`), que recusa campo a mais e `locale` desconhecido, o que o guard
gerado não faz (D-19).

### B-04 — O guia da linguagem ✅

`backend/src/application/workflow/builder/language-guide.ts`: o que um workflow é, os gatilhos, as
ações, os templates, as condições, os limites, o que nunca entra (aprovar ferramenta) e que salvar não
ativa — com um exemplo completo. Neutro de motor. O teste lê o esquema e falha quando um gatilho, uma
ação ou um operador não aparece no guia, e quando o exemplo não valida.

---

## Cenários cobertos

S-01…S-11.

---

## Critério de conclusão

```bash
pnpm verify
```

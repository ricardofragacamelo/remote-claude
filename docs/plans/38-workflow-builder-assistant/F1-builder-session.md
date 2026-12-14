# F1 — A sessão de construção

Plano: [38 — Assistente de construção de workflow](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F0](F0-norms.md).
**Entrega:** o backend abre, para um dono e um workflow, uma sessão somente leitura na pasta escolhida,
com a saída estruturada do assistente, que não recebe MCP nem dispara gatilho, e sabe montar o
contexto que a primeira mensagem e as seguintes levam.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-05 — A origem `builder` ✅

`SessionStarter` ganha `{ kind: 'builder', workflowId }` (o dono é o da sessão — D-17). Os fatos de uma sessão `builder`
não entram no casamento de gatilhos; a composição de servidores MCP a pula; a lista de sessões ao vivo
e o `session.started` levam a origem.

### B-06 — A abertura ✅

A porta `BuilderSessions` (`application/workflow/builder/ports`) e o adaptador sobre o
`StartSessionUseCase`: modo `readOnly`, política `rulesOnly`, a pasta resolvida pelo
`WorkspaceResolver`, o modelo escolhido ou os padrões, o esquema `{reply, yaml}`. Exige
`structuredOutput` e `readOnly` antes de abrir (D-14). As recusas de sempre (pasta, modelo, teto)
chegam com os códigos de sempre.

### B-07 — O contexto ✅

`builder-context.ts`: o primeiro turno junta as instruções, o guia (B-04), o esquema, o catálogo de
ações, os modelos do produto renderizados com os parâmetros padrão, os modelos do motor, os perfis de
autonomia, o texto atual e os erros dele, a língua da resposta e o pedido, delimitado; os seguintes, o
pedido e — se a pessoa mexeu — o texto e os erros (D-10). Determinístico; com teto de tamanho medido.

---

## Cenários cobertos

S-12…S-31.

---

## Critério de conclusão

```bash
pnpm verify
```

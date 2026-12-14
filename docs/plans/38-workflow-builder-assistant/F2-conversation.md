# F2 — A conversa

Plano: [38 — Assistente de construção de workflow](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F1](F1-builder-session.md).
**Entrega:** as rotas da conversa, o laço que corrige a proposta antes de mostrá-la, o andamento
legível a cada instante e o fim, a concorrência e os limites.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-08 — Casos de uso e rotas ✅

`builder-conversations.ts` (as conversas vivas, em memória, por id) e `builder.use-cases.ts`:
`POST /workflow-builder/conversations`, `POST …/:id/turns` (`202`), `GET …/:id`,
`DELETE …/:id` (`204`, idempotente), no `workflow-builder.controller.ts`. O dono é conferido em
cada rota. A resposta estruturada vira turno; a saída inválida vira turno `failed`. Log `debug` de
cada borda, sem o texto.

### B-09 — O laço de validação ✅

A proposta passa pelo `WorkflowValidator`; com erros, a mesma sessão recebe os erros e o pedido do
texto completo corrigido, até 3 rodadas (D-05); a válida chega com o grafo; a última inválida chega
marcada, com os erros.

### B-10 — O andamento ✅

O `GET` da conversa diz a cada instante o estado (`idle`, `thinking`, `fixing`, `ready`, `ended`), a
rodada e os turnos; cada mudança de estado é logada; o web lê por polling enquanto ela pensa (D-08).

### B-11 — Fim, concorrência e limites ✅

Turno durante outro é `409 WORKFLOW_BUILDER_BUSY`; a sessão que termina leva a conversa a `ended`;
encerrar durante `thinking` descarta a resposta tardia; o erro do motor vira turno `failed`
traduzível; abrir, encerrar e as rodadas na trilha de auditoria, sem texto.

---

## Cenários cobertos

S-32…S-60.

---

## Critério de conclusão

```bash
pnpm verify
```

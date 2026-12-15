# F0 — Normas, contrato e desenho

Plano: [39 — Editor de workflow redesenhado e o assistente ao vivo](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** planos 36 e 38 concluídos, e das decisões da [F0](decisions.md#f0--normas-contrato-e-desenho), todas decididas.
**Entrega:** as normas que dizem como o editor se dispõe e como o assistente conversa ao vivo, o
contrato nas três pontas, o `kind` `answer` e os tokens de categoria.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-01 — Normas emendadas ✅

- [web/03 · Editor de workflow e fluxo](../../architecture/web/03-ui-system.md#editor-de-workflow-e-fluxo):
  a disposição nova (D-02…D-06, D-14, D-15), o esboço (D-08), os problemas com ajuda e correção
  (D-17…D-19) e o assistente como coluna ao vivo (D-10…D-13); a moldura `fill` em
  [Moldura de tela](../../architecture/web/03-ui-system.md#moldura-de-tela) (D-03).
- [00-decisions](../../architecture/shared/00-decisions.md): a ADR-029 emendada (texto com erro de
  esquema se desenha pelo esboço) e a ADR-032 emendada (o andamento pelo WebSocket, que substitui o
  polling do 38 · D-08).

### B-02 — Contrato ✅

Esquemas em `packages/contracts`:

- o *watch* do assistente: os comandos `workflowBuilder.watch { conversationId }` e
  `workflowBuilder.unwatch { watchId }`, a resposta `workflowBuilder.watching { watchId, conversation }`
  e o evento `workflowBuilder.changed { watchId, conversation }` (D-10);
- `sent` (inteiro ≥ 0) em cada turno da conversa (D-11);
- `sketch` (booleano) no grafo (D-08);
- `starter` (texto YAML, até 4 000) em cada ação do catálogo (D-07);
- `fix` opcional em cada problema da validação: `{ kind: addField | removeField | setFormat, path,
  field, value }` (D-18).

Tipos gerados no backend, no web e no app (`protocol.g.dart`);
[05-websocket-protocol](../../architecture/shared/05-websocket-protocol.md) e o teste de contrato da
raiz (a lista de frames) atualizados.

### B-03 — O `kind` `answer` ✅

[12-engines](../../architecture/shared/12-engines.md) e [05-websocket-protocol](../../architecture/shared/05-websocket-protocol.md):
o `kind` canônico `answer`, a resposta estruturada da sessão, com o rótulo traduzível do núcleo; o
app e o web desenham a linha compacta (D-12).

### B-04 — Os tokens de categoria ✅

Os seis tokens `--flow-*` em `globals.css`, nos dois temas, com o teste que já confere que toda
variável existe nos dois e um teste novo de contraste AA de cada um sobre o cartão e sobre o fundo
(D-09). [web/03 · O sistema visual](../../architecture/web/03-ui-system.md#o-sistema-visual) cita os
tokens.

---

## Critério de conclusão da fase

```bash
pnpm verify
```

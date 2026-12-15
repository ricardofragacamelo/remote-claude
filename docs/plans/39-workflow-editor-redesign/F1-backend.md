# F1 — Backend

Plano: [39 — Editor de workflow redesenhado e o assistente ao vivo](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** F0.
**Entrega:** o desenho de um texto com erro, os passos que nascem válidos, as correções certas, o
*watch* do assistente e a resposta estruturada com o `kind` próprio.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-05 — O esboço e as correções ✅

No `WorkflowValidator` (`application/workflow/validate-workflow.ts`): quando o esquema reprova, o
**esboço** (D-08) — cada passo com erro recebe um corpo neutro que passa, mantidos nome, ação, `next`
e os alvos que são nomes; o topo que falta recebe o padrão; o esboço é construído e projetado como
grafo com `sketch: true`, e os nós voltam com o tipo da ação original. Se o esboço não passa, sem
grafo. O resultado da validação continua `valid: false`, com os mesmos erros.

Na mesma passada, cada problema ganha o `fix` quando a correção é certa (D-18): `missingField` de um
passo cuja ação o catálogo tem e cujo `starter` traz o campo → `addField` com o valor do `starter`;
`missingField` de topo (`name`, `trigger`, `steps`) → `addField` com o padrão; `unknownField` →
`removeField`; `format` errado → `setFormat`. Nada mais.

### B-06 — Os passos que nascem válidos ✅

O `starter` de cada ação do catálogo (`GET /workflow-actions`), num lugar só do domínio do
workflow, ao lado do catálogo: o corpo YAML mínimo e válido (D-07). Um teste monta um workflow com
cada `starter` e o passa pelo validador inteiro (esquema e semântica): nenhum erro.

### B-07 — O *watch* do assistente ✅

`adapter/inbound/ws/workflow/`: o *hub* do assistente no molde do `WorkflowWatchHub` — `watch` só
da conversa do próprio usuário (a de outro é `WORKFLOW_BUILDER_NOT_FOUND`, sem dizer que existe), a
resposta com a conversa inteira, o evento `changed` a cada mudança que o `BuilderObserver` vê, o
`unwatch` e o fim do *watch* quando a conexão cai. Cada turno conta os prompts que mandou à sessão
(`sent`, D-11). Log `debug` de cada entrada e saída, sem o texto do pedido nem do workflow.

### B-08 — A resposta estruturada como `answer` ✅

Em `engines/claude/`: a ferramenta da resposta estruturada passa a `kind: 'answer'`, com o rótulo do
núcleo; as gravações de sessão que a têm são regeneradas ou ajustadas; o teste do classificador
confere a ausência de nome de motor no rótulo.

---

## Critério de conclusão da fase

```bash
pnpm verify
```

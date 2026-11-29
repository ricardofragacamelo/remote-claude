# F3 — E2e

Plano: [29 — Fontes externas de marketplace](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F2](F2-web.md).
**Entrega:** o primeiro e2e de marketplace do produto — um repositório local como marketplace, um
segundo como fonte externa, uma entrada não suportada — e o `pnpm verify:full` que fecha o plano.

**Decisões que bloqueiam:** nenhuma — ver [decisions.md](decisions.md#f3--e2e).

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-10 — O marketplace na pilha de e2e ✅

A pilha efêmera (`scripts/lib/stack.mjs`) cria, antes do backend subir, dois repositórios git locais
— o marketplace e o repositório externo — e os declara no arquivo da allowlist da execução, com
`RC_PLUGIN_SOURCE_SCHEMES=https,file` só nela: rede nenhuma, como os testes de integração do B-47.
Os caminhos e commits vão para o `e2e/.env` da execução, para o spec ler.

### B-11 — O spec ✅

`e2e/specs/plugin-marketplace.spec.ts`, cenários em `e2e/scenarios/plugin-marketplace.json`: navegar o
marketplace, ver a origem de cada entrada, instalar a externa vendo repositório e commit no diálogo,
vê-la na lista de plugins, e a não suportada desabilitada com o porquê. Depois, o
`pnpm verify:full` do plano.

---

## Cenários cobertos

S-46…S-49.

---

## Critério de conclusão

```bash
pnpm verify:full
```

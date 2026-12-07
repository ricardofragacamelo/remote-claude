# F2 — Persistência

Plano: [32 — Workflow: motor e persistência](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F1](F1-format.md). Das decisões da [F2](decisions.md#f2--persistência): D-11…D-15
(todas ✅).
**Entrega:** workflows, versões, ativações e execuções no banco; cada transição de execução numa
transação; as rotas de definição, versão, ativação, validação e interruptor global.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-11 — Tabelas e migration ✅

Migration nova e versionada em `backend/src/infrastructure/database/migrations/` (o próximo número
da sequência — hoje a última é `0039_audit_saved_views.sql`), schema Drizzle em
`backend/src/infrastructure/database/schema/workflow.schema.ts`, exportado pelo `index.ts`:

| Tabela | O que guarda |
|---|---|
| `workflows` | `id`, `user_id`, `name` (da versão mais recente), `active_version` (ou nulo), `created_at`, `deleted_at` |
| `workflow_versions` | `workflow_id` (**anulável**: a versão avulsa de uma execução importada, que o 33 grava, não pertence a workflow nenhum), `number`, `source` (o YAML inteiro), `content_hash`, `format`, `parsed` (`jsonb`), `valid`, `errors` (`jsonb`), `origin` (`editor`·`import`·`template`·`restore`), `imported_file_name`, `created_at`, `created_by`. Único `(workflow_id, number)` |
| `workflow_activations` | versão, `activated_at`/`by`, `deactivated_at`, `reason` |
| `workflow_runs` | `id`, `user_id`, `workflow_id`, `version`, `origin` (`native`; o `imported` entra no 33), gatilho (`jsonb`), `status` (`CHECK` com os estados do §8.3), `position` (`jsonb`), `depth`, `parent_run_id`, `inputs`, `limits` efetivos, custo (`amount`, `unit`), `summary`, `locale` (o idioma de quem disparou, ou o gravado na ativação quando o disparo não tem cliente — o texto que o backend gera sem ninguém olhando, como o email do 37), `started_at`, `finished_at`, `row_version` |
| `workflow_run_steps` | `run_id`, `seq`, `step`, `item_index`, `visit`, `attempt`, `status`, horários, custo, `session_id`, `conversation` (`{ engine, id }`), `prompt`, `output` (`jsonb`), `error` (`jsonb`, a forma do §11.3) |
| `workflow_remediations` | `run_id`, o erro (`step_seq`), `action`, `text`, `by`, `from`, `at`, `outcome` |
| `workflow_run_decisions` | o vínculo com a decisão do 31: `decision_id`, `run_id`, `step_seq`, `step`, `item_index` ([D-13](decisions.md#f2--persistência)) |
| `workflow_trigger_keys` | único `(workflow_id, event_id)` |
| `workflow_waits` | `run_id`, o que espera (`turn`·`close`·`decision`·`time`·`capacity`·`run`), a referência, `until` |
| `workflow_settings` | `user_id`, `paused` ([D-15](decisions.md#f2--persistência)) |
| `workflow_held_triggers` | a fila da pausa ([D-18](decisions.md#f3--gatilhos)): `id`, `user_id`, `workflow_id`, `event_id`, o fato (`jsonb`), `manual` (quem disparou, e os `inputs`), `received_at`, `expires_at`. Único `(workflow_id, event_id)`; cascata ao apagar o workflow |
| `workflow_run_logs` | `run_id`, `name` (`check-3-1`), `content` (compactado), `original_size`, `truncated` — **vazia neste plano**: quem escreve é o 34 (`verify`, `diagnose`, com o teto da proposta D-36), quem lê é o 33 (pacote) ([D-14](decisions.md#f2--persistência)) |

Os logs entram só como tabela vazia, com o repositório e a remoção em cascata ([D-14](decisions.md#f2--persistência)); a origem `imported` e os
campos de importação de execução entram no 33. A tabela `session_origins` ganha `origin_kind`,
`workflow_run_id`, `item_index` e `depth` — o uso é da [B-16](F3-triggers.md#b-16--a-origem-da-sessão-).

### B-12 — Workflows e versões ✅

Portas `WorkflowRepository` em `application/workflow/ports/`, adapter Drizzle em
`adapter/outbound/persistence/workflow/`, no molde dos de `usage/` (com `runLogged` do
`query-logging.ts`):

- **versão imutável**: não existe `update` de versão; salvar cria a próxima, numa transação que lê a
  mais recente com trava de linha (S-47, S-50);
- **mesmo conteúdo não cria versão** (hash igual ao da mais recente — S-48);
- `If-Match` com o número da versão lida; diferente é `412 WORKFLOW_CHANGED` com o diff
  ([D-03](decisions.md#f0--normas-e-contrato), S-49); ausente, `428` (S-51);
- apagar é lógico enquanto uma execução usa uma versão dele (S-52).

### B-13 — Execuções no banco ✅

`WorkflowRunRepository`: **uma transição é um método**, que grava numa transação o estado, a
posição, o custo, a linha nova de `workflow_run_steps` (com o próximo `seq`) e, quando há, a espera
e a remediação (S-53, S-54). Concorrência por `row_version` (S-56). A chave de gatilho é gravada na
mesma transação que cria a execução (S-57) — é o que torna o disparo idempotente
(proposta §8.2, passo 3).

### B-14 — Casos de uso e rotas de definição ✅

Em `application/workflow/`: criar (pelo texto), salvar versão, listar, ler, versões, validar,
ativar, desativar, apagar, interruptor global. Rotas em `adapter/inbound/http/workflow/`, com o
contrato da [B-03](F0-norms.md#b-03--o-contrato-rest-e-ws-):

- `GET /workflows` · `GET /workflows/:id` · `POST /workflows` · `PUT /workflows/:id` ·
  `DELETE /workflows/:id`;
- `GET /workflows/:id/versions` · `GET /workflows/:id/versions/:n`;
- `POST /workflows/:id/activation { version, contentHash }` · `DELETE …/activation`: ativar
  confere que o hash é o daquela versão (`409 WORKFLOW_ACTIVATION_STALE`, S-61) e que ela é válida
  (`409 WORKFLOW_INVALID`, S-62); a ativação entra no histórico (S-60);
- `POST /workflows/validate`;
- `PUT /workflows/pause { paused }`; despausar devolve quantos disparos da fila vão rodar, e o
  esvaziamento é da [B-18](F3-triggers.md#b-18--a-admissão-).

Restaurar uma versão (`POST …/versions/:n/restore`) é da UI do 36, mas a rota é trivial sobre o
salvar e entra aqui, com o mesmo teste de "mesmo conteúdo não cria versão".

Workflow de outra pessoa responde `404` (S-59), como as outras rotas de recurso por usuário.

Testes: integration com o Postgres de teste para B-11…B-14 (S-44…S-66).

---

## Cenários cobertos

S-44…S-66.

---

## Critério de conclusão

```bash
pnpm verify
```

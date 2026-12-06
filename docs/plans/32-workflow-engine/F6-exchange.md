# F6 — Troca

Plano: [32 — Workflow: motor e persistência](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F5](F5-actions-and-controls.md). Das decisões da [F6](decisions.md#f6--troca):
D-28…D-31 (todas ✅).
**Entrega:** o registro de uma execução sai como texto no formato `run@1` (a aba Texto); workflows
saem como `.yaml` ou `.zip`, para o aparelho ou para uma pasta permitida, e entram por upload,
texto colado ou arquivo de uma pasta, com pré-visualização, destino escolhido e revalidação — e
nunca ativos.

A troca de **execuções** (exportar o pacote, o Markdown, várias; importar como histórico) é do
[plano 33](../33-workflow-run-exchange/README.md), que reusa o codec desta fase.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-31 — O codec do `run@1` 🔲

Porta `WorkflowExchangeCodec` em `application/workflow/ports/`, adapter em
`adapter/outbound/workflow/` com a lib `yaml` (proposta §8.1: o domínio monta o registro, o adapter
serializa):

- registro → texto `run@1`, na ordem de `seq`, com as regras do §7.2 da proposta (nomes de passo do
  workflow, `item`/`visit`/`attempt` quando há, horários legíveis no corpo e o instante com fuso no
  topo, todo erro na mesma forma); **sem** o cabeçalho em comentário
  ([D-29](decisions.md#f6--troca)), que o 33 acrescenta;
- o texto valida no `run.schema.json` (S-159) — teste de propriedade sobre registros gerados;
- `GET /workflow-runs/:id/text` (`text/yaml`), lido numa transação só (S-161);
- 500 passos em menos de 1 s (S-160); nada que o registro não guarda sai (S-162).

A leitura `run@1` → registro (o caminho da importação) é do 33.

### B-32 — Exportar workflows 🔲

- `GET /workflows/:id/export?version=`: `<nome>.yaml`, o `source` da versão byte a byte — a ativa por
  padrão, ou a mais recente (S-163, S-164).
- `POST /workflows/export { ids }`: `.zip` com um `.yaml` por workflow, nomes derivados do `name`,
  com sufixo em colisão (S-165).
- `POST /workflows/:id/export-to { workspace, path, ifMatch? }`: grava numa pasta permitida pelas
  regras de escrita do módulo `files` (porta para o `files`, como `save-file.use-case.ts` e
  `create-entry.use-case.ts` fazem), com `403 WORKSPACE_NOT_ALLOWED` fora da allowlist (S-166) e
  `409 FILE_EXISTS` sem `If-Match` ([D-31](decisions.md#f6--troca), S-167). A ferramenta não observa
  nem relê o arquivo gravado (§15.1 da proposta).

### B-33 — Importar workflows 🔲

`POST /workflows/import` (multipart com um `.yaml` ou `.zip`, ou `{ yaml }`, ou
`{ workspace, path }` de uma pasta permitida, lido pela porta do `files`) com `?preview=true`:

1. **ler com teto** ([D-30](decisions.md#f6--troca)): 256 KiB por `.yaml` (`413`, S-175); `.zip`
   com até 100 entradas, 2 MiB compactado e 8 MiB **contados ao descompactar** (S-176); entrada com
   caminho absoluto ou `..` recusa o arquivo (S-177); 1 000 aliases YAML (S-178); tipo errado é
   `415` (S-180); não-YAML, formato desconhecido ou futuro, `422 WORKFLOW_IMPORT_UNSUPPORTED` com
   `params.reason` ([D-04](decisions.md#f0--normas-e-contrato), S-179);
2. **pré-visualizar** sem gravar: a validação da F1 (com a revalidação de pastas, motores e tetos
   **desta** instalação, §15.5 da proposta — S-181), os avisos e, para cada workflow do arquivo, o
   destino sugerido pelo `name` ([D-28](decisions.md#f6--troca), S-169, S-172);
3. **importar** com o destino escolhido: versão nova com `origin: import` e o nome do arquivo,
   **inativa**, inválida e marcada se não passou (S-170, S-171, S-174); o mesmo conteúdo da versão
   mais recente do destino não cria versão (S-182).

As três origens chegam ao mesmo caso de uso (S-173). Importar nunca ativa, nem quando o destino
estava ativo (§15.1).

### B-34 — A troca na trilha 🔲

Exportar (o quê, em que formato, para onde) e importar (o arquivo, o resultado, o motivo da recusa)
viram linhas da trilha (S-183, S-184). As importações recusadas recentes entram no diagnóstico do
plano 18, com o motivo.

Testes: unit para o codec e para os tetos de leitura (com arquivos hostis gerados no teste);
integration com o banco, o `files` real numa pasta temporária e o multipart pelo HTTP
(S-159…S-184).

---

## Cenários cobertos

S-159…S-184.

---

## Critério de conclusão

```bash
pnpm verify
```

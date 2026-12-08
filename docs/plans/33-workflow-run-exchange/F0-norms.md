# F0 — Normas e contrato

Plano: [33 — Exportar e importar execuções](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** o [plano 32](../32-workflow-engine/README.md) concluído (a persistência e o codec
que esta fase confere), e das decisões da [F0](decisions.md#f0--normas-e-contrato): D-01…D-04.
**Entrega:** a ADR da exportação e da importação de execuções; as normas que dizem as rotas, as
colunas, os códigos, o evento e o idioma do texto gerado; o contrato gerado igual nas três pontas;
as chaves desenhadas.

**Por quê primeiro:** exportar é superfície nova de vazamento e importar é entrada não confiável. A
regra que o [plano 03](../03-rules-and-audit/README.md) deixou e a ADR-026 cumpriu vale aqui:
vira ADR antes de virar task. E a B-02 é onde o [R-01](README.md#riscos-e-decisões-em-aberto) se
resolve — conferir o que o 32 de fato entregou antes de escrever uma migration em cima.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-01 — ADR: exportar e importar execuções ✅

A **ADR-028** em [00-decisions](../../architecture/shared/00-decisions.md) (reservada em 2026-12-06 na reconciliação dos planos 31…37, pela ordem de execução: 32 → ADR-027, 33 → ADR-028, 36 → ADR-029, 35 → ADR-030, 37 → ADR-031). No
molde da ADR-026, decide:

- **o que sai**: o registro de uma execução do próprio usuário, escopado pelo dono, em três formas
  (texto, pacote, Markdown) — nunca de outra pessoa;
- **teto contado antes** de várias de uma vez, com o código e a contagem, sem um byte enviado
  ([D-07](decisions.md#f1--exportar));
- **exportar é fato da trilha** (`workflow.run.exported`), gravado antes do primeiro byte, com o id,
  o formato e o tamanho — nunca o conteúdo; trilha que não grava não exporta;
- **importar é entrada hostil**: os tetos, o layout fechado do pacote, a validação pelo schema, o
  texto como dado (proposta §15.5);
- **a importada é inerte**: nunca roda, não entra na caixa, não conta em uso e custo;
- **sem exportação agendada**, nem automática antes da retenção.

As alternativas descartadas (arquivo montado e guardado no servidor para baixar depois; pré-visualização
que deixa o arquivo parado no backend; importar por cima da execução que existe) ficam escritas.

### B-02 — Normas emendadas ✅

Antes de escrever, **conferir o que o 32 entregou** ([R-01](README.md#riscos-e-decisões-em-aberto)):
`workflow_versions.workflow_id` anulável (a versão avulsa), um ponto único em que o domínio diz se
uma execução aceita controle, a lista de execuções e o seu filtro, o codec do `run@1` com o
cabeçalho trocável, a tabela de logs. O que faltar vira parte desta fase, registrado em
[decisions.md](decisions.md). Conferido no planejamento (2026-12-08): o ponto único de controle não
existe, e entra no domínio ([D-23](decisions.md#f0--normas-e-contrato)).

- [backend/03-modules](../../architecture/backend/03-modules.md), no módulo `workflow`: as rotas
  `GET /workflow-runs/:id/export`, `POST /workflow-runs/export`, `POST /workflow-runs/import`, o
  filtro `origin=` na lista e o `409` dos controles numa importada, com os erros de cada uma, na
  forma da linha de `GET /audit/export`;
- [backend/05-persistence](../../architecture/backend/05-persistence.md): as colunas de origem
  (`origin`, `origin_run_id`, `content_hash`, `imported_at`, `imported_by`, `imported_file_name`) em
  `workflow_runs`, a restrição única `(user_id, origin_run_id, content_hash)`, a coluna `origin` em
  `decisions` e em `workflow_remediations` ([D-14](decisions.md#f2--importar)), e os dois tipos novos
  no `CHECK` de `audit_events.kind`;
- [04-errors-and-http](../../architecture/shared/04-errors-and-http.md): os códigos da
  [D-04](decisions.md#f0--normas-e-contrato) no catálogo, cada um com a chave e os `params`;
- [05-websocket-protocol](../../architecture/shared/05-websocket-protocol.md): o evento
  `workflow.runImported`, entregue a quem assina `workflow.watch` sem `runId` (a assinatura do
  [32](../32-workflow-engine/README.md) que acompanha todas as execuções do usuário — o protocolo
  não tem envio por usuário fora de assinatura), sem replay;
- [02-i18n](../../architecture/shared/02-i18n.md): a linha do backend passa de "só push" para
  "push, exportação e email" ([D-03](decisions.md#f0--normas-e-contrato)), dizendo que o idioma vem
  do `Accept-Language` de quem exporta.

O layout do pacote (`run.yaml`, `workflow.yaml`, `logs/<nome>.log`) e a regra "lê a versão dela e as
anteriores, nunca uma futura" entram no documento dos formatos que o 32 criou (proposta §17.5), não
num novo.

### B-03 — Contrato gerado ✅

Em `packages/contracts/schema/`:

- `http/workflow-run-import-preview.schema.json` — o que a pré-visualização devolve: por pacote,
  workflow, datas, estado, contagens, custo, tamanho, avisos (`code` + `params`), e
  `alreadyImported: { runId }` ou `sameOriginOf: { runId }` quando há;
- `http/workflow-run-import-result.schema.json` — por pacote, `created: { runId }` ou `refused:
  { code, params }`;
- `events/workflow-run-imported.schema.json`;
- os códigos novos no catálogo de erros das três pontas.

`pnpm contracts:generate`, e o `test/unit/contracts-guards.spec.mjs` da raiz ganha o frame novo (a
lista de tipos de frame é conferida ali). `pnpm contracts:check` prova TypeScript e Dart iguais.

### B-04 — Chaves desenhadas ✅

O desenho das chaves de cada ponta — backend (o cabeçalho do texto e as seções do relatório, em
`backend/src/shared/i18n/locales/{en,pt-BR}.json`), web e ARB —, com o mapa compartilhado. **As
chaves entram com o código que as usa** (lição do [plano 24, D-33](../24-structured-questions/decisions.md)):
as do backend na F1, as do web na F3, as do app na F4. Esta task fecha com o desenho guardado aqui
e no mapa, e o `pnpm i18n:check` de cada fase prova que nenhuma ficou órfã. Texto do núcleo que fala
do agente usa `{agent}`, nunca o nome do motor.

**O desenho** (2026-12-08; no web, três segmentos no máximo — o teste dos catálogos):

| Ponta | Prefixo | O que nomeia | Entra na |
|---|---|---|---|
| backend | `workflow.runExport.header.*` | o cabeçalho do `.run.yaml`: `title`, `triggeredBy`, `from`, `summary`, `running`, `exportedAt`, `readOnly` | F1 (B-06) |
| backend | `workflow.runReport.*` | o relatório: `title`, `summary`, `status.<estado>`, `timeline`, `batch`, `omitted`, `seePackage`, `errors`, `diagnosis`, `remediation`, `outcome.<resultado>`, `decisions.human`, `decisions.deadline`, `cost`, `commits`, `imported` | F1 (B-08) |
| web | `workflow.error.run*` | os cinco códigos novos (o teste do catálogo exige a tradução) | F0 |
| web | `workflow.runExchange.*` | o diálogo de exportar (formatos, o aviso do que sai, o teto), o de importar (pré-visualização, `existing`, resultado por pacote) | F3 (B-20, B-21) |
| web | `workflow.runImportWarning.<code>` · `workflow.runImportRule.<rule>` | os avisos da pré-visualização: `workflowInvalid`, `stepUnknown`, `logMissing`, `logUnreferenced`, `logTruncated` | F3 (B-21) |
| web | `workflow.runImported.*` · `workflow.runRetention.*` · `workflow.runOrigin.*` | o selo, "aberta na origem", a conversa indisponível, o aviso de saída | F3 (B-22) |
| web | `audit.kind.workflow.run.*` | os dois fatos novos na trilha, e a ajuda | F3 (B-23) |
| app | `workflowRunShare*` · `workflowRunImported*` · `workflowRunRetention*` · `workflowErrorRunImported` | compartilhar, o selo, o aviso de saída, o `409` | F4 |

O mapa ([`scripts/i18n-shared.json`](../../../scripts/i18n-shared.json)) ganha os pares do selo, do aviso
de retenção e da conversa indisponível na F4, quando o app passa a mostrá-los.

---

## Cenários cobertos

S-01…S-05.

---

## Critério de conclusão

```bash
pnpm verify
```

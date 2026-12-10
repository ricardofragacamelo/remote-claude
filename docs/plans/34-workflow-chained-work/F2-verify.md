# F2 — Verificação

Plano: [34 — Trabalho encadeado](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F1](F1-handoff-and-batches.md), e das decisões da [F2](decisions.md#f2--verificação):
D-09…D-13 (✅). A D-11 reaproveita o teto `RC_WORKFLOW_RUN_LOG_MAX_BYTES` do plano 33; a D-12
concede "durante a execução" com escopo `project` e validade igual ao `timeout` da execução.
**Entrega:** o motor roda o comando de verificação do projeto, só quando uma regra concedida por um
humano o autoriza, decide pelo código de saída, guarda o log com teto e um resumo da falha, e
registra cada verificação na trilha.

**Por quê:** é o princípio 7 da proposta — evidência, não relato. Uma sessão manipulada não
consegue se declarar pronta se quem decide é um processo que o motor roda e cujo código de saída
ele lê ([proposta §15.2](../../discovery/02-workflow-de-sessoes.md)).

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-10 — A porta `CommandRunner` ✅

- porta em `application/workflow/ports/command-runner.port.ts`: roda uma string de comando numa
  pasta, com `timeout` e sinal de aborto, e devolve código de saída, duração, a saída (com teto,
  começo e fim preservados) e se foi truncada;
- adapter em `adapter/outbound/process/` sobre o `ProcessRunner` que a busca já usa
  (`@application/search`, implementado em
  [`node-child-process.runner.ts`](../../../backend/src/adapter/outbound/process/node-child-process.runner.ts)):
  `/bin/sh -c` com a string exata ([D-10](decisions.md#f2--verificação)), `SIGTERM` e, depois do
  `KILL_GRACE_MS`, `SIGKILL` ([ADR-016](../../architecture/shared/00-decisions.md));
- a pasta passa pela allowlist antes de chegar ao adapter (S-43);
- log `debug` na borda: comando, pasta, código, duração e tamanho — nunca a saída (S-48;
  [shared/03-logging](../../architecture/shared/03-logging.md)).

Testes: unit do adapter com o `Spawn` falso (o seam que o runner já tem); integration com um
processo de verdade para `timeout`, aborto e 127.

### B-11 — Autorização pelas regras ✅

Antes de rodar, o motor pergunta às regras o que perguntaria por uma chamada `shell` do agente,
pelo [`EvaluatePermissionUseCase`](../../../backend/src/application/permission/evaluate-permission.use-case.ts)
(o motor da execução, `kind` shell, o comando como assunto, a pasta da execução):

- **só `allow` de uma regra concedida por humano** roda; nenhuma origem automática (modo da
  sessão, Permitir tudo) conta (S-55). `deny` vence sempre (S-54). Comando composto é avaliado
  parte a parte, como para o agente (S-53);
- sem regra, a verificação não roda: abre uma decisão pelo `OpenDecision` do
  [31](../31-workflow-decisions/README.md) — "autorizar «comando» neste projeto durante a execução?"
  com **durante a execução · sempre neste projeto · não**;
- "durante a execução" e "sempre" concedem pela
  [`GrantPermissionRuleUseCase`](../../../backend/src/application/permission/grant-permission-rule.use-case.ts),
  em nome do humano que respondeu, com a origem gravada (a execução). "Durante a execução" é
  uma regra de escopo `project` com validade igual ao `timeout` da execução — dentro do teto de
  [`expiry-ceiling.ts`](../../../backend/src/application/permission/expiry-ceiling.ts) (90 dias) —,
  revogada antes disso quando a execução termina, para ou falha (S-51,
  [D-12](decisions.md#f2--verificação));
- "não" falha o lote com `permissionDenied` (a forma do erro chega na F3; aqui, o erro simples);
- uma regra revogada pelo humano no meio da execução vale na próxima verificação (S-56).

É a mesma pergunta que o pré-voo (F4) faz de antemão, para todos os comandos de uma vez.

### B-12 — A ação `verify` ✅

- `verify` com `command` (padrão: o `verify` do topo; sem nenhum dos dois, a validação recusa) e
  `timeout`; saída `passed`, `exitCode`, `summary`, `log`;
- **o código de saída decide** `passed`, nunca o texto (S-57);
- `summary` por `domain/workflow/services/failure-summary.ts`, função pura: as linhas de falha e o
  placar de vitest/jest, pytest e `go test`; senão, as últimas 40 linhas
  ([D-13](decisions.md#f2--verificação));
- o log inteiro, até o teto, na tabela de logs da execução que o
  [plano 32](../32-workflow-engine/README.md) cria (`workflow_run_logs`, proposta §17.2), com o nome
  `check-<lote>-<visita>`, compactado; acima do teto, começo e fim, `truncated: true`. O teto é o
  `RC_WORKFLOW_RUN_LOG_MAX_BYTES` que o [33](../33-workflow-run-exchange/README.md) já criou
  ([D-11](decisions.md#f2--verificação)); medir aqui a saída real (o projeto de teste e o
  `pnpm test:unit` deste repositório) e só mudar o padrão se a medida pedir;
- lote sem verificação é aceito pela nota `done` e marcado "não verificado" no registro (S-63);
- reexecução depois de reinício é uma visita nova, com log próprio (S-64).

A tabela nasce vazia no 32 ([32 · D-14](../32-workflow-engine/decisions.md)); esta task é a primeira a escrever nela, com o teto que o 33 já lê ([D-11](decisions.md)).

### B-13 — Verificação final e trilha ✅

- uma verificação final opcional, depois do último lote, com outro comando (§9.1); falhar nela
  deixa a execução `failed` sem desfazer os lotes (S-65); sem lote `done`, é pulada com o motivo;
- toda verificação vira uma linha na trilha de auditoria: comando, pasta, código, duração, a regra
  que autorizou e quem a concedeu ([proposta §19](../../discovery/02-workflow-de-sessoes.md)).

---

## Cenários cobertos

S-42…S-67.

---

## Critério de conclusão

```bash
pnpm verify
```

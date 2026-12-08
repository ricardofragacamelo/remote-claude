# F1 — Exportar

Plano: [33 — Exportar e importar execuções](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F0](F0-norms.md), e das decisões da [F1](decisions.md#f1--exportar): D-05…D-10.
**Entrega:** uma execução sai como texto, pacote ou relatório, uma ou várias de uma vez, com o
teto contado antes e o fato gravado na trilha antes do primeiro byte; a retenção apaga o que deve,
nunca o que roda, e o registro diz quando cada execução vai sair.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-05 — A leitura do instante ✅

Um caso de uso da `application/workflow` que monta, numa **transação de leitura só** (repeatable
read, pelo repositório do 32), tudo o que uma exportação precisa: a execução, a linha do tempo
(`workflow_run_steps`), as decisões e as remediações dela, a lista de logs com os tamanhos, e o
texto da versão do workflow que rodou. Exportada enquanto roda, sai o instante: uma transição que
grava no meio não aparece pela metade (proposta §17.3).

- Escopado pelo dono: a execução de outra pessoa é `404`, a mesma resposta da que não existe — a
  existência não vaza.
- O tamanho somado (registro + logs guardados) é calculado aqui, para o teto da B-10 e para o
  diálogo da tela.
- Funciona igual para a nativa e para a importada: exportar uma importada é permitido, e sai com os
  campos da importação.

Unit no caso de uso com o repositório falso; integração contra o Postgres com uma transição
concorrente gravando durante a leitura.

### B-06 — O texto da execução ✅

O `.run.yaml` pelo codec `run@1` do 32 — o mesmo texto da aba Texto —, com:

- o **cabeçalho em comentário** gerado no idioma de quem exporta, pelo `Accept-Language`, com o
  catálogo `i18next` do backend ([D-03](decisions.md#f0--normas-e-contrato)): quem disparou, de onde,
  o resumo, "exportado pelo remote-claude em … — importar este arquivo cria uma execução somente
  leitura", e "em andamento" quando ainda roda. O tradutor do push
  (`backend/src/shared/i18n/push-translator.ts`) ganha um irmão para documento, não um segundo
  catálogo;
- os logs **referenciados** pelo nome (`check-3-1`), não embutidos;
- o nome de arquivo `<workflow>-<data>-<id curto>.run.yaml`, com o nome do workflow reduzido a
  caracteres seguros e o `Content-Disposition` com `filename*` (RFC 5987) para o nome com acento.

### B-07 — O pacote ✅

Um `.zip` por `yazl` (já dependência do backend, `adapter/outbound/filesystem/folder-archive.ts`),
atrás de uma porta `RunArchiveWriter`:

- `run.yaml` (o texto da B-06), `workflow.yaml` (o texto da versão que rodou, **byte a byte como
  está guardado**, comentários e `layout` inclusos) e `logs/<nome>.log` (descompactado do banco);
- **determinístico** ([D-06](decisions.md#f1--exportar)): entradas em ordem fixa e horário de cada
  entrada fixado no começo da execução. Duas exportações da mesma execução terminada dão os mesmos
  bytes — é o que deixa a ida e volta da F2 ser conferida byte a byte;
- um log que veio truncado (com a marca do teto) sai truncado, com a marca;
- streaming: o pacote não é montado inteiro na memória nem num arquivo no disco do backend.

### B-08 — O relatório em Markdown ✅

Um renderizador puro na `application/workflow` (`run-report.renderer.ts`), atrás de uma porta, que o
[plano 37](../37-workflow-mail-webhook-schedule/README.md) usa para o corpo do `email.send`. Cabeçalho,
resumo, linha do tempo por lote, erros com diagnóstico e a remediação aplicada, decisões (do humano e
do agente, separadas), custo e commits (proposta §7.4), no idioma de quem pede.

**O texto vira dado, nunca markup** ([D-08](decisions.md#f1--exportar), proposta §15.5): o que o
usuário e o agente escreveram (resumos, perguntas, diagnósticos, rótulos) sai com `<`, `>`, `&` e os
caracteres de marcação de Markdown escapados; logs e saídas de comando vão em cerca de código
**mais longa que a maior sequência de crases do conteúdo**, para uma crase no log não fechar a
cerca. Link vindo do agente sai como texto, não como link. Seção muito longa (uma linha do tempo
com centenas de passos) é encurtada com a contagem do que ficou de fora e "veja o pacote".

### B-09 — As rotas, com a trilha antes do primeiro byte ✅

`GET /workflow-runs/:id/export?format=yaml|bundle|md` no controller novo
`adapter/inbound/http/workflow/workflow-run-exchange.controller.ts`, no molde de
`adapter/inbound/http/audit/audit-export.controller.ts`:

- grava `workflow.run.exported` (id, formato, tamanho — nunca o conteúdo) **antes** do primeiro
  byte; trilha indisponível não exporta — `500` com a chave de "trilha indisponível", nenhum byte
  enviado (ADR-026). O tipo novo entra em `domain/audit/value-objects/audit-event-kind.value-object.ts`
  e no `CHECK` (migration);
- `format` desconhecido é `400`; execução de outra pessoa ou inexistente é `404`;
- cliente que aborta interrompe a leitura; o fato continua gravado (foi pedido);
- exportar duas vezes são dois fatos;
- log de I/O em `debug` com o id, o formato, o tamanho e a duração.

### B-10 — Várias de uma vez ✅

`POST /workflow-runs/export` `{ ids }` → um `.zip` com um pacote (B-07) por execução, nomeados como
na B-06 sem colisão:

- **conta antes**: acima do teto de quantidade ou de tamanho somado ([D-07](decisions.md#f1--exportar)),
  `422 WORKFLOW_RUN_EXPORT_TOO_LARGE` com `params.limit`, `params.count`, `params.bytes` e
  `params.maxBytes`, sem um byte enviado;
- lista vazia é `400`; ids repetidos contam uma vez; **um** id de outra pessoa ou inexistente torna
  o pedido inteiro `404` — não sai uma exportação parcial que diga quais ids existem;
- **um** fato `workflow.run.exported` com a lista de ids e a contagem, antes do primeiro byte;
- cada pacote é lido no seu próprio instante (B-05), em sequência, em stream.

Os tetos (os daqui e os da importação, B-12) são variáveis de ambiente com padrão, validadas em
`infrastructure/config/environment.ts`, cada uma com comentário no `.env.example` e a entrada no
catálogo gerado por `pnpm env:docs` (regra 13 do AGENTS).

### B-11 — A retenção, com o aviso de saída ✅

Um job novo, `infrastructure/jobs/workflow-run-retention.job.ts`, no padrão do `sweep-job.ts` e dos
`*-purge.job.ts`, que aplica o `runs.keep` de cada workflow (quantas execuções, ou por quantos
dias — o 32 valida o campo; este plano o cumpre):

- apaga, **numa transação por execução**, a execução, a linha do tempo, as decisões, as remediações
  e os logs dela; nunca uma execução `running`, `waiting`, `paused` ou `queued`;
- as **importadas contam à parte** das nativas ([D-10](decisions.md#f1--exportar)): com o `runs.keep`
  do workflow a que a versão pertence, ou o padrão da instalação (50) por usuário quando a versão é
  avulsa;
- a versão avulsa que nenhuma execução usa mais sai junto;
- o payload da execução (o `GET` do 32) ganha `retention`: `{ leavesAt }` quando o `keep` é por
  dias, `{ leavesWithNextRun: true }` quando ela é a mais antiga num workflow que já está no teto
  por quantidade ([D-09](decisions.md#f1--exportar)) — é o que a tela usa para avisar;
- log `debug` com o que foi apagado (ids e contagens) e quanto tempo levou.

Unit nas regras de quem sai; integração do job contra o Postgres, com execuções em cada estado.

---

## Cenários cobertos

S-06…S-55.

---

## Critério de conclusão

```bash
pnpm verify
```

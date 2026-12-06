# F2 — Importar

Plano: [33 — Exportar e importar execuções](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F1](F1-run-export.md) (a ida e volta é conferida contra a exportação), e das
decisões da [F2](decisions.md#f2--importar): D-11…D-18.
**Entrega:** um pacote ou um `.run.yaml` entra como execução nova, somente leitura, depois de uma
pré-visualização que não grava nada; o mesmo pacote não entra duas vezes; a execução importada
nunca roda; as recusas aparecem no diagnóstico.

**Por quê nesta ordem:** a importação só se prova pela ida e volta — exportar, importar, exportar
de novo e comparar —, e isso precisa da F1 pronta.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-12 — Ler o arquivo como entrada hostil 🔲

`POST /workflow-runs/import` (multipart, uma parte `file`), pelo leitor que já existe
(`adapter/inbound/http/files/multipart-upload.reader.ts`), com uma porta `RunArchiveReader` e um
adapter de `yauzl` (hoje só dependência de teste — passa a dependência do backend):

- **tipo pelo conteúdo**, não pela extensão: assinatura de zip, ou texto UTF-8 que começa como YAML;
  o resto é `415 UNSUPPORTED_MEDIA_TYPE`;
- **tamanho medido enquanto chega**: acima do teto de upload, `413 PAYLOAD_TOO_LARGE` com
  `params.limit`, e a leitura para ali;
- **o zip, entrada por entrada**, com `lazyEntries`: o tamanho descompactado é **medido enquanto se
  descompacta**, nunca lido do cabeçalho; teto por entrada, teto total, teto de número de entradas
  e de razão de compressão ([D-07](decisions.md#f1--exportar));
- **layout fechado**: só `run.yaml`, `workflow.yaml` e `logs/<nome>.log` (nome no padrão dos logs do
  registro); caminho absoluto, `..`, barra invertida, nome repetido, link simbólico (pelos atributos
  externos) ou entrada fora do layout → `422 WORKFLOW_RUN_IMPORT_REJECTED` com `details[]` dizendo a
  regra e a entrada — nunca o conteúdo;
- um `.zip` cujas entradas são **pacotes** é a importação de várias ([D-15](decisions.md#f2--importar)):
  cada pacote passa pelas mesmas regras, com os tetos valendo para o conjunto.

Unit nas regras com zips construídos em memória (os maliciosos inclusive); integração pela rota.

### B-13 — Validar o conteúdo 🔲

- `run.yaml` pelo schema do `run@1` (o do 32), **estrito**: campo a mais, tipo errado ou texto acima do
  `maxLength` do schema recusam, com o caminho do campo em `details[]`. O cabeçalho em comentário é
  ignorado; o resumo se remonta do conteúdo;
- `format` desconhecido, ou de versão futura, é `422 WORKFLOW_RUN_IMPORT_UNSUPPORTED` com
  `params.format`; uma versão anterior passa pelo conversor que o 32 mantiver (proposta §17.5);
- `workflow.yaml` pelo schema do `workflow@1`. Inválido não recusa a importação — é a versão que
  rodou lá, e serve ao desenho —, mas vira aviso e a versão é guardada marcada como inválida;
- coerência: passo da linha do tempo que não existe no `workflow.yaml` é aviso; log referenciado que
  não veio é "não incluído" (o `.run.yaml` sozinho é o caso inteiro); log que veio sem referência é
  aviso e é descartado;
- log acima do teto **desta** instalação é truncado como um nativo seria (começo e fim, com a marca),
  e vira aviso ([D-16](decisions.md#f2--importar)).

### B-14 — A pré-visualização 🔲

`POST /workflow-runs/import?preview=true` faz a B-12 e a B-13 e devolve, por pacote, o
`workflow-run-import-preview` da F0: workflow, datas, estado, contagens, custo, tamanho, os avisos,
e `alreadyImported: { runId }` (mesmo id de origem e mesmo conteúdo) ou `sameOriginOf: { runId }`
(mesmo id de origem, conteúdo diferente — [D-13](decisions.md#f2--importar)). **Nada é gravado**, nem
um temporário: a confirmação envia o arquivo de novo ([D-11](decisions.md#f2--importar)). É o que
evita um segundo lugar no backend com conteúdo de outra máquina esperando alguém confirmar.

### B-15 — Gravar 🔲

A confirmação (`POST /workflow-runs/import`, sem `preview`) grava cada pacote **numa transação**:

- a versão do workflow: reaproveita uma versão do usuário com o mesmo `content_hash`; senão, grava
  uma **versão avulsa** (`workflow_id` vazio, origem `import`, o nome do arquivo) — fora da lista de
  workflows, sem ativação possível;
- a execução: id **desta** instalação, `origin = 'imported'`, `origin_run_id`, `content_hash` (o
  sha256 do registro **parseado e canônico** — o cabeçalho e a formatação não entram,
  [D-12](decisions.md#f2--importar)), `imported_at`, `imported_by`, `imported_file_name`, o estado que
  tinha na origem;
- a linha do tempo, as decisões e as remediações nas mesmas tabelas das nativas, com `origin =
  'imported'` ([D-14](decisions.md#f2--importar)); a decisão aberta na origem chega marcada como
  "aberta na origem"; os nomes de quem disparou e decidiu chegam como texto;
- os logs, compactados, na tabela de logs;
- a restrição única `(user_id, origin_run_id, content_hash)` faz o mesmo pacote importado de novo ser
  `409 WORKFLOW_RUN_ALREADY_IMPORTED` com `params.runId` da que existe — inclusive quando as duas
  confirmações chegam ao mesmo tempo: uma grava, a outra recebe o `409`. **Nunca escreve por cima**;
- no sucesso, o fato `workflow.run.imported` (id de origem, contagens, tamanho — nunca o conteúdo,
  [D-17](decisions.md#f2--importar)) e o evento `workflow.runImported` para quem assina `workflow.watch`
  sem `runId`;
- importação de várias: cada pacote no seu resultado (`created` ou `refused` com o código); um pacote
  recusado não desfaz os outros.

A ida e volta é um teste de integração: exportar uma execução terminada, apagá-la, importar o pacote,
exportar de novo — o registro sai igual, fora o cabeçalho e os campos da importação; o
`workflow.yaml`, idêntico byte a byte.

### B-16 — A execução importada é inerte 🔲

No ponto único em que o domínio do 32 diz se uma execução aceita controle (conferido na B-02), a
origem `imported` responde `409 WORKFLOW_RUN_IMPORTED` para pausar, retomar, parar, abortar,
continuar, orientar, os controles por lote, as remediações, `PATCH …/limits` e responder uma decisão
dela. E, por consulta, nunca por convenção de cada chamador:

- o executor só tira da fila execuções nativas (uma importada exportada em `queued` fica parada);
- a recuperação no boot (proposta §8.5) ignora as importadas;
- os gatilhos não disparam por importação (`workflow.runFinished` inclusive);
- a caixa, os lembretes e o push do [plano 31](../31-workflow-decisions/README.md) filtram
  `origin = 'native'` **no repositório** ([R-07](README.md#riscos-e-decisões-em-aberto));
- a importação não grava uso: o [plano 16](../16-usage-and-cost/README.md) não vê nada
  ([D-18](decisions.md#f2--importar), proposta D-35).

### B-17 — A conversa da origem 🔲

Cada sessão da execução importada traz `conversation { engine, id }`. O `GET` da execução diz, por
sessão, `available: true | false`: verdadeiro só quando o motor existe nesta instalação, tem a
capacidade `history` e a conversa existe no store dele (`conversationOf` da
`application/session/ports/agent-engine.port.ts`) — o caso de restaurar na mesma máquina. Disponível,
"abrir a conversa" usa o leitor de histórico que já existe, só leitura; indisponível, a tela mostra
o título e "conversa disponível só na máquina de origem". Nenhum nome de motor no núcleo: a decisão é
pela capacidade.

### B-18 — Diagnóstico e logs 🔲

- O relatório de diagnóstico do [plano 18](../18-logs-and-diagnostics/README.md) ganha as **últimas
  importações de execução recusadas**: quando, o código, o tamanho — nunca o conteúdo. Se o 32 já
  criou a seção de importações recusadas (para workflows), as de execução entram nela; senão, esta
  task a cria;
- log `debug` de cada importação: tamanho, número de entradas, contagens, resultado e duração; a
  recusa em `info`, com o código.

---

## Cenários cobertos

S-56…S-109.

---

## Critério de conclusão

```bash
pnpm verify
```

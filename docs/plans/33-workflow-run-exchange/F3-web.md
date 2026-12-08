# F3 — Web

Plano: [33 — Exportar e importar execuções](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F1](F1-run-export.md) e [F2](F2-run-import.md). Pode correr antes ou depois da
[F4](F4-mobile.md). Sem decisão em aberto ([decisions.md](decisions.md#f3--web)).
**Entrega:** no web, exportar uma execução do painel ou várias da lista; importar com
pré-visualização; a execução importada no painel e na lista, sem controles; o aviso de que uma
execução vai sair pela retenção; os fatos novos explicados na trilha.

Tudo na feature `workflow` que o [plano 32](../32-workflow-engine/README.md) criou, no caminho
Component → Hook → Service → api ([web/01-architecture](../../architecture/web/01-architecture.md)).

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-19 — Serviço e hooks ✅

`services/workflow-run-exchange.service.ts`, no molde do `exportTrail` de
`web/src/features/audit/services/audit.service.ts` (`api.bytes`, o nome pelo
`Content-Disposition`), e o salvar do navegador pelo mesmo caminho que a trilha usa:

- `exportRun(id, format)` e `exportRuns(ids)`;
- `previewImport(file)` e `confirmImport(file)` — o mesmo arquivo enviado duas vezes
  ([D-11](decisions.md#f2--importar)), com progresso de envio;
- `useRunExport`, `useRunImport`; o evento `workflow.runImported` invalida a lista de execuções,
  para outra aba ver a importada sem recarregar.

Erros pelo código, nunca pelo texto: `WORKFLOW_RUN_EXPORT_TOO_LARGE`, `PAYLOAD_TOO_LARGE`,
`UNSUPPORTED_MEDIA_TYPE`, `WORKFLOW_RUN_IMPORT_REJECTED`, `WORKFLOW_RUN_IMPORT_UNSUPPORTED`,
`WORKFLOW_RUN_ALREADY_IMPORTED`, `WORKFLOW_RUN_IMPORTED`.

### B-20 — Exportar ✅

- No painel da execução: os botões da aba Texto (que o 32 deixou com o texto) e "Exportar" no menu
  do cabeçalho abrem `RunExportDialog`: o formato (texto, pacote, Markdown), o tamanho, e **o aviso
  do que sai** — prompts, resumos, logs de comandos (que podem ter impresso um segredo), os nomes de
  quem decidiu (proposta §15.5). Exportada em andamento, o diálogo diz que sai o instante.
- Na lista de execuções: seleção e "Exportar selecionadas", com a contagem e o tamanho somado; acima
  do teto, a sugestão de selecionar menos em vez de um erro seco — o mesmo gesto da exportação da
  trilha (plano 14, B-32).

### B-21 — Importar ✅

"Importar" na tela de execuções abre `RunImportDialog`: escolher ou soltar o arquivo (`.zip` ou
`.run.yaml`) → pré-visualização (um cartão por pacote: workflow, datas, estado, contagens, custo,
avisos) → confirmar. Cada recusa diz o porquê pela chave do código, com o que fazer:

- já importada → "já está aqui" com o link para abrir a que existe;
- mesma origem, outro conteúdo → o aviso de que é outra exportação da mesma execução, e o link para
  a anterior;
- pacote recusado → a regra e a entrada (do `details[]`), nunca o conteúdo;
- formato futuro → "exportado por uma versão mais nova do remote-claude".

Com vários pacotes, o resultado por pacote, e o que entrou abre num clique.

### B-22 — A importada na tela, e o aviso de retenção ✅

- `ImportedRunBadge` no painel e na lista: "importada de «arquivo», em «data»"; "estava em andamento
  quando foi exportada" quando o estado não é final; as decisões abertas na origem como "abertas na
  origem"; os nomes de quem disparou e decidiu como vieram;
- **sem controles** na importada: pausar, parar, remediar, orientar, os controles por lote e
  "assistir à sessão" não aparecem. Um clique que chegue pela aba antiga (o painel aberto antes da
  importação ter sido reconhecida) recebe o `409` e a mensagem, sem quebrar a tela;
- "abrir a conversa" só quando o `GET` diz `available`; senão, "conversa disponível só na máquina de
  origem";
- o filtro de origem (nativa, importada) na lista;
- `RetentionNotice`: "sai em N dias" (a partir de 7 dias antes) ou "sai na próxima execução deste
  workflow", com o atalho "Exportar pacote".

### B-23 — A trilha e a ajuda ✅

- Os tipos `workflow.run.exported` e `workflow.run.imported` explicados na trilha, como os outros
  fatos da conta (plano 14, `web/src/features/audit/lib/event-kinds.ts`): quem, qual execução, qual
  formato, quantas;
- ajuda nos dois diálogos: o que cada formato leva, por que a importada não roda, o que é a versão
  avulsa, por que o mesmo pacote não entra duas vezes.

Testes de componente para cada estado dos diálogos e do selo; integração dos hooks com o servidor
falso.

---

## Cenários cobertos

S-110…S-129.

---

## Critério de conclusão

```bash
pnpm verify
```

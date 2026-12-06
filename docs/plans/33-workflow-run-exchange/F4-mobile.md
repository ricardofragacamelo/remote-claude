# F4 — Mobile

Plano: [33 — Exportar e importar execuções](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F1](F1-run-export.md) e [F2](F2-run-import.md), e da decisão
[D-19](decisions.md#f4--mobile) (🔲, bloqueia a B-24). Pode correr antes ou depois da [F3](F3-web.md).
**Entrega:** no app, compartilhar o relatório ou o pacote de uma execução pela folha do sistema; a
execução importada e o aviso de retenção no painel. Importar fica no web
([D-20](decisions.md#f4--mobile)).

Tudo na feature `workflow` que o [plano 32](../32-workflow-engine/README.md) criou no app
([mobile/01-architecture](../../architecture/mobile/01-architecture.md)).

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-24 — Entregar um arquivo à folha de compartilhamento 🔲

Uma porta `FileSharer` no domínio da feature, com o adapter pelo canal próprio do app — o mesmo
padrão do "salvar como" do [plano 25](../25-mobile-file-browser/README.md)
(`data/engines/channel_file_saver.dart`, [25 · D-14](../25-mobile-file-browser/decisions.md)), se a
[D-19](decisions.md#f4--mobile) confirmar: Android com `ACTION_SEND` e o `content://` de um
FileProvider, iOS com `UIActivityViewController`. O resultado volta como enviado, cancelado ou
indisponível. Um fake da porta para os testes de widget e para o e2e
([R-08](README.md#riscos-e-decisões-em-aberto): a mudança de manifest é conferida à mão com
`pnpm dev:mobile`).

### B-25 — Exportar do painel 🔲

No menu do painel da execução: "Compartilhar relatório" (Markdown) e "Compartilhar pacote". O
arquivo vem em stream para um temporário próprio — o mesmo caminho do `DownloadFile` de
`mobile/lib/features/files/domain/usecases/download_file.dart` —, vai para a B-24, e o temporário é
apagado em todo desfecho (enviado, cancelado, recusado). Com a faixa de progresso e o cancelar; o
aviso do que sai antes do primeiro byte, como no web; recusas pelo código.

### B-26 — A importada e o aviso de retenção no app 🔲

No painel vertical e na lista do 32: o selo de importada, "estava em andamento quando foi
exportada", decisões "abertas na origem", **sem controles**, a conversa só quando `available`, e o
aviso de retenção com "Compartilhar pacote" como atalho. O evento `workflow.runImported` atualiza a
lista aberta.

### B-27 — Textos e acessibilidade 🔲

As chaves ARB da fase, em `en` e `pt`, com o mapa compartilhado; os rótulos semânticos do selo, do
aviso e das ações para o leitor de tela; a faixa de progresso anunciada como a dos downloads do
plano 25.

Testes de unidade (caso de uso com o sharer falso, o temporário apagado em cada desfecho) e de widget
(selo, aviso, menu) em `mobile/test/`.

---

## Cenários cobertos

S-130…S-141.

---

## Critério de conclusão

```bash
pnpm verify
```

# F7 — Web

Plano: [34 — Trabalho encadeado](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F5](F5-long-wait.md) e [F6](F6-templates.md), e das decisões da
[F7](decisions.md#f7--web): D-30 e D-31 (✅).
**Entrega:** no web, a tela **Executar** com os modelos e o formulário de disparo; o **painel da
execução completo** — lotes, notas, erros com as remediações, commits, custo, o relatório final; os
controles por lote; e a caixa de decisões desenhando as decisões de lista e de remediação, com as
evidências de log e diff.

**Antes de começar:** ler [web/01](../../architecture/web/01-architecture.md),
[web/03](../../architecture/web/03-ui-system.md), [web/04](../../architecture/web/04-state-and-data.md)
e [shared/02-i18n](../../architecture/shared/02-i18n.md). A tela estende `web/src/features/workflow/`
(do [plano 32](../32-workflow-engine/README.md)) e `web/src/features/decisions/` (do
[plano 31](../31-workflow-decisions/README.md)); Component → Hook → Service → api, sem atalho.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-30 — A tela Executar 🔲

- service e hook sobre `GET /workflow-templates` e `POST /workflow-templates/:id/runs`, com a chave
  de idempotência e o botão desligado durante o envio;
- a lista dos modelos e o formulário gerado do schema dos `inputs` (o desenho do
  [proposta §9.10](../../discovery/02-workflow-de-sessoes.md)): pasta (o seletor de pastas do
  [plano 06](../06-workbench/README.md)), spec (o seletor de arquivo e pasta do
  [plano 07](../07-explorer-and-editor/README.md), preso à pasta escolhida), lotes (lista editável),
  verificação, autonomia com o `(?)` que explica os perfis, orçamento (escondido quando o motor não
  informa custo), tempo máximo, git;
- erro de validação (`400` com `details[]`) marca o campo e foca o primeiro; "Personalizar" chama a
  B-29 e abre o workflow criado;
- entrada na navegação e na paleta de comandos ("Executar um modelo").

### B-31 — O painel completo da execução 🔲

Sobre o painel que o 32 entrega (cabeçalho, linha do tempo, decisões, controles de execução,
Texto), o que só existe com lotes ([proposta §11.1](../../discovery/02-workflow-de-sessoes.md)):

- cabeçalho: barra de progresso (lotes feitos/total), tempo, custo contra o orçamento (só com motor
  que informa custo), decisões abertas;
- **uma linha por lote**: estado, duração, custo, tentativas, verificação ("112 testes"), commit;
  expandir mostra a nota de passagem, o resumo e o log da verificação, o diff do lote, as decisões
  e as sessões dele; "Assistir" abre a sessão do lote corrente no painel do agente que já existe;
- abas **Notas**, **Erros** (os resolvidos inclusive, com o diagnóstico e a remediação aplicada),
  **Commits** e **Custo** por lote, ao lado das do 32;
- ao vivo por `workflow.itemUpdated`; reconectar relê pelo REST;
- terminada a execução, o painel vira o **relatório**: o que foi feito, pulado e por quê, as
  decisões do humano e as do agente separadas, os erros e como foram resolvidos, custo, commits e o
  diff do branch inteiro;
- o indicador "workflow rodando" com o progresso na barra de status.

### B-32 — Controles por lote, remediações e evidências 🔲

- os controles por lote da B-17 (pular, repetir com a opção de reverter o commit, assumir e
  devolver) e o orientar (`current`·`nextItem`), com confirmação nos destrutivos e o aviso dos
  dependentes ao pular;
- os erros com **as remediações como botões**; `retryWithGuidance` abre com a orientação do
  diagnóstico, editável; `resumeFrom` se escolhe na aba Linha do tempo, por passo e lote
  ([D-30](decisions.md#f7--web)); `grantRuleAndRetry` abre a concessão de regra preenchida;
  `editAndResume` guia por exportar, editar, importar e retomar ([D-16](decisions.md#f3--erros-e-remediação));
- `409` de remediação ou controle já aplicado mostra quem aplicou, de onde e quando, e recarrega;
- **na caixa de decisões** ([D-31](decisions.md#f7--web)): a pergunta do tipo `list` (os lotes do
  planejador, para tirar, reordenar e renomear), a de remediação — um `single` com `needsText`/`prefill`
  (31 · D-04), aqui com a consequência de cada opção, a recomendada destacada e o texto
  pré-preenchido pelo diagnóstico e as evidências `verification`
  (o log, com a marca de truncado) e `diff`. Se o 31 já as tiver entregue, a task só as liga.

### B-33 — Ajuda, teclado e acessibilidade 🔲

- tópicos de ajuda — perfis de autonomia, verificação e regras, remediações, pré-voo, estacionamento
  ("o lote está esperando você; a sessão foi fechada e volta quando você responder") —, abertos de
  onde o termo aparece, como a ajuda das outras telas;
- lotes navegáveis pelo teclado (setas, `Enter` expande), remediação e controles pelo teclado;
- axe sem violação no Executar e no painel, nos temas claro e escuro.

Testes de todas as tasks: integration de componente com o MSW/serviço falso, como as telas
existentes; o e2e é da F9.

---

## Cenários cobertos

S-177…S-198.

---

## Critério de conclusão

```bash
pnpm verify
```

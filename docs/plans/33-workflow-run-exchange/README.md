# Plano 33 — Exportar e importar execuções

**Objetivo:** uma execução de workflow sai da ferramenta como texto, pacote ou relatório — uma ou
várias de uma vez — e entra em outra instalação como histórico somente leitura, que se lê e se
desenha, mas nunca roda.

**Critério de conclusão — é um comando, não uma opinião:**

```bash
pnpm verify:full         # portões 1-11, sai com código 0
pnpm test:e2e:mobile     # o e2e do app, que o verify:full não roda (portão 9 é só o web)
```

**Depende de:** [plano 32 — Motor e persistência](../32-workflow-engine/README.md) (o registro da
execução no banco, o codec do formato `run@1`, a aba Texto, as telas de execução no web e no app) e
[plano 31 — Caixa de decisões](../31-workflow-decisions/README.md) (a tabela `decisions`, que a
importação estende com a origem). Usa o que o [plano 14](../14-audit-explained/README.md) deixou —
a exportação com teto gravado antes do primeiro byte ([ADR-026](../../architecture/shared/00-decisions.md#adr-026--exportar-a-trilha-o-recorte-filtrado-com-teto-gravado-antes-do-primeiro-byte))
— e o [plano 25](../25-mobile-file-browser/README.md) (o download em stream para um temporário e o
canal próprio do app).

**Insumo:** [proposta — Workflow de sessões](../../discovery/02-workflow-de-sessoes.md), revisada
em 2026-12-06: §7 (o formato da execução, §7.5 retenção), §11.1 (a execução importada no painel),
§11.4 (o app exporta), §15.5 (importação é dado não confiável), **§17.3 e §17.4** (exportar e
importar), §17.5 (formatos), §18 (as rotas `workflow-runs/*/export` e `import`), §20 (a semente de
cenários) e as decisões D-12, D-29, D-35, D-37, D-38 e D-39. A proposta é o porquê; este plano é o
contrato. Onde os dois divergem, vale o plano, e a divergência está em [decisions.md](decisions.md).

Arquivos irmãos: [matriz de cenários](scenarios.md) · [decisões em aberto](decisions.md) ·
[progresso](progress.md).

---

## Por quê

Com a revisão de 2026-12-06, a execução mora no banco e só vira arquivo quando alguém pede. Isso
deixa dois usos reais sem caminho:

| Uso | Hoje (depois do 32) | Com este plano |
|---|---|---|
| Anexar o relatório de um trabalho a um PR, mandar por email, guardar antes da retenção | a aba Texto mostra o YAML; copiar à mão | exportar o texto, o pacote com os logs e a versão que rodou, ou o Markdown pronto para colar |
| Levar o histórico para outra máquina, ou ler o trabalho de outra pessoa com o fluxo desenhado | impossível | importar o pacote: a execução aparece no painel, com o selo de importada, sem controles |
| Não perder uma execução para a retenção | ela some sem aviso | o painel avisa que ela vai sair e oferece exportar o pacote |

Quatro escolhas dão forma ao plano:

| Escolha | Por quê |
|---|---|
| **Exportar é uma ADR antes de ser uma task** ([D-02](decisions.md#f0--normas-e-contrato)) | o registro leva prompts, resumos e logs de comando — conteúdo do projeto, que pode ter um segredo impresso. É a mesma superfície de vazamento que a ADR-026 fechou para a trilha, e a mesma regra: teto contado antes, fato da trilha gravado antes do primeiro byte, nada agendado |
| **A importada é inerte por construção, não por convenção** | o motor, os gatilhos, a recuperação no boot, a caixa, os lembretes e o uso e custo filtram pela origem; os controles respondem `409`. Uma execução de outra máquina que voltasse a rodar abriria sessões nesta com prompts que ninguém daqui escreveu |
| **O pacote é lido como entrada hostil** | o tamanho é medido enquanto se descompacta, não lido do cabeçalho; caminho absoluto, `..`, link simbólico e entrada fora do layout são recusados; cada campo passa pelo schema do formato. Um `.zip` é o formato mais comum de ataque por upload |
| **Ida e volta é um teste** | exportar, importar e exportar de novo devolve o mesmo registro. A exportação é determinística (ordem das entradas e horários fixos), e o hash de idempotência é do conteúdo, não dos bytes |

---

## Escopo

### Entra

| | |
|---|---|
| A ADR da exportação e da importação; as normas (backend/03, backend/05, 04-errors-and-http, 05-websocket-protocol, 02-i18n); o contrato gerado; o desenho das chaves | F0 |
| Exportar: a leitura do instante, o texto `.run.yaml` com o cabeçalho no idioma de quem pede, o pacote `.zip` determinístico, o relatório em Markdown neutralizado, as rotas com a trilha antes do primeiro byte, várias de uma vez com teto, e a retenção com o aviso de saída | F1 |
| Importar: leitura segura do arquivo, validação pelo schema, pré-visualização sem gravar, gravação idempotente com versão reaproveitada ou avulsa, a execução inerte, a conversa da origem quando existe aqui, vários pacotes de uma vez, o diagnóstico das recusas | F2 |
| Web: exportar do painel e da lista, importar com pré-visualização, a importada no painel e na lista, o aviso de retenção, os fatos na trilha e a ajuda | F3 |
| App: compartilhar o relatório e o pacote pela folha do sistema, a importada e o aviso de retenção no painel | F4 |
| E2E: tudo acima pela porta do usuário, no web e no app, com pacotes de fixture gerados por script | F5 |

### Não entra

- **Importar e exportar workflows** (a definição) — é do [plano 32](../32-workflow-engine/README.md).
- **O formato `run@1` e o codec** que gera o texto — são do 32; este plano os usa.
- **A aba Fluxo** de uma execução importada — o desenho é do [plano 36](../36-workflow-visual-editor/README.md),
  que usa a versão que veio no pacote (a versão avulsa daqui).
- **`email.send` com o relatório** — é do [plano 37](../37-workflow-mail-webhook-schedule/README.md),
  que usa o renderizador de Markdown da [B-08](F1-run-export.md#b-08--o-relatório-em-markdown-) por porta.
- **Importar no app** — fica no web ([D-20](decisions.md#f4--mobile), proposta D-38).
- **Filtrar segredos** dos logs na exportação. A tela avisa o que sai; reconhecer um segredo num log
  arbitrário é outro problema ([R-04](#riscos-e-decisões-em-aberto)).
- **Retomar, remediar ou "continuar" uma execução importada** — é histórico, por definição
  (proposta §17.4).
- **Exportação agendada ou automática antes da retenção** — exportar é um ato de uma pessoa
  (ADR-026); a retenção avisa, não exporta sozinha.

---

## Fases

Cada fase é um **arquivo próprio**, com suas tarefas detalhadas, cenários cobertos e critério
de conclusão. A ordem é dependência, não preferência — uma fase só começa com a anterior
verde. A exceção declarada: **F3 e F4** dependem só de F1 e F2, e podem correr em qualquer ordem
entre si.

| Fase | Arquivo | Entrega | Tarefas | Estado |
|---|---|---|---|---|
| F0 | [Normas e contrato](F0-norms.md) | ADR, normas emendadas, contrato gerado, chaves desenhadas | B-01…B-04 | 🔲 |
| F1 | [Exportar](F1-run-export.md) | o instante, texto, pacote, Markdown, rotas com trilha, várias com teto, retenção com aviso | B-05…B-11 | 🔲 |
| F2 | [Importar](F2-run-import.md) | leitura segura, validação, pré-visualização, gravação idempotente, execução inerte, conversa da origem, diagnóstico | B-12…B-18 | 🔲 |
| F3 | [Web](F3-web.md) | serviços e hooks, exportar, importar, a importada na tela, trilha e ajuda | B-19…B-23 | 🔲 |
| F4 | [Mobile](F4-mobile.md) | compartilhar pelo sistema, exportar do painel, a importada no app, textos | B-24…B-27 | 🔲 |
| F5 | [E2E](F5-e2e.md) | fixtures por script, e2e do web, e2e do app | B-28…B-30 | 🔲 |

Legenda: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada

O andamento real fica em [progress.md](progress.md) — esta tabela é o índice, não o diário.

---

## Rastreio

Requisito → tarefa → documento normativo → cenários. **Nenhuma linha sem cenário.**

| Requisito | Tarefas | Documento normativo | Cenários |
|---|---|---|---|
| Exportar e importar execuções é decisão de arquitetura registrada | B-01 | [00-decisions](../../architecture/shared/00-decisions.md) | S-01 |
| As normas dizem rotas, colunas, códigos, evento e idioma do texto gerado | B-02 | [backend/03](../../architecture/backend/03-modules.md) · [backend/05](../../architecture/backend/05-persistence.md) · [04-errors-and-http](../../architecture/shared/04-errors-and-http.md) · [05-websocket-protocol](../../architecture/shared/05-websocket-protocol.md) · [02-i18n](../../architecture/shared/02-i18n.md) | S-01, S-02 |
| O contrato é igual nas três pontas | B-03 | [05-websocket-protocol](../../architecture/shared/05-websocket-protocol.md) | S-03, S-04 |
| Os textos novos existem nos dois idiomas, sem órfã | B-04 | [02-i18n](../../architecture/shared/02-i18n.md) | S-05 |
| A exportação lê um instante consistente, só do dono | B-05 | [backend/05](../../architecture/backend/05-persistence.md) | S-06…S-10 |
| O texto da execução sai com o cabeçalho no idioma de quem pede | B-06 | [02-i18n](../../architecture/shared/02-i18n.md) | S-11…S-16 |
| O pacote é completo e determinístico | B-07 | proposta §17.3 | S-17…S-22 |
| O relatório em Markdown é legível e não injeta marcação | B-08 | proposta §7.4, §15.5 | S-23…S-29 |
| As rotas gravam a trilha antes do primeiro byte | B-09 | [ADR-026](../../architecture/shared/00-decisions.md#adr-026--exportar-a-trilha-o-recorte-filtrado-com-teto-gravado-antes-do-primeiro-byte) | S-30…S-37 |
| Várias de uma vez, com teto contado antes | B-10 | [ADR-026](../../architecture/shared/00-decisions.md#adr-026--exportar-a-trilha-o-recorte-filtrado-com-teto-gravado-antes-do-primeiro-byte) | S-38…S-45 |
| A retenção apaga o que deve, nunca o que roda, e avisa antes | B-11 | proposta §7.5 | S-46…S-55 |
| O arquivo é lido como entrada hostil | B-12 | [04-errors-and-http](../../architecture/shared/04-errors-and-http.md) · proposta §15.5 | S-56…S-70 |
| O conteúdo passa pelo schema do formato | B-13 | proposta §6.10, §17.5 | S-71…S-79 |
| A pré-visualização diz o que vai entrar, sem gravar | B-14 | proposta §17.4 | S-80…S-84 |
| A gravação é idempotente e nunca escreve por cima | B-15 | [backend/05](../../architecture/backend/05-persistence.md) | S-85…S-96 |
| A execução importada nunca roda | B-16 | proposta §8.3, §15.5 | S-97…S-104 |
| A conversa da origem abre só quando existe aqui | B-17 | [12-engines](../../architecture/shared/12-engines.md) | S-105…S-107 |
| As recusas aparecem no diagnóstico, e todo I/O é logado | B-18 | [03-logging](../../architecture/shared/03-logging.md) | S-108, S-109 |
| O web lê, baixa e envia | B-19 | [web/04-state-and-data](../../architecture/web/04-state-and-data.md) | S-110…S-112 |
| O web exporta do painel e da lista | B-20 | [web/03-ui-system](../../architecture/web/03-ui-system.md) | S-113…S-116 |
| O web importa com pré-visualização | B-21 | [web/03-ui-system](../../architecture/web/03-ui-system.md) | S-117…S-121 |
| O web mostra a importada e o aviso de retenção | B-22 | [web/03-ui-system](../../architecture/web/03-ui-system.md) | S-122…S-127 |
| A trilha explica os fatos novos, e as telas têm ajuda | B-23 | [web/03-ui-system](../../architecture/web/03-ui-system.md) | S-128, S-129 |
| O app entrega um arquivo à folha de compartilhamento | B-24 | [mobile/01-architecture](../../architecture/mobile/01-architecture.md) | S-130…S-132 |
| O app exporta do painel | B-25 | [mobile/04-ui](../../architecture/mobile/04-ui.md) | S-133…S-136 |
| O app mostra a importada e o aviso de retenção | B-26 | [mobile/04-ui](../../architecture/mobile/04-ui.md) | S-137…S-140 |
| Os textos do app existem e são acessíveis | B-27 | [02-i18n](../../architecture/shared/02-i18n.md) | S-141 |
| Os pacotes de teste vêm de um script | B-28 | [06-testing-strategy](../../architecture/shared/06-testing-strategy.md) | S-142 |
| Tudo pela porta do usuário, no web | B-29 | [06-testing-strategy](../../architecture/shared/06-testing-strategy.md#e2e--o-sistema-inteiro-pela-porta-do-usuário) | S-143…S-150 |
| Tudo pela porta do usuário, no app | B-30 | [06-testing-strategy](../../architecture/shared/06-testing-strategy.md#e2e--o-sistema-inteiro-pela-porta-do-usuário) | S-151…S-154 |

Detalhe de cada `S-nn` em [scenarios.md](scenarios.md).

---

## Árvore resultante

```
docs/architecture/shared/00-decisions.md          + ADR — exportar e importar execuções
packages/contracts/schema/
├── http/workflow-run-import-preview.schema.json
├── http/workflow-run-import-result.schema.json
└── events/workflow-run-imported.schema.json
backend/src/
├── domain/workflow/                               RunOrigin, ImportedRunInert, erros novos
├── application/workflow/
│   ├── export-run.use-case.ts                     o instante, texto, pacote, Markdown
│   ├── export-runs.use-case.ts                    várias, com teto
│   ├── import-runs.use-case.ts                    pré-visualização e gravação
│   ├── run-report.renderer.ts                     o Markdown (porta usada pelo 37)
│   └── ports/                                     RunArchiveReader, RunArchiveWriter
├── adapter/inbound/http/workflow/
│   └── workflow-run-exchange.controller.ts
├── adapter/outbound/workflow/                     zip (yazl/yauzl), YAML pelo codec do 32
├── infrastructure/jobs/workflow-run-retention.job.ts
├── infrastructure/database/migrations/            origem, id de origem, hash, importada em/por
└── shared/i18n/locales/{en,pt-BR}.json            cabeçalho e relatório
web/src/features/workflow/
├── services/workflow-run-exchange.service.ts
├── hooks/useRunExport.ts · useRunImport.ts
└── components/RunExportDialog.tsx · RunImportDialog.tsx · ImportedRunBadge.tsx · RetentionNotice.tsx
mobile/lib/features/workflow/
├── domain/usecases/share_run.dart
├── data/engines/channel_file_sharer.dart          + Kotlin/Swift no canal próprio
└── presentation/widgets/imported_run_badge.dart · retention_notice.dart
scripts/workflow-run-fixtures.mjs                  os pacotes de teste, os maliciosos inclusive
e2e/specs/workflow-run-exchange.spec.ts
mobile/integration_test/workflow_run_exchange_test.dart
```

---

## Riscos e decisões em aberto

| # | Assunto | Estado |
|---|---|---|
| R-01 | **O 32 entrega a persistência diferente do que este plano supõe**: `workflow_versions.workflow_id` não anulável, sem ponto único de "a execução aceita controle", sem filtro de origem na lista. Mitigação: a B-02 confere o que o 32 entregou e ajusta a migration e as normas antes de qualquer código. Conferido em 2026-12-08: o `workflow_id` já é anulável e `workflow_runs.origin` já aceita `imported`; o ponto único de controle não existe e entra no domínio ([D-23](decisions.md#f0--normas-e-contrato)) | **em mitigação** |
| R-02 | **Tetos escolhidos antes de existir um pacote real**: o trabalho encadeado do [34](../34-workflow-chained-work/README.md) gera os logs grandes. Mitigação: tetos por variável de ambiente, com padrão ([D-07](decisions.md#f1--exportar)), e medição registrada quando o 34 fechar | **aberto** |
| R-03 | **Zip bomb, zip slip, link simbólico** no pacote importado. Mitigação: B-12 mede enquanto descompacta e recusa o layout fora do previsto, com um pacote malicioso por regra nas fixtures (B-28) | **aberto** |
| R-04 | **Um log exportado leva um segredo** que o teste imprimiu. Mitigação: o aviso antes de exportar, o fato na trilha com quem e o quê; filtro de segredo fica fora | **aceito** |
| R-05 | **Markdown colado num PR executa marcação** vinda do agente (HTML, link disfarçado, cerca de código que fecha cedo). Mitigação: B-08 escapa o texto e dimensiona as cercas pelo conteúdo | **aberto** |
| R-06 | **Pacote grande na memória do navegador** (o `api.bytes` devolve um blob). Mitigação: o teto da [D-07](decisions.md#f1--exportar) limita; se a medida do R-02 mostrar pacotes acima de dezenas de MiB, o download passa a stream | **aberto** |
| R-07 | **A caixa e os lembretes do 31 passam a ver decisões importadas** se o filtro de origem faltar em algum caminho. Mitigação: o filtro entra na consulta do repositório, não em cada chamador, com cenário para a caixa, o lembrete e o push (S-100, S-101) | **aberto** |
| R-08 | **O compartilhar do app depende do manifest** (FileProvider), e mudança de manifest não é coberta pelo e2e de login. Mitigação: [D-19](decisions.md#f4--mobile) reusa o canal e o FileProvider do plano 18, sem mudança de manifest; o iOS cai no "salvar como" ([D-22](decisions.md#f4--mobile)) | **fechado** |
| R-09 | **Outra sessão rodando `verify` na mesma árvore** derruba os portões. Mitigação: conferir com `ps` antes de cada `pnpm verify` | **aberto** |

---

## Como executar este plano

Sob o [protocolo de validação](../../architecture/shared/11-validation-protocol.md):

1. **Estágio 0** — revise a [matriz de cenários](scenarios.md) antes de começar, e feche as
   decisões 🔲 de [decisions.md](decisions.md) que bloqueiam a fase.
2. Uma fase por vez, em ordem. Fase é a unidade do ciclo de validação.
3. Ao fim de cada fase: `pnpm verify`. Vermelho → corrige e **reinicia do primeiro portão**.
4. Registre cada ciclo em [progress.md](progress.md).
5. Três ciclos sem progresso no mesmo portão → **pare e escale**.

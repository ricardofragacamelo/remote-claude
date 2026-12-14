# Plano 38 — Assistente de construção de workflow

**Objetivo:** no editor de workflow, a pessoa descreve em texto o que quer, e uma sessão do agente
local — que recebe como funciona a linguagem `workflow@1` e o que esta instalação oferece — devolve
um workflow completo, já validado pelo backend, que o editor mostra como diff para a pessoa aplicar
ou descartar.

**Critério de conclusão — é um comando, não uma opinião:**

```bash
pnpm verify:full         # portões 1-11, sai com código 0
pnpm test:e2e:mobile     # o e2e do app, que o verify:full não roda (o portão 9 é só o web)
```

**Depende de:** [plano 36 — Editor e fluxo visual](../36-workflow-visual-editor/README.md) (o editor,
o texto como fonte, o `validate` com erros por linha, o diff do conflito), [plano 35 — Respostas
automáticas](../35-workflow-auto-answers/README.md) (a sessão interna somente leitura com saída
estruturada, `readOnlyOpening`), [plano 34 — Trabalho encadeado](../34-workflow-chained-work/README.md)
(os modelos do produto e os perfis de autonomia) e [plano 13](../13-claude-settings/README.md) (o
catálogo de modelos do motor).

**Insumo:** pedido do usuário em 2026-12-14 — "no editor eu quero adicionar um prompt para um modelo
para ajudar a construir, e que nesta sessão de construção seja enviado contexto de como funciona a
linguagem e modelo usado" —, com as quatro escolhas dele no mesmo dia: o agente local, proposta com
diff, o contexto inteiro e "validar + ler a pasta" ([decisions.md](decisions.md#f0--normas-adr-e-contrato)).


Arquivos irmãos: [matriz de cenários](scenarios.md) · [decisões em aberto](decisions.md) ·
[progresso](progress.md).

---

## Por quê

Escrever um workflow exige conhecer o formato: os gatilhos, as ações, os templates, as condições, os
limites. O editor do plano 36 ajuda a montar, mas a pessoa ainda precisa saber **o que** montar. O
agente local já sabe ler um projeto e escrever código; o que falta é ele conhecer a linguagem e o que
esta instalação aceita, e o produto conferir o que ele escreve antes de mostrar.

Três escolhas guiam o desenho:

1. **Nada entra no workflow sem o clique da pessoa.** O assistente propõe; o editor mostra o diff e o
   desenho; aplicar troca o texto do editor (desfazível), e salvar e ativar continuam como no 32 e no
   36 — com a revisão da ativação, que mostra as permissões que o texto pede.
2. **O backend valida antes de mostrar.** Cada proposta passa pelo mesmo validador do editor; com
   erros, o backend devolve os erros à sessão e pede o texto corrigido, até um teto
   ([D-05](decisions.md#f0--normas-adr-e-contrato)). A pessoa não recebe proposta quebrada sem saber.
3. **A sessão não muda nada na máquina.** Somente leitura, na pasta que a pessoa escolhe, sem os
   servidores MCP da pessoa e sem disparar os gatilhos dos workflows dela
   ([D-06](decisions.md#f0--normas-adr-e-contrato)).

---

## Escopo

| Entra | Fase |
|---|---|
| ADR-032, normas emendadas, contrato HTTP (e a origem nova no WS) nas três pontas, o guia da linguagem | F0 |
| A origem `builder` da sessão, a abertura somente leitura na pasta, sem MCP e sem gatilho; a montagem do contexto | F1 |
| A conversa: abrir, mandar turno, ler, encerrar; o laço de validação; o andamento; os limites | F2 |
| O painel "Assistente" no editor: pasta, modelo, conversa, proposta com diff, aplicar e descartar; a origem na lista de sessões no web e no app | F3 |
| E2E com o motor falso e os portões completos | F4 |

**Não entra:**

- **O assistente no app** — o app não edita workflow (plano 36, D-05 da proposta). Ele só ganha o
  rótulo da origem `builder` na lista de sessões, porque o contrato muda nas três pontas.
- **Uma ferramenta do produto dentro da sessão** — exigiria emendar a ADR-018 (MCP só por
  `setMcpServers`, estrito e vazio). A validação vem pelo laço do backend ([D-04](decisions.md#f0--normas-adr-e-contrato)).
- **Guardar a conversa no banco** — ela vive com a sessão ([D-07](decisions.md#f0--normas-adr-e-contrato)).
- **Gerar e salvar sem a pessoa** — não existe "aplicar e salvar" num clique.

---

## Fases

| Fase | Arquivo | Entrega | Tarefas | Estado |
|---|---|---|---|---|
| F0 | [Normas, ADR e contrato](F0-norms.md) | ADR-032; normas; contrato; guia da linguagem | B-01…B-04 | ✅ |
| F1 | [A sessão de construção](F1-builder-session.md) | origem `builder`; abertura somente leitura; contexto | B-05…B-07 | ✅ |
| F2 | [A conversa](F2-conversation.md) | casos de uso e rotas; laço de validação; andamento; limites | B-08…B-11 | ✅ |
| F3 | [O painel no editor](F3-web-panel.md) | painel "Assistente"; proposta com diff; a origem no web e no app | B-12…B-16 | ✅ |
| F4 | [E2E](F4-e2e.md) | o assistente pela porta do usuário; os portões completos | B-17…B-18 | 🔲 |

---

## Rastreio

| Requisito | Tarefas | Documento normativo | Cenários |
|---|---|---|---|
| Decisões do assistente registradas | B-01 | [00-decisions](../../architecture/shared/00-decisions.md) | S-01, S-02 |
| Contrato nas três pontas | B-03 | [05-websocket-protocol](../../architecture/shared/05-websocket-protocol.md) | S-03…S-07 |
| O guia cobre a linguagem inteira | B-04 | [backend/04](../../architecture/backend/04-engine-integration.md) | S-08…S-11 |
| Sessão `builder`: somente leitura, sem MCP, sem gatilho | B-05, B-06 | [12-engines](../../architecture/shared/12-engines.md) | S-12…S-22 |
| O contexto enviado | B-07 | [backend/04](../../architecture/backend/04-engine-integration.md) | S-23…S-31 |
| A conversa e as rotas | B-08 | [04-errors-and-http](../../architecture/shared/04-errors-and-http.md) | S-32…S-42 |
| O laço de validação | B-09 | ADR-032 | S-43…S-49 |
| O andamento | B-10 | [web/04-state-and-data](../../architecture/web/04-state-and-data.md) | S-50…S-53 |
| Fim, concorrência e limites | B-11 | ADR-032 | S-54…S-60 |
| O painel e a proposta | B-12…B-15 | [web/03](../../architecture/web/03-ui-system.md) | S-61…S-80 |
| A origem na lista, web e app | B-16 | [mobile/04](../../architecture/mobile/04-ui.md) | S-81…S-83 |
| E2E e portões | B-17, B-18 | [06-testing-strategy](../../architecture/shared/06-testing-strategy.md) | S-84…S-88 |

---

## Artefatos

```
backend/src/
├── domain/session/value-objects/session-starter.value-object.ts   + kind 'builder'
├── application/workflow/builder/
│   ├── language-guide.ts            o guia da linguagem (texto do prompt, neutro)
│   ├── builder-context.ts           monta o contexto do primeiro turno e dos seguintes
│   ├── builder-dialect.ts           o esquema da saída estruturada {reply, yaml}
│   ├── builder-conversations.ts     as conversas vivas, em memória
│   ├── builder.use-cases.ts         abrir, turno, ler, encerrar; o laço de validação
│   └── ports/builder-sessions.port.ts
├── adapter/outbound/workflow/session-module.builder-sessions.ts
└── adapter/inbound/http/workflow/workflow-builder.controller.ts
packages/contracts/schema/http/workflow-builder-*.schema.json · origem builder em session.started
web/src/features/workflow-editor/
├── components/BuilderPanel.tsx · BuilderProposal.tsx · BuilderSetup.tsx
├── hooks/useBuilderConversation.ts
└── services/workflow-builder.service.ts
e2e/specs/workflow-builder.spec.ts · e2e/scenarios/workflow-builder.json
```

---

## Riscos e decisões em aberto

| # | Assunto | Estado |
|---|---|---|
| R-01 | **O contexto é grande** (o esquema tem ~40 KB). Mitigação: vai inteiro só no primeiro turno (D-10), com teto medido e teste de tamanho | **aberto** |
| R-02 | **O modelo inventa campo ou ação.** Mitigação: o laço de validação (D-05) e a proposta marcada inválida quando o teto se esgota | **aberto** |
| R-03 | **Injeção por arquivo da pasta** — um arquivo lido pede ao modelo que escreva um workflow perigoso. Mitigação: somente leitura, nada aplicado sem clique, salvo inativo, e a revisão da ativação mostra as permissões | **aberto** |
| R-04 | **O motor não tem saída estruturada ou somente leitura.** Mitigação: `409 ENGINE_CAPABILITY_UNAVAILABLE` traduzido no painel, sem abrir sessão | **aberto** |
| R-05 | **A sessão ocupa vaga** do teto de sessões. Mitigação: uma conversa por aba, encerrada ao sair do editor, e o TTL ocioso das sessões (D-12) | **aberto** |
| R-06 | **O guia envelhece** quando o formato ganha ação ou gatilho. Mitigação: o teste do guia lê o esquema e falha quando um nome falta (S-08) | **aberto** |

---

## Como executar

Pelo [protocolo de validação](../../architecture/shared/11-validation-protocol.md): `pnpm verify` ao
fim de cada fase, `pnpm verify:full` e `pnpm test:e2e:mobile` ao fim da F4.

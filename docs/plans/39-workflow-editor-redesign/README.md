# Plano 39 — Editor de workflow redesenhado e o assistente ao vivo

**Objetivo:** o editor de workflow ocupa a tela e se explica sozinho — uma barra que diz o estado
do texto, o modo Desenho (paleta, canvas e inspetor) e o modo Texto, desfazer e refazer à vista, o
desenho que segue o texto mesmo com erros, nós legíveis — e o assistente do plano 38 vira uma coluna
própria com a conversa **ao vivo pelo WebSocket**, como o painel do agente nas pastas.

**Critério de conclusão — é um comando, não uma opinião:**

```bash
pnpm verify:full         # portões 1-11, sai com código 0
pnpm test:e2e:mobile     # o e2e do app, que o verify:full não roda (o portão 9 é só o web)
```

**Depende de:** [plano 36 — Editor e fluxo visual](../36-workflow-visual-editor/README.md) (o
editor, o texto como fonte, o `validate` e o grafo) e [plano 38 — Assistente de construção de
workflow](../38-workflow-builder-assistant/README.md) (a sessão `builder`, a conversa, a proposta).

**Insumo:** o uso real do editor pelo usuário em 2026-12-15, com duas capturas de tela, e seis pedidos
no mesmo dia:

1. "melhorar a interface ocupar melhor o espaço da tela, não achei uma paleta para criar os itens no
   editor visual";
2. "o assistente parece estar usando um polling, deveria ser um websocket com um retorno melhor para o
   usuário, mais parecido com o prompt que já tem para as pastas";
3. "eu fiz uma pergunta para o assistente, mas não retorna" — o diagnóstico: a sessão trabalhou 3,5 min
   (leu a pasta e abriu dois subagentes) e foi encerrada antes de responder; o painel só dizia
   "pensando", sem nada do que o agente fazia ([D-01](decisions.md#f0--normas-contrato-e-desenho));
4. "eu coloquei um item com erro não desenhou, preciso que desenhe até para poder arrumar, falta um
   undo e redo também";
5. "melhorar a interface no geral, as coisas não estão claras, está bem pobre", "tente procurar
   melhor até mesmo na web, um layout de editor melhor";
6. "sem perder a nossa identidade visual, mas pode melhorar a identidade visual";
7. "onde aparecem os erros tipo falta session, falta prompt, dar uma ajuda melhor, ter uma forma de
   corrigir automaticamente".

Arquivos irmãos: [matriz de cenários](scenarios.md) · [decisões](decisions.md) ·
[progresso](progress.md).

---

## Por quê

O editor do 36 tem tudo o que o formato pede, mas esconde: a paleta é uma aba entre cinco, embaixo
do texto; o canvas divide a tela com o texto e com um painel de abas que quebra em duas linhas; a
moldura de tela come o topo e as laterais (`max-w-7xl`, título e propósito); o desenho congela na
última versão válida no primeiro erro de esquema — justo quando a pessoa precisa ver onde errou; e o
assistente é uma aba apertada que, por polling, só diz "pensando" enquanto o agente lê arquivos e
abre subagentes por minutos.

## A pesquisa

Os editores de fluxo mais usados convergem num molde ([D-02](decisions.md#f0--normas-contrato-e-desenho)):

- **AWS Step Functions Workflow Studio**: modos **Design** e **Code** no topo; no Design, o navegador
  de estados à esquerda (abas, busca), o canvas no meio com a barra de desfazer, apagar e zoom, e o
  **inspetor** à direita, com o trecho do texto do estado escolhido; no Code, o editor de texto com o
  grafo ao vivo ao lado ([docs](https://docs.aws.amazon.com/step-functions/latest/dg/workflow-studio.html)).
- **Zapier**: o Copilot é uma coluna com a caixa de pedido embaixo, que **narra o que faz enquanto
  faz**; o canvas no meio; a configuração do passo à direita
  ([Copilot](https://help.zapier.com/hc/en-us/articles/23503999825421-Build-Zaps-faster-using-AI-powered-Copilot-Beta)).
- **Lightning Design System (builders)**: painéis fixos, não flutuantes, quando a configuração é
  densa; selecionar no canvas abre as propriedades ([guia](https://lightningdesignsystem.com/guidelines/builder/canvas)).
- **n8n**: o painel de nós abre por atalho (`N`), e o "focus panel" mostra os parâmetros do nó
  escolhido à direita do canvas ([atalhos](https://docs.n8n.io/build/keyboard-shortcuts)).
- **React Flow** (a biblioteca do desenho): a barra lateral de arrastar para o canvas e o desfazer
  sobre o estado são o molde dos exemplos oficiais ([workflow editor](https://reactflow.dev/ui/templates/workflow-editor)).

Duas diferenças nossas, mantidas: **o texto é a fonte** (ADR-029) — o modo Texto não é uma cópia, é o
documento —, e o **assistente fica à direita**, onde o painel do agente já fica no workbench: a
identidade do produto vale mais do que copiar o lado do Zapier.

## O desenho

```
┌─ ← Workflows │ Nome do workflow  v3 · Ativo │ ● Não salvo │ ✓ Válido │ [Desenho|Texto] │ ↶ ↷ │ Testar  Salvar  Salvar e ativar │ ✦ Assistente │ ? ─┐
├──────────────┬───────────────────────────────────────────┬──────────────────────┬────────────────────┤
│ Adicionar    │ ┌ Desenho|Lista ─ − + ⤢ ─ Reorganizar ─ ⓘ ┐ │ Passo · Teste ·      │ Assistente         │
│ passo        │                                           │ Versões              │ pasta · modelo · ⏹ │
│ [ buscar  ]  │        ( ▶ Gatilho: manual )              │                      │                    │
│ Agente       │               │                           │  start               │  você: monte …     │
│  ▣ Sessão    │        ┌─────────────────┐                │  Enviar aviso        │  ▸ leu 4 arquivos  │
│ Pessoas      │        │▌🔔 start        │                │  [formulário]        │  ▸ subagente …     │
│  ◇ Decisão   │        │▌Enviar aviso    │                │                      │  resposta…         │
│ Controle     │        └─────────────────┘                │  Ver no texto        │ ┌ proposta (diff) ┐ │
│  ⟳ Repetir   │               │                           │                      │ └ Aplicar Descart ┘ │
│ …            │             ( ⚑ fim )                     │                      │ [ pedido…      ⏎ ] │
├──────────────┴───────────────────────────────────────────┴──────────────────────┴────────────────────┤
│ Problemas (2) — Linha 9: falta title · Linha 9: falta questions                          [recolher] │
└───────────────────────────────────────────────────────────────────────────────────────────────────────┘
```

- **A tela inteira** ([D-03](decisions.md#f0--normas-contrato-e-desenho)): a rota do editor usa a
  moldura em modo `fill` — sem largura máxima, o título e o propósito numa linha baixa, e o editor
  com a altura que sobra.
- **A barra do topo** diz o que importa sem abrir nada: o estado de salvamento, a validade (que abre
  os problemas), o modo, desfazer e refazer com atalho no tooltip, as três ações e o botão do
  assistente ([D-04](decisions.md#f0--normas-contrato-e-desenho)).
- **Modo Desenho**: paleta | canvas | inspetor. **Modo Texto**: o texto | o desenho ao vivo. Os
  dois mostram o **painel de problemas** embaixo. O assistente é uma coluna opcional à direita nos
  dois modos ([D-05](decisions.md#f0--normas-contrato-e-desenho)).
- **A paleta** ([D-06](decisions.md#f0--normas-contrato-e-desenho)): sempre à vista no modo Desenho,
  com busca, grupos por categoria, ícone, nome e uma linha do que a ação faz; arrastar para o canvas
  ou clicar (entra depois do passo escolhido, e a paleta diz isso); recolhível a uma faixa de ícones.
  O passo novo nasce **válido**: com os campos obrigatórios preenchidos por um exemplo
  ([D-07](decisions.md#f0--normas-contrato-e-desenho)).
- **O desenho segue o texto com erros** ([D-08](decisions.md#f0--normas-contrato-e-desenho)): um
  texto que é YAML do nosso formato mas não passa no esquema é desenhado por um **esboço** — os
  passos quebrados no lugar, com o tipo e a marca de erro. Só texto que nem é YAML mantém o último
  desenho acinzentado.
- **Nós legíveis e a identidade estendida** ([D-09](decisions.md#f0--normas-contrato-e-desenho)):
  cada categoria tem um token de cor nos dois temas (agente, pessoas, controle, avisos, fim e falha),
  usado na faixa do nó, no ícone e na paleta; o nó mostra o nome do passo e o rótulo da ação; erro é
  borda, ícone e contagem.
- **O assistente ao vivo** ([D-10](decisions.md#f0--normas-contrato-e-desenho),
  [D-11](decisions.md#f0--normas-contrato-e-desenho)): a coluna mostra a conversa da sessão do
  assistente **como a das pastas** — o texto chegando, os cartões das ferramentas, os subagentes, o
  pensamento dobrado —, com o pedido da pessoa no lugar do prompt montado pelo backend, a rodada de
  correção como uma linha própria, e a proposta como cartão com o diff acima da caixa. O estado da
  conversa chega por um *watch* no WebSocket, e o polling sai.

- **Problemas que se explicam e se corrigem** ([D-17](decisions.md#f0--normas-contrato-e-desenho),
  [D-18](decisions.md#f0--normas-contrato-e-desenho), [D-19](decisions.md#f0--normas-contrato-e-desenho)):
  cada problema diz o passo, o campo, o que o campo é e um exemplo; o que tem correção certa ganha
  **Corrigir** (e **Corrigir tudo**, e a lâmpada do texto); o resto, **Pedir ao assistente**.

---

## Escopo

| Entra | Fase |
|---|---|
| Normas (web/03, ADR-029 e ADR-032 emendadas), o contrato (watch do assistente, `sent`, `sketch`, `starter`, `fix`), o `kind` `answer`, os tokens de categoria | F0 |
| Backend: o esboço do desenho, os passos que nascem válidos, as correções certas, o watch do assistente, o `answer` no motor | F1 |
| Web: a moldura, a barra, os modos, a paleta, o canvas, os nós, o inspetor, os problemas com ajuda e correção | F2 |
| Web: o assistente ao vivo — a conversa da sessão, o watch, a coluna | F3 |
| E2E e os portões completos | F4 |

| Não entra | Por quê |
|---|---|
| O app (Flutter) desenhar o editor | o editor é só do web (36 · D-01); o app recebe só os tipos gerados do contrato |
| Ferramenta do produto dentro da sessão do assistente | a ADR-018 segue valendo (38 · D-04) |
| Persistir a conversa do assistente | segue em memória (38 · D-07) |
| Arrastar um passo para dentro de um grupo pela paleta | o 36 já faz pelo formulário e pelo texto; o gesto fica para quando alguém pedir |

---

## Fases

| Fase | Arquivo | Entrega | Tarefas | Estado |
|---|---|---|---|---|
| F0 | [Normas](F0-norms.md) | normas, contrato, `answer`, tokens | B-01…B-04 | ✅ |
| F1 | [Backend](F1-backend.md) | esboço, passos válidos, watch, `answer` | B-05…B-08 | ✅ |
| F2 | [O editor](F2-editor-layout.md) | moldura, barra, modos, paleta, canvas, nós, inspetor, problemas | B-09…B-15 | ✅ |
| F3 | [O assistente ao vivo](F3-live-assistant.md) | a conversa da sessão, o watch, a coluna, a ajuda | B-16…B-19 | ✅ |
| F4 | [E2E](F4-e2e.md) | o editor e o assistente pela porta do usuário; os portões completos | B-20…B-21 | ✅ |

## Mapa de normas

| Área | Tarefas | Norma | Cenários |
|---|---|---|---|
| Normas e contrato | B-01…B-04 | [web/03](../../architecture/web/03-ui-system.md), [05-websocket-protocol](../../architecture/shared/05-websocket-protocol.md), [12-engines](../../architecture/shared/12-engines.md) | S-01…S-12 |
| Backend | B-05…B-08 | [backend/03](../../architecture/backend/03-modules.md), [backend/04](../../architecture/backend/04-engine-integration.md), [backend/06](../../architecture/backend/06-realtime.md) | S-13…S-40 |
| O editor | B-09…B-15 | [web/01](../../architecture/web/01-architecture.md), [web/03](../../architecture/web/03-ui-system.md) | S-41…S-78 |
| O assistente ao vivo | B-16…B-19 | [web/03 · o painel do agente](../../architecture/web/03-ui-system.md#o-painel-do-claude--três-faixas) | S-79…S-96 |
| E2E e portões | B-20, B-21 | [06-testing-strategy](../../architecture/shared/06-testing-strategy.md) | S-97…S-101 |

---

## Riscos e decisões em aberto

| # | Risco | Mitigação |
|---|---|---|
| R-01 | o esboço desenha algo que o texto não diz | o esboço só troca o corpo do passo quebrado; nome, ação e ligações vêm do texto, e o nó leva a marca de erro (S-13…S-18) |
| R-02 | o prompt montado pelo backend (guia, esquema) aparece na conversa | a coluna troca cada prompt da sessão pelo pedido da pessoa ou pela linha da correção, contados por `sent` (S-84) |
| R-03 | o watch perde um evento (reconexão) | o watch reabre e lê a conversa pelo `GET` (S-31, S-87) |
| R-04 | a tela nova quebra o e2e do 36 e do 38 | os specs são atualizados na mesma fase que muda a tela, e o F4 roda o conjunto |
| R-05 | a cor de categoria reprova o contraste | os tokens nascem com o teste de contraste nos dois temas (S-11) e o axe no e2e (S-99) |

Decisões: todas tomadas no planejamento, com o motivo, em [decisions.md](decisions.md).

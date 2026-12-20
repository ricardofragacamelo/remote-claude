# Design system — shadcn/ui + Tailwind

Voltar para o [índice do web](README.md).

---

## Como o shadcn/ui funciona (e por que isso importa)

shadcn/ui **não é uma dependência**. É um gerador: o comando copia o código-fonte do
componente para dentro do projeto, em `src/shared/components/ui/`. A partir daí, o código é
nosso.

Consequências práticas:

- Não existe "atualizar a biblioteca". Atualizar é regerar e revisar o diff.
- Customizar é editar o arquivo — não é preciso brigar com a API do componente.
- **Mas:** `src/shared/components/ui/` é território gerado. Edição ali precisa de comentário
  `// CUSTOM:` explicando o que foi mudado, senão a próxima regeneração apaga em silêncio.

### Adicionando um componente

```bash
pnpm dlx shadcn@latest add dialog
```

Antes de adicionar, verifique se já existe. Duas variantes do mesmo botão é como um design
system morre.

---

## Camadas de componente

```
shared/components/ui/       primitivos gerados (Button, Dialog, Input)   — território shadcn
shared/components/          compostos genéricos (ErrorState, EmptyState) — nossos
features/*/components/      componentes de domínio (PermissionPrompt)    — nossos
```

Regra: componente de feature **compõe** primitivos; não reimplementa. Se você está escrevendo
um `<div>` com `role="dialog"`, pare — use o `Dialog`.

---

## Tailwind — regras de uso

### Utilitários no JSX, sem CSS solto

```tsx
<div className="flex items-center gap-3 rounded-lg border p-4">
```

Nada de arquivo `.css` por componente, nada de `styled-components`. O CSS global existe só
para tokens de tema e reset.

### Sempre `cn()` para classe condicional

```tsx
import { cn } from '@/shared/lib/utils'

<button className={cn('rounded px-3 py-2', isActive && 'bg-primary', className)} />
```

`cn()` resolve conflito de classe Tailwind (`p-2` + `p-4` → vence a última). Concatenar
string à mão produz bug de estilo que só aparece em certa combinação de props.

**Token novo na escala entra também no `cn()`.** O `tailwind-merge` só conhece os nomes do
Tailwind: qualquer `text-*` desconhecido vira, para ele, uma cor — e ao lado de
`text-muted-foreground` o `text-ui-sm` era descartado como "a cor mais antiga", e todo tab do
workbench caía nos 16 px do navegador. Por isso `src/shared/lib/utils.ts` declara ao merger os
tamanhos, famílias, pesos e espaçamentos do `@theme` de `globals.css`. Verificado por
`test/unit/shared/lib/utils.spec.ts`, que lê o `@theme` e falha para um token que o merger não conhece.

### Variantes com CVA, nunca com `if` de className

```tsx
const badge = cva('inline-flex items-center rounded-full px-2 py-1 text-xs', {
  variants: {
    tone: { neutral: 'bg-muted', danger: 'bg-destructive text-destructive-foreground' },
  },
  defaultVariants: { tone: 'neutral' },
})
```

### Token semântico, nunca cor literal

```tsx
<div className="bg-destructive text-destructive-foreground" />   ✅
<div className="bg-red-500 text-white" />                        ❌
```

Cor literal quebra o tema escuro e impede rebranding. O token diz **o papel**
(`destructive`), não a cor — e é isso que sobrevive a uma mudança de paleta.

---

## Tema

Tokens em `src/styles/globals.css`, como CSS custom properties. Claro e escuro definidos
pelos mesmos nomes:

```css
:root            { --background: …; --foreground: …; --destructive: …; }
.dark            { --background: …; --foreground: …; --destructive: …; }
```

Regras:

- **Nunca** defina uma cor apenas dentro de `.dark`. Toda variável existe nos dois temas —
  verificado por teste.
- Tema escuro não é opcional: esta é uma ferramenta de desenvolvedor. **Dois temas, claro e escuro,
  e só eles**; escuro é o default quando `prefers-color-scheme: dark`. A **preferência** tem três
  valores — claro, escuro e "do sistema", o padrão —, e "do sistema" acompanha o sistema operacional
  com a página aberta ([06 · D-32](../../plans/06-workbench/decisions.md#d-32--o-que-a-f5-decidiu-na-execução)).
- A preferência do usuário persiste em `localStorage`, por visitante, com `prefers-color-scheme`
  como default — e `localStorage` inacessível cai no default, sem quebrar. Toda conveniência por
  visitante passa por `shared/lib/visitor-storage.ts` (prefixo `rc.visitor.`, `try/catch`), nunca por
  `localStorage` direto — e nunca uma credencial.

### O sistema visual

O que torna a ferramenta "profissional e organizada" é consistência, e consistência só existe se for
verificada:

- **densidade no molde do VS Code**: linhas de lista e itens de árvore compactos, cabeçalhos de
  painel baixos — **sem** abrir mão do alvo de toque de 44×44 px abaixo de `md`
  ([Responsividade](#responsividade)). Duas densidades, por visitante: `compact` (o padrão) e
  `comfortable`, que troca os tokens da escala por `data-density` no `<html>` — o componente continua
  nomeando o token, e o alvo de toque é o mesmo nas duas;
- **escala por token** em `globals.css` — tamanhos de texto da UI e do código, pesos, espaçamentos,
  raios. Componente usa o token, nunca o valor: `text-ui`, `text-ui-sm`, `text-ui-xs` (a letra miúda do painel: chips, badges, faixas de uma linha), `font-code`, `h-row` (22 px),
  `h-header` (36 px), `w-rail` (48 px), `size-touch` (44 px), `font-ui-strong`;
- **cor de categoria de passo** do workflow: seis tokens, `--flow-agent`, `--flow-human`,
  `--flow-control`, `--flow-notify`, `--flow-end` e `--flow-fail`, nos dois temas, derivados do
  primário e das cores de estado — a faixa e o ícone do nó e a paleta do editor os usam, nunca a cor
  literal; cada um passa 3:1 sobre o cartão e o fundo, verificado por teste
  ([plano 39 · D-09](../../plans/39-workflow-editor-redesign/decisions.md#f0--normas-contrato-e-desenho));
- **o botão** (`ui/button`): `primary`, `outline`, `destructive` e `ghost` (o estado que também é
  botão, numa barra densa); os tamanhos `default`, `touch` e `sm` — 32 px de `md` para cima e o alvo
  de toque abaixo, para as barras de uma tela de trabalho
  ([plano 39](../../plans/39-workflow-editor-redesign/progress.md));
- **ícones só do `lucide-react`**; ícone sem texto tem `aria-label` traduzido **e** tooltip — o
  `IconButton` de `shared/components/` exige os dois pelo tipo;
- contraste AA nos dois temas, verificado pelo axe — também no editor de código: os temas do Monaco
  são os dele com o que fica abaixo de 4,5:1 corrigido (o escuro, os comentários; o claro, as chaves
  do YAML, os números, os comentários, os nomes de atributo e os fundos do diff — [plano 38 · D-29](../../plans/38-workflow-builder-assistant/decisions.md#f4--e2e));
- cor literal em classe (`bg-[#…]`, `text-red-500`) em componente de feature, e ícone de outra
  biblioteca, são recusados pelo lint — a regra que não é verificada por máquina não existe.

---

## Acessibilidade — não é opcional

O app tem um fluxo em que o usuário autoriza a execução de comando destrutivo. Um diálogo mal
construído aqui é risco real.

| Regra | Por quê |
|---|---|
| Todo controle interativo é `<button>` / `<a>` | `<div onClick>` não recebe foco nem teclado |
| Foco visível, sempre | `outline-none` sem substituto é proibido |
| Diálogo prende o foco e fecha no `Esc` | o primitivo do shadcn já faz — use-o |
| Ícone sem texto tem `aria-label` traduzido | leitor de tela |
| Contraste mínimo AA (4.5:1) | |
| **Ação destrutiva nunca é o botão com foco inicial** | evita aprovar `rm -rf` no Enter |
| Erro é anunciado (`role="alert"`) | |

`eslint-plugin-jsx-a11y` roda no CI e reprova.

---

## Qualidade de interface — nunca a tela "simples"

Pedido do usuário (2026-12-17), e vale para toda tela, seção, diálogo e componente: **a interface é
desenhada, não montada pelo caminho mais curto.** Uma tela que só "funciona" — uma lista crua, um
formulário sem hierarquia, um texto sem explicação — é uma tela pobre, e é rejeitada em review como
qualquer outro defeito.

O checklist antes de dar uma tela por pronta:

1. **Componentes do design system**, nunca HTML cru estilizado à mão quando existe um componente
   (`Button`, `Tooltip`, `Dialog`, `SearchField`, `FilterSelect`, `CountBadge`, `EmptyState`,
   `ErrorState`, `ScreenFrame`, `HelpDrawer`…). Faltou um, ele é criado em `shared/components` com a
   mesma linguagem visual, e não improvisado dentro da feature.
2. **Hierarquia visual clara:** título, subtítulo, rótulo, valor e texto de apoio com tamanhos,
   pesos e cores distintos (`text-ui`, `text-ui-sm`, `font-ui-strong`, `text-muted-foreground`);
   agrupamento por cartões, sanfonas ou seções, com espaçamento consistente.
3. **Estado sempre visível:** de onde vem um valor, se ele está alterado, pendente, com erro ou
   bloqueado aparece na própria linha, com selo e ícone — nunca só num tooltip ou só depois de um
   clique.
4. **Ajuda onde a dúvida nasce:** dica (tooltip) em cada item e em cada grupo dizendo para que serve
   e o que muda; ajuda da tela (`HelpDrawer`) explicando os conceitos.
5. **Os quatro estados** (carregando, vazio, erro, conteúdo) desenhados, com o estado vazio ensinando
   o que fazer.
6. **Ação com retorno:** salvar, copiar e restaurar mostram que aconteceram; uma ação destrutiva ou
   difícil de desfazer pede confirmação e diz o que vai acontecer.
7. **Busca, filtro e atalhos** quando a lista passa de uma tela; abrir e fechar todos quando há
   grupos.
8. **Acessibilidade e os dois temas:** teclado em tudo, `aria-*` corretos, foco visível, contraste
   dos tokens semânticos, axe limpo no claro e no escuro.
9. **Responsivo e com uma rolagem só:** a tela funciona abaixo de `md` sem rolagem horizontal, e a
   página nunca rola — quem rola é a caixa da tela ([a página nunca rola](#a-página-nunca-rola)); a
   tela nova entra em `e2e/scenarios/page-never-scrolls.json`.
10. **Conferida na tela de verdade**, por captura, nos dois temas, antes de entregar.

## Padrões de UI deste produto

### Estados de tela — os quatro, sempre

Toda tela que carrega dado trata **loading**, **erro**, **vazio** e **conteúdo**. Faltou um,
o review reprova.

- **Loading:** skeleton com a forma do conteúdo, não spinner centralizado.
- **Erro:** `<ErrorState>` com `t(error.messageKey)` e ação de recuperação. Ver
  [erros](../shared/04-errors-and-http.md).
- **Vazio:** `<EmptyState>` que explica o que fazer, não só "sem dados".

### Permissão — a tela mais importante

Quando chega `permission.requested`:

- Mostre o **comando exato** em bloco monoespaçado, sem truncar. O usuário está autorizando
  execução na própria máquina; esconder o conteúdo é inaceitável.
- Destaque visual por `riskHint` (`destructive` → tom `destructive`).
- Mostre a contagem regressiva até `expiresAt` — silêncio nega.
- Botão de negar recebe o foco inicial quando `defaultToNo` — **se ninguém está escrevendo**. Com o
  foco num campo ou no editor (a caixa do composer inclusive), o foco fica lá, e o pedido é anunciado
  (pílula e `aria-live`): um Enter de prompt nunca vira uma resposta ao pedido
  ([09 · D-13](../../plans/09-chat-layout/decisions.md#f4--inline)). Só na chegada: o card redesenhado
  não toma o foco de novo.
- O escopo (`once` / `session` / `project` / `always`) é escolha explícita, com `once` default.
  Cada opção diz **o que significa**, sem eufemismo e sem sigla — "não perguntar de novo neste
  projeto", "não perguntar de novo em lugar nenhum" —, com a validade da regra à vista.
- O **alcance** (`exact` / `prefix` / `tool`) vem do servidor em `reaches`, com os padrões de cada um,
  e só é escolhido quando há mais de um. Cada opção mostra os padrões por extenso. O pré-selecionado é
  `prefix` quando existe, `exact` para tool de caminho e URL, e `tool` quando é o único
  ([23 · D-09](../../plans/23-fluid-permissions/decisions.md#f2--alcance-das-regras)). A resposta leva
  `reach`, nunca um padrão. O alcance vale para `session`, `project` e `always`.
- Resolvida sem perguntar ninguém → a linha da tool diz **por quê**: "por uma regra" (`via: 'rule'`)
  ou "Permitir tudo" (`via: 'allowAll'`), e o texto genérico de aprovação automática para outro valor.
- Daqui se **chega à lista de regras**. É um dos dois pontos de entrada obrigatórios dela.
- Resolvida em outro dispositivo → o card se atualiza sozinho mostrando quem resolveu.

#### A pergunta — `QuestionCard`

Um pedido com `interaction.kind = 'question'` (o `AskUserQuestion` do Claude) não é um "Permitir /
Recusar": é o **card de pergunta**, no desvio do `PermissionRequestCard`, ao lado do
`PlanApprovalCard` ([plano 24](../../plans/24-structured-questions/F3-web.md)). Ele segue a extensão
do VS Code (o molde dos planos 09 e 10), com os ajustes da
[proposta §10.4](../../discovery/05-perguntas-estruturadas.md#104-o-card-de-pergunta-comportamento-comum):

- **uma pergunta por vez**, em abas com o `header`; a aba ganha a marca de respondida;
- **escolha única** é radio, e marcar uma opção numa pergunta que **não** é a última **avança
  sozinho** para a próxima; **escolha múltipla** é checkbox, que alterna e não avança. Inputs
  nativos, estilizados, como no `PlanApprovalCard` (sem Radix);
- **"Outro"** é sempre a última opção, criada pela tela; marcar abre um campo de texto com foco. Na
  múltipla convive com as outras. Marcado e vazio **não** conta como resposta;
- a opção cujo rótulo termina em "(Recommended)" é **destacada**, nunca pré-selecionada, e o rótulo
  não muda;
- **preview** só na escolha única com algum preview: um painel com o markdown seguro (o
  `ChatMarkdown`) da opção em foco ou sob o mouse, em caixa monoespaçada, empilhado em tela estreita;
  a opção sem preview diz "sem prévia";
- **"Enviar respostas"** fica desabilitado até toda pergunta ter resposta; **"Não responder"** e Esc
  abrem um motivo opcional — vazio, vai a chave padrão de recusa. Não há "Permitir", escopo nem
  alcance;
- contagem regressiva e "Estender" como no card de permissão; "enviando" bloqueia o card; com o
  socket fora, o rascunho fica e o envio volta a valer quando ele volta. O rascunho é por
  `requestId` e sobrevive ao replay do `attach`;
- `malformed: true` → só a explicação e "Não responder";
- teclado: ← e → trocam de pergunta, ↑ e ↓ andam nas opções, Enter ou espaço marcam, Ctrl/⌘+Enter
  envia; `role="radiogroup"` / `role="group"` com `aria-checked`. O foco chega na **primeira opção**,
  não na recusa (`defaultToNo: false`) — com a mesma exceção de quem está escrevendo.

Depois de respondida, a linha da tool (`AnsweredQuestions`) mostra cada pergunta com a escolhida
marcada, as outras esmaecidas e o texto do "Outro"; recusada mostra o motivo; sem respostas nossas
(sessão de outro cliente), as perguntas e o resumo. O rótulo da linha é "Perguntou: {header}" ou
"Fez {n} perguntas", e o aviso de espera diz "Aguardando sua resposta", nunca o texto da pergunta.

### Regras — onde a autorização é retirada

Regra de permissão é autorização **antecipada** para executar comando na máquina do usuário.
`always` significa, na prática, "não me pergunte mais". A tela de gestão de regras
([plano 15](../../plans/15-rules-management/README.md)) dá a esta lista controles de verdade — o que
cada regra deixa o agente fazer, em palavras; onde ela vale e quanto foi usada; criar, testar e
simular antes de gravar; revogar, com desfazer — sem perder nada do que o plano 03 entregou.

**O que não muda:**

- A lista mora em **rota própria** (`/rules`), não numa seção de configurações. A promessa é que
  revogar está a um clique; dentro de configurações fica a três.
- Dois pontos de entrada, e não só a rota: a **escolha de escopo** na tela de permissão, e a
  entrada com `auto: true` na **trilha** — os dois lugares onde a dúvida de fato nasce.
- Regra **expirada continua listada**, marcada como tal. Regra revogada some da listagem, por padrão
  (ver "Revogar e desfazer" abaixo).
- **Escolher `project` ou `always` pede um segundo passo, qualquer que seja o risco**, e o segundo
  passo diz o alcance por extenso: os padrões exatos que serão gravados, onde valem e por quanto tempo —
  os dois vindos da sugestão do servidor, nunca calculados aqui. Dele se chega a `/rules`
  ([03 · D-14](../../plans/03-rules-and-audit/decisions.md#d-14--escopo-persistido-sempre-pede-o-segundo-passo)).
- A regra aberta da trilha mora em `/rules/$ruleId`, em qualquer estado.

**A moldura e a navegação** são as do [plano 06](../../plans/06-workbench/README.md): título, propósito numa
linha, gaveta de ajuda, e a entrada "Regras" da navegação global com um selo de quantas regras
expiram nos próximos sete dias (também uma entrada na central de notificações — [D-18](../../plans/15-rules-management/decisions.md#d-18--por-onde-o-lembrete-de-expiração-chega)).

**A tela: abas, filtros, tabela, detalhe.**

- Abas por estado — `active` (default), `expired`, `revoked`, e `disabled` com as regras que a
  migração do [plano 28](../../plans/28-agent-neutral-core/F5-permission-dialect.md) desligou, listadas
  com o padrão antigo e o motivo, só para a pessoa recriar — nunca voltam a valer por `PATCH` nem por
  restauração. Filtros na **search** (escopo, decisão, `engine`, `kind`, pasta, busca livre, "expira
  antes de"), como `/audit`: o link sobrevive ao login.
- Tabela densa: escopo, `kind`, padrão, decisão, autor ("você", sempre), origem, data, **validade**
  com sinal de "perto de expirar" (menos de sete dias, calculado no cliente sobre o `expiresAt` do
  servidor — [03 · D-13](../../plans/03-rules-and-audit/decisions.md#d-13--perto-de-expirar-é-sete-dias)),
  uso e achados. Ordenação e busca no servidor; a listagem pagina por cursor, "carregar mais"
  acrescenta a página seguinte.
- Seleção com checkbox e menu de contexto (duplicar, testar, revogar, exportar). Atalhos de teclado e
  a paleta de comandos chegam às mesmas ações.
- Painel de detalhe lateral: a frase do que a regra faz — vem do `reach` que o servidor manda,
  **nunca** de reinterpretar o padrão no cliente ([03 · D-12](../../plans/03-rules-and-audit/decisions.md#d-12--o-alcance-vem-na-pergunta));
  a validade, com os atalhos de encurtar/estender; o uso (contagem, última vez, janela de 90 dias);
  os achados ("idêntica à regra X", "nunca responde: a regra Y bloqueia tudo que ela cobre"); as
  invocações que respondeu e a história da própria regra (concedida, validade mudada, revogada).

**O que se edita numa regra é só a validade** ([D-01](../../plans/15-rules-management/decisions.md#d-01--o-que-se-edita-numa-regra)):
mudar o padrão, o escopo ou a decisão é duplicar (o assistente abre preenchido) e revogar a original —
nunca um `PATCH` que troca o que uma entrada antiga da trilha diz que respondeu.

**Revogar e desfazer** ([D-02](../../plans/15-rules-management/decisions.md#d-02--revogadas-somem-ou-ficam-consultáveis),
[D-11](../../plans/15-rules-management/decisions.md#d-11--desfazer-a-revogação)): revogar avulso
continua **direto**, idempotente na UI, com "desfazer" no aviso — não uma confirmação antes, porque
revogar é a direção segura. Revogar em lote mostra a prévia (quantas, quais) antes, por ser efeito
amplo, e também oferece desfazer. A janela de desfazer é curta; depois dela, o caminho é duplicar pelo
assistente, com segundo passo. Falha ao revogar **mantém a linha**, com o erro traduzido ao lado — a
regra continua respondendo, e é isso que a tela existe para mostrar. Uma regra revogada continua
aberta em `/rules/$ruleId`, com a aba "Revogadas" para achá-la de novo.

**O assistente de criação, `/rules/new`** ([D-19](../../plans/15-rules-management/decisions.md#d-19--rota-própria-para-o-assistente)):
rota própria, com o rascunho na search — é por onde a trilha ("criar regra a partir desta invocação"),
duplicar e os modelos chegam, e o link sobrevive ao login. Passos: tipo (pelo `kind` canônico, com o
nome traduzido — o web não conhece nome de ferramenta de motor); padrão (prévia do servidor, debounced,
que mostra a frase, a largura e os exemplos do que casa e não casa antes de gravar); decisão; onde vale
(todo lugar, ou uma pasta pelo seletor do plano 06 — `project` vale nela **e nas subpastas**, nunca na
pasta-mãe acima, [D-10](../../plans/15-rules-management/decisions.md#d-10--project-alcança-as-subpastas));
validade; e a revisão — sempre o segundo passo, para `allow` e `deny`
([D-03](../../plans/15-rules-management/decisions.md#d-03--segundo-passo-e-step-up-ao-criar-pela-tela)),
com o alcance por extenso, os achados, o resumo da simulação e, para um `allow` largo, a confirmação
explícita (`unbounded` é bloqueado, nunca só avisado). Testar um comando e simular contra a trilha são
as mesmas ações, acessíveis também fora do assistente, sem gravar nada. Modelos prontos e exportar/
importar (com prévia e segundo passo) passam pela mesma validação de gramática e largura de uma regra
qualquer — aplicar um modelo **é** uma importação.

**A gramática e a ajuda:** o texto do núcleo nomeia o agente como `{agent}`; a gramática canônica
(`shell(git status:*)`, o que um prefixo não cobre, "lombada, não sandbox") é ajuda do núcleo; o que só
vale para o Claude — a forma `Tool(x:*)` de antes da migração, o que o CLI decide antes de perguntar —
é registrado por `web/src/engines/claude/` ([D-20](../../plans/15-rules-management/decisions.md#d-20--o-núcleo-neutro-do-plano-28-e-o-ruledialect)).

### Trilha de auditoria

Responde, sem que ninguém precise saber o que é um `sessionId`, **o que aconteceu** em cada invocação
— pedido, decisão, desfecho —, em qual pasta e conversa, e explica o que a própria tela é
([plano 14](../../plans/14-audit-explained/README.md)).

- **A moldura do plano 06.** Título, **uma linha de propósito** ("tudo o que o `{agent}` fez nesta
  máquina, e quem deixou"), ações à direita — exportar, visões, ajuda — e a gaveta de ajuda com o
  glossário, o porquê do registro antes da decisão, a retenção de 90 dias, o que **não** é gravado e o
  que é gravado de quem respondeu (o aparelho e o IP).
- **Resumo do período**, em cartões, do `GET /audit/summary`: invocações, sem pergunta, perguntadas,
  negadas, falharam, interrompidas, em execução agora. Cada cartão é um filtro: clicar aplica, e o filtro
  aparece como chip removível. Presets de período à vista (última hora, hoje, 7 e 30 dias, personalizado),
  no fuso do navegador, `from` incluído e `to` excluído.
- **Uma linha por invocação**, nunca uma por linha da tabela: ícone e nome pelo `kind` e pelo `label`
  do backend, **o assunto à vista** (o comando, o caminho — do `subject`), em mono, cortado com
  reticências e inteiro no tooltip; pasta; sessão (título da conversa, ou data); decisão e desfecho em
  chips; duração; quando (relativo, absoluto no tooltip). Fatos de conta entram na mesma linha do tempo,
  explicados por tipo. Agrupar por sessão, turno, pasta ou `kind`; ordenar por momento (nos dois
  sentidos), duração, `kind` ou pasta — ordenar por outra chave desliga o agrupamento, exceto pela mesma
  chave. Abaixo de `md`, cartões compactos, sem scroll horizontal.
- **Nenhum filtro pede um id.** Sessão por combobox (pasta, título, data, com busca), tipo de ferramenta e
  pasta das facetas, decisão e desfecho em chips multisseleção, período pelos presets, e busca no input
  com espera entre teclas e aviso inline para termo curto. Os filtros ativos aparecem como chips
  removíveis, com "limpar tudo". O web nunca decide nada por nome de ferramenta, `origin.native` ou campo
  do input: desenha pelo `kind`.
- **O detalhe conta a história em frases** — painel lateral em `md+`, página inteira em tela pequena:
  "Registrado às 22:43:07 → perguntado → aprovado por você, no celular «Pixel 8», às 22:43:12 → executou
  em 1,2 s e saiu com código 1". Uma frase por combinação, montada por função pura; "o que isso
  significa" para quem não conhece o produto, com "saiba mais" que leva à seção da ajuda. O input exato
  (o JSON, pelo único componente que o desenha, com copiar), os vínculos — a conversa naquele ponto, a
  regra (abre `/rules/$ruleId` em qualquer estado: ativa com o botão de revogar, revogada dizendo
  quando, nunca uma página vazia), a sessão e a pasta (filtram), o aparelho, o `traceId` (copiar).
  Nunca o conteúdo de arquivo lido: de um `file.read` a tela recebe o caminho e a janela.
- **Endereço permanente**: `/audit/invocations/$invocationId` e `/audit/events/$eventId`. Aberto
  deslogado, volta ao mesmo item depois do login; purgado, diz "removido pela retenção de 90 dias";
  inexistente, o erro com o caminho de volta.
- **A tela é um link**: filtros, agrupamento, ordenação, visão e o item aberto vivem na search. O filtro
  de texto é rascunho até assentar — uma navegação por pausa, não por tecla. Filtro novo recomeça do topo
  e descarta o que ainda chegava do anterior; "carregar mais" que falha **mantém** o que já está na tela.
- **Visões salvas** (no servidor, por usuário) e **entradas novas** pelo stream de trilha: "N novas" no
  topo, sem mexer na rolagem; clicar recomeça a lista. A lista ordenada é um retrato até lá.
- **Estado vazio que ensina**: sem filtro, "nada rodou ainda — abra uma pasta e peça algo ao
  `{agent}`"; com filtro, "nenhuma invocação com estes filtros" e "limpar filtros". Teclado: ↑/↓ e
  `j`/`k` movem, `Enter` abre, `Esc` fecha e devolve o foco, `/` foca a busca — atalhos também na
  command palette.

### Dispositivos — onde um celular ganha e perde o poder de decidir

Aprovar um aparelho é autorizar, de antemão, quem segura aquele telefone a mandar executar comando na
máquina. A tela onde isso se decide é a mais clara do produto, não a mais magra
([plano 17](../../plans/17-devices/README.md)). A regra que ela opera é a do
[08-authentication](../shared/08-authentication.md#device-e-o-canal-mobile): o login prova *quem*, a
aprovação prova *de onde*, e só o navegador aprova.

**O lugar e a moldura.** Rota própria, `/devices`, a entrada da navegação global — não uma seção das
Configurações: é uma decisão de segurança, e mora ao lado das outras
([17 · D-01](../../plans/17-devices/decisions.md#d-01--onde-a-tela-mora)). O estado da tela vive na
**search** (`status`, `q`, `sort`, `device` — o painel aberto —, e `approve` — o diálogo de aprovar
daquele aparelho): o link reproduz o que se vê e o voltar funciona; parâmetro inválido cai no padrão,
sem erro. A busca filtra enquanto se digita e vai para a URL quando assenta, como substituição — uma
entrada do voltar por tecla tornaria o voltar inútil. A moldura é a do plano 06 — título,
propósito numa linha, gaveta de ajuda —, e a palette e o badge de pendente levam para cá.

**A lista.** Tabela densa a partir de `md`, cartões abaixo, sem scroll horizontal. Por aparelho: nome
de exibição (o rótulo do dono, senão o nome que o app informou) com modelo e SO embaixo; estado em chip
(aguardando com a contagem regressiva, aprovado, revogado, inativo há N dias); último acesso relativo,
absoluto no tooltip, e o ponto de "conectado agora"; o diagnóstico da notificação; versão do app,
idioma e aprovado em. A tela usa a moldura larga (`ScreenFrame wide`, até `max-w-7xl`), porque a lista e o painel
do detalhe dividem a largura. A tabela se ajusta à largura **dela** (container query), não à da
janela: quando o painel ou a ajuda a estreitam, saem primeiro as colunas que o painel repete — app,
idioma e aprovado em; depois o último acesso; depois a notificação — e o "Aprovar" da linha (que
continua no `⋯` e no painel). Nome e estado nunca saem, e nenhuma coluna fica mais estreita que o
próprio texto. Filtros em chips — **Ativos** (padrão: pendentes e aprovados), Aguardando,
Aprovados, Inativos, Revogados, Todos —, busca e ordenação; pendentes fixos no topo da ordenação
padrão. Filtro sem resultado diz "nenhum aparelho com esses filtros" e oferece limpar, nunca o vazio
genérico. Os quatro estados de tela, como sempre.

**O detalhe** é um painel lateral (gaveta em tela pequena) com o aparelho inteiro: identidade (com
renomear inline e o nome informado sempre visível), **o que este aparelho pode fazer** — em frases, por
estado —, a notificação com a causa e **o passo seguinte** de cada caso, e o histórico do que ele fez,
que leva à trilha (`/audit?sessionId=…`, até o [plano 14](../../plans/14-audit-explained/README.md)
entregar a dele) e diz que respostas anteriores à versão que registra o aparelho não são atribuídas a
ninguém. A tela desenha pelo que o servidor manda: o diagnóstico vem de
`push { tokenPresent, osPermission, lastDelivery }`, nunca de um palpite do cliente.

**Aprovar é um segundo passo** ([17 · D-04](../../plans/17-devices/decisions.md#d-04--código-de-verificação),
[D-12](../../plans/17-devices/decisions.md#d-12--reautenticar-para-aprovar)):

- o diálogo mostra o **código de verificação**, grande, com a instrução de conferir que é o mesmo do
  celular — e diz, com essas palavras, que o código serve para **reconhecer**, não é senha nem prova;
- diz o que o aparelho **poderá fazer**, e que a aprovação vale até ser revogada;
- o foco inicial vai para o título, não para o botão que aprova: um Enter distraído não aprova; duplo
  clique faz uma chamada só;
- com login antigo, a aprovação volta `401 STEP_UP_REQUIRED`: a tela explica por que pede o login de
  novo e oferece entrar de novo, com o `max_age` de `params.maxAgeSeconds`, voltando para
  `/devices?device=<id>&approve=true` (com os filtros que estavam na tela) com o diálogo **reaberto** —
  e **não aprova sozinha** na volta; aparelho que deixou de estar pendente nesse meio-tempo não abre
  diálogo nenhum. O mecanismo é o mesmo do terminal, o `useStepUp` de `features/auth`, que recebe o
  endereço de volta do roteador.

**Revogar e recusar são os destrutivos da tela** — e, ao contrário das regras, não têm desfazer:
revogado é terminal, e a tela não finge o contrário. Recusar um pendente **é** revogá-lo. A confirmação
é o único diálogo destrutivo da tela e diz tudo: os aparelhos **por nome**, que as conexões abertas
fecham na hora, que eles param de decidir, que **não** encerra o login no provedor, e que reinstalar o
app volta como aparelho novo, pendente. Foco inicial na saída; o botão destrutivo não é o padrão
([acessibilidade](#acessibilidade--não-é-opcional)). Nenhum dos destrutivos pede login recente: tirar
poder não pode ficar mais difícil do que dá-lo.

**Em lote.** Seleção com caixa por linha (só nas linhas que ainda se revogam), Shift para faixa,
Ctrl/Cmd+A na tabela, e a barra de ações com "Revogar selecionados". Um aparelho só usa o mesmo
`POST /devices/revocations` do lote — um caminho só, um resultado por item —, e mais de 50 vão em
pedidos sucessivos de 50. O resultado é **por item**, num aviso na tela que fica até ser dispensado —
quantos revogados, quais não, por nome, e por quê, com "saiba mais" —, sem esconder os que passaram
atrás de um erro: o servidor responde `207` quando algum item falhou, e o que foi revogado continua
revogado. Pedido recusado inteiro (`400`) mantém a pergunta aberta, com o motivo, e nada revogado.

**Cada linha** tem o `⋯` e o menu de contexto com as mesmas ações, só as que o estado permite: abrir,
aprovar e recusar (pendente), renomear, testar a notificação e revogar (aprovado). O `⋯` existe porque o
menu de contexto não se alcança pelo toque nem, com conforto, pelo teclado.

**Renomear e testar a notificação** são reversíveis ou inofensivos, e por isso não confirmam:
renomear salva com Enter e oferece **desfazer** no aviso; o push de teste diz o que fazer em cada
desfecho (entregue, cada motivo do `409`, `502`, `503`), e o botão mostra quanto falta para poder de
novo, pelo `Retry-After` de um `429`.

**Atualização viva por polling** ([17 · D-11](../../plans/17-devices/decisions.md#d-11--atualização-viva)):
10 s com a tela visível e a aba em foco, parado com a aba escondida; 60 s para o badge global. A lista
fica **parada** enquanto é lida: a ordem é tomada quando a vista muda (filtro, busca, ordenação) e
mantida entre as leituras — uma linha que mudou muda no lugar, uma que saiu sai, e um aparelho que chegou
entra **no fim**, com o aviso "aparelhos novos" e o botão que põe a lista em ordem. A resposta do
polling não desfaz o estado de uma ação: a leitura que saiu antes da ação é descartada quando a resposta
dela chega, e seleção, pergunta aberta e campo de renomear não dependem da lista relida.

**Fora da tela**, o pendente aparece no badge da entrada Dispositivos da navegação, num item da status
bar e como **aviso fixo** no centro de notificações ("Pixel 8 está esperando aprovação — expira em 6
dias"), que leva ao diálogo de aprovar — nunca aprova — e some quando não há mais pendente.

**A ajuda** é escrita para quem nunca viu o produto: o que é um aparelho e por que precisa ser
aprovado; por que só pelo navegador; o que o código é e não é; o que aprovar deixa fazer; o que revogar
faz e o que não faz; por que o pendente some em 7 dias; aparelho inativo; por que a notificação pode
não chegar; e o que é registrado e o que **não** é — conteúdo do push, saída de comando, localização,
IP. Tooltip em todo controle de ícone, axe sem violação. Atalhos no registro do 06, listados na ajuda:
`/` busca, `Enter` abre a linha em foco, `F2` renomeia (a linha em foco, senão o painel aberto),
`Delete` pergunta por revogar a seleção (ou a linha em foco), Ctrl/Cmd+A na lista seleciona as linhas;
na palette, aprovar o próximo pendente (abre o diálogo, nunca aprova) e testar a notificação do
selecionado. Cada um só existe enquanto há sobre o que agir — senão a tecla fica com o navegador.

### Stream de mensagens

- Auto-scroll só quando o usuário já está no fim. Rolou para cima, respeite — é leitura.
- Renderize `message.delta` incrementalmente; nunca espere o turno completo.
- Bloco de código com `syntax highlight` e botão de copiar.
- Tool em execução mostra estado vivo, não congela em "aguarde".
- **O app desenha a mesma conversa** ([plano 26](../../plans/26-mobile-conversation-parity/README.md)): um
  componente novo em `features/session/components/conversation/` ou em `shared/components/markdown/`, ou
  um rótulo novo do classificador de ferramentas do backend (`sessions.tool.*`), entra no [`scripts/render-parity.json`](../../../scripts/render-parity.json)
  **na mesma entrega** — com o widget do app que o desenha, ou com a decisão ✅ que o exclui. O
  `pnpm render:check` (portão 11) reprova o que entrou sem par ([mobile/04](../mobile/04-ui.md#a-conversa-é-a-mesma-do-web)).

### A linha de aviso e a linha genérica — plano 27, F6

Um `session.notice` e o que este build não entende usam a **mesma** linha (`NoticeRow` de
`TurnRow.tsx`), porque uma linha genuinamente desconhecida a um cliente publicado não é uma coisa
diferente de uma que o próprio backend não soube classificar:

- `info` lê dobrado, como qualquer linha de sistema; `warning` e `error` se destacam só pela cor do
  token de tema, nunca mudando de lugar na lista;
- o corpo abre sob demanda — `command.output` é o único `kind` desenhado pelo `Markdown` seguro
  (R-01 acima); todo o resto, inclusive uma linha que este build não reconhece, é texto puro;
- um aviso de dentro de um subagent aparece sob o card dele, pela mesma regra de aninhamento de um
  `tool` ou de uma `message` (`parentToolUseId`);
- o cliente desenha pelo `kind`, nunca por `origin.engine` nem por `origin.native` — um motor outro
  que o Claude desenha igual, se declarar o `kind`;
- um `kind: 'unknown'` (o próprio backend não soube classificar, B-13) ou um `kind` futuro que este
  build não tem linha para (U-11) leem igual: o `origin.native` nomeia o quê, nunca o JSON;
- um evento WS sem leitor e fora da lista de calados da F1 (U-06, [05 ·
  Versionamento](../shared/05-websocket-protocol.md#versionamento-e-geração-de-tipos)) ganha a mesma
  linha, **uma por tipo por sessão** — nunca repetida, porque já disse o que tinha a dizer; um valor
  de enum que este build não reconhece (U-07) aplica o evento com o valor anterior, e a linha diz
  qual valor chegou; um evento conhecido sem um campo obrigatório (U-09) vira a mesma linha **e** um
  `warn` no log do cliente — nunca um descarte silencioso;
- linhas idênticas em sequência — o `kind: 'unknown'` do backend repetido, ou um `kind` futuro igual
  — colapsam numa só com o contador "×3" (D-12); um evento WS desconhecido não usa esse contador, já
  que é no máximo uma linha por sessão.

A compactação ganha "ver resumo" dobrado com o `injected.contextSummary` em markdown; o resumo
**nunca** é uma mensagem própria — nenhuma mensagem com `injected` vira balão "Você", e a entrada da
compactação é chaveada pelo `compactionId`, não por `seq`. O que o agente injetou além do resumo
(`injected.kind: 'instructions'`, o corpo de uma skill) vira a linha dobrada "*x* carregada", sob o
card da tool dona — o cliente escolhe pelo `injected.kind`, nunca pelo nome da tool.

Mídia do resultado de uma tool (`tool.completed.attachments[]`) usa o mesmo `ImageMarker` da imagem
de prompt — a mesma rota, o mesmo zoom (`ZoomableImage.tsx`: roda para ampliar, arrasta para mover,
até 8×, [D-08](../../plans/27-conversation-losses/decisions.md#normas)); um `link` é texto, e só vira
link clicável com confirmação para `http`, `https` ou `mailto` — `javascript:` e `data:` ficam texto
sempre; um anexo de tipo desconhecido cai na linha genérica acima.

O painel do Claude ([plano 08](../../plans/08-claude-panel/README.md)) é este stream dentro da aba de
pasta, e acrescenta as regras abaixo. Elas vêm **antes** das telas (08 · B-05).

**Markdown do modelo é conteúdo não confiável.** O modelo leu arquivos e páginas que ninguém revisou, e
uma injeção de prompt escreve no que ele responde (R-01 do plano 08). Por isso, sempre pelo componente
`Markdown` de `shared/components/markdown`, e nunca por outro caminho:

- **HTML cru nunca vira elemento** — `skipHtml`, sem `rehype-raw`: `<img onerror>`, `<script>` e
  `<iframe>` aparecem como texto;
- **link só `http`, `https`, `mailto` e caminho relativo** — `javascript:`, `data:` e `vbscript:` ficam
  texto; o externo abre em nova aba com `rel="noopener noreferrer"`;
- **imagem remota nunca carrega** — vira link com o endereço à vista, porque uma imagem é o jeito mais
  barato de exfiltrar dado por URL;
- markdown incompleto do delta (bloco aberto) renderiza sem quebrar, e o `message.completed` o substitui;
  só a mensagem em voo re-renderiza;
- carregado **sob demanda** (`lazy()`), nunca no primeiro chunk — o `editor-bundle` reprova o build que
  o puser lá;
- **diagrama `mermaid` é SVG inline, sanitizado em três camadas** — `securityLevel: 'strict'` do
  Mermaid, um passe do DOMPurify nosso e a regra de link acima —, e só a cerca fechada desenha
  ([ADR-020](../shared/00-decisions.md#adr-020--diagrama-mermaid-é-svg-inline-sanitizado-em-três-camadas),
  [Prévias](#prévias)).

**Tools compactas, a permissão nunca.** Cada tool é **uma linha** com rótulo traduzido e o sujeito
relativo à pasta — "Read src/x.ts", "Edit src/x.ts (+3 −1)", "Bash: pnpm test"; tool MCP mostra servidor
e tool; tool desconhecida mostra o nome. O título pode elidir visualmente, mas o comando **inteiro** está
no nome acessível e a um clique: expandir mostra o **input exato**, sem truncar. O estado vivo é ícone
**e** texto (`started`, `succeeded`, `failed`, `denied` com o motivo). O card de permissão
([acima](#permissão--a-tela-mais-importante)) **nunca** é compactado: ali a pessoa autoriza execução na
própria máquina. Ele fica **inline**, no lugar da linha da tool que pede (pelo `toolUseId`), e nunca
fora de vista — ver [o painel em três faixas](#o-painel-do-claude--três-faixas).

**Saída de terminal é texto, com cor por token.** ANSI vira cor pelos tokens de tema, nunca HTML; OSC 8
(hyperlink), título de janela e sequência desconhecida são descartados. Acima do teto de exibição,
mostra o fim e "mostrar tudo".

**Thinking como o Claude Code o mostra, subagent aninhado** ([plano 22](../../plans/22-live-history/README.md),
que revê a [08 · D-17](../../plans/08-claude-panel/decisions.md#d-17--thinking)). Três casos:

- **omitido** — o padrão do CLI, o pensamento sem texto: "Pensou", **recolhido**; ao abrir, diz que o
  modelo não mostrou o que pensou. É rótulo de pensamento, nunca aviso de ausência;
- **resumido** — com texto: o texto **à vista**, em estilo atenuado, sob o rótulo "Pensou", como o VS
  Code ([22 · D-15](../../plans/22-live-history/decisions.md#f5--fidelidade-no-web));
- **redigido** (`redacted_thinking`): diz que existiu, sem inventar conteúdo.

A duração: ao vivo, "Pensou por *n* s", **medida** pelos frames; no histórico, "Pensou por **até** *n* s",
do `at` da entrada anterior ao do bloco — o `timestamp` marca o **fim** do bloco e o intervalo inclui a
latência até o primeiro token, então é limite superior e o texto diz isso
([22 · D-14](../../plans/22-live-history/decisions.md#f5--fidelidade-no-web)). Sem `at` (servidor antigo,
primeira entrada), sem duração. Dois pensamentos da mesma resposta são dois — a identidade é o `blockId`.
O subagent aparece **dentro** do `Task` que o abriu, recolhido, com o tipo do agente e o status; dois em
paralelo não se misturam.

**O autor uma vez por turno** ([22 · D-16](../../plans/22-live-history/decisions.md#f5--fidelidade-no-web)).
Turno é da mensagem do usuário até a próxima. "CLAUDE" aparece uma vez, no começo das respostas do
turno, e não a cada resposta da API — cada ida e volta de tool é uma resposta nova. Uma mensagem sem
bloco visível (só `tool_use`) **não** desenha cabeçalho. Vale para o leitor e para a sessão viva, que usam
os mesmos componentes; um prompt enfileirado no meio do turno abre um turno novo.

**A ferramenta pelo título, com IN e OUT** ([22 · D-05, D-07, D-08](../../plans/22-live-history/decisions.md#f1--mapeamento-e-leituras)).
Com `tool.started.title`, o rótulo é o nome da ferramenta e a descrição que o modelo deu ("Bash ·
Rodar os testes"); sem ele, o rótulo de sempre. O Bash expandido mostra **IN** — o `command` em mono — e
**OUT** — a saída, com ANSI pela regra abaixo —; as outras ferramentas mantêm a apresentação do input.
O OUT começa com o `summary` (o fim da saída) e, ao expandir, pede **uma vez** a saída inteira pela rota
`GET /transcripts/:id/tools/:toolUseId/result`; recolher e reabrir não pede de novo. Saída cortada
(`truncated`) diz quanto tinha e onde cortou; a rota que falha deixa o `summary` e diz que a saída
completa não carregou, com "tentar de novo". Ferramenta ainda rodando não pede a rota.

**Imagem do prompt é marcador, aberta sob demanda** ([22 · D-09, D-10](../../plans/22-live-history/decisions.md#f1--mapeamento-e-leituras)).
"Imagem anexada", com o tipo e o tamanho, no lugar do balão vazio — inclusive no prompt só de imagem.
Abrir busca pela rota com o token **pela api** e mostra por `blob:`, revogado ao fechar; o token nunca
vai na URL. `415`, `413` e `404` viram a mensagem traduzida no lugar da imagem.

**O leitor que acompanha** ([22 · F3](../../plans/22-live-history/F3-web-follow.md)). Uma conversa do
histórico que este backend não opera é **assinada** (`transcript.follow`) enquanto o leitor está aberto e a
aba visível, e o que chega é dobrado pelo mesmo redutor da página:

- **no fim, acompanha o fim**; rolado para cima, aparece a pílula **"*N* novas"** — *N* conta mensagens,
  não blocos —, que leva ao fim e some;
- **o aviso "ativa em outro cliente"** segue a `activity` mais recente, e some quando ela para;
- **"Trabalhando em outro cliente…"** aparece com `working` e some sem ele, discreto, com ajuda que diz
  que é inferência do transcript ([22 · D-12](../../plans/22-live-history/decisions.md#f2--seguidor-no-backend)):
  não se sabe qual cliente é, por isso nunca "no VS Code". É anunciado a leitor de tela (`aria-live`
  educado) sem roubar o foco;
- **"Continuar esta conversa"** com a assinatura aberta confirma se a conversa está ativa, solta a
  assinatura, e a tela vira a sessão viva;
- o teto de assinaturas (`TRANSCRIPT_FOLLOW_LIMIT`) mostra a mensagem traduzida e o leitor continua
  legível, sem acompanhar.

**Diff inline, e "prévia contra o disco agora".** Edit e Write mostram o diff no card, recolhido acima de
*n* linhas, com "abrir diff" para a aba de diff do editor. A prévia **antes** de aprovar é o input
aplicado ao disco **agora**: ela diz contra que momento foi calculada, é relida ao focar, e o resultado
da tool é a verdade — o arquivo pode mudar até a aprovação.

**Permissão nunca se perde por estar noutra aba.** O pedido que nasce numa aba de pasta inativa, ou com
o painel escondido, vira **badge na aba** (e na activity bar do painel), nunca só um card fora de vista.

**A view "Sessões do Claude" tem os quatro estados por grupo** — em execução aqui, ativas em outro
lugar, histórico —, e falha de um grupo não esconde os outros. **"Ativa em outro lugar" é estimativa,
e o rótulo diz isso**: "escrita há *n* min", nunca "aberta no VS Code" — o que se sabe é que o
transcript foi escrito há pouco, não quem o escreve ([08 · D-06](../../plans/08-claude-panel/decisions.md#d-06--ativa-em-outro-lugar-o-critério-e-o-que-se-permite)).

### O painel do Claude — três faixas

O painel se lê e se opera como o plugin do VS Code ([plano 09](../../plans/09-chat-layout/README.md)). As
regras abaixo vêm **antes** das telas (09 · B-01) e valem também para o app, que segue o mesmo molde no
[plano 10](../../plans/10-mobile-chat-layout/README.md).

**Três faixas, e só a do meio rola.** Cabeçalho fixo em cima, a conversa no meio, o composer ancorado
embaixo. A página e a secondary side bar **não rolam**: a side bar dá ao filho altura definida, e o
painel decide o que rola. O scroller da conversa é o **único** `overflow-y-auto` do painel, com
`overscroll-contain`, e é ele que o auto-scroll observa. O composer **nunca** sai da tela, em nenhuma
largura de painel, no celular e com o teclado virtual aberto (a altura acompanha o `visualViewport`).

```
┌──────────────────────────────┐
│ cabeçalho — abas, ações, ⋯   │  fixo
├──────────────────────────────┤
│ faixas de estado (topo)      │
│ conversa                     │  o único que rola
│ … indicador de processamento │
├──────────────────────────────┤
│ pedidos · fila · edição      │
│ ┌──────────────────────────┐ │  ancorado
│ │ caixa                    │ │
│ │ + / modo modelo … enviar │ │
│ └──────────────────────────┘ │
└──────────────────────────────┘
```

- **A caixa cresce até 40 % da altura do painel** e depois rola por dentro; a conversa sempre fica
  com área visível ([09 · D-04](../../plans/09-chat-layout/decisions.md#f1--moldura-do-painel)).
- **"Alterações" troca só o meio.** O composer, o texto escrito, o contexto e a fila ficam; voltar à
  conversa devolve a rolagem de onde a pessoa estava.
- **O rascunho usa a mesma moldura:** as dicas (`@`, `/`, arrastar, o atalho) no meio vazio, a caixa
  embaixo.
- **Estados são faixas de uma linha, nunca cards.** Desconectado ou reconectando: uma faixa fixa no
  topo do meio, que some sem mexer no composer. Replay parcial, histórico carregando e histórico que
  falhou (com "tentar de novo"): no topo da conversa. Sessão encerrada: uma faixa **acima da caixa**,
  com o motivo — e a caixa continua ativa: enviar retoma a conversa e manda o prompt, como no plugin;
  a faixa diz isso, porque retomar abre um subprocesso que conta no teto
  ([09 · D-05](../../plans/09-chat-layout/decisions.md#f1--moldura-do-painel)).
- **Painel estreito:** nada rola na horizontal; as abas rolam na própria faixa do cabeçalho; abaixo da
  largura em que a barra da caixa cabe, modelo e esforço vão para um menu de excesso, e enviar/parar,
  modo e `+` nunca saem da barra.

**Onde fica cada controle.** O que o plano 08 entregou muda de lugar, não de comportamento.

| Controle | Lugar | Por quê |
|---|---|---|
| abas, nova conversa, histórico, alterações, status | cabeçalho, numa faixa só | é o que muda **qual** conversa está na tela |
| encerrar (do dono, confirmado), exportar, desfazer, notificações, regras, ajuda, copiar o id | menu `⋯` da sessão, no cabeçalho | uso raro; encerrar é irreversível e pede confirmação ([09 · D-10](../../plans/09-chat-layout/decisions.md#f3--cabeçalho)) |
| id da sessão e custo | tooltip do status, e o custo na status bar ([09 · D-11](../../plans/09-chat-layout/decisions.md#f3--cabeçalho)) | não é conversa; o resumo de cada turno continua nela |
| `+` (arquivo, anexo, seleção), `/`, modo, modelo, esforço, contexto, enviar/parar | a barra da caixa, nessa ordem | é o que vale para o **próximo** prompt; enviar e parar no mesmo lugar ([09 · D-06](../../plans/09-chat-layout/decisions.md#f2--composer)) |

**O modo** oferece `default`, `acceptEdits`, `plan` e **Permitir tudo** (`allowAll`,
[ADR-022](../shared/00-decisions.md#adr-022--permitir-tudo-é-um-modo-nosso-não-o-bypasspermissions-do-sdk)).
`bypassPermissions` nunca aparece. `acceptEdits` deixa o chip em tom de aviso; `allowAll` em tom
**destrutivo**, com ícone e texto, nunca só cor, e o aviso por extenso no menu ("o Claude roda qualquer
comando sem perguntar, menos o que uma regra recusa"). O atalho que gira os modos nunca chega a
`allowAll`, e sai dele para `default` ([23 · D-10](../../plans/23-fluid-permissions/decisions.md#f3--web)):
Permitir tudo só se escolhe no menu, com o aviso à vista.
| esforço | escolhido só no rascunho; na sessão viva, só leitura com o motivo | trocá-lo com a sessão viva reinicia a query e desliga o `PreToolUse` |
| fila, edição, recusa, sessão encerrada, pedidos fora de vista, lista de tarefas | acima da caixa | é o que impede ou espera o próximo envio |
| permissão e plano para aprovar | inline, no lugar da linha da tool | a pessoa decide olhando o que a tool vai fazer, na ordem em que aconteceu |
| processamento, thinking, "pensou por *n* s" | inline, na cauda da conversa | o retorno de que há trabalho fica onde a resposta vai aparecer |
| editar, bifurcar, desfazer até aqui | na mensagem do prompt, ao passar o mouse e com o foco | o desfazer é por turno, e cada turno é um prompt ([09 · D-15](../../plans/09-chat-layout/decisions.md#f4--inline)) |

O motivo de não enviar com a caixa vazia fica no nome acessível e no tooltip do botão, sem linha
visível; bloqueio de verdade (arquivo que sumiu, upload, teto) aparece na tela, acima da caixa
([09 · D-07](../../plans/09-chat-layout/decisions.md#f2--composer)).

**A permissão inline, inteira, e nunca fora de vista.** O card é o de
[Permissão](#permissão--a-tela-mais-importante), sem cortar nada, no lugar da linha da tool. Se o
pedido chegar antes da linha, ele fica na cauda e vai para o lugar quando a linha chegar; o pedido de
uma tool de subagent fica na cauda também, porque a linha dela está recolhida sob o `Task`. Sem pedido,
nada ocupa espaço. Respondido, o card volta a ser a linha da tool, com a decisão em palavras embaixo
("aprovado por você", "recusado — ninguém respondeu a tempo", "aprovado num celular por *X*",
"aprovado por uma regra sua"). Rolado para cima, ou com "Alterações" aberto, uma **pílula ancorada
sobre a caixa** ("Claude espera sua resposta (*n*)") leva ao pedido mais antigo, e o comando
"Ir para a pergunta que espera você" (`Mod+Alt+P`) faz o mesmo da palette; o badge da aba e o
`aria-live` continuam. O card que chega **não tira o foco** de quem está escrevendo
([09 · D-13](../../plans/09-chat-layout/decisions.md#f4--inline)).

**O processamento à vista.** Enquanto o turno roda, a **última linha** da conversa é um indicador vivo:
um asterisco nosso (ícone do `lucide`, em `primary`), um verbo sorteado por turno e estável nele (lista
traduzida, `sessions.workingVerb.*` — o catálogo não aninha mais de três segmentos) e o tempo. Com tool rodando, diz qual; com pedido aberto, diz que
espera a pessoa. Com `prefers-reduced-motion`, o glifo fica parado. O relógio re-renderiza só o
indicador, e o `aria-live` anuncia a **troca** de estado, nunca cada segundo. O thinking aparece na
ordem da conversa: "Pensando…" enquanto chega, "Pensou por *n* s" recolhido quando fecha
([09 · D-16](../../plans/09-chat-layout/decisions.md#f4--inline)). O topo do painel não mostra estado
do turno.

**O contrato pode mudar, e hoje nada pede.** Cada lugar novo lê o que o stream já manda: o `toolUseId`
de `permission.requested`, o status do turno, o `blockType` do thinking, a fila (`prompt.queued`) e o
catálogo. Se uma fase achar um dado que falte, ele entra no
[05-websocket-protocol](../shared/05-websocket-protocol.md) e nas três pontas na mesma mudança
([09 · D-02](../../plans/09-chat-layout/decisions.md#f0--normas)).

---

### Configuração do Claude — uma tela, sete seções

`/claude-settings?section=&folder=` ([plano 13](../../plans/13-claude-settings/README.md)): como o Claude
desta máquina trabalha. Uma tela **própria** na navegação global — nunca uma seção das Configurações do
app, que são do app ([13 · D-09](../../plans/13-claude-settings/decisions.md#d-09--a-seção-claude-das-configurações-do-app)).

- **A moldura de tela** do plano 06 (título, uma linha de propósito, gaveta de ajuda) e, dentro dela, a
  navegação lateral das sete seções — Conta, Instalação, Modelos e padrões, Servidores MCP, Plugins,
  Skills, Projeto —, uma fileira acima do conteúdo abaixo de `md`. A seção e a pasta ficam na search: o
  link reproduz a tela.
- **Os quatro estados em cada seção**, cada uma carregando por conta própria: a instalação que não
  responde numa seção não apaga as outras.
- **Segundo passo para toda ação que amplia o que roda na máquina** — acrescentar ou trocar o comando de
  um servidor MCP, aprovar uma entrada do `.mcp.json`, adicionar ou atualizar um plugin, ligar as skills
  do usuário ou do sistema. O segundo passo diz **por extenso** o que vai rodar, onde vale e o que cai
  (as regras `allow` que a troca revoga), com o texto que o servidor calculou; o foco inicial é o
  "voltar", e sem confirmar nada é gravado.
- **Segredo só escrita**: um valor de env ou de cabeçalho é um campo que mostra "definido", nunca o
  valor; salvar sem tocar mantém, apagar é uma ação explícita.
- **O que é do projeto e não se edita aqui** — hooks, permissões, plugins habilitados pelo repositório —
  aparece só leitura, explicado sem eufemismo ("este comando roda na máquina em todo `PreToolUse`, sem
  ninguém aprovar"), com o caminho para o arquivo no editor do plano 07.

## Workbench

O web é um **workbench no molde do VS Code**, construído em React
([ADR-014](../shared/00-decisions.md#adr-014--o-web-vira-um-workbench-construído-em-react)): uma
moldura com navegação global e, dentro dela, um workbench de painéis **por pasta**. A coluna única
`max-w-3xl` com cartões deixa de ser o layout do produto a partir de `md`. Esta seção diz onde cada
coisa mora; o [plano 06](../../plans/06-workbench/README.md) constrói a casca, e os planos seguintes a
preenchem pelos **registros** do fim da seção — nenhum deles reinventa o layout.

### A moldura do app

Toda rota vive dentro dela.

- **Navegação global** à esquerda, fora das abas de pasta, na ordem: **Workbench** · **Auditoria** ·
  **Regras** · **Dispositivos** · **Uso e custo** · **Logs e diagnóstico** · **Configuração do
  Claude** · **Configurações**. Cada entrada é uma tela com rota própria — **uma tela por assunto**.
  Configurações do app e configuração do Claude **nunca** dividem uma tela.
- A navegação é um **registro** (rota, ícone, rótulo, posição, badge opcional, e as teclas do comando
  "ir para" a tela — "Uso e custo" tem `Mod+K U`). Posição reservada a um plano que ainda não
  registrou a entrada **não renderiza link**: link sem destino é pior que link nenhum.
- **Logs e diagnóstico** é uma entrada com **duas sub-telas** — Saúde (`/diagnostics/health`) e Logs
  (`/diagnostics/logs`) —, cada uma com a moldura de tela, o propósito e a ajuda dela, e uma navegação
  própria entre as duas no topo do corpo; a entrada abre a Saúde ([plano 18 · D-08](../../plans/18-logs-and-diagnostics/decisions.md#d-08--logs-e-saúde-uma-entrada-ou-duas)).
  Dois assuntos com o mesmo público não disputam duas entradas da navegação global. Os textos são do
  núcleo, no namespace `diagnostics` com as três partes de toda chave — `diagnostics.health.*` e
  `diagnostics.logs.*` (cada tela), `diagnostics.help.*` e `diagnostics.logsHelp.*` (as duas ajudas),
  `diagnostics.reason.*` e `diagnostics.fix.*` (os [motivos de check](../shared/04-errors-and-http.md#motivos-de-check)),
  `diagnostics.check.*` (o que um item diz sem motivo, mandado pelo backend), `diagnostics.checkTitle.*`
  e `diagnostics.checkHelp.*` (o nome e a ajuda de cada check), `diagnostics.browser.*` ("Este
  navegador"), `diagnostics.report.*` (o relatório de diagnóstico), `diagnostics.error.*` —, com o nome do agente como `{agent}`; o que é só de um motor — a sonda do
  Claude, o "o que fazer" de instalação e login — é da extensão dele (`engines.claude.diagnostics.*`,
  `engines.claude.health.*`).
- No rodapé, o menu de **gerenciar** (paleta de comandos, Configurações, Sobre) e o de **conta**
  (quem está logado, sair).
- O **menu Arquivo** fica no topo, em `md+`; abaixo, dentro do menu da navegação. É o único menu —
  a paridade com o VS Code é a de arquivos.
- O item ativo segue a rota, inclusive por deep link. O portão de login (`returnTo`) é da moldura, e
  o deep link aberto deslogado volta **com** a search.

### A página nunca rola

A moldura do app ocupa exatamente a janela (`h-dvh`, ou a altura visível no celular) e **a página
nunca rola**: quem rola é sempre uma caixa da própria tela (`overflow-y-auto`). Quando a página
também rola, aparecem **duas barras de rolagem** — e a causa, quase sempre, é um elemento
posicionado (`absolute`: um `sr-only`, um selo num canto) cujo bloco de contenção fica **fora** da
caixa que rola: ele se posiciona pela página e a estica (achado em 2026-12-17, na seção "Variáveis de
ambiente", e presente em outras telas).

Como isso é garantido, sem depender de cuidado em cada tela:

1. **A moldura contém e corta:** a raiz do `AppFrame` é `relative overflow-hidden` — nada dentro
   dela alcança a página.
2. **Toda caixa que rola posiciona o que tem dentro:** uma regra de base em `styles/globals.css`
   dá `position: relative` a todo elemento com `overflow-*-auto` ou `overflow-*-scroll` (variantes
   responsivas incluídas), com especificidade zero (`:where`) — um `absolute`, `fixed` ou `sticky`
   declarado na própria caixa continua valendo. Uma caixa que rola mas **não deve** ser posicionada declara `static`
   e diz por quê: as duas metades da barra de status (`StatusBar.tsx`), cujo `relative` fazia o axe
   ler o fundo branco do editor por baixo dos itens (contraste 1,02 no tema claro, 07·S-289 — achado
   em 2026-12-17); nada nelas se posiciona, e a moldura já segura o que se posiciona.
3. **Verificado por máquina:** `e2e/specs/page-never-scrolls.spec.ts` abre toda tela da navegação e
   toda seção da configuração, com todas as sanfonas abertas, no desktop e no celular, e falha se a
   página rolar (`scrollsTheWholePage`), dizendo o que passou do fim da página
   (`tallerThanThePage`). **Tela nova entra na lista** do cenário
   `e2e/scenarios/page-never-scrolls.json`.

O que não fazer: rolagem no `body` ou no `html`; altura fixa maior que a janela numa caixa sem
`overflow`; um painel com `overflow: visible` que cresce além da moldura. Popover, menu, tooltip e
diálogo vão para um portal (`position: fixed`), nunca `absolute` dentro de uma lista que rola.

### Anatomia do workbench

Dentro de cada aba de pasta, em `md+`, tudo ao mesmo tempo:

```
┌──┬────────────┬──────────────────────────┬──────────────┐
│A │ side bar   │ área de editor           │ secondary    │
│c │ (a view    │                          │ side bar —   │
│t │  ativa)    ├──────────────────────────┤ o chat do    │
│. │            │ painel inferior          │ Claude       │
├──┴────────────┴──────────────────────────┴──────────────┤
│ status bar                                               │
└──────────────────────────────────────────────────────────┘
```

| Parte | O que é | Quem preenche |
|---|---|---|
| **activity bar** | as views da pasta: **Explorer**, **Busca**, **Sessões do Claude**; clicar na ativa recolhe a side bar | planos [07](../../plans/07-explorer-and-editor/README.md), [10](../../plans/11-search/README.md), [08](../../plans/08-claude-panel/README.md) |
| **side bar** | a view ativa | quem registrou a view |
| **área de editor** | os arquivos abertos | [plano 07](../../plans/07-explorer-and-editor/README.md) |
| **secondary side bar** | **o painel do Claude, ao lado do editor** — nunca uma tela nem uma rota própria; abre e fecha (`Mod+Alt+B` e o botão do topo) sem perder nada, porque o estado do painel é da aba. Ela **não rola**: dá ao filho altura definida, e o filho rola por conta própria ([três faixas](#o-painel-do-claude--três-faixas)). Os comandos do painel (nova conversa, focar o prompt, interromper, alternar o modo — `Mod+Shift+M`, nunca o Shift+Tab do CLI, que no navegador é o foco para trás ([09 · D-09](../../plans/09-chat-layout/decisions.md#f2--composer)) —, próxima/anterior, alterações) vivem enquanto a aba está na tela, com o painel aberto ou não — focar o prompt é como um painel fechado abre | [plano 08](../../plans/08-claude-panel/README.md) (`ClaudePanel`, `PanelCommands`) |
| **painel inferior** | abas registráveis | planos [08](../../plans/08-claude-panel/README.md) e [11](../../plans/12-integrated-terminal/README.md) |
| **status bar** | itens da pasta à esquerda, do app à direita: conexão, pasta (um toque copia o caminho), idioma (troca por visitante), tema, sino de notificações (B-26) | registro |

- Redimensionável (`resizable`), com mínimos e máximos; os tamanhos são conveniência por visitante
  ([web/04](04-state-and-data.md#estado-de-aba-de-pasta)).
- Área ainda sem dono é **placeholder com estado vazio traduzido** que diz o que vai morar ali —
  nunca um branco sem motivo.

### Abas de pasta

Cada aba é um **workbench completo de uma pasta**; várias abertas ao mesmo tempo. Não é multi-root.

- Abrir uma pasta cria a aba e a ativa; abrir uma **já aberta foca a existente**, pelo caminho real
  (pasta e subpasta são abas distintas).
- O **estado é da aba**, nunca de um store global ([web/04](04-state-and-data.md#estado-de-aba-de-pasta)).
- **Fechar a aba não encerra as sessões do Claude** da pasta — elas vivem no backend —, e a
  confirmação diz isso. Fechar a ativa ativa a vizinha; fechar a última volta à boas-vindas.
- Aba cuja pasta saiu da allowlist ou sumiu abre **em estado de erro**, sem derrubar as outras.
- Aba inativa: store em memória, árvore desmontada, **sessões e terminais continuam anexados**,
  watcher e polling liberados ([06 · D-11](../../plans/06-workbench/decisions.md#d-11--o-que-uma-aba-inativa-mantém-vivo-e-o-teto-de-abas)).
  Teto de **8** abas; acima dele, `OPEN_FOLDERS_LIMIT_REACHED` traduzido, dizendo o teto e que fechar
  uma aba não encerra as sessões dela.
- Reordenar arrastando **e** pelo teclado (`Alt+Shift+←/→` na aba) e pelo menu de contexto —
  arrastar sozinho não é acessível.
- Fechar pergunta sempre, e a pergunta só fecha pelos botões ou por `Esc` — o segundo clique de um
  clique duplo cai fora dela e não pode dispensá-la.

### Moldura de tela

Toda tela **fora** do workbench (Auditoria, Regras, Dispositivos, Logs e diagnóstico, Configurações,
Sobre, e as dos planos 13–18) usa o mesmo componente de `shared/components/`:

- **cabeçalho** com o título, o **propósito numa linha** e as ações da tela;
- **painel de ajuda** (drawer em `md+`, `sheet` abaixo), aberto pelo ícone, pelo atalho e pela
  paleta, com quatro partes fixas: **o que é esta tela**, **o que cada estado significa**, **o que ela
  NÃO mostra ou NÃO registra**, e **os atalhos da tela** — lidos do registro de comandos, nunca
  repetidos à mão. Seções com âncora, para o "saiba mais" de um controle abrir a certa;
- o corpo, com os [quatro estados](#estados-de-tela--os-quatro-sempre) por conta de quem o preenche.

O modo **`fill`** ([plano 39 · D-03](../../plans/39-workflow-editor-redesign/decisions.md#f0--normas-contrato-e-desenho))
é para a tela que é uma ferramenta de trabalho, como o editor de workflow: sem largura máxima, o
cabeçalho numa linha baixa — o título, o propósito ao lado em `text-ui-sm`, a ajuda — e o corpo com a
altura que sobra (`flex-1 min-h-0`), sem altura calculada à mão.

O **workbench** não tem moldura de tela — cada pixel é da aba —, e a ajuda dele é um `HelpSheet`
(`shared/components/`): as mesmas quatro partes, num sheet sobre a aba, aberto pelo botão de ajuda da
barra de abas, por `Shift+F1` ou por um "saiba mais". Abre por **pedido** feito com ele na tela, nunca
porque a ajuda ficou aberta em outra tela.

**"Saiba mais"** (`LearnMore`, em `shared/components/`) fica ao lado do controle em que a dúvida nasce —
a allowlist, o teto de abas, um aparelho esperando — e abre a ajuda da tela na parte que a responde;
onde a tela não tem ajuda, não aparece. Dentro de um diálogo modal, não: a ajuda abriria atrás dele, e o
diálogo explica o ponto no próprio texto.

### Comandos, atalhos e a paleta

Um comando registrado **uma vez** aparece na paleta, no menu Arquivo e na ajuda da tela, com o mesmo
rótulo e o mesmo atalho. Três listas à mão divergiriam na primeira semana.

- **Comando:** id, rótulo por chave de i18n, categoria, ícone opcional, condição de disponibilidade
  (`when`) e ação. **Atalho:** tecla → comando, num contexto.
- Id duplicado, atalho em conflito no mesmo contexto e atalho padrão numa **tecla que o navegador
  reserva** (`Ctrl+Tab`, `Ctrl+Shift+Tab`, `Ctrl+W`, `Ctrl+T`, `Ctrl+N`, `Ctrl+PageUp/PageDown`) são
  recusados no registro. Trocar de aba é `Alt+1…9` e `Ctrl+Alt+PageUp/PageDown` (Mac:
  `Cmd+Alt+←/→`); fechar aba, só pela paleta e pelo menu ([06 · D-16](../../plans/06-workbench/decisions.md#d-16--atalhos-que-o-navegador-reserva)).
- Dentro de campo de texto, atalho da casca não dispara — exceto a paleta; dentro de um diálogo,
  nenhum dispara. Comando indisponível agora não roda pelo atalho, e a tecla fica com o navegador.
- Os atalhos padrão da casca: paleta `Ctrl/Cmd+Shift+P` e `F1`, ajuda da tela `Shift+F1`, abrir pasta
  `Ctrl/Cmd+O`, side bar `Ctrl/Cmd+B`, painel `Ctrl/Cmd+J` ([06 · D-29](../../plans/06-workbench/decisions.md#d-29--os-atalhos-que-a-d-16-não-fixou)).
- **Quem registra:** o componente dono do que o comando faz, enquanto está montado (`useCommands`, do
  barril de `features/commands`) — o diálogo "Abrir pasta", que é **um só** e mora na moldura, registra
  os de pasta; o `Workbench`, os das abas; a moldura, os do app (ir para cada tela, tema, idioma,
  ajuda). Comando que falha vira notificação traduzida
  ([06 · D-28](../../plans/06-workbench/decisions.md#d-28--um-diálogo-abrir-pasta-e-comandos-registrados-por-quem-os-executa)).
- **Paleta:** `Ctrl/Cmd+Shift+P`, sobre o registro; comando indisponível não aparece; modos por
  **prefixo** registráveis (`>` comandos; o Quick Open do [plano 11](../../plans/11-search/README.md)
  registra o seu, em `paletteModes`) ou entrados pelo nome (os recentes de "Abrir recente"). `Esc`
  fecha e devolve o foco a quem o tinha; o comando escolhido roda depois de a paleta fechar.
- **Menu Arquivo:** sai do registro, nos grupos do VS Code (Novo, Abrir, Salvar, Fechar) — o comando
  declara `fileMenu: { group, order }`. Item cujo comando ninguém registrou **não aparece** — nada de
  item desabilitado para sempre; o que não pode rodar agora aparece desabilitado.

### Centro de notificações

`notify({ severity, messageKey, params, actions })`, no `shared/`, com a sua UI: toasts (`sonner`) e
o centro no sino da status bar. O histórico vive **no servidor**
([backend/03 · notification](../backend/03-modules.md#notification)) e segue o usuário entre
dispositivos; "não perturbe" é por visitante.

- **Vira notificação:** erro de ação sem lugar na tela (comando da paleta que falhou, gravação de aba
  recusada) e aviso que o usuário não pediu mas precisa saber (conexão perdida e recuperada, pasta
  aberta que saiu da allowlist).
- **Não vira:** erro que já tem lugar na tela (formulário, estado de erro de lista) e **pedido de
  permissão**, que tem o fluxo próprio e mais forte ([Permissão](#permissão--a-tela-mais-importante)).
- Texto sempre por chave; a notificação guarda `severity`, `messageKey` e `params`, **nunca**
  conteúdo de conversa nem comando.
- Rajada da mesma notificação é **uma** entrada com contador — um toast, uma gravação. O que não
  chegou ao servidor fica no centro, marcado, e é reenviado com o mesmo `clientId`; o que o servidor
  recusa fica só nesta janela. Toast de erro é `alert`, o resto `status`, e nenhum toma o foco; o que
  tem ação fica até a ação ([06 · D-30](../../plans/06-workbench/decisions.md#d-30--o-que-emite-notificação-nesta-fase)).
- `notify()` é um barramento em `shared/lib/notify.ts`; a feature `notifications` o escuta enquanto
  alguém está logado. O sino é um item da status bar que a moldura registra.
- **Aviso fixo** (`centerNotices`, do barril de `notifications`): o que **está** valendo agora, acima do
  histórico — um aparelho esperando aprovação ([17 · B-22](../../plans/17-devices/F2-devices-screen.md)).
  Não é notificação guardada: nada vai ao servidor, nada se limpa; a feature que o registra o desenha e
  ele some quando deixa de valer. Seguir um fecha o centro. Não entra na contagem do sino.

### Caixa de decisões

A rota `/decisions` (e `/decisions/:id`, o deep link) é a visão de **tudo** o que espera o usuário, de
todas as sessões ([plano 31](../../plans/31-workflow-decisions/README.md),
[D-17](../../plans/31-workflow-decisions/decisions.md#f2--web)); o cartão da sessão continua mostrando o
pedido da sessão como sempre. A entrada da navegação global leva o **contador** de abertas, que segue a
assinatura `decision.follow` enquanto o web está aberto e relê no foco e na reconexão.

- **A ordem** é a do servidor (D-15, D-25): o que bloqueia uma execução, depois os pedidos das sessões
  pelo prazo, depois o que bloqueia um item, depois o resto — agrupada pelo que bloqueia, com a origem
  de cada uma. As respondidas recentes ficam recolhidas, com quem respondeu e de onde. Caixa vazia tem
  o estado vazio **com a ajuda**: o que aparece ali e de onde vem.
- **O card** (`DecisionCard`) desenha `single`, `multi`, `confirm` e `text`; a recomendada **de cada
  pergunta** destacada, com o porquê e a confiança (D-22); o texto pré-preenchido editável, e
  "Responder" desabilitado com o texto obrigatório vazio. A evidência é link quando o web sabe abri-la
  (a sessão abre o painel da sessão) e texto quando não sabe.
- **O pedido de uma sessão** na caixa **reusa** o card que a sessão mostra — `QuestionCard`,
  `PlanApprovalCard`, `PermissionRequestCard` —, sem copiar componente. Responder anexa a sessão **só
  no clique**, responde pelo `permission.resolve` e desanexa (D-26): uma caixa anexada calaria o push
  dos pedidos novos daquela sessão.
- **Atalhos só com o foco dentro do card** (D-18): números escolhem a opção, `Enter` responde. Atalho
  global numa lista de decisões responderia a decisão errada.
- **Os desfechos**: "respondida por você, no celular, há 10 s" (o `409` com o vencedor — o próprio
  aparelho é sucesso, D-16), "retirada" com o motivo (`410`), "respondida pelo prazo", e o rascunho
  mantido num erro de rede.
- **"Aceitar todas as recomendações"** aparece com duas ou mais abertas totalmente recomendadas, mostra a
  lista do que vai ser respondido e pede confirmação; o resultado volta para cada card (D-14). Os
  pedidos das sessões não entram.

### Lista de workflows

`/workflows` ([plano 32 · D-85](../../plans/32-workflow-engine/decisions.md),
[34 · D-99](../../plans/34-workflow-chained-work/decisions.md)) segue a tabela densa de Dispositivos, e
é o molde para uma lista cujas linhas têm muitas ações:

- **um botão por linha**, o que o estado pede: Executar (ativo), Ativar (inativo ou com versão nova) ou
  Ver os erros (inválido). Todas as ações ficam no `⋯` da linha e no menu de contexto, da mesma lista
  (`workflowRowActions`); o nome abre o editor;
- **o estado é um chip**, com cor e palavra;
- **as colunas saem pela largura da lista** (container query), nunca com rolagem lateral: primeiro a
  última execução, por fim o botão do estado — o `⋯` continua com a mesma ação;
- **"Novo workflow"** é um menu com os três caminhos, cada um dizendo para que serve: em branco, a
  partir de um modelo e importar. O que vale para todos (ver as execuções, pausar) fica no `⋯` da barra;
- **pausado se diz na tela**, com o botão de retomar, nunca só dentro de um menu;
- **a barra da seleção só existe com algo selecionado**, e conta só o que a lista ainda mostra;
- **excluir pergunta antes**, com o foco em "Manter". Um lote é uma pergunta e um pedido por workflow;
  o que for recusado aparece pelo nome, com o motivo.

### Editor de workflow e fluxo

O editor visual de um workflow e a aba **Fluxo** do painel de uma execução
([plano 36](../../plans/36-workflow-visual-editor/README.md),
[ADR-029](../shared/00-decisions.md#adr-029--editor-visual-de-workflow-o-texto-é-a-fonte-o-backend-projeta-e-posiciona))
usam **o mesmo desenho** — a feature `workflow-flow`, exportada pelo barril —, com e sem estado. A
disposição é a do [plano 39](../../plans/39-workflow-editor-redesign/README.md), no molde dos editores
de fluxo mais usados ([39 · D-02](../../plans/39-workflow-editor-redesign/decisions.md#f0--normas-contrato-e-desenho)).

```
┌ ← │ nome  vN · estado │ ● salvamento │ ✓ validade │ [Desenho|Texto] │ ↶ ↷ │ Testar Salvar Salvar e ativar │ ✦ Assistente │ ? ┐
├ paleta ┬ canvas (barra: Desenho/Lista, zoom, enquadrar, Reorganizar, legenda) ┬ inspetor ┬ assistente ┤
├────────┴───────────────────────────────────────────────────────────────────────┴──────────┴────────────┤
│ problemas (n) — linha · passo · campo · mensagem · ajuda · Corrigir · Corrigir tudo · Pedir ao assistente │
└────────────────────────────────────────────────────────────────────────────────────────────────────────┘
```

- **A tela inteira**: a rota `/workflows/:id/edit` usa a [moldura](#moldura-de-tela) em modo `fill`.
- **A barra do topo** diz o estado sem abrir nada: voltar, nome, versão, ativação, **salvamento**
  ("Salvo" / "Não salvo"), **validade** ("Válido" / "n problemas", que abre e foca os problemas), o
  **modo**, **desfazer** e **refazer** (`IconButton` com o atalho no tooltip, desligados sem
  histórico), **Testar**, **Salvar**, **Salvar e ativar**, o botão do **Assistente** e a ajuda. Abaixo
  de `md`, o que não cabe vai para o menu ⋯. Sair com mudança não salva pergunta (salvar · descartar ·
  ficar).
- **Dois modos**: **Desenho** — paleta · canvas · inspetor — e **Texto** — o texto · o desenho ao vivo.
  O painel de **problemas** fica embaixo nos dois, recolhível, com a contagem. O **assistente** é uma
  coluna à direita nos dois. Modo, tamanhos e o que está aberto são guardados por visitante; um valor
  que não se reconhece cai no padrão (Desenho).
- **O texto é a fonte**: cada gesto no canvas, na paleta, nos problemas e no assistente é uma edição
  do texto, e um desfazer desfaz o gesto de qualquer lado.
- **A paleta** ("Adicionar passo"), sempre à vista no modo Desenho: busca (`N` foca), grupos por
  categoria, cada ação com ícone, nome e uma linha do que faz; arrastar para o canvas ou clicar — entra
  depois do passo escolhido, ou no fim, e a paleta diz onde. O passo nasce do `starter` do catálogo,
  **válido**. As ações que a instalação não roda ficam num grupo recolhido, com o plano que as traz.
  Recolhida, a paleta vira uma faixa de ícones com tooltip.
- **O canvas** tem uma barra própria: Desenho/Lista, zoom, enquadrar, **Reorganizar** e a **legenda**
  num popover. O minimapa aparece só acima de 12 nós; o canvas vazio ensina a arrastar da paleta.
- **O desenho segue o texto com erros**: um texto que reprova no esquema se desenha pelo **esboço**
  (`sketch`), com os passos quebrados no lugar, marcados, e a nota "desenho do texto com problemas" — o
  desenho não acinzenta e os gestos seguem ligados. Só um texto que nem se lê mantém o último desenho
  acinzentado, com o aviso, e desliga a edição pelo canvas até voltar a se ler.
- **O nó** é um cartão com a faixa e o quadro do ícone na **cor da categoria** (`--flow-*`), o nome do
  passo em `font-ui-strong` e o rótulo da ação embaixo; com erro, borda de alerta, ícone e a contagem,
  e o tooltip lista as mensagens. Nome longo corta com reticências e aparece inteiro no tooltip.
- **Os tipos de nó**, cada um com forma, ícone e rótulo traduzido: gatilho (pílula, `play`), sessão
  (retângulo, `bot`), humano (losango, `user-round`), aviso (retângulo, `bell`), espera (retângulo,
  `hourglass`), verificação (retângulo, `list-checks`), execução filha (retângulo, `workflow`), grupo
  (moldura com o número de passos quando recolhido), fim (círculo, `flag`), falha (círculo,
  `octagon-x`) e o nó-fantasma do `goto` para um passo que não existe (tracejado, com o erro). As
  arestas: `next` contínua; ramo com o resumo da condição no rótulo; "senão" tracejada; laço de volta
  curva, com `×n` do `maxVisits`; erro e esgotado em cor de alerta. A **legenda** explica cada uma.
- **O estado é cor, ícone e texto**, sempre os três ([36 · D-15](../../plans/36-workflow-visual-editor/decisions.md#f4--fluxo-com-o-estado-da-execução)):
  concluído, em andamento, esperando humano, falhou, pulado, não executado. "Em andamento" pulsa
  **só** sem `prefers-reduced-motion`; o nó corrente leva o marcador "está aqui"; as arestas
  percorridas ficam em destaque, com a contagem.
- **Teclado**: Tab entra no canvas, as setas andam entre nós vizinhos, Enter abre o nó, Esc volta. A
  **lista de passos** é a alternativa acessível do canvas — um item por nó, na ordem do texto, com o
  tipo e os erros, a seleção sincronizada com o desenho —, e tudo o que o canvas faz a lista e os
  menus também fazem (a paleta por teclado, ligar pelo formulário).
- **Testar** (dry-run) abre o painel com o formulário dos inputs (pré-preenchido pelos `example`), o
  caminho destacado no canvas e os passos na ordem com o prompt de cada um; numa condição que
  depende de uma saída que ninguém produziu, o painel pergunta o ramo, com "seguir sempre o
  primeiro". Testar não abre sessão nem notifica — a tela diz isso.
- **Carregado sob demanda**: o React Flow, a lib `yaml` e o `monaco-yaml` ficam num chunk que só um
  `import()` alcança; falhar ao carregar mostra "tentar de novo", e tentar de novo tenta.
- **No painel da execução**, a aba Fluxo desenha a versão que rodou, diz qual versão está desenhada,
  tem o seletor de lote no grupo e, ao clicar num nó, as execuções dele e **só** as remediações que o
  servidor oferece, como botões. O endereço guarda `?tab=flow&node=…&item=…`. Uma execução importada
  se desenha sem nenhum controle.
- **O inspetor**: abas **Passo · Teste · Versões** numa linha. Sem passo escolhido, Passo ensina
  ("Escolha um passo no desenho, ou arraste um da paleta"); com passo, o formulário e **Ver no texto**,
  que troca para o modo Texto com o trecho selecionado.
- **Os problemas** ficam em três lugares — o sublinhado no texto, a marca no nó e o painel — e o
  painel os **explica**: linha, passo, campo, a mensagem e, quando o campo é de uma ação do catálogo,
  a ajuda do campo e o exemplo do `starter`. Clicar leva ao texto e ao nó. Erro de campo de topo não
  marca nó. O problema que tem correção certa (`fix`) ganha **Corrigir**; o painel, **Corrigir tudo**
  (uma edição só, um desfazer); o editor de texto, a mesma correção na ação rápida (`Ctrl+.`). O que
  não tem correção certa vai ao assistente por **Pedir ao assistente**, com o pedido pronto na caixa.
- **O assistente** ([plano 38](../../plans/38-workflow-builder-assistant/README.md),
  [ADR-032](../shared/00-decisions.md#adr-032--assistente-de-construção-de-workflow-o-agente-local-propõe-o-backend-valida-a-pessoa-aplica))
  é uma **coluna** em três faixas, como o [painel do agente](#o-painel-do-claude--três-faixas). Sem
  conversa, ela pede a pasta (obrigatória, entre as permitidas, lembrada por workflow) e o **agente** —
  motor, modelo e esforço, cada um com o padrão configurado daquele agente à vista
  ([ADR-034](../shared/00-decisions.md#adr-034--agente-modelo-e-esforço-andam-juntos-e-o-padrão-é-o-configurado-do-agente))
  — e oferece **Começar**. Com a conversa aberta: o cabeçalho com a pasta, o agente · modelo · esforço,
  o estado e **Encerrar** (com confirmação); no meio, a **conversa da sessão ao vivo**, com os componentes da
  conversa das pastas — o texto chegando, os cartões das ferramentas, os subagentes, o pensamento
  dobrado —, com o pedido da pessoa no lugar de cada prompt montado pelo backend, a rodada de correção
  como uma linha própria ("corrigindo (n de 3)") e o `answer` escondido; acima da caixa, a **proposta**
  como cartão, com o diff (`TextDiff`) contra o texto atual, o estado (válida, ou com os erros),
  **Aplicar no editor** (uma edição só, desfazível, sem salvar) e **Descartar** — e o aviso, se o texto
  mudou depois da proposta. A caixa manda com Enter (Shift+Enter quebra a linha) e **nunca fecha**:
  enquanto o agente trabalha, ela manda **Enviar em seguida** — o pedido espera numa fila visível
  ("Aguardando envio", cada um removível) e vai quando a resposta termina, um por vez — e mostra
  **Parar** ao lado. A conversa **acompanha o fim** enquanto a pessoa está nele; rolar para cima para de
  puxar e mostra **Ir para o mais recente** (emenda de 2026-12-17 à ADR-032). O andamento chega pelo
  WebSocket, nunca por polling. Fechar a coluna não
  encerra; sair do editor encerra. Fica no mesmo chunk do editor.
- **O assistente em cada situação** ([plano 41](../../plans/41-workflow-assistant-modes/README.md)) —
  a conversa do editor é reaproveitada, e nada entra no texto sem o clique:
  - **Ver no desenho**: o cartão da proposta põe o canvas no modo **Prévia da proposta** — passo
    adicionado (verde), removido (riscado, onde estava) e mudado (âmbar), ligação nova tracejada, com a
    legenda que conta cada um, **Aplicar** e **Descartar**. Sempre cor, ícone e texto. Na prévia os gestos
    de edição ficam desligados; mudar o texto a fecha, com o aviso;
  - **os pedidos prontos**: quatro botões acima da caixa, com a conversa parada — Explicar este workflow,
    Adicionar verificação de testes, Tratar as falhas, Revisar o que pode dar errado. Sem conversa, o
    clique abre uma e manda o pedido depois. Abaixo de uma explicação, **Usar como descrição**;
  - **perguntar sobre um passo**: no inspetor e no menu do nó; o passo vira um chip na caixa;
  - **`@`** lista os arquivos da pasta da conversa; cada um vira um chip, até 5;
  - **os achados** de uma revisão são uma lista por gravidade — ícone, texto e **Ver no editor** nos que
    têm passo.
- **O assistente fora do editor**: **Descrever o que quero**, no "Novo workflow", pede o que fazer, a
  pasta e o agente (motor, modelo, esforço), trabalha no próprio diálogo — a conversa, que acompanha o
  fim, ao lado da proposta desenhada, e a mesma caixa com fila para refinar — e o editor abre com a
  conversa; **Pedir revisão ao assistente**, na revisão da ativação — no
  editor e na lista —, opcional, nunca impede ativar; **Corrigir com o assistente**, na execução que
  falhou, abre o editor com o diagnóstico e, quando o erro permite, oferece voltar e retomar. No app, a
  mesma execução tem **Abrir no web**.
- **Editar no próprio desenho** ([plano 40](../../plans/40-workflow-canvas-editing/README.md)) — cada
  gesto é uma operação do documento, que só troca as linhas de que trata, desfaz em um passo e entra no
  histórico com um rótulo:
  - o **"+" na ligação** (⊕ no meio dela, ao passar o mouse ou com o foco, com rótulo acessível) abre a
    busca da paleta e insere o passo entre os dois, no mesmo ramo; não aparece numa execução;
  - o **menu do nó** (⋯, clique direito ou a tecla de menu): Duplicar, Renomear, Adicionar depois, Ver
    no texto e Apagar, com um ponto de extensão para os itens de outros recursos;
  - a **seleção múltipla** (Shift+clique, o laço com Shift+arrastar no vazio, Ctrl+A): mover junto,
    apagar e envolver uma sequência contígua em "para cada" ou "repetir até";
  - **copiar e colar** passos entre workflows, como um fragmento YAML de `steps`, com os nomes que
    colidem renomeados e as ligações para fora cortadas;
  - **buscar** (Ctrl+F) no nome, no rótulo e na descrição, com "2 de 5", enquadrando o nó;
  - as **notas** soltas no canvas, guardadas no `layout.$notes` do texto — nunca um passo;
  - os **padrões prontos**, uma aba da paleta ao lado dos passos.
- **Os modos são três**: Desenho, Texto e **Configuração** — o formulário do topo do texto (geral,
  gatilho, entradas, motor e autonomia, limites, git, verificação, avisos, quem responde), cada seção
  com "Ver no texto". O **modo foco** (⛶ ou F11, Esc sai) esconde as colunas e deixa só o desenho, ou só
  o texto; a contagem de problemas fica na barra.
- **A direção do desenho** (↓ ou →) é do workflow (`layout.$direction`); com posições fixas, trocar
  oferece Reorganizar. A **descrição** de um passo é o `notes` dele: duas linhas no nó, inteira no
  tooltip.
- **O zoom semântico**: abaixo de 0,6, o nó mostra só ícone e nome e o grupo a contagem; abaixo de 0,35,
  a faixa da categoria com o nome. O nome acessível do nó é sempre o completo.
- **O histórico de edições** (⏱ na barra): cada edição com o rótulo traduzido, a digitação no texto
  agrupada por pausa; clicar numa linha desfaz ou refaz até ela, pela pilha do próprio texto. Some ao
  recarregar, como o desfazer.
- **Exportar imagem** (SVG ou PNG em escala 2) do grafo inteiro, sem os controles, nas cores do tema: o
  SVG é desenhado a partir do grafo que o backend posiciona, e o PNG é esse SVG num canvas do navegador
  — nenhuma biblioteca ([40 · D-21](../../plans/40-workflow-canvas-editing/decisions.md#f3--modos-e-vistas)).
- **Os campos estruturados** (entradas, limites, gatilho, permissões…) se editam pelos controles, no
  passo e no modo Configuração; o YAML do campo é a alternativa a um clique, nunca o único caminho — ver
  [Formulários do editor de workflow](#formulários-do-editor-de-workflow).
- **Os atalhos** do canvas e da paleta valem no contexto `workflowEditor` (o foco dentro deles), e o
  editor de texto mantém os seus:

  | Atalho | Faz |
  |---|---|
  | `Delete` | apaga os passos escolhidos |
  | `Ctrl+D` | duplica o passo escolhido |
  | `F2` | renomeia o passo escolhido |
  | `Ctrl+F` | busca um passo |
  | `Ctrl+C` · `Ctrl+X` · `Ctrl+V` | copia, recorta e cola passos |
  | `Ctrl+A` | escolhe todos os passos |
  | `F11` | modo foco |
  | `N` | foca a busca da paleta |

  Os comandos do editor (salvar, testar, trocar de modo, corrigir tudo, o assistente, buscar, foco,
  direção, exportar e histórico) também ficam na paleta do app enquanto o editor está aberto.
- **Dados, teste e execução no editor** ([plano 42](../../plans/42-workflow-data-test-run/README.md)) —
  escrever, testar, executar e comparar sem sair do editor:
  - **Dados disponíveis**: o que o passo escolhido pode ler vem do backend (`POST /workflows/scope`), em
    grupos — Entradas, Passos anteriores, **Talvez** (um passo que só roda em alguns caminhos, com o
    aviso), Lote (o item e o índice de um `foreach`), Execução e **Disparo** (`trigger.*`, pelo `on` do
    gatilho) —, cada item com a expressão, o tipo, a descrição e o exemplo. É **a mesma fonte** das
    sugestões do campo `template` e do **Inserir um valor** do `longTemplate`
    ([ADR-035](../shared/00-decisions.md#adr-035--o-formulário-do-editor-de-workflow-é-desenhado-pelo-tipo-de-cada-campo-até-o-fim)):
    nenhum segundo inseridor. No painel do inspetor, clicar num item insere a expressão no campo com o
    foco, ou copia e avisa quando nenhum tem — e, quando o navegador recusa a cópia, diz isso na cor
    de aviso, com o valor para copiar à mão. No modo Texto, dentro de `{{ … }}`, o completar oferece o
    escopo do passo onde está o cursor; fora de um passo, só as entradas; fora de `{{`, o completar de
    sempre;
  - **o teste a partir de um passo e as falhas simuladas**: o painel de teste tem **Começar em** e
    **Falhar estes passos**; o menu do nó, "Testar a partir daqui" e "Simular falha aqui". A falha
    simulada tem **marca própria** no desenho e no caminho (ícone e texto "falha simulada"), nunca a de
    uma falha real. Uma referência sem `example` para o teste com a pergunta de sempre, agora com um
    campo de valor; uma entrega (email, webhook) que falha na simulação pergunta a remediação —
    **tentar de novo** ou **ignorar e continuar**;
  - **os casos de teste**: **Guardar como caso** (nome, entradas, escolhas, falhas, início e,
    opcional, o caminho obtido como o esperado) e a lista com **Rodar todos** — passou, divergiu no
    passo X, ou precisa de valor —, abrir, renomear e apagar. A lista vazia ensina a guardar o primeiro;
  - **o rascunho**: o texto não salvo volta se a aba fechar ou cair. A faixa no topo do editor oferece
    **Recuperar** (com o diff contra o texto atual, uma edição no histórico) ou **Descartar**, e diz
    quando a base do rascunho já não é a última versão;
  - **os avisos de boas práticas** ficam no painel de problemas, numa seção **Avisos** abaixo dos
    erros, na cor de aviso, cada um com a explicação, **Corrigir** quando a correção é certa e
    **Ignorar nesta sessão**. A barra diz "Válido · 2 avisos". Aviso nunca impede ativar;
  - **Executar** na barra, com o workflow ativo e sem mudança por salvar (do contrário, o botão diz
    por quê): abre o formulário de entradas com a estimativa e, ao iniciar, põe o editor no **modo
    Execução** — o mesmo desenho com os estados ao vivo, o inspetor com as execuções do passo e
    **Voltar a editar**, que sai do modo sem parar a execução. É sempre uma execução manual, qualquer
    que seja o gatilho;
  - **Onde mais falha**: uma camada do canvas, ligada pela barra dele, que pinta cada nó pela taxa de
    falha das últimas execuções em três faixas (até 10 %, até 30 %, acima), com a legenda, a taxa, a
    duração média e o custo médio no nó, e no tooltip a última falha e a divisão por agente. Filtros de
    versão (todas, a ativa) e de gatilho. Passo sem histórico fica neutro, "sem dados". Desliga no modo
    Execução;
  - **a estimativa de custo** é uma faixa ("entre X e Y, pelas últimas N execuções"), somada pelo
    caminho do teste com as entradas do formulário, cada passo pelo histórico do agente que usaria
    hoje; diz quantos passos ficaram sem dados e não aparece sem nenhuma execução terminada;
  - **Permissões**, aba do inspetor ao lado de Passo, Teste e Versões (a linha das abas quebra num
    inspetor estreito, cada aba inteira): autonomia, regras, sessões e
    pastas, o agente, o modelo e o esforço efetivos de cada sessão e responder (o padrão à vista quando
    vazio), o email (destino e conteúdo), o webhook (rótulo, origem, conteúdo, resposta lida), o
    agendamento (cron, fuso, próximas execuções) e os avisos — ao vivo, cada linha levando ao trecho do
    texto. Sem nada sensível, o painel diz isso. A revisão da ativação mostra as mesmas linhas;
  - **comparar versões**: Versões escolhe duas e **Comparar** abre as abas **Texto** (`TextDiff`) e
    **Desenho** (a comparação do plano 41, com a legenda); a mesma versão dos dois lados diz "iguais".
    A revisão da ativação abre no diff contra a versão ativa, com a aba Desenho; **Voltar à vN** abre a
    revisão da versão anterior, e só a confirmação ativa. Versões marca quando cada versão esteve ativa;
  - **a linha do tempo** da execução, a aba **Gantt** do painel dela ("Linha do tempo" segue sendo a
    lista de passos): um Gantt em CSS — uma linha por passo e por
    lote, a barra do início ao fim na cor do estado, a espera em outra textura —, eixo relativo ao
    início, zoom horizontal com limites e enquadrar, os lotes agrupados por passo acima de 200 linhas
    (com expandir), crescendo ao vivo, e a tabela equivalente para leitores de tela.

#### Formulários do editor de workflow

O formulário do passo e o do modo Configuração são **o mesmo componente** (`FieldEditor`), desenhado a
partir do catálogo que o backend deriva do JSON Schema do formato (`GET /workflow-actions`, campos
recursivos: `children`, `item`, `entry`, `discriminator`). Nenhum campo é desenhado pelo nome no
cliente: o **`type`** do campo decide o controle, e o backend decide o `type` (pelo schema, pelo
`x-control`, ou pelo que o campo significa — `model`, `effort`, `cron`, `timezone`, os textos longos).

| `type` | Controle | O que ele mostra além do valor |
|---|---|---|
| `text`, `number`, `template` | linha de texto, confirmada ao sair | sugestões `{{ steps.x.output }}` e `{{ inputs.x }}` no template |
| `longText`, `longTemplate` | área que cresce com o texto (as linhas quebradas contam), até rolar | contador de linhas; no template, **Inserir um valor** no cursor |
| `enum`, `permissions` | select com o nome traduzido de cada valor (`workflowOption.<campo><Valor>`) | o que o valor escolhido faz, embaixo |
| `boolean` | caixa com "Sim"/"Não" ao lado | — |
| `engine` | os motores da instalação; vazio é o padrão | — |
| `model`, `effort` | os modelos que o motor aceita; os níveis de esforço **do modelo em uso** (o escolhido ao lado, ou o padrão) | a primeira opção é o **padrão do agente**, com o valor e a origem (pasta, usuário, instalação); um valor que o motor não oferece fica, marcado como tal |
| `duration` | uma caixa por parte (dias, horas, minutos, segundos) e escolhas rápidas | a duração lida por extenso; **Digitar a duração** troca para o texto (`1h30m`) |
| `cron` | como repete (minutos, hora, dia, dias úteis, dias escolhidos, mês, à mão) e o que cada modo pede | a agenda por extenso e a expressão cron que ela grava; com o workflow ativo, a **próxima execução** que o backend calculou (no fuso de quem olha, o do workflow ao lado quando difere), ou que a versão ativa roda em outra agenda ([plano 37](../../plans/37-workflow-mail-webhook-schedule/F4-clients.md)) |
| `timezone` | o fuso, com os do navegador como sugestão | **Usar o meu**, a hora de agora lá, fuso desconhecido como erro |
| `path` | as pastas que o usuário pode abrir | — |
| `webhook` | a linha do endereço, com os webhooks da allowlist que o usuário pode chamar (`GET /webhooks/allowlist`) como sugestões e um botão **Começar por** cada um ([37 · D-26](../../plans/37-workflow-mail-webhook-schedule/decisions.md#f0--normas-e-contrato)) | em qual webhook o endereço está; sem nenhum, o que fazer e **Ver os webhooks** |
| `recipient` | o destinatário de um email: **Eu — endereço verificado** (o padrão) ou o mesmo endereço por extenso; outro valor fica, marcado como não sendo o seu ([37 · D-52](../../plans/37-workflow-mail-webhook-schedule/decisions.md#f4--clientes)) | que um workflow só manda email para o dono, e **Ver a configuração de email** |
| `fallback` | os modos fixos (`fail`, `continue`) ou **ir para outro passo**, escolhido da lista | o que acontece, embaixo |
| `object` | um grupo com os campos dele, cada um com rótulo, dica e checagem | — |
| `union` | **Tipo** (o campo do `discriminator`) e os campos daquele tipo; trocar mantém os comuns | o que o tipo faz |
| `list` de `enum` | uma caixa de marcar por valor, com o que ele faz; um valor desconhecido é mantido | — |
| `list`, `map` | itens (subir, descer, remover, adicionar) ou entradas nomeadas (nome repetido é recusado) | — |

Regras que valem para **qualquer** campo, e para os que vierem:

1. **Nunca texto puro onde há um conjunto conhecido.** Se o valor sai de uma lista (do schema, do
   motor, das pastas, dos passos), o campo é um select ou caixas; os valores que o schema não lista
   (os tipos de ferramenta, as remediações) o catálogo do backend acrescenta, por campo.
2. **O texto é alternativa, não substituto.** Todo campo estruturado tem **Editar como texto** (o YAML
   do campo, lido ao aplicar, com a linha do erro); um controle que tem uma forma textual natural (a
   duração, o cron) oferece também digitar. Um campo que só o texto descreve (vários formatos sem
   `discriminator`) diz por que está em texto.
3. **Cada campo explica a si mesmo**: rótulo, ícone de ajuda com para que serve, selo Obrigatório, a
   explicação do valor escolhido embaixo e, onde há assistente, **Perguntar ao assistente** (✦) — que
   abre o assistente já sobre aquele campo.
4. **O erro aparece no campo**: a checagem local (obrigatório, duração, número, teto) e a do validador
   do backend, traduzidas, embaixo do controle; o que não cabe no campo vai ao painel de problemas.
5. **O padrão é visível**: um campo opcional vazio diz o que vale no lugar ("Não escolhido — o padrão";
   "O padrão do agente — Opus (o seu padrão)"; "Vazio: o fuso do servidor").
6. **Textos longos não moram numa linha**: prompt, notas, corpo, mensagem e afins são áreas que crescem.
7. **Campo novo no formato** aparece sozinho, pelo `type` que o backend deriva; se o tipo for novo, ele
   entra no contrato (`workflow-action-field`), no catálogo do backend, num controle do `FieldEditor`,
   nos textos `workflowField.*`/`workflowOption.*` dos dois idiomas e nesta tabela.

Os passos ficam em seções sanfonadas (Essencial, Agente, Tempo e erros, Descrição, Mais opções), cada uma
com "x de y preenchidos"; a Configuração, por seção do topo, cada uma com a explicação e **Ver no texto**.

### Os registros — onde os planos seguintes encaixam

A casca é o contrato de onde cada plano põe o que é dele. Registrar é declarar; a casca decide onde
e como aparece. Entrada não registrada **não aparece** — nem link, nem item, nem aba vazia.

| Registro | O que cada entrada declara | Quem registra |
|---|---|---|
| navegação global | rota, ícone, rótulo, posição, badge | 06; 13 e 16 nas posições reservadas |
| views da activity bar | id, ícone, rótulo, posição, badge, componente — o badge é um componente que recebe a pasta | 07 (Explorer), 08 (Sessões: as perguntas esperando, anunciadas com o painel fechado), 09 (Busca) |
| badges da aba de pasta | `folderTabBadges`: um componente que recebe a pasta e se desenha ao lado do nome da aba — ou não se desenha | 08 (as perguntas esperando nas sessões da pasta) |
| abas do painel inferior | id, rótulo, componente | 08, 10 |
| itens da status bar | lado, prioridade, componente | 06, 08 (a sessão na tela: status, modelo e custo; as alterações), 16 (o gasto de hoje e o orçamento mais apertado, F3 · B-27), e quem precisar |
| avisos fixos do centro | `centerNotices`: id, posição e o componente que desenha as entradas — ou nada, quando nada vale | 17 (aparelhos esperando aprovação) |
| comandos e atalhos | ver [acima](#comandos-atalhos-e-a-paleta) | todos |
| abas da tela de uso | `usageTabs`: id, rótulo, ícone, posição, e a dimensão da quebra ou um `Body` próprio — a search aceita toda aba registrada | 16 (visão geral, pastas, sessões, conversas, modelos; os orçamentos da F3, registrados em `features/usage/register.ts` com um `Body` próprio) |
| painéis de motor da tela de uso | `usagePanels`: id, motor, lugar (`notice` sob os cartões, `panel` na visão geral), componente — que recebe o fuso do usuário — e as partes da ajuda | a extensão do Claude (16: o aviso de conta de assinatura e os limites da conta) |
| modos da paleta | prefixo, fonte | 06 (`>`), 09 |
| seções de Configurações | id, rótulo, ícone, posição, componente e as **opções** que a busca acha — **nunca** do Claude: o registro recusa seção cujo id, rótulo ou opção fale de Claude, modelo, permission mode ou MCP | 06 (Aparência, Workspaces), 07 (Editor), 10 (Terminal), 37 (Email e Webhooks, `features/delivery`), ADR-033 (Variáveis de ambiente, `wide`: a seção pede a moldura larga). Uma seção recebe `group` — o `?group=` do endereço —, e a das variáveis abre esse grupo e o traz à vista (o Email leva ao grupo "Email e webhooks") |
| restauração da aba | chave, versão, ler e gravar o estado | 06 (layout), 07 (editores), 08 (conversa, marcas de revisão das alterações) |
| abas de editor por tipo | o que abre (arquivo, diff, prévia), como restaura | 07 (arquivo, diff); 08 e 09 abrem a aba de diff |
| fontes de lado de diff | `diffSources`: o id da fonte e `read(folder, key)` — um lado `provided` da aba de diff que o editor lê sem saber de quem é; não sobrevive à recarga | 08 (`session`: o antes e o depois de uma tool, o antes da sessão) |
| área de editor | o componente que preenche a área de editor da aba (`editorAreas`); sem entrada, o placeholder | 07 |
| o que fechar a aba perderia | os arquivos com alteração não salva de uma pasta (`folderTabKeepers`), listados na confirmação de fechar a aba de pasta — e, opcional, um `notice` (chave + params) que a confirmação diz | 07 (editor); 12 (os terminais encerram na carência) |
| ações do menu do editor | `editorContextActions`: id, rótulo por chave e `run(folder)` — entra no menu de contexto do editor, com seleção | 12 ("Executar seleção no terminal") |
| alvos de arraste para o Claude | `claudeContextTargets`: aceita `application/x-remote-claude-files+json` e o "Adicionar ao contexto do Claude" — o `add(payload)` põe na conversa na tela do painel da mesma aba de pasta (rascunho ou sessão; um rascunho novo quando a tela é uma conversa só de leitura) | 08 (`session.panel`) — a fonte é o 07 (árvore, abas e seleção do editor) |
| textos das variáveis de um motor | `engineSettingTexts`: o motor e `textOf(campo, id, t)` — nome, explicação e impacto de cada variável que só ele lê, e o título e a explicação de um grupo dele, do namespace `engines.<motor>.env*` | a extensão do Claude (ADR-033) |
| provedores do `@` | `mentionProviders`: a palavra depois do `@`, rótulo e descrição traduzidos, e `items(folder)` — o que acrescentaria agora ao contexto, ou `null` sem nada a dar (aí não aparece) | 08 (`@selection`, a seleção do editor ativo); 10 (`@terminal`) |

### Explorer e editor

Os padrões que o [plano 07](../../plans/07-explorer-and-editor/README.md) traz, para que o 08, o 11 e
o 13 os reusem em vez de reinventar ([07 · B-06](../../plans/07-explorer-and-editor/F0-contract.md#b-06--o-estado-do-explorer-e-do-editor-por-aba-de-pasta-)):

- **A árvore é uma ARIA tree** (`role="tree"`, `treeitem`, `aria-expanded`, `aria-level`), virtualizada,
  navegável só por teclado — setas, Home/End, digitar para achar —, com seleção múltipla. O que a
  [D-10](../../plans/07-explorer-and-editor/decisions.md#d-10--exclusões-padrão-e-teto-da-árvore)
  esconde vem **marcado** do servidor e some só sem "mostrar ocultos". Link para fora da pasta
  aparece com ícone próprio e não abre; nome que não é UTF-8 aparece e não é operável. Nível cortado
  pelo teto diz que foi cortado, com a ação de filtrar.
- **Abas de editor** como as do VS Code: sujo é um ponto no lugar do fechar; aba de prévia (itálico)
  é substituída pela próxima; arrastar reordena e leva para outro grupo. Fechar aba suja pergunta,
  listando o arquivo.
- **O diálogo de conflito** aparece quando o salvar recebe `412`: diz que o arquivo mudou no disco —
  provavelmente pelo Claude —, e oferece **comparar** (abre a aba de diff), **sobrescrever** (salvar
  de novo com o `ETag` atual, decisão explícita) e **descartar as minhas mudanças**. Nunca sobrescreve
  sozinho.
- **Placeholders de arquivo não editável**, um por motivo, cada um com a ação que cabe: binário
  (abrir em hexadecimal, F7), grande demais (leitura paginada, F7), encoding desconhecido ("reabrir
  com encoding"), sem permissão do sistema, link para fora da pasta. Nunca uma área de editor vazia.
- **O segundo passo dos arquivos que mudam a permissão** (`.claude/settings.json`,
  `.claude/settings.local.json`, `.mcp.json`) diz **o que** o arquivo faz antes de salvar —
  "isto muda o que o Claude pode fazer sem perguntar" — e a resposta vai como `confirmSensitive`
  ([07 · D-15](../../plans/07-explorer-and-editor/decisions.md#d-15--arquivos-que-mudam-a-permissão)).

### Busca

A view Busca do [plano 11](../../plans/11-search/README.md) (B-15), na activity bar, por aba de
pasta como o Explorer é ([07 · B-06](../../plans/07-explorer-and-editor/F0-contract.md#b-06--o-estado-do-explorer-e-do-editor-por-aba-de-pasta-)):

- **A árvore de resultados reusa o padrão ARIA tree** do Explorer acima — virtualizada, um
  `treeitem` por arquivo (recolhe/expande os seus casamentos) e por casamento, roving tabindex,
  o teclado do container (não da linha). Clique num casamento abre o editor na linha e coluna, com
  o trecho selecionado; o menu de contexto repete as mesmas ações do botão (dispensar, copiar,
  recolher/expandir, abrir, abrir ao lado) — nunca uma ação só num dos dois.
- **A barra de busca** tem os três botões do VS Code (`Aa` caixa, `ab` palavra inteira, `.*`
  regex), "arquivos a incluir"/"a excluir" e os dois interruptores ("usar exclusões e arquivos de
  ignore", "só nos editores abertos"). Regex inválida mostra o erro traduzido **junto ao campo**,
  nunca no lugar da árvore — os resultados anteriores ficam, só o novo pedido falha.
  Arquivo alterado depois da busca (`workspace.filesChanged` do 07) marca o resultado como
  desatualizado, com "buscar de novo" em vez de reconsultar sozinho.
- **Duas entradas, como o VS Code**: "Buscar na pasta…" no menu de contexto do Explorer (S-119)
  preenche "a incluir" com a pasta (`pasta/**`); `Ctrl/Cmd+Shift+F` com uma seleção no editor
  preenche o campo com o texto selecionado — ambos trocam a view ativa da side bar para Busca.
- **A consulta e os botões são a search da URL** ([a URL é estado](04-state-and-data.md#a-url-é-estado)):
  cada campo deixa a address bar só enquanto difere do seu próprio padrão, para o link comum ficar
  curto; recarregar — ou colar o link noutro lugar — reproduz a mesma busca.

### Prévias

O que o [plano 21](../../plans/21-rich-previews/README.md) acrescenta à prévia do 07 (B-50) e ao
`Markdown` único do 08. As regras valem **antes** das telas.

**O leitor de PDF** é o do pdf.js (`PDFViewer`, `EventBus`, `PDFLinkService`, `PDFFindController`),
servido pelo nosso build e só num chunk que um `import()` alcança — nunca o visualizador do navegador
([07 · D-18](../../plans/07-explorer-and-editor/decisions.md#d-18--servir-conteúdo-do-usuário-para-prévia),
[21 · D-04](../../plans/21-rich-previews/decisions.md#f1--leitor-de-pdf)):

- **rolagem corrida**, com o indicador "página *n* de *m*" editável (fora do intervalo não vai e volta à
  página atual), anterior e próxima, Home e End com o foco no leitor;
- **zoom e ajustes**: começa em "ajustar à largura" ([D-05](../../plans/21-rich-previews/decisions.md#f1--leitor-de-pdf));
  "automático", "ajustar à página" e os degraus de 25 % a 500 % ([D-09](../../plans/21-rich-previews/decisions.md#f1--leitor-de-pdf));
  `Ctrl+=`, `Ctrl+-`, `Ctrl+0` (volta à largura) e `Ctrl`+roda com o foco ou o ponteiro no leitor, sem
  dar zoom na página inteira. Um ajuste se recalcula quando a prévia muda de tamanho; um percentual fica;
- **sem script nem formulário do PDF**: scripting e XFA desligados, anotações sem interação de formulário;
- **links pela regra do `Markdown`** ([D-08](../../plans/21-rich-previews/decisions.md#f1--leitor-de-pdf)):
  `http`, `https` e `mailto`, em nova aba com `rel="noopener noreferrer nofollow"`, pelo mesmo
  `kindOfUrl`; o resto fica sem `href`. O link fica sobre o texto da página, vazio: o endereço vira o
  seu `title` — nome acessível e tooltip que diz para onde vai. Link interno navega dentro do documento;
- **senha só em memória** ([D-07](../../plans/21-rich-previews/decisions.md#f1--leitor-de-pdf)): pedida num
  campo `type="password"`, passada direto ao pdf.js — nunca em log (nem em `debug`), URL, `localStorage`,
  store ou requisição. Errada pede de novo com o campo limpo; cancelar diz "protegido por senha", com
  "tentar de novo";
- **o que se lembra, por aba de editor, em memória** ([D-06](../../plans/21-rich-previews/decisions.md#f1--leitor-de-pdf)):
  página, zoom (o modo ou o número) e o painel lateral (aberto, e qual aba). Recarregar recomeça;
- **painel lateral** com índice (`role="tree"`, o padrão WAI-ARIA, só o primeiro nível aberto) e
  miniaturas desenhadas só perto da vista, no máximo duas ao mesmo tempo; abaixo de 480 px de prévia,
  abre por cima do leitor e fecha depois de navegar ([D-11](../../plans/21-rich-previews/decisions.md#f2--navegação-no-pdf));
- **`Ctrl+F` só com o foco no leitor** ([D-10](../../plans/21-rich-previews/decisions.md#f2--navegação-no-pdf)):
  abre a busca do PDF e não deixa o navegador abrir a dele; fora do leitor, nada muda. Os atalhos do
  leitor estão no registro, no contexto `pdfReader`, que vence o `workbench` com o foco ali.

**As tabelas do markdown** no molde do GitHub ([D-12](../../plans/21-rich-previews/decisions.md#f3--markdown)):
dentro de uma caixa que rola na horizontal, `max-width: 100%` e `contain: inline-size` — a prévia e a
página não rolam por causa dela, e nem um `pre` de linha longa alarga o texto —; células com padding nas duas direções, alinhadas ao topo; cabeçalho com fundo `muted`; linhas
alternadas; token longo (caminho, URL) quebra dentro da célula; o alinhamento das colunas do GFM é
mantido. Tudo por token de tema.

**Os diagramas** ([ADR-020](../shared/00-decisions.md#adr-020--diagrama-mermaid-é-svg-inline-sanitizado-em-três-camadas)):

- só pelo `Markdown`, em todo lugar em que ele aparece — a prévia, a resposta do Claude, o plano para
  aprovar —, nunca por outro componente;
- só a **cerca fechada** desenha ([D-14](../../plans/21-rich-previews/decisions.md#f3--markdown)): a
  aberta, no meio do streaming, é código; o diagrama é memorizado pela fonte e pelo tema, e o delta
  seguinte não o redesenha;
- fonte acima de **20 000 caracteres** fica como código, com o aviso ([D-13](../../plans/21-rich-previews/decisions.md#f3--markdown));
- as **três camadas** ([D-02](../../plans/21-rich-previews/decisions.md#f0--normas)): `securityLevel:
  'strict'` do Mermaid, com rótulos em texto SVG; o DOMPurify nosso, perfil SVG, sem `<script>`, `on*`,
  `<iframe>`, `<object>`, `<embed>`, `<foreignObject>`, `<image>`, nem `url()` para fora do SVG — um
  diagrama não faz a página chamar um host; e o `<a>` reescrito pela regra de link do `Markdown`;
- o diagrama é **uma** imagem: a moldura tem `role="img"` e o nome (o `accTitle` ou "Diagrama"), e a raiz
  do SVG perde os papéis ARIA próprios e fica `aria-hidden`; a moldura tem "ver código" / "ver diagrama" e
  "copiar"; inválido diz a linha do erro, traduzido, com a fonte à vista; ids únicos por instância;
- o Mermaid carrega por `import()`, uma vez, desenha **um diagrama por vez** e fica fora do primeiro
  chunk (`PREVIEW_LIBRARIES` do `editor-bundle`).

---

## Responsividade

Mobile-first. O web roda no celular também — e o app Flutter não substitui isso.

```tsx
<div className="flex flex-col gap-4 md:flex-row md:gap-6">
```

Breakpoints padrão do Tailwind. Nenhuma tela pode ter scroll horizontal; alvo de toque mínimo
de 44×44 px.

### O workbench abaixo de `md`

A casca inteira não cabe em 360 px, e encolhê-la criaria o scroll horizontal proibido acima. Abaixo
de `md`, **uma view por vez** ([06 · D-08](../../plans/06-workbench/decisions.md#d-08--o-workbench-em-tela-pequena)):

- Explorer, Editor, Claude e Painel alternados **dentro da mesma aba de pasta**, por uma barra de
  views embaixo — o chat e os arquivos continuam na mesma aba, só não cabem lado a lado;
- as abas de pasta viram um **seletor no topo**, com as mesmas ações;
- a navegação global e o menu Arquivo vão para um menu (`sheet`), com foco preso e `Esc` fechando;
- **o mesmo store** serve os dois layouts: mudar a largura da janela não perde estado — nem o texto
  da caixa, nem a rolagem da conversa, nem a aba do painel;
- a view Claude ocupa o espaço entre o seletor de abas e a barra de views, e a altura da moldura
  acompanha o `visualViewport` (`--app-height`, com `100dvh` de reserva): com o teclado virtual aberto,
  o composer fica acima dele.

Uma tela "mobile" separada foi descartada: duas UIs para manter, e o web já é mobile-first.

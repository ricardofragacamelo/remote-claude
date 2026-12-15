# Plano 40 — Decisões em aberto e gaps

Toda decisão que este plano ainda não tomou, e todo gap que impede tomá-la. Existe para
**facilitar a decisão** — e para que nenhuma seja tomada por omissão.

Plano: [README.md](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Estado:** 🔲 aberta · 🔄 em análise · ✅ decidida · ⛔ travada por terceiro

Decisão em aberto **não** impede planejar; impede **começar a fase** que depende dela.

O usuário pede que os planos sejam executados sem intervenção, com as melhores decisões (a regra de
execução autônoma). Todas foram tomadas no planejamento, em 2026-12-15, com o motivo escrito.

---

## F0 — Normas, formato e contrato

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-01 | Onde ficam a direção e as notas do desenho | o `layout` é um objeto livre de posições (`{ <passo>: {x, y} }`); o pedido falava em notas como comentários do YAML | B-02, B-04, B-12 | 2026-12-15: dentro do `layout`, em duas chaves reservadas que nenhum passo pode ter: **`$direction`** (`down` \| `right`) e **`$notes`** (lista de `{ id, x, y, text }`, até 50 notas de até 2 000 caracteres). O nome de passo nunca começa com `$` (`$defs/name`), então nada colide. Comentário de YAML não guarda posição nem identidade sem uma sintaxe inventada dentro do comentário, e a exigência real do pedido, "o texto continua a fonte", vale do mesmo jeito: a nota está no texto, versionada, exportada e importada com ele. O motor continua ignorando o `layout` | ✅ |
| D-02 | Os padrões prontos: onde moram e o que são | o catálogo de ações (`GET /workflow-actions`) é um passo por ação | B-02, B-05 | 2026-12-15: um **catálogo de padrões** no domínio do workflow, ao lado dos `starter` (39 · D-07), servido por `GET /workflow-patterns`. Cada padrão tem id, chave de título e de descrição, categoria e o **fragmento YAML** dos passos, com os nomes internos ligados entre si. Quatro no início: **sessão que verifica e corrige até passar** (`session.start` → `verify` → `repeat` com remediação); **para cada lote, decidir** (`foreach` com `decision.request`); **pedir decisão e avisar** (`decision.request` → `notify`); **tentar de novo com teto** (`repeat` com `until` e `maxVisits`). Um teste insere cada padrão num workflow mínimo e passa no validador inteiro | ✅ |
| D-03 | O contexto de atalhos do editor | `KEY_CONTEXTS` não tem o editor de workflow, e um `Del` global apagaria arquivo no explorer | B-03 | 2026-12-15: um contexto novo, **`workflowEditor`**, ativo enquanto o foco está no canvas ou na paleta (`useKeyContext`). Os atalhos do canvas valem só nele, e o editor de texto mantém os dele | ✅ |
| D-04 | A descrição de cada passo | o pedido falava num campo `description` novo | B-02, B-15 | 2026-12-15: o campo **`notes`** que todo passo já tem (`$defs/stepCommon`, até 2 000 caracteres) é a descrição. O inspetor o chama de "Descrição", o nó mostra as duas primeiras linhas, e o tooltip mostra o texto inteiro. Um campo novo com o mesmo papel deixaria dois lugares para dizer a mesma coisa. O formato não muda | ✅ |

## F1 — Backend

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-05 | Como a direção muda o layout | o `DagreGraphLayout` fixa `rankdir: 'TB'` | B-04 | 2026-12-15: `$direction: right` passa `rankdir: 'LR'`; a ausência ou `down` mantém `TB`. As posições fixas da pessoa valem nas duas direções, porque são dela. Trocar a direção num texto com posições fixas oferece "Reorganizar" (o `clearLayout` do plano 36) | ✅ |
| D-06 | As notas no grafo | o grafo só tem passos e ligações | B-04 | 2026-12-15: o payload do grafo ganha **`notes`** (`{ id, x, y, text }`), fora de `nodes`. Nota não é passo: nunca entra em `dry-run`, na validação de ligações nem no estado de uma execução. Nota com `id` repetido ou posição não finita é aviso de validação, não erro, e é desenhada uma vez | ✅ |
| D-18 | O que vira aviso no `layout`, descoberto na execução | o esquema já recusa uma posição que não é número (`.nan`, `.inf`): o ajv não a lê como `number` | B-06 | 2026-12-15, na B-06: só a **nota com `id` repetido** é aviso (`workflow.warning.noteRepeated`), sem correção automática — tirar um item de lista não é uma correção de campo, e apagar a nota é o gesto da B-12. A posição que não é número é **erro de esquema** no lugar dela (`layout.$notes[i].x`), e o esboço do plano 39 continua desenhando o texto; o desenho ainda põe a nota na origem se ela chegar sem posição. S-22 e S-23 seguem isso | ✅ |

## F2 — Gestos no desenho

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-07 | O "+" na ligação: o que acontece com o `next` e com a condição | uma ligação pode ser um `next`, um ramo de decisão ou de condição | B-07 | 2026-12-15: inserir entre A e B põe o passo novo X depois de A **no mesmo ramo**. A ligação de A (o `next`, o ramo ou a condição) passa a apontar para X, e X ganha `next: B`. A condição fica em A, onde estava. O menu do "+" é a busca da paleta, e o passo nasce com o `starter`. É uma operação só (`insertBetween`), e desfaz em um passo | ✅ |
| D-08 | A seleção múltipla e o envolver num grupo | o canvas tem `elementsSelectable={false}` e seleção única | B-09 | 2026-12-15: Shift+clique soma à seleção; Shift+arrastar no vazio é o laço; Ctrl+A seleciona tudo. Com vários passos, o inspetor mostra a contagem e as ações em lote: mover (uma operação `position` com todos, um desfazer), apagar e **envolver em "para cada"** ou em **"repetir até"**. Envolver só vale para uma sequência contígua (cada um é o `next` do anterior), e o botão diz por que está desligado quando não é | ✅ |
| D-09 | Copiar e colar: o formato na área de transferência | entre abas e entre workflows | B-10 | 2026-12-15: `text/plain` com um **fragmento YAML** de `steps`, precedido da linha de comentário `# remote-claude/workflow-steps@1`. Colar no canvas lê o fragmento; colar no modo Texto cola o texto, como em qualquer editor. Os nomes que colidem ganham sufixo (`-2`, `-3`), e as referências internas seguem o nome novo. Um `next` para fora do que foi copiado é cortado. O fragmento passa pela mesma validação do texto antes de entrar, e a colagem que não passa diz o porquê e não muda nada | ✅ |
| D-10 | A busca no desenho | o Ctrl+F do navegador não acha nós desenhados num canvas | B-11 | 2026-12-15: **Ctrl+F** no contexto `workflowEditor` abre uma caixa sobre o canvas, que procura no nome, no rótulo da ação e na descrição (`notes`), sem diferenciar maiúsculas nem acentos. Enter vai ao próximo e Shift+Enter ao anterior; cada um enquadra e escolhe o nó, e a caixa mostra "2 de 5". Esc fecha e devolve o foco ao canvas | ✅ |
| D-19 | De onde a busca e o nó leem a descrição, descoberto na execução | o nó do grafo não trazia o `notes` do passo | B-11, B-15 | 2026-12-15, na F2: o nó do grafo ganha **`description`** (opcional no contrato, para servidor antigo), projetado pelo backend a partir do `notes` do passo; os nós reservados levam `null`. Assim a busca acha pela descrição, o nó a mostra na F3, e o app a recebe do mesmo grafo no plano 43, sem ler o texto | ✅ |

## F3 — Modos e vistas

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-11 | O modo Configuração | o topo do texto (nome, gatilho, entradas, limites…) só se edita no texto | B-14 | 2026-12-15: um terceiro modo na barra, **Configuração**, com um formulário por seção: Geral (nome, descrição), Gatilho, Entradas (lista com nome, tipo, rótulo, exemplo, obrigatório), Motor e autonomia, Limites, Git, Verificação, Avisos e Quem responde. Cada campo é uma operação `setField` no topo; as listas usam operações de item. Cada seção tem "Ver no texto". O painel de problemas continua embaixo | ✅ |
| D-12 | O histórico de edições | o desfazer do editor de texto não tem rótulo | B-17 | 2026-12-15: cada operação do documento registra um rótulo traduzível ("Adicionou o passo rodar-testes", "Aplicou a proposta do assistente", "Corrigiu 3 problemas", "Editou no texto"). A digitação no texto entra como uma linha só por pausa de digitação. A lista abre pelo botão ⏱ da barra; clicar numa linha desfaz ou refaz até ela, pela pilha do próprio modelo (R-03). O histórico vive só na sessão de edição e some ao recarregar, como o desfazer | ✅ |
| D-13 | Exportar imagem | não há biblioteca de imagem no web | B-19 | 2026-12-15: **`html-to-image`** (MIT), carregada sob demanda no chunk do editor, que é o que a documentação do React Flow usa. Exporta o grafo inteiro enquadrado, sem os controles nem o minimapa, em SVG e PNG (PNG com escala 2). Nas cores do tema em uso, com fundo sólido. O arquivo se chama pelo nome do workflow mais a versão | ✅ |
| D-14 | Os nomes automáticos | hoje o nome é o slug da ação com contador (`notify-2`) | B-20 | 2026-12-15: o nome deriva do **rótulo curto da ação no idioma da pessoa** e do campo que distingue o passo: o primeiro trecho do `title` de uma sessão ou decisão; o comando de um `verify`; a mensagem de um aviso. Vira ASCII (sem acento), minúsculo e com hífen, com no máximo 32 caracteres e sufixo se colidir (ex.: `rodar-testes`, `decidir-plano`, `avisar-fim`). O nome nasce na criação e não muda sozinho depois. Renomear (F2) é sempre da pessoa | ✅ |
| D-15 | O modo foco e o zoom semântico | — | B-21 | 2026-12-15: **foco** é um botão ⛶ e F11 no contexto do editor. Esconde a paleta, o inspetor, o assistente e o painel de problemas (a contagem de problemas fica na barra), e deixa só o desenho, ou só o texto no modo Texto. Esc sai. **Zoom semântico** tem dois limiares: abaixo de 0,6 o nó mostra só ícone e nome, e o grupo mostra a contagem de passos; abaixo de 0,35 o nó é a faixa da categoria com o nome. Os limiares ficam numa constante, com teste de fronteira | ✅ |
| D-16 | O que os comandos da paleta do app oferecem | nenhum recurso do workflow registra comando | B-18 | 2026-12-15: com o editor aberto, `useCommands` registra: Salvar, Salvar e ativar, Testar, Desenho/Texto/Configuração, Desfazer, Refazer, Corrigir tudo, Abrir o assistente, Buscar passo, Modo foco, Direção do desenho, Exportar imagem e Histórico. Todos ficam na categoria `view` ou `file`, com o atalho ao lado, e somem quando o editor fecha (`when`) | ✅ |
| D-20 | Como o modo Configuração edita os campos que são estrutura, descoberto na execução | o controle "escrito" do formulário do passo só mostra o valor | B-14 | 2026-12-15, na F3: os campos do topo vêm do catálogo (`GET /workflow-actions` ganha `top`, derivado do mesmo JSON Schema), com os controles do formulário do passo. Os que são estrutura (entradas, limites, gatilho, git, verificação, quem responde) se editam como **o YAML do campo** numa caixa de texto, lido ao sair dela; um YAML que não se lê é dito e não muda nada. Uma lista própria para as entradas, item a item, pediria um editor por formato de campo, e fica fora; o S-69 passa a ser a edição do campo pelo YAML dele | ✅ |
| D-21 | De onde sai a imagem do desenho, descoberto na execução | a D-13 escolheu `html-to-image`, que não está no repositório, e instalar exigia rede e mudar o lockfile | B-19 | 2026-12-15, na F3: a imagem é **um SVG desenhado a partir do grafo** que o backend já posiciona (caixas, faixa da categoria, nome, tipo, ligações com seta, notas e grupos), nas cores do tema lidas das variáveis CSS; o PNG é esse SVG desenhado num canvas do navegador em escala 2. Nenhuma biblioteca nova, nada no pacote do editor, e a imagem é a mesma em qualquer zoom da tela. O download é o `saveFile` que o web já tem | ✅ |
| D-22 | O nome automático do passo, descoberto na execução | a D-14 juntava ao verbo o campo que distingue o passo, mas o passo novo nasce do `starter`, com valores de exemplo | B-20 | 2026-12-15, na F3: o nome é **só o verbo da ação** no idioma da pessoa (`verificar`, `decidir`, `iniciar-sessao`), com o sufixo de colisão; juntar o exemplo do `starter` daria `decidir-decide-how`. O "+", a paleta e o envolver usam o mesmo nome; duplicar e colar guardam o nome da origem com sufixo | ✅ |

## F4 — E2E

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-17 | Fase sem decisão em aberto | — | — | 2026-12-15: os specs seguem o molde do plano 39 (`workflow-editor-redesign.spec.ts`) | ✅ |

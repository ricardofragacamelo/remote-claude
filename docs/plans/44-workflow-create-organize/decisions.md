# Plano 44 — Decisões em aberto e gaps

Toda decisão que este plano ainda não tomou, e todo gap que impede tomá-la. Existe para
**facilitar a decisão** — e para que nenhuma seja tomada por omissão.

Plano: [README.md](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Estado:** 🔲 aberta · 🔄 em análise · ✅ decidida · ⛔ travada por terceiro

Decisão em aberto **não** impede planejar; impede **começar a fase** que depende dela.

O usuário pede que os planos sejam executados sem intervenção, com as melhores decisões (a regra de
execução autônoma). Todas foram tomadas no planejamento, em 2026-12-15, com o motivo escrito.

---

## F0 — Normas e contrato

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-01 | A galeria: o que oferece e onde | os modelos estão numa tela à parte; o "Novo workflow" só pede o nome | B-02, B-07 | 2026-12-15: o "Novo workflow" passa a ser uma galeria com três tipos de entrada: **Em branco** (o de hoje), **Descrever o que quero** (o assistente do plano 41) e **um cartão por modelo do produto**, com o título, a descrição e o desenho em miniatura. Escolher um modelo pede o nome e cria pelo `POST /workflow-templates/:id/customize` que já existe, e o editor abre. A tela de modelos do plano 34 continua, e cada cartão dela ganha a mesma miniatura. **Ajustada pela D-09 (2026-12-17):** a galeria também tem **Importar**, o "Descrever o que quero" é o diálogo que já existe, e o formulário do modelo ganha o seletor de agente | ✅ |
| D-02 | O desenho do modelo | o modelo não tem grafo no contrato | B-02, B-03 | 2026-12-15: `GET /workflow-templates` passa a trazer o `graph` de cada modelo (o mesmo `workflow-graph`, calculado do texto do modelo com as entradas de exemplo). É opcional no contrato, para servidor antigo | ✅ |
| D-09 | Ajuste ao trabalho feito **sem plano** em 2026-12-17: o agente ao começar de um modelo, o "Descrever o que quero" que já existe, as etiquetas fora do formulário do texto e a qualidade de interface | — | B-02, B-03, B-07, B-08, B-09, B-12, B-13 | 2026-12-17, ajuste ao trabalho feito sem plano no mesmo dia, para a execução não refazer nem contradizer o que já existe: (1) **Começar de um modelo é um lugar onde se escolhe o agente** ([ADR-034](../../architecture/shared/00-decisions.md#adr-034--agente-modelo-e-esforço-andam-juntos-e-o-padrão-é-o-configurado-do-agente)): hoje o formulário do modelo (web e app) não pergunta nada do agente, e o pedido de executar e de personalizar aceita só `engine`. A galeria e a tela de modelos ganham o seletor de agente — motor, modelo e esforço, cada um com o padrão configurado à vista, o mesmo `AgentPicker` do assistente —, e os dois pedidos aceitam `model` e `effort` ao lado do `engine`, recusando o que o motor não anuncia (`MODEL_NOT_AVAILABLE`, o esforço que o modelo não aceita). Ao personalizar, o escolhido vai ao topo do texto (`engine`, `model`, `effort`); vazio não escreve nada, porque o padrão nunca é gravado no texto. No app, a tela de modelos (que também executa) ganha o mesmo. **Já entregue no mesmo dia, fora do plano:** o backend aceita `model` e `effort` nos dois pedidos e os escreve no topo do texto (com o `engine`), e o formulário do web (`TemplateForm`) tem o `AgentPicker` — que passou a viver em `features/agent-settings`, com os selects de modelo e esforço, para o `workflow` e o `workflow-editor` o usarem sem dependência circular. **Fica para este plano:** o app (que ainda não tem cliente dos modelos e padrões de um motor) e a recusa antecipada do modelo e do esforço no pedido — hoje é a abertura da sessão que os recusa, já na execução. (2) **"Descrever o que quero" já existe** ([ADR-032](../../architecture/shared/00-decisions.md#adr-032--assistente-de-construção-de-workflow-o-agente-local-propõe-o-backend-valida-a-pessoa-aplica), plano 41 e a emenda de 2026-12-17): o diálogo pede o que fazer, a pasta e o agente, trabalha com a fila "Aguardando envio", a linha do que o agente está fazendo e a conversa perdida tratada. A galeria só o abre, sem refazê-lo. (3) **A galeria mantém Importar**: o menu "Novo workflow" de hoje tem quatro caminhos (em branco, descrever, a partir de um modelo, importar), e a galeria que toma o lugar dele não perde o último. (4) **`WorkflowsToolbar` já existe** (o menu "Novo workflow", pausar e o que está retido): a busca e os filtros entram nele, em vez de um componente novo. (5) **As etiquetas ficam fora do formulário do texto**: o modo Configuração é o `FieldEditor` desenhado pelo catálogo do texto ([ADR-035](../../architecture/shared/00-decisions.md#adr-035--o-formulário-do-editor-de-workflow-é-desenhado-pelo-tipo-de-cada-campo-até-o-fim)), e as etiquetas não são texto (D-03). No editor, elas vão num bloco próprio "Organização" abaixo das seções da Configuração, que diz que não vai no texto nem na exportação, sem "Ver no texto". (6) **Qualidade de interface** (regra 15 do AGENTS, [web/03](../../architecture/web/03-ui-system.md#qualidade-de-interface--nunca-a-tela-simples)): a galeria e a barra da lista seguem o checklist, e a tela de modelos (`/workflows/run`), que a B-07 muda, entra no `e2e/scenarios/page-never-scrolls.json` (a lista já está nele). Cenários novos: S-88…S-92 | ✅ |

## F1 — Backend

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-03 | Onde ficam as etiquetas e os favoritos | a tabela `workflows` não tem nenhum dos dois | B-04 | 2026-12-15: a migration versionada cria **`workflow_tags`** (`workflow_id`, `tag`, chave primária nos dois, com índice por `tag`) e a coluna **`favorite boolean not null default false`** em `workflows`. A etiqueta é normalizada no domínio (R-02). `PUT /workflows/:id/tags` troca a lista inteira, porque é idempotente e evita a corrida de dois `POST`. `PUT /workflows/:id/favorite` recebe `{ favorite }`. `GET /workflow-tags` lista as etiquetas do usuário com a contagem, para o completar e o filtro. As etiquetas e o favorito não entram na versão do texto, porque são da organização, não do workflow, e não vão na exportação | ✅ |
| D-04 | Busca e filtro: no servidor ou no cliente | a lista é pequena hoje, mas cresce | B-06 | 2026-12-15: no **servidor**. `GET /workflows` aceita `q` (no nome e na descrição, sem caixa nem acento, até 100 caracteres), `state` (`active`, `inactive`, `paused`, `failing`: a última execução falhou), `tag` (repetível, com E entre elas) e `favorite=true`. A ordem é favoritos primeiro, depois pelo nome. O web e o app só montam a consulta, então a regra é uma só (R-01) | ✅ |
| D-05 | Duplicar | — | B-05 | 2026-12-15: `POST /workflows/:id/duplicate` com `{ name }` opcional (o padrão é "Cópia de X", com número se colidir). Copia o texto da **última versão** como v1 do workflow novo, **inativo**, com a origem `duplicate` e o `name` do texto trocado. As etiquetas vêm junto, e os casos de teste do plano 42 também. O favorito, as execuções, o histórico de ativações e as versões anteriores não vêm. Responde 201 com o workflow novo | ✅ |

## F2 — Web

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-06 | A barra da lista no web | — | B-08 | 2026-12-15: acima da tabela, ficam a busca (com espera curta), o seletor de estado, o seletor de etiquetas (com a contagem de cada uma) e o botão "Só favoritos". O filtro vai para a URL (`?q=…&state=…&tag=…`), para o link e o voltar do navegador. A tabela ganha a estrela de favorito na primeira coluna e as etiquetas como chips abaixo do nome. Sem resultado, a lista diz "Nenhum workflow com estes filtros" e oferece "Limpar filtros" | ✅ |

## F3 — App

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-07 | O que o app faz da organização | o app mostra a lista, as execuções e os modelos | B-11, B-12 | 2026-12-15: o app ganha a **busca**, o **filtro** de estado e de etiqueta, os **favoritos** (ver e marcar com um toque, porque é o atalho de quem acompanha) e as **etiquetas como chips**, só de leitura. Editar etiquetas e duplicar ficam no web: o app acompanha, e o web organiza e edita (36 · D-01). A **galeria** do app é a tela de modelos que ele já tem, com a miniatura do desenho do plano 43. **Ajustada pela D-09 (2026-12-17):** e com o seletor de agente no formulário do modelo | ✅ |

## F4 — E2E

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-08 | Fase sem decisão em aberto | — | — | 2026-12-15: o e2e do web cria pela galeria e organiza uma lista semeada com 15 workflows; o do app filtra e favorita a mesma lista | ✅ |

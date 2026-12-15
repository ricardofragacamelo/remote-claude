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
| D-01 | A galeria: o que oferece e onde | os modelos estão numa tela à parte; o "Novo workflow" só pede o nome | B-02, B-07 | 2026-12-15: o "Novo workflow" passa a ser uma galeria com três tipos de entrada: **Em branco** (o de hoje), **Descrever o que quero** (o assistente do plano 41) e **um cartão por modelo do produto**, com o título, a descrição e o desenho em miniatura. Escolher um modelo pede o nome e cria pelo `POST /workflow-templates/:id/customize` que já existe, e o editor abre. A tela de modelos do plano 34 continua, e cada cartão dela ganha a mesma miniatura | ✅ |
| D-02 | O desenho do modelo | o modelo não tem grafo no contrato | B-02, B-03 | 2026-12-15: `GET /workflow-templates` passa a trazer o `graph` de cada modelo (o mesmo `workflow-graph`, calculado do texto do modelo com as entradas de exemplo). É opcional no contrato, para servidor antigo | ✅ |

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
| D-07 | O que o app faz da organização | o app mostra a lista, as execuções e os modelos | B-11, B-12 | 2026-12-15: o app ganha a **busca**, o **filtro** de estado e de etiqueta, os **favoritos** (ver e marcar com um toque, porque é o atalho de quem acompanha) e as **etiquetas como chips**, só de leitura. Editar etiquetas e duplicar ficam no web: o app acompanha, e o web organiza e edita (36 · D-01). A **galeria** do app é a tela de modelos que ele já tem, com a miniatura do desenho do plano 43 | ✅ |

## F4 — E2E

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-08 | Fase sem decisão em aberto | — | — | 2026-12-15: o e2e do web cria pela galeria e organiza uma lista semeada com 15 workflows; o do app filtra e favorita a mesma lista | ✅ |

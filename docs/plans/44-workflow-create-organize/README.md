# Plano 44 — Criar e organizar workflows

**Objetivo:** criar um workflow a partir de uma **galeria de modelos**, com o desenho de cada um em
miniatura, e organizar a lista de workflows com **busca**, **filtro por estado**, **etiquetas**,
**favoritos** e **duplicar**, no web e no app.

**Critério de conclusão — é um comando, não uma opinião:**

```bash
pnpm verify:full         # portões 1-11, sai com código 0
pnpm test:e2e:mobile     # o e2e do app, que o verify:full não roda (o portão 9 é só o web)
```

**Depende de:** [plano 43 — O desenho no app](../43-mobile-workflow-flow-parity/README.md), cujo
nó redesenhado é o da miniatura no app, e
[plano 41 — O assistente, além do ao vivo](../41-workflow-assistant-modes/README.md), cujo "Descrever
o que quero" fica ao lado da galeria.

**Insumo:** as sugestões que o usuário escolheu em 2026-12-15
([39 · D-21](../39-workflow-editor-redesign/decisions.md#f0--normas-contrato-e-desenho)):

| # | Feature | Como foi pedida |
|---|---|---|
| 1 | Galeria de modelos | ao criar, os modelos do produto com o desenho em miniatura e a descrição, para partir de um deles |
| 2 | Organizar a lista | etiquetas, favoritos, busca, filtro por estado e duplicar um workflow |

Arquivos irmãos: [matriz de cenários](scenarios.md) · [decisões](decisions.md) ·
[progresso](progress.md).

---

## Por quê

O "Novo workflow" (correção D-50 do plano 36) pede só um nome e cria um passo de aviso. Os modelos
do produto do plano 34 (lotes, até terminar, item de trabalho) existem, mas numa tela à parte, sem
desenho: quem cria não vê de onde pode partir. Com mais de uma dúzia de workflows, a lista também
não ajuda:

- não há busca nem filtro;
- não há como agrupar ("release", "revisão");
- não há como marcar os que se usam todo dia;
- copiar um workflow para variar exige exportar e importar.

---

## Escopo

| Entra | Fase |
|---|---|
| Normas e contrato: o modelo com desenho, as etiquetas, o favorito, duplicar, a lista com busca e filtro | F0 |
| Backend: o desenho de cada modelo, o agente ao começar de um modelo (D-09), as etiquetas e os favoritos guardados, duplicar, a busca e o filtro na lista | F1 |
| Web: a galeria no "Novo workflow", a barra da lista (busca, estado, etiquetas, favoritos), editar etiquetas, duplicar | F2 |
| App: a busca, o filtro, os favoritos e as etiquetas na lista; a galeria de modelos com o desenho | F3 |
| E2E e os portões completos | F4 |

| Não entra | Por quê |
|---|---|
| Modelos criados pela pessoa (salvar um workflow como modelo) | ninguém pediu. Duplicar resolve o "partir de um que eu já tenho" |
| Pastas ou hierarquia de workflows | as etiquetas agrupam sem hierarquia, e um workflow pode ter várias |
| Compartilhar workflow entre usuários | cada workflow é de um usuário (`user_id`, [plano 32](../32-workflow-engine/README.md)), e exportar e importar já levam um workflow de uma pessoa a outra |
| Editar etiquetas no app | o app é de leitura e acompanhamento. Favoritar é um toque, e o app faz; etiquetar é organização, e fica no web (D-07) |

---

## Fases

| Fase | Arquivo | Entrega | Tarefas | Estado |
|---|---|---|---|---|
| F0 | [Normas e contrato](F0-norms.md) | modelo com desenho, etiquetas, favorito, duplicar, busca e filtro | B-01, B-02 | 🔲 |
| F1 | [Backend](F1-backend.md) | desenho dos modelos, etiquetas e favoritos, duplicar, busca e filtro | B-03…B-06 | 🔲 |
| F2 | [Web](F2-web.md) | galeria, barra da lista, etiquetas, duplicar | B-07…B-10 | 🔲 |
| F3 | [App](F3-app.md) | busca, filtro, favoritos e etiquetas na lista; galeria | B-11, B-12 | 🔲 |
| F4 | [E2E](F4-e2e.md) | criar e organizar pela porta do usuário; os portões completos | B-13, B-14 | 🔲 |

## Mapa de normas

| Área | Tarefas | Norma | Cenários |
|---|---|---|---|
| Normas e contrato | B-01, B-02 | [web/03](../../architecture/web/03-ui-system.md), [mobile/04](../../architecture/mobile/04-ui.md), [04-errors-and-http](../../architecture/shared/04-errors-and-http.md) | S-01…S-08 |
| Backend | B-03…B-06 | [backend/03](../../architecture/backend/03-modules.md), [backend/05](../../architecture/backend/05-persistence.md), [ADR-034](../../architecture/shared/00-decisions.md#adr-034--agente-modelo-e-esforço-andam-juntos-e-o-padrão-é-o-configurado-do-agente) | S-09…S-40, S-88 |
| Web | B-07…B-10 | [web/01](../../architecture/web/01-architecture.md), [web/03](../../architecture/web/03-ui-system.md) | S-41…S-66, S-89, S-90 |
| App | B-11, B-12 | [mobile/01](../../architecture/mobile/01-architecture.md), [mobile/04](../../architecture/mobile/04-ui.md) | S-67…S-82, S-91 |
| E2E e portões | B-13, B-14 | [06-testing-strategy](../../architecture/shared/06-testing-strategy.md) | S-83…S-87, S-92 |

---

## Riscos e decisões em aberto

| # | Risco | Mitigação |
|---|---|---|
| R-01 | a busca e o filtro no servidor e no cliente divergem | uma regra só: o filtro é do servidor (D-04), e os dois clientes só montam a consulta (S-29…S-34) |
| R-02 | a etiqueta vira texto livre sem controle (variações de caixa e acento) | etiqueta é normalizada (minúscula, sem espaço nas pontas, até 32 caracteres, até 10 por workflow), e o completar sugere as que já existem (S-17…S-22) |
| R-03 | duplicar leva o estado ativo, as execuções ou os casos de teste de outro workflow | duplicar copia só o texto da última versão como v1 inativa, e os casos de teste do plano 42 (D-05) (S-23…S-28) |
| R-04 | a miniatura pesa na galeria | o desenho do modelo é calculado uma vez por versão do produto e guardado em memória, e a miniatura é o mesmo componente de desenho só de leitura, sem controles (S-10, S-43) |

Decisões: todas tomadas no planejamento, com o motivo, em [decisions.md](decisions.md).

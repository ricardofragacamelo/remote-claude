# Plano 29 — Fontes externas de marketplace

**Objetivo:** instalar, de um marketplace declarado, o plugin cuja entrada aponta para **outro**
repositório git (`url`, `git-subdir`, `github`), fixado no commit que o catálogo publica, com a
mesma prévia, trilha e garantia de nunca executar o que se baixa que a instalação de hoje já tem.

**Critério de conclusão — é um comando, não uma opinião:**

```bash
pnpm verify:full     # sai com código 0
```

Arquivos irmãos: [matriz de cenários](scenarios.md) · [decisões em aberto](decisions.md) ·
[progresso](progress.md).

**Depende de:** [13 — Configuração do Claude](../13-claude-settings/README.md) (B-47: marketplace,
instalação, atualização e trilha `engine.plugin*`).

---

## Por quê

O plano 13 instala só a entrada cujo `source` é um caminho relativo dentro do próprio repositório
do marketplace ([13 · D-68](../13-claude-settings/decisions.md)) — a única forma que o backend sabia
clonar quando o marketplace nasceu. Nos catálogos reais isso é a minoria: no oficial da Anthropic,
55 de 317 entradas; no da comunidade, 7 de 2 280. O resto aponta para o repositório de quem publicou o
plugin (`url` 1 876 + 163, `git-subdir` 397 + 98), e a tela mostra "a fonte desta entrada não é um
tipo que este produto consegue instalar" na quase totalidade do catálogo.

A forma de resolver é a mesma construção do B-47, estendida: o backend clona o segundo repositório
ele mesmo, raso, **no commit que o catálogo fixou** (`sha`), pega a pasta do plugin (`path`, quando
houver), confere que ela não sai do clone, lê o manifesto e entrega à mesma prévia, ao mesmo
`commit`/`swap`/`discard` e à mesma trilha. Nunca `claude plugin install`, nunca `~/.claude`, nunca
um script do que foi baixado.

O que muda de natureza é **quem escreveu a URL**: a do marketplace é do operador, no arquivo da
allowlist; a de uma entrada é do catálogo, conteúdo de terceiro. Por isso a URL externa passa por uma
política própria — esquemas permitidos por configuração, nenhum transporte além deles para o `git`,
nenhuma credencial na URL, nenhum argumento que o `git` leia como opção — e a tela diz, antes de
instalar, de qual repositório e em qual commit o código vem.

---

## Escopo

### Entra

| | |
|---|---|
| O contrato do catálogo diz de onde cada entrada vem (tipo, repositório, pasta, fixação) | F0 |
| A leitura das formas `url`, `git-subdir` e `github` do `marketplace.json`, com o que não é suportado dito pelo tipo | F1 |
| A instalação e a atualização de uma entrada externa, fixada no `sha` do catálogo, com a política de URL | F1 |
| A atualização acha a entrada pelo nome **do catálogo**, não pelo do manifesto | F1 |
| A tela mostra a origem no catálogo e no diálogo de instalação | F2 |
| O primeiro e2e de marketplace: um local, um externo e um não suportado | F3 |

### Não entra

Deliberadamente fora — cada um vira plano próprio, se pedido:

- **fontes que não são git** (`npm`, `pip`, `command`): pedem executar um gerenciador de pacotes ou um
  comando do catálogo, o oposto de "nunca executar o que se baixa". Continuam listadas e marcadas
  como não suportadas, agora com o tipo dito;
- **avisar atualização quando só o repositório externo andou** e o catálogo não: a fonte da verdade
  é o catálogo, que fixa o `sha` ([D-03](decisions.md#f1--backend)); seguir o `ref` de terceiro sem o
  catálogo pedir é o risco [R-02](#riscos-e-decisões-em-aberto);
- **desligar fontes externas por marketplace** no arquivo da allowlist: declarar o marketplace é
  confiar nos repositórios que o catálogo dele nomeia ([D-05](decisions.md#f1--backend));
- **o app**: não tem tela de plugins; só regenera o contrato.

---

## Fases

Cada fase é um **arquivo próprio**, com suas tarefas detalhadas, cenários cobertos e critério
de conclusão. A ordem é dependência, não preferência — uma fase só começa com a anterior
verde.

| Fase | Arquivo | Entrega | Tarefas | Estado |
|---|---|---|---|---|
| F0 | [Contrato](F0-contract.md) | o catálogo diz de onde cada entrada vem; doc de contrato | B-01…B-02 | ✅ |
| F1 | [Backend](F1-backend.md) | as formas externas lidas, instaladas e atualizadas, com a política de URL | B-03…B-07 | ✅ |
| F2 | [Web](F2-web.md) | a origem no catálogo e no diálogo de instalação | B-08…B-09 | ✅ |
| F3 | [E2e](F3-e2e.md) | o marketplace de ponta a ponta no navegador; `pnpm verify:full` | B-10…B-11 | ✅ |

Legenda: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada

O andamento real fica em [progress.md](progress.md) — esta tabela é o índice, não o diário.

---

## Rastreio

Requisito → tarefa → documento normativo → cenários. **Nenhuma linha sem cenário.**

| Requisito | Tarefas | Documento normativo | Cenários |
|---|---|---|---|
| O catálogo diz o tipo e a origem de cada entrada | B-01, B-02, B-03 | [backend/03 · claude settings](../../architecture/backend/03-modules.md) · schema `plugin-marketplace-catalog` | S-01…S-12 |
| Uma entrada externa instala fixada no commit do catálogo | B-04, B-05 | [13 · D-15](../13-claude-settings/decisions.md) | S-13…S-24 |
| A URL de terceiro não abre outro transporte nem vira opção do `git` | B-05, B-06 | [shared/12-engines](../../architecture/shared/12-engines.md) · [13-environment-variables](../../architecture/shared/13-environment-variables.md) | S-25…S-33 |
| A atualização acha a entrada pelo nome do catálogo | B-07 | [13 · B-47](../13-claude-settings/F2-mcp-servers.md) | S-34…S-38 |
| A tela mostra a origem antes de instalar | B-08, B-09 | [web/03](../../architecture/web/03-ui-system.md) · [shared/02-i18n](../../architecture/shared/02-i18n.md) | S-39…S-45 |
| O fluxo inteiro, no navegador | B-10, B-11 | [shared/06-testing-strategy](../../architecture/shared/06-testing-strategy.md) | S-46…S-49 |

Detalhe de cada `S-nn` em [scenarios.md](scenarios.md).

---

## Árvore resultante

```
packages/contracts/schema/http/engines/claude/plugin-marketplace-catalog.schema.json   (source*)
backend/src/domain/engines/claude/entities/marketplace-plugin.entity.ts                 (MarketplacePluginOrigin)
backend/src/domain/engines/claude/services/marketplace-entry-source.ts                  (a leitura das formas)
backend/src/adapter/outbound/engines/claude/git-marketplace-plugin-source.ts             (prepare externo)
backend/src/adapter/outbound/engines/claude/external-git-checkout.ts                     (fetch fixado + política)
backend/src/application/engines/claude/marketplace-plugin.use-cases.ts                   (nome do catálogo)
web/src/engines/claude/settings/components/MarketplaceBrowser.tsx                        (origem)
web/src/engines/claude/settings/components/InstallMarketplacePluginDialog.tsx            (origem e commit)
e2e/specs/plugin-marketplace.spec.ts · e2e/fixtures/marketplace.ts
```

---

## Riscos e decisões em aberto

| # | Assunto | Estado |
|---|---|---|
| R-01 | Repositório de terceiro grande demais para o teto de tempo do clone | **aberto** — D-07 |
| R-02 | Repositório externo anda sem o catálogo andar, e a atualização não aparece | **aceito** — D-03 |
| R-03 | URL do catálogo abrindo transporte local (`file://`, `ext::`) ou injetando opção no `git` | **aberto** — D-04, S-25…S-33 |
| R-04 | Catálogo publica um `sha` que o servidor não serve mais (força-push, repositório apagado) | **aberto** — S-20 |

---

## Como executar este plano

Sob o [protocolo de validação](../../architecture/shared/11-validation-protocol.md):

1. **Estágio 0** — revise a [matriz de cenários](scenarios.md) antes de começar.
2. Uma fase por vez, em ordem. Fase é a unidade do ciclo de validação.
3. Ao fim de cada fase: `pnpm verify`. Vermelho → corrige e **reinicia do primeiro portão**.
4. Registre cada ciclo em [progress.md](progress.md).
5. Três ciclos sem progresso no mesmo portão → **pare e escale**.

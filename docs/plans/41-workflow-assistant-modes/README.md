# Plano 41 — O assistente de workflow, além do ao vivo

**Objetivo:** o assistente de construção (planos 38 e 39) passa a ajudar em todo o ciclo do workflow,
não só numa conversa livre ao lado do editor:

- **ver a proposta no desenho** antes de aplicar;
- **pedidos prontos** com um clique;
- **perguntar sobre um passo** com ele como contexto;
- **anexar arquivos da pasta** com `@`;
- **criar um workflow descrevendo** o que se quer;
- **revisar os riscos antes de ativar**;
- **explicar uma falha** de execução e propor a correção;
- **explicar o workflow** em linguagem natural, guardando a explicação como a descrição dele.

**Critério de conclusão — é um comando, não uma opinião:**

```bash
pnpm verify:full         # portões 1-11, sai com código 0
pnpm test:e2e:mobile     # o e2e do app, que o verify:full não roda (o portão 9 é só o web)
```

**Depende de:** [plano 40 — Edição no desenho](../40-workflow-canvas-editing/README.md) (o menu do
nó com o ponto de extensão, o histórico com rótulo) e
[plano 39](../39-workflow-editor-redesign/README.md) (o assistente ao vivo pelo WebSocket).

**Insumo:** as sugestões que o usuário escolheu em 2026-12-15
([39 · D-20](../39-workflow-editor-redesign/decisions.md#f0--normas-contrato-e-desenho),
[39 · D-21](../39-workflow-editor-redesign/decisions.md#f0--normas-contrato-e-desenho)):

| # | Feature | Como foi pedida |
|---|---|---|
| 1 | Proposta no desenho | passos novos em verde, removidos riscados, mudados em amarelo, antes de aplicar |
| 2 | Sugestões prontas | "Explique este workflow", "Adicione verificação de testes", "Trate as falhas", "Revise o que pode dar errado" |
| 3 | Perguntar sobre um passo | no inspetor e no menu do nó, com o passo escolhido como contexto |
| 4 | Anexar texto da pasta | mencionar arquivos da pasta com `@`, como no prompt das pastas |
| 5 | Criar descrevendo | no "Novo workflow", o assistente monta o workflow inteiro |
| 6 | Revisão antes de ativar | ao ativar, uma revisão de riscos: laços, custo, permissões largas, falhas sem tratamento |
| 7 | Explicar uma falha | de uma execução que falhou para o editor, com o erro e o diagnóstico |
| 8 | Explicar o workflow | um resumo guardado como a `description` do workflow |

Arquivos irmãos: [matriz de cenários](scenarios.md) · [decisões](decisions.md) ·
[progresso](progress.md).

---

## Por quê

O assistente do 38 só começa de dentro do editor, depois que a pessoa escolhe pasta e modelo e
escreve o pedido do zero. As situações em que ele mais ajuda ficam fora disso:

- quem ainda não tem workflow;
- quem vai ativar e não sabe o que pode dar errado;
- quem acabou de ver uma execução falhar.

Dentro do editor também falta contexto: a pessoa não consegue apontar "este passo" nem "este
arquivo", e a proposta chega como um diff de texto, que diz pouco sobre o fluxo.

A sessão é a mesma do 38 (o agente local, a pasta só de leitura, a validação pelo backend antes de
propor, até 3 rodadas de correção). O que muda é **a intenção** de cada conversa e o contexto que ela
leva. A proposta segue o mesmo caminho: nada entra no texto sem o clique da pessoa, e salvar
continua com ela.

---

## Escopo

| Entra | Fase |
|---|---|
| Normas (ADR-032 emendada, web/03), o contrato: a intenção da conversa, o passo em foco, os anexos, os achados da revisão, a conversa sem workflow e a de uma execução | F0 |
| Backend: as intenções e o contexto de cada uma, os anexos lidos pela política de pastas, os achados estruturados, a conversa a partir de uma execução | F1 |
| Web — no editor: a proposta no desenho, os pedidos prontos, perguntar sobre um passo, o `@` de arquivos | F2 |
| Web — fora do editor: criar descrevendo, a revisão na ativação, explicar uma falha, explicar o workflow | F3 |
| E2E e os portões completos | F4 |

| Não entra | Por quê |
|---|---|
| O assistente no app | o editor e o assistente são do web (36 · D-01, 38); no app, a execução que falhou ganha só o link "Abrir no web", que abre a mesma execução no web (D-20) |
| Persistir a conversa | segue em memória (38 · D-07) |
| Uma ferramenta do produto dentro da sessão | a ADR-018 continua valendo (38 · D-04). A validação continua pelo backend entre as rodadas |
| Aplicar sem a pessoa | toda proposta, de qualquer intenção, passa pelo clique de aplicar |

---

## Fases

| Fase | Arquivo | Entrega | Tarefas | Estado |
|---|---|---|---|---|
| F0 | [Normas e contrato](F0-norms.md) | intenção, foco, anexos, achados, conversa sem workflow e de execução | B-01, B-02 | ✅ |
| F1 | [Backend](F1-backend.md) | as intenções, os anexos, os achados, a conversa de uma execução | B-03…B-07 | ✅ |
| F2 | [No editor](F2-in-the-editor.md) | proposta no desenho, pedidos prontos, perguntar sobre um passo, `@` | B-08…B-11 | ✅ |
| F3 | [Fora do editor](F3-beyond-the-editor.md) | criar descrevendo, revisão na ativação, explicar falha, explicar workflow | B-12…B-15 | ✅ |
| F4 | [E2E](F4-e2e.md) | o assistente pela porta do usuário; os portões completos | B-16, B-17 | ✅ |

## Mapa de normas

| Área | Tarefas | Norma | Cenários |
|---|---|---|---|
| Normas e contrato | B-01, B-02 | [ADR-032](../../architecture/shared/00-decisions.md), [05-websocket-protocol](../../architecture/shared/05-websocket-protocol.md) | S-01…S-09 |
| Backend | B-03…B-07 | [backend/04](../../architecture/backend/04-engine-integration.md), [08-authentication](../../architecture/shared/08-authentication.md) | S-10…S-42 |
| No editor | B-08…B-11 | [web/03](../../architecture/web/03-ui-system.md#editor-de-workflow-e-fluxo) | S-43…S-66 |
| Fora do editor | B-12…B-15 | [web/03](../../architecture/web/03-ui-system.md) | S-67…S-88, S-95…S-102 |
| E2E e portões | B-16, B-17 | [06-testing-strategy](../../architecture/shared/06-testing-strategy.md) | S-89…S-94 |

---

## Riscos e decisões em aberto

| # | Risco | Mitigação |
|---|---|---|
| R-01 | um anexo com `@` lê um arquivo fora da pasta da conversa | o anexo passa pela mesma política de pastas das sessões (allowlist e caminho resolvido dentro da pasta); o teto de tamanho vale por anexo e no total (S-14…S-20). Um arquivo com segredo não é recusado pelo nome: risco aceito pelo usuário (D-14) |
| R-02 | a explicação de uma falha leva dados de outra pessoa | a conversa de uma execução só abre para o dono da execução, e o contexto leva o erro e o diagnóstico daquela execução, nunca o log inteiro (S-31…S-34) |
| R-03 | a revisão vira um texto solto que ninguém lê | os achados são estruturados (gravidade, passo, texto), aparecem na revisão da ativação e levam ao passo no editor (S-24…S-27, S-74) |
| R-04 | a proposta no desenho engana sobre o que muda | a comparação é por nome de passo e pelo corpo de cada um. Um passo renomeado aparece como removido e adicionado, e a legenda diz isso (S-43…S-48) |
| R-05 | o custo de abrir uma sessão por clique (pedidos prontos, revisão) | a conversa do editor é reaproveitada: um pedido pronto é um turno da conversa aberta, não uma sessão nova. A revisão e a falha abrem uma conversa só quando a pessoa pede |

Decisões: todas tomadas, com o motivo, em [decisions.md](decisions.md).

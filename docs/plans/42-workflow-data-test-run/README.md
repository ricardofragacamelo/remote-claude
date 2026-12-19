# Plano 42 — Dados, teste e execução no editor de workflow

**Objetivo:** escrever, testar, executar e comparar um workflow sem sair do editor. O plano entrega:

- **os dados** que cada passo pode ler, com o completar dos templates;
- **o teste** que começa num passo, simula falhas e guarda casos que se rodam juntos;
- **o rascunho** que sobrevive à aba fechada;
- **os avisos de boas práticas**, com correção;
- **a execução** pelo próprio editor, ao vivo no desenho;
- **onde mais falha** e **quanto deve custar**, pelo histórico;
- **as permissões** sempre à vista;
- **as versões**: comparar duas, ver o diff antes de ativar e voltar à anterior num clique;
- **a linha do tempo** de uma execução.

**Critério de conclusão — é um comando, não uma opinião:**

```bash
pnpm verify:full         # portões 1-11, sai com código 0
pnpm test:e2e:mobile     # o e2e do app, que o verify:full não roda (o portão 9 é só o web)
```

**Depende de:** [plano 41 — O assistente, além do ao vivo](../41-workflow-assistant-modes/README.md),
cuja comparação de grafos (`proposal-diff`) é a mesma que compara versões, e
[plano 40](../40-workflow-canvas-editing/README.md) (o histórico com rótulo e os comandos).

**Insumo:** as sugestões que o usuário escolheu em 2026-12-15
([39 · D-20](../39-workflow-editor-redesign/decisions.md#f0--normas-contrato-e-desenho),
[39 · D-21](../39-workflow-editor-redesign/decisions.md#f0--normas-contrato-e-desenho)):

| # | Feature | Como foi pedida |
|---|---|---|
| 1 | Dados disponíveis | o que o passo pode ler, clicável para inserir o template, com completar no texto e nos campos |
| 2 | Testar a partir de um passo | o dry-run começa no passo escolhido, com as saídas anteriores pelos exemplos |
| 3 | Comparar versões | duas versões: o diff do texto e o desenho com o que mudou |
| 4 | Rascunho automático | o texto não salvo volta se a aba fechar ou cair |
| 5 | Boas práticas | avisos além dos erros, com correção quando der |
| 6 | Executar do editor | "Executar agora" com o formulário, e os estados ao vivo no mesmo desenho |
| 7 | Onde mais falha | taxa de falha, duração e custo médios por passo |
| 8 | Estimativa de custo | antes de executar, pela média das execuções anteriores |
| 9 | Prévia das permissões | o que o workflow vai poder fazer, sempre à mão |
| 10 | Casos de teste salvos | conjuntos de entradas com nome e o caminho esperado, rodados juntos |
| 11 | Simular falha | no dry-run, marcar um passo para falhar e ver o caminho de erro |
| 12 | Diff antes de ativar | a revisão da ativação mostra o diff contra a versão ativa |
| 13 | Voltar versão num clique | reativar a versão anterior, com confirmação |
| 14 | Linha do tempo da execução | cada passo e item numa linha do tempo (Gantt) |

Arquivos irmãos: [matriz de cenários](scenarios.md) · [decisões](decisions.md) ·
[progresso](progress.md).

---

## Por quê

O editor já monta e valida, mas o ciclo de escrever, testar, executar e corrigir ainda passa por
quatro telas:

- o teste (dry-run) sempre roda o workflow inteiro, sem falhas;
- executar de verdade só se faz pela lista;
- o resultado de uma execução fica no painel dela;
- comparar versões e voltar atrás exige restaurar uma cópia e ativá-la à mão.

E o que o histórico já sabe (quanto cada passo custou, quantas vezes falhou) não chega a quem
escreve.

O que já existe e é reaproveitado:

- o dry-run do plano 36, com os `example` das saídas;
- o estado da execução sobre o desenho, do plano 36;
- a revisão da ativação, com as linhas sensíveis e o diff de texto;
- o restaurar versão;
- o custo por passo em `workflow_run_steps`;
- a comparação de grafos do plano 41.

O que falta é ligar essas peças no editor, com quatro capacidades novas no backend:

- o teste que começa num passo e simula falhas;
- os casos de teste guardados;
- as estatísticas por passo;
- o histórico de ativações, para saber qual é "a anterior".

---

## Escopo

| Entra | Fase |
|---|---|
| Normas e contrato: o dry-run com início e falhas, o escopo de dados de um passo, os casos de teste, as estatísticas por passo, as ativações, os avisos novos | F0 |
| Backend — teste: o dry-run a partir de um passo e com falhas simuladas, o escopo de dados, os casos de teste guardados e rodados juntos, os avisos de boas práticas | F1 |
| Backend — execução e versões: as estatísticas por passo, o histórico de ativações e voltar à anterior | F2 |
| Web — dados e teste: dados disponíveis e completar, testar de um passo, simular falha, casos de teste, rascunho, boas práticas | F3 |
| Web — execução e versões: executar do editor, onde mais falha, estimativa, permissões, comparar versões, diff antes de ativar, voltar num clique, linha do tempo | F4 |
| E2E e os portões completos | F5 |

| Não entra | Por quê |
|---|---|
| A linha do tempo e onde mais falha no app | são do [plano 43](../43-mobile-workflow-flow-parity/README.md), a paridade do desenho no app |
| Estimar custo sem histórico, por tabela de preço | o produto não guarda preço por modelo de forma confiável para prever. A estimativa usa só o que já foi gasto (D-07) |
| Executar só um passo de verdade | um passo isolado não tem as saídas reais dos anteriores. O teste a partir de um passo é dry-run (D-02) |
| Guardar o rascunho no servidor | o rascunho é do navegador (D-09). Rascunho no servidor seria uma versão, e versão já existe |

---

## Fases

| Fase | Arquivo | Entrega | Tarefas | Estado |
|---|---|---|---|---|
| F0 | [Normas e contrato](F0-norms.md) | dry-run com início e falhas, escopo, casos, estatísticas, ativações, avisos | B-01, B-02 | ✅ |
| F1 | [Backend — teste](F1-backend-test.md) | início e falhas no dry-run, escopo, casos de teste, boas práticas | B-03…B-06 | ✅ |
| F2 | [Backend — execução e versões](F2-backend-run.md) | estatísticas por passo, histórico de ativações, voltar à anterior | B-07, B-08 | ✅ |
| F3 | [Web — dados e teste](F3-web-data-test.md) | dados e completar, testar de um passo, simular falha, casos, rascunho, boas práticas | B-09…B-14 | 🔲 |
| F4 | [Web — execução e versões](F4-web-run-versions.md) | executar, onde falha, estimativa, permissões, comparar, diff, voltar, linha do tempo | B-15…B-22 | 🔲 |
| F5 | [E2E](F5-e2e.md) | o ciclo pela porta do usuário; os portões completos | B-23, B-24 | 🔲 |

## Mapa de normas

| Área | Tarefas | Norma | Cenários |
|---|---|---|---|
| Normas e contrato | B-01, B-02 | [ADR-029](../../architecture/shared/00-decisions.md), [04-errors-and-http](../../architecture/shared/04-errors-and-http.md) | S-01…S-08 |
| Backend — teste | B-03…B-06 | [backend/03](../../architecture/backend/03-modules.md), [backend/05](../../architecture/backend/05-persistence.md) | S-09…S-44 |
| Backend — execução e versões | B-07, B-08 | [backend/05](../../architecture/backend/05-persistence.md), [ADR-034](../../architecture/shared/00-decisions.md#adr-034--agente-modelo-e-esforço-andam-juntos-e-o-padrão-é-o-configurado-do-agente) | S-45…S-60, S-135 |
| Web — dados e teste | B-09…B-14 | [web/01](../../architecture/web/01-architecture.md), [web/03](../../architecture/web/03-ui-system.md) | S-61…S-92, S-138 |
| Web — execução e versões | B-15…B-22 | [web/03](../../architecture/web/03-ui-system.md) | S-93…S-128, S-136, S-137 |
| E2E e portões | B-23, B-24 | [06-testing-strategy](../../architecture/shared/06-testing-strategy.md) | S-129…S-134, S-139 |

---

## Riscos e decisões em aberto

| # | Risco | Mitigação |
|---|---|---|
| R-01 | o rascunho no navegador guarda algo que não devia, ou volta por cima de uma versão nova | o rascunho guarda só o texto do workflow, por usuário e workflow, com a versão de base. Se a base não é mais a última, ele é oferecido com o diff, nunca aplicado sozinho, e expira em 7 dias (S-82…S-88) |
| R-02 | as estatísticas por passo pesam no banco | uma consulta agregada sobre as últimas N execuções terminadas (N ≤ 50), com índice por workflow e nome de passo, medida no teste de integração (S-45…S-50) |
| R-03 | voltar à versão anterior ativa uma versão que ninguém revisou | o clique abre a revisão da ativação dessa versão (diff e permissões), e só a confirmação ativa (S-56, S-117) |
| R-04 | simular falha no dry-run se confunde com uma falha de verdade | o resultado do dry-run marca o passo como "falha simulada", com a marca própria no desenho (S-18, S-72) |
| R-05 | a estimativa de custo parece uma promessa | ela vem como faixa ("entre X e Y, pelas últimas N execuções"), diz quantos passos ficaram sem histórico e nunca aparece sem execuções anteriores (S-103…S-106); e cada passo conta só o histórico do agente que usaria hoje, porque outro modelo é outro custo (D-16, S-136) |

Decisões: todas tomadas no planejamento, com o motivo, em [decisions.md](decisions.md).

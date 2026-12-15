# Plano 42 — Decisões em aberto e gaps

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
| D-01 | O que o dry-run passa a aceitar | o corpo hoje é `{ yaml, version, inputs, choices, firstBranch }` | B-02, B-03 | 2026-12-15: dois campos opcionais. **`from`**: o nome do passo onde o teste começa. **`failures`**: lista de nomes de passo que falham na simulação, até 20. O resultado ganha `simulated` (o passo falhou por simulação) em cada passo do caminho. Os dois são opcionais, e o dry-run de hoje não muda | ✅ |
| D-02 | Testar a partir de um passo: de onde vêm as saídas anteriores | o passo do meio lê saídas de passos que não rodaram | B-03 | 2026-12-15: as saídas anteriores vêm do `example` de cada saída (36 · D-12), como numa condição. Uma referência sem `example` faz o teste parar no passo com a pergunta de sempre ("qual valor?"), agora com um campo de valor. O valor dado entra em `choices` com a chave da referência. O dry-run não executa nada de verdade | ✅ |
| D-03 | O escopo de dados de um passo | o editor não sabe o que um passo pode ler | B-02, B-04 | 2026-12-15: `POST /workflows/scope` com `{ yaml, step }` devolve o que o passo pode ler: as entradas (`inputs.x`), as saídas dos passos que **sempre** rodam antes dele (`steps.x.output.campo` e `steps.x.status`), o item e o índice do lote quando está dentro de um `foreach`, e os dados da execução (`run.id`, `run.startedAt`). Cada um vem com a expressão do template, o tipo, a descrição e o exemplo. Passo que só roda em alguns caminhos aparece em "talvez", com o aviso. O cálculo fica no domínio, sobre o grafo | ✅ |
| D-04 | Onde ficam os casos de teste | — | B-02, B-05 | 2026-12-15: no banco, na tabela nova **`workflow_test_cases`** (migration versionada): `id`, `workflow_id`, `user_id`, `name` (até 80, único por workflow), `inputs`, `choices`, `failures`, `from_step`, `expected_path` (lista de nomes, opcional), `created_at` e `updated_at`, com até 50 por workflow. Rodar todos é `POST /workflows/:id/test-cases/run` com o texto em edição. A resposta diz, por caso, se passou, o caminho obtido e onde o caminho divergiu do esperado. Os casos vão junto na exportação do workflow, mas não nas versões: são do workflow, não de uma versão | ✅ |

## F1 — Backend — teste

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-05 | Os avisos de boas práticas | a validação já tem `warnings`, sem regras de prática | B-06 | 2026-12-15: quatro avisos, cada um com a chave, o caminho e a correção quando ela é certa. **Sessão aberta e nunca fechada**: um `session.start` sem `session.close` em algum caminho até o fim; a correção acrescenta o fechamento antes do fim. **Falha sem tratamento**: um passo que pode falhar (sessão, verificação) sem `onError` nem remediação, e sem correção (o tratamento é escolha da pessoa). **Laço sem teto**: `repeat` sem `maxVisits`; a correção põe 10. **Passo que ninguém alcança**: a correção é apagar, com confirmação. São avisos: nada impede ativar | ✅ |

## F2 — Backend — execução e versões

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-06 | As estatísticas por passo | `workflow_run_steps` tem início, fim, custo e estado, e ninguém agrega | B-07 | 2026-12-15: `GET /workflows/:id/step-stats?runs=20` (1 a 50) agrega as últimas N execuções **terminadas** do workflow, de qualquer versão, por nome de passo: execuções, falhas, taxa de falha, duração média e p90, custo médio e unidade, e a última falha (código e quando). A execução importada não entra. O índice novo em `workflow_run_steps` vai na migration de D-04 | ✅ |
| D-07 | A estimativa de custo | o produto não tem preço por modelo para prever | B-17 | 2026-12-15: no cliente, a soma do custo médio dos passos do **caminho do dry-run** com as entradas do formulário, em faixa: mínimo pela média menos o desvio e máximo pelo p90, por passo. O passo sem histórico conta como "sem dados" e a estimativa diz quantos foram. Sem nenhuma execução terminada, a estimativa não aparece, e o formulário diz "sem histórico para estimar" | ✅ |
| D-08 | Voltar à versão anterior | a ativação não guarda histórico; restaurar copia a versão como nova e inativa | B-08, B-21 | 2026-12-15: a tabela nova **`workflow_activations`** (`workflow_id`, `version`, `activated_at`, `deactivated_at`), escrita a cada ativação e desativação na mesma transação. "A anterior" é a última versão ativa antes da atual. `GET /workflows/:id/activations` lista o histórico. Voltar **não** cria versão: ativa a anterior pelo `POST :id/activation` de sempre, com o `contentHash` dela, depois da revisão (R-03). Os workflows anteriores à migration começam o histórico com a ativação atual | ✅ |

## F3 — Web — dados e teste

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-09 | O rascunho automático | onde guardar o texto não salvo | B-13 | 2026-12-15: no `localStorage` do navegador, na chave `workflowDraft:<userId>:<workflowId>`, com `{ text, baseVersion, savedAt }`. Grava a cada 2 s de pausa, só quando o texto difere do salvo, e apaga ao salvar, ao descartar e depois de 7 dias. Com até 20 rascunhos por usuário, o mais velho sai. Ao abrir o editor com rascunho, uma faixa oferece **Recuperar** (com o diff contra o texto atual) ou **Descartar**. Se a base do rascunho não é mais a última versão, a faixa diz isso. O que vai para lá é só o texto do workflow, nunca token ou credencial (regra 8 do AGENTS) | ✅ |
| D-10 | O completar de templates | o editor de texto completa ações e campos, não expressões | B-10 | 2026-12-15: dentro de `{{ … }}`, no texto e nos campos de texto do inspetor, o completar oferece o escopo de D-03 do passo onde o cursor está, com o tipo e a descrição. O painel **"Dados disponíveis"** do inspetor lista o mesmo escopo, e um clique insere a expressão no campo com o foco, ou copia quando nenhum campo tem o foco | ✅ |

## F4 — Web — execução e versões

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-11 | Executar do editor | o formulário de entradas só abre pela lista | B-15 | 2026-12-15: **Executar** na barra do editor, só com o workflow ativo e sem mudança por salvar. Do contrário o botão diz por quê, e "Salvar e ativar" vem antes. O botão abre o `ManualRunDialog` com a estimativa de custo. Ao iniciar, o editor entra no modo **Execução**: o desenho mostra os estados ao vivo pelo watch do plano 32, e o inspetor mostra as execuções do passo. "Voltar a editar" sai do modo, e a execução continua | ✅ |
| D-12 | A prévia das permissões | as linhas sensíveis são calculadas no cliente (`sensitiveLines`) | B-18 | 2026-12-15: um painel **Permissões** no inspetor (aba ao lado de Passo, Teste e Versões), pelo mesmo `sensitiveLines`, ao vivo enquanto se edita: autonomia, regras permitidas, sessões e pastas, avisos e motor. Cada linha leva ao trecho do texto. A revisão da ativação continua a mesma | ✅ |
| D-13 | Comparar versões e o diff antes de ativar | a ativação já mostra o diff de texto contra a ativa | B-19, B-20 | 2026-12-15: **Versões** ganha a escolha de duas versões e **Comparar**, que abre uma vista com o `TextDiff` e o desenho das duas pela comparação do plano 41 (adicionado, removido, mudado). A revisão da ativação passa a abrir no diff contra a ativa quando ela existe, com a aba "Desenho" da mesma comparação | ✅ |
| D-14 | A linha do tempo | `RunTimeline` é uma lista em ordem | B-22 | 2026-12-15: uma aba **Linha do tempo** no painel da execução, um Gantt feito com os mesmos componentes do produto (barras em CSS, sem biblioteca nova): uma linha por passo e por item de lote, a barra do início ao fim, a espera (decisão, `wait`) em outra textura, e a cor do estado. O eixo em tempo relativo ao início, e o zoom horizontal. Com mais de 200 linhas, os itens de lote se agrupam por passo, com "expandir". Uma execução em curso cresce ao vivo | ✅ |

## F5 — E2E

| ID | Decisão | Gap — o que falta saber | Bloqueia | Resultado | Estado |
|---|---|---|---|---|---|
| D-15 | Fase sem decisão em aberto | — | — | 2026-12-15: os specs usam os workflows de teste do plano 32 (`wait-twice`, `release-decision`) e um novo com saídas e exemplos | ✅ |

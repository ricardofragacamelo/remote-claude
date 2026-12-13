# Plano 35 — Progresso

Onde estamos, e o histórico de validação. O [plano](README.md) é o contrato; **este arquivo é
o diário**. Não misture: plano que vira diário perde a função de contrato.

Os contadores abaixo são recalculados por `pnpm plan progress`, que na mesma execução atualiza
o [progresso geral](../progress.md). Não os mantenha à mão.

---

## Estado atual

**Fase corrente:** nenhuma — plano concluído (2026-12-13): `pnpm verify:full` verde nos onze portões; `pnpm test:e2e:mobile` 62 de 64, os dois vermelhos (05·S-79 e 28·S-125) pendências conhecidas de outros planos, verdes sozinhos
**Última atualização:** 2026-12-13
**Bloqueios:** o plano começa com o [32 — Motor e persistência](../32-workflow-engine/README.md)
concluído (F0…F3, F5, F6) e a F4 com o [34 — Trabalho encadeado](../34-workflow-chained-work/README.md)
concluído. Nenhuma decisão em aberto: D-17 e D-25 decididas pelo usuário em 2026-12-12.

```
F0 ████████████████████ 100%   ✅ concluída
F1 ████████████████████ 100%   ✅ concluída
F2 ████████████████████ 100%   ✅ concluída
F3 ████████████████████ 100%   ✅ concluída
F4 ████████████████████ 100%   ✅ concluída
F5 ████████████████████ 100%   ✅ concluída
F6 ████████████████████ 100%   ✅ concluída
```

---

## Tarefas

🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada

| Fase | Tarefas | Concluídas | Estado |
|---|---|---|---|
| [F0](F0-norms.md) | B-01…B-03 | 3/3 | ✅ |
| [F1](F1-answer-port.md) | B-04…B-08 | 5/5 | ✅ |
| [F2](F2-fixed-answer.md) | B-09…B-12 | 4/4 | ✅ |
| [F3](F3-responder.md) | B-13…B-16 | 4/4 | ✅ |
| [F4](F4-profiles.md) | B-17…B-20 | 4/4 | ✅ |
| [F5](F5-clients.md) | B-21…B-24 | 4/4 | ✅ |
| [F6](F6-e2e.md) | B-25…B-27 | 3/3 | ✅ |
| **Total** | **B-01…B-27** | **27/27** | ✅ |

---

## Cenários

| | Total | ⬜ | 🟡 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Matriz](scenarios.md) | 122 | 0 | 0 | 122 | 0 |

---

## Decisões

Decisão em aberto impede **começar** a fase que depende dela — ver
[decisions.md](decisions.md).

| | Total | 🔲 | 🔄 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Decisões](decisions.md) | 61 | 0 | 0 | 61 | 0 |

---

## Histórico de validação

Um registro por **ciclo**, conforme o
[Estágio 3 do protocolo](../../architecture/shared/11-validation-protocol.md#estágio-3--loop-de-correção).

| # | Data | Fase | Portão que falhou | Causa | Correção | Resultado |
|---|---|---|---|---|---|---|
| 1 | 2026-12-12 | F0 | 2. lint | variável desestruturada sem uso no teste de contrato (S-04) | o campo é tirado com `Object.fromEntries` | 🔴 → reinício do portão 1 |
| 2 | 2026-12-12 | F0 | 7. coverage (web) | bomba de data fora do plano: `RuleDetailPanel.spec.tsx` (plano 15) encurta para "7 dias a partir de agora" uma regra que expira em 2026-12-19 — a partir de hoje, 7 dias passam do vencimento e o diálogo não aplica; falha sozinho também | o spec fixa só o `Date` em 2026-09-20 (`vi.useFakeTimers({ toFake: ['Date'] })`) | 🔴 → reinício do portão 1 |
| 3 | 2026-12-12 | F0 | — | — | — | ✅ `pnpm verify` verde (portões 1–7) |
| 4 | 2026-12-12 | F1 | 6. unit (backend) | o spec do mapper de `permission_requests` esperava a linha sem as quatro colunas novas — o pré-teste rodou só os specs do `permission`, não o de persistência | as colunas no esperado, e um caso novo para o pedido reivindicado, devolvido e respondido; a suíte unitária inteira do backend rodada antes do reinício | 🔴 → reinício do portão 1 |
| 5 | 2026-12-12 | F1 | — | — | — | ✅ `pnpm verify` verde (portões 1–7) |
| 6 | 2026-12-12 | F2 | — | — | — | ✅ `pnpm verify` verde (portões 1–7), no primeiro ciclo |
| 7 | 2026-12-12 | F3 | 7. coverage (backend) | `responder-invalid-turn.json` é escrita à mão (D-25) e o spec da forma das fixtures não a tinha na lista das que nada provoca de propósito; e a S-118 (plano 22), instável sob carga, já conhecida | a fixture na lista, com um teste que prova a saída fora das opções; a S-118 não muda | 🔴 → reinício do portão 1 |
| 8 | 2026-12-12 | F3 | — | — | — | ✅ `pnpm verify` verde (portões 1–7) |
| 9 | 2026-12-12 | F4 | 6. unit (raiz) | cinco specs de `scripts/` estouraram o tempo (hook de 10 s, teste de 5 s) — a máquina carregada pela montagem da cópia da F5 (rsync, geração de contratos e de l10n) em paralelo | nada a corrigir no código; nada pesado roda junto com o portão 6 | 🔴 → reinício do portão 1 |
| 10 | 2026-12-12 | F4 | 7. coverage | o portão bateu no teto de 30 min: as suítes da cópia da F5 (web, app, duplicação) rodaram junto e tomaram a máquina | nada a corrigir no código; nada roda junto com o `pnpm verify`, do portão 1 ao 7 | 🔴 → reinício do portão 1 |
| 11 | 2026-12-12 | F4 | — | — | — | ✅ `pnpm verify` verde (portões 1–7) |
| 12 | 2026-12-12 | F5 | — | — | — | ✅ `pnpm verify` verde (portões 1–7), no primeiro ciclo |
| 13 | 2026-12-12 | F6 | 8. integration | `workflow-templates-api.spec.ts` (plano 34) caiu num *deadlock* do PostgreSQL (40P01) no `TRUNCATE` do `reset()` do harness, contra o que o teste anterior deixou em andamento; passa sozinho três vezes seguidas. O plano 35 pôs mais leitores no caminho de cada pedido, o que torna a colisão mais provável | o `reset()` de `test/support/workflow/workflow-app.ts` tenta o `TRUNCATE` de novo (até três vezes) quando o PostgreSQL desfaz um *deadlock* | 🔴 → reinício do portão 1 |
| 14 | 2026-12-12 | F6 | 7. coverage | `usage-volume.spec.ts` (plano 16, S-44): p95 de 437 ms contra o alvo de 200 ms — a máquina carregada por um daemon do Gradle e um do Kotlin que sobraram dos e2e do app rodados um a um; passa sozinho duas vezes | os dois daemons parados antes do reinício; nada no código | 🔴 → reinício do portão 1 |
| 15 | 2026-12-12 | F6 | `pnpm verify:full` + `pnpm test:e2e:mobile` | `verify:full` verde nos onze portões. O e2e do app: 63 de 64 — `chat_layout_test.dart` S-120 (plano 10, 200 % de texto), `Bad state: No element` no `answer(l10n.permissionExtend)`; sozinho, falhou 2 de 4 com a máquina ociosa. Não é carga (o plano 27 a atribuía a ela): o card, alto a 200 %, fica montado mas inteiro fora da vista, sem a pílula, e o robô só procurava o botão na tela. O plano 35 não tocou o card de comando | [D-58](decisions.md): o `SessionRobot.answer` rola a conversa até o botão (`seeInConversation`) quando ele não está na tela; `chat_layout` 4 de 4 depois (uma quinta tentativa parou no boot do emulador, antes dos testes) | 🔴 → reinício do portão 1 |
| 16 | 2026-12-12 | F6 | 7. coverage | os portões 1–6 verdes; o 7 caiu em `workflow-responder.gateway.spec.ts` (S-81): o mesmo *deadlock* 40P01 do ciclo 13, agora no `TRUNCATE` que o spec faz por conta própria no `beforeEach` — a correção do ciclo 13 só cobria o `reset()` do harness | a nova tentativa sai do `workflow-app.ts` para um apoio só, `truncated()` em `test/support/app/workflow-cleanup.ts`, usado pelo harness e pelos cinco specs que esvaziam as tabelas de workflow à mão (`workflow-api`, `workflow-engine-api`, `workflow-triggers-api`, `workflow-fixed-answer.gateway`, `workflow-responder.gateway`); os seis specs, 57 de 57 | 🔴 → reinício do portão 1 |
| 17 | 2026-12-12 | F6 | 8. integration | os portões 1–7 verdes; o 8 caiu em `usage-volume.spec.ts` (plano 16, S-44): p95 de 450 ms contra 200 — a terceira vez no fechamento (ciclo 14 e uma tentativa antes dele), com a máquina sem nada além do próprio verify; sozinho, 2 de 2 | [D-59](decisions.md): o mesmo isolamento que o plano 11 deu ao `find-paths.performance`: o spec vira `usage-volume.performance.spec.ts`, a rodada paralela exclui `**/*.performance.spec.ts`, e o `test:performance` roda todos, um arquivo por vez, depois dela; o `usage-sql.ts` segue em 100 % sem ele; a convenção entra em `backend/07-testing.md` | 🔴 → reinício do portão 1 |
| 18 | 2026-12-13 | F6 | 9. e2e | os portões 1–8 verdes; no 9, 298 de 299: `rich-previews.spec.ts` 21·S-74 (plano 21) — a busca do leitor de PDF aberta logo depois de uma entrada do sumário não recebia o que se digitava. Reproduzido sozinho (1 em 10) com o foco impresso: estava na `textLayer` da página, não no campo. **Defeito do produto:** o `goToDestination` do pdf.js foca a camada de texto da página de destino quando ela termina de desenhar, por cima do que a pessoa fez nesse meio-tempo | [D-60](decisions.md): o leitor salta sozinho (`scrollPageIntoView`) e só dá o foco à página se ninguém o moveu desde o salto; 4 testes unitários novos; o e2e espera o foco no campo antes de digitar, como o outro teste de busca do arquivo; S-74 30 de 30 e o arquivo inteiro verde | 🔴 → reinício do portão 1 |
| 19 | 2026-12-13 | F6 | 8. integration | os portões 1–7 verdes; no 8, 2 de 211 arquivos: `concurrent-engines.spec.ts` S-122 (plano 28) viu um `permission.resolved` na sessão do motor de teste — o pedido dela expirou nos 400 ms padrão da suíte enquanto o turno do Claude terminava, e a resolução legítima pela expiração lia como vazamento; e `session-changes.spec.ts` S-118 (plano 22), a já catalogada como não determinística, sem margem ajustável. Os dois passam sozinhos, duas vezes | [D-61](decisions.md): o `concurrent-engines` sobe o app com `RC_PERMISSION_TIMEOUT_MS` de 60 s — todo pedido dele é respondido à mão ou precisa ficar aberto; o S-118 sem mudança | 🔴 → reinício do portão 1 |
| 20 | 2026-12-13 | F6 | `pnpm verify:full` + `pnpm test:e2e:mobile` | `verify:full` verde nos onze portões (cobertura 26 min, integração 16, e2e web 18). O e2e do app: 62 de 64 — 05·S-79 (renovação recusada no meio do turno, pendência aberta no plano 24 D-39) e 28·S-125 (o nome padrão do agente no compositor enquanto o motor da sessão é desconhecido, corrida do plano 28 vista nos fechamentos dos planos 31 e 33). Nenhum dos dois caminhos é tocado por este plano; sozinhos, `limits_test.dart` 6 de 6 e `engine_neutral_test.dart` verde | nenhuma — as duas ficam como as pendências que já são, nos planos de origem | ✅ fechamento |

---

## Decisões tomadas durante a execução

Decisão que altera o plano entra aqui **e** no documento normativo correspondente.

| Data | Decisão | Motivo | Afetou |
|---|---|---|---|
| 2026-12-12 | `resolvedBy` de uma resposta de workflow é o dono que o ativou ([D-28](decisions.md#f1--a-porta-de-resposta)) | a `CHECK` do banco exige autor em todo `allow` automático; uma regra já faz assim | D-01, ADR-030, doc 05 |
| 2026-12-12 | S-10 provado pela política `rulesOnly` ([D-29](decisions.md#f1--a-porta-de-resposta)) | nenhuma regra nomeia uma pergunta | S-10 |
| 2026-12-12 | `handedOver` no payload de `permission.requested`; `answeredBy` e `via: 'workflow'` no `GET` de estado ([D-31](decisions.md#f1--a-porta-de-resposta)) | um cliente que perdeu o evento (reconexão, push aberto depois) desenha o card da devolução | contrato, S-38 |
| 2026-12-12 | S-07 e S-12 (porta com um workflow ativo de verdade) e S-36 (passo `cancelled`) vão com a reivindicação do workflow (B-10, F2) e com o respondedor (F3) | só existem com o adapter do workflow; na F1 a porta é falsa — os mesmos efeitos estão provados com ela (S-06, S-11, S-13) | S-07, S-12, S-36 |
| 2026-12-12 | S-14 e S-35 em nível unitário | o teto da porta é do `Scheduler` (o relógio manual o dispara), e a regra de silêncio do push é do `NotifyPermissionUseCase` — a integração não prova mais que o unitário | S-14, S-35 |
| 2026-12-12 | A conversa `persistent` e a espera por vaga em memória, no `Responders` ([D-42](decisions.md#f3--sessão-respondedora)) | uma execução nasce por pergunta: não há execução que guarde a conversa | B-14 |
| 2026-12-12 | S-36, S-72, S-74, S-76, S-77, S-122, S-82…S-84 em unitário; S-36 termina `skipped` ([D-43](decisions.md#f3--sessão-respondedora)) | o fake SDK toca a gravação de uma vez: sem turno parado no meio nem corrida | cenários |
| 2026-12-12 | A contagem de recusas lida do histórico de pedidos ([D-47](decisions.md#f4--perfis)) | já está gravada: um reinício conta o que foi escrito (S-101) | B-18 |
| 2026-12-12 | Sobrescritas com os valores da tabela do 34 e `responders.<quem>.prompt` ([D-48](decisions.md#f4--perfis)) | os nomes que o schema já tinha | B-20 |
| 2026-12-12 | A marca `[structured:recorded]` do fake SDK ([D-49](decisions.md#f4--perfis)) | o respondedor ao lado de um lote com nota roteirizada | testes |
| 2026-12-12 | `conflictsWith[]` no `GET /workflows`, das `AnswerConflicts` em memória ([D-52](decisions.md#f5--clientes)) | o selo de conflito da lista, sem tabela nova | contrato `workflow-summary`, backend/03 |
| 2026-12-12 | S-111 provada pelos dados do push e pelo deep link do 24 ([D-54](decisions.md#f5--clientes)) | um e2e não toca a notificação do sistema | S-111 |
| 2026-12-12 | A linha de quem respondeu também na pergunta, web e app ([D-57](decisions.md#f6--e2e)) | os e2e mostraram a pergunta sem dizer que um workflow a respondeu | B-21, B-23 |
| 2026-12-12 | S-65 e S-67 em nível unitário | a resposta fixa é instantânea: a pessoa só responde antes numa corrida de microssegundos; a reentrega de um passo que já respondeu acha o pedido liquidado e termina `skipped`, sem segunda resolução (S-27 prova o lado do `permission`) | S-65, S-67 |

---

## Escopo reduzido ou adiado

Tirar coisa do escopo é decisão legítima; **omitir que tirou, não**.

| Data | O que saiu | Por quê | Para onde foi |
|---|---|---|---|
| 2026-12-12 | A central de notificações recebendo a devolução (S-115) e o revisor que aprova na segunda tentativa no e2e (S-116) ([D-56](decisions.md#f6--e2e)) | a central não lista pedidos de permissão; nenhuma gravação tem dois planos na mesma sessão | a devolução vai pelo push e pelo card; a contagem de recusas está provada no unitário e na integração |

---

## Riscos — acompanhamento

Riscos do [plano](README.md#riscos-e-decisões-em-aberto).

| # | Risco | Estado | Observação |
|---|---|---|---|
| R-01 | Injeção de prompt pela pergunta, no respondedor | ✅ mitigado | a saída é presa ao enum das opções (S-69, S-70), a pergunta vai delimitada como dado (S-68) e a sessão é `read-only` (S-71) |
| R-02 | Um revisor aprova um plano ruim | ✅ mitigado | o plano aprovado não aprova ferramenta: o comando seguinte ainda pede à pessoa (S-89) |
| R-03 | O respondedor ocupa vaga de sessão e custa (ligado à D-17) | ✅ mitigado | teto próprio `RC_WORKFLOW_MAX_RESPONDERS` (2) além do limite global, a vaga liberada a cada pergunta (S-74, S-77, S-122), e o custo dos turnos somado na execução (S-73) |
| R-04 | Corrida entre o humano e o workflow no mesmo pedido | 🔲 aberto | — |
| R-05 | Laço: a pergunta do respondedor dispara outro workflow | ✅ mitigado | a pergunta do respondedor é recusada na hora, nunca reivindicada (D-15, D-41) |
| R-06 | O fake SDK não devolve saída estruturada (ligado à D-25) | ✅ mitigado | o gravador grava com `outputFormat` desde o 34; D-25 decidida |
| R-07 | Os perfis do 34 mudam de forma antes da F4 | ✅ mitigado | a tabela do 34 foi relida: as linhas e os valores dela são os da F4 (D-48), e a S-131 do 34 agora espera as linhas ligadas |
| R-08 | O prazo da pergunta corre enquanto o workflow responde | ✅ mitigado | o prazo da pessoa só começa na devolução; o do workflow é o `respondWithin`, que interrompe o respondedor (S-82) |

---

## Como atualizar

1. Ao **começar** uma fase: estado → 🔄 aqui e no [índice do plano](README.md#fases).
2. Ao **concluir** uma tarefa: marque a task com ✅ no arquivo da fase e rode `pnpm plan progress`
   — ele reescreve os contadores **deste** arquivo e os do [progresso geral](../progress.md).
   Progresso de fase é registrado nos dois lugares, sempre.
3. A cada **ciclo de correção**: uma linha no histórico de validação.
4. Ao **concluir** uma fase: 🔄 → ✅, somente com `pnpm verify` verde.
5. Ao **concluir o plano**, ou ao mover escopo para outro: uma linha no histórico do
   [progresso geral](../progress.md) — é ele que responde em que pé o projeto está.
6. Ao **bloquear**: ⛔ com o motivo, e escale — não fique em três ciclos sem progresso. Bloqueio
   que impede uma fase de começar entra também na tabela de decisões em aberto do
   [progresso geral](../progress.md).

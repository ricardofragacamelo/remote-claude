# Plano 41 — Progresso

Onde estamos, e o histórico de validação. O [plano](README.md) é o contrato; **este arquivo é
o diário**. Não misture: plano que vira diário perde a função de contrato.

Os contadores abaixo são recalculados por `pnpm plan progress`, que na mesma execução atualiza
o [progresso geral](../progress.md). Não os mantenha à mão.

---

## Estado atual

**Fase corrente:** — (plano concluído em 2026-12-17)
**Última atualização:** 2026-12-17
**Bloqueios:** nenhum — o plano 40 está concluído

```
F0 ████████████████████ 100%   ✅ concluída
F1 ████████████████████ 100%   ✅ concluída
F2 ████████████████████ 100%   ✅ concluída
F3 ████████████████████ 100%   ✅ concluída
F4 ████████████████████ 100%   ✅ concluída
```

---

## Tarefas

🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada

| Fase | Tarefas | Concluídas | Estado |
|---|---|---|---|
| [F0](F0-norms.md) | B-01, B-02 | 2/2 | ✅ |
| [F1](F1-backend.md) | B-03…B-07 | 5/5 | ✅ |
| [F2](F2-in-the-editor.md) | B-08…B-11 | 4/4 | ✅ |
| [F3](F3-beyond-the-editor.md) | B-12…B-15 | 4/4 | ✅ |
| [F4](F4-e2e.md) | B-16, B-17 | 2/2 | ✅ |
| **Total** | **B-01…B-17** | **17/17** | ✅ |

---

## Cenários

| | Total | ⬜ | 🟡 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Matriz](scenarios.md) | 102 | 0 | 0 | 102 | 0 |

---

## Decisões

Decisão em aberto impede **começar** a fase que depende dela — ver
[decisions.md](decisions.md).

| | Total | 🔲 | 🔄 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Decisões](decisions.md) | 20 | 0 | 0 | 20 | 0 |

---

## Histórico de validação

Um registro por **ciclo**, conforme o
[Estágio 3 do protocolo](../../architecture/shared/11-validation-protocol.md#estágio-3--loop-de-correção).

| # | Data | Fase | Portão que falhou | Causa | Correção | Resultado |
|---|---|---|---|---|---|---|
| 1 | 2026-12-16 | F0 e F1 | — | — | — | ✅ portões 1–7 verdes (o 7 em 2 105 s) |
| 2 | 2026-12-17 | F2 a F4 | 8 — integração (2 865 de 2 866) | o S-118 do plano 08 (`node-undo.disk`) leu `unsafe` num arquivo renomeado sem parar, num arquivo que este plano não tocou. A correção do plano 40 olhava de novo até três vezes, sem pausa; medido, o arquivo nunca aparece sem nome duas vezes seguidas em ~350 mil leituras, então a terceira seguida só cabe se o `rename` se alongar — não reproduzido | a regra deixa de depender de tempo: um arquivo regular sem nome está inteiro e não é link de nada, e é **lido** na primeira olhada; gravar nele e apagá-lo continuam recusados | ❌ |
| 3 | 2026-12-17 | F4 | `pnpm test:e2e:mobile` (66 de 67) | o 05·S-79 (a renovação recusada no meio de um turno escapa como erro não tratado), a pendência própria aberta no plano 24 ([D-39](../24-structured-questions/decisions.md#f6--e2e)); este plano não toca a autenticação. Olhado de novo: o app lê esse estado por `.value`, e o único `.future` já trata o erro — a causa segue desconhecida. O S-94 ("Abrir no web") passou | nenhuma — continua pendência | ❌ |
| 4 | 2026-12-17 | F2 a F4 | — | — | — | ✅ `pnpm verify:full` verde, os 11 portões (o 7 em 1 749 s, o 8 em 1 035 s, o 9 em 1 209 s), e `pnpm test:e2e:mobile` 67/67, com o S-94 ("Abrir no web") e o 05·S-79, que desta vez passou: segue a pendência do plano 24, sem causa achada |

---

## Decisões tomadas durante a execução

Decisão que altera o plano entra aqui **e** no documento normativo correspondente.

| Data | Decisão | Motivo | Afetou |
|---|---|---|---|
| 2026-12-16 | F0 e F1 fecham juntas, num `pnpm verify` só | o contrato da F0 declara o `PATCH` da conversa, e a checagem de rotas reprova enquanto o controller da F1 não existe (como no plano 40) | F0, F1 |
| 2026-12-16 | `workspace` e `workflowId` seguem obrigatórios ao abrir, agora anuláveis | um cliente antigo continua mandando os dois, e o guard segue recusando a falta deles; quem confere o que cada propósito exige é o zod do backend | B-02, S-06 |
| 2026-12-16 | a descrição proposta entra no **texto da pessoa**, escrita pelo backend, e não no texto que o modelo devolveu | é o que garante "nada mais muda" byte a byte: comentário, aspas e ordem ficam como estavam | B-03, B-15, S-12, S-85, S-87 |
| 2026-12-16 | dois pedidos simultâneos na mesma conversa: o segundo é recusado também depois de ler os anexos | a checagem de ocupado só vinha antes das leituras, e dois pedidos juntos passavam | B-04, S-54 do 38 |
| 2026-12-16 | um pedido recusado por um anexo não vira turno: a recusa é a resposta do `POST`, e a caixa guarda o pedido | nada foi enviado ao agente; criar um turno falho apagaria o que a pessoa escreveu | B-04, B-11, S-63 |
| 2026-12-16 | o S-16 usa quatro anexos | três de 64 KiB somam exatamente o teto de 192 KiB | B-04, S-16 |
| 2026-12-16 | F2, F3 e F4 fecham juntas, no `pnpm verify:full` do plano | as três mexem nos mesmos arquivos do assistente, e o portão completo contém os sete do `pnpm verify`: um por fase repetiria 40 min para provar menos | F2, F3, F4 |
| 2026-12-16 | o que o assistente faz fora do editor entra na lista por *slots* (`assistant`, `review`) que a rota preenche | a feature `workflow` não importa `workflow-editor`, que já a importa, e o assistente continua no chunk do editor, carregado só quando se usa | B-12, B-13 |
| 2026-12-16 | os achados de uma revisão ficam na memória da página, por versão do workflow | a conversa da lista termina ao fechar o diálogo, e reabrir a mesma versão não pode pedir de novo | B-13, S-76 |
| 2026-12-16 | o turno inicial do diagnóstico começa com `workspace: null`, e quem acha a pasta é o backend | a regra "a pasta do passo que falhou" mora num lugar só; se não houver pasta, a recusa traz a escolha de sempre | B-14, S-99, S-100 |
| 2026-12-16 | a conversa só é relida quando o *watch* diz que ficou velha | abrir e mandar o primeiro pedido em seguida cruzava com a leitura inicial, que devolvia o estado de antes | B-09, S-55 |
| 2026-12-16 | passar a conversa ao editor não a tira do diálogo: só deixa de encerrá-la | o segundo clique de um clique duplo em "Criar workflow" caía no formulário, que tinha voltado, e abria outra conversa | B-12, S-71 |
| 2026-12-16 | as cores das ligações do desenho passam a valer (`!important`) | o estilo do React Flow, fora de toda camada, pintava todas de cinza: a ligação nova da prévia saía sem cor, e as de erro e de laço do plano 36 também | B-08, S-46 |
| 2026-12-16 | o passo em foco e os arquivos saem da caixa depois do envio, e voltam quando o pedido é recusado | um passo esquecido na caixa enviesaria o pedido seguinte | B-10, B-11, S-63 |
| 2026-12-16 | no E2E, a gravação de um pedido pronto é nomeada por um comentário no texto do workflow | o pedido pronto tem palavras próprias, e o primeiro prompt leva o texto inteiro | B-16 |

---

## Escopo reduzido ou adiado

Tirar coisa do escopo é decisão legítima; **omitir que tirou, não**.

| Data | O que saiu | Por quê | Para onde foi |
|---|---|---|---|
| — | — | — | — |

---

## Riscos — acompanhamento

Riscos do [plano](README.md#riscos-e-decisões-em-aberto).

| # | Risco | Estado | Observação |
|---|---|---|---|
| R-01 | um anexo com `@` lê um arquivo fora da pasta da conversa | ✅ fechado (S-14…S-20) | o anexo passa pela política de pastas das sessões (allowlist e caminho resolvido dentro da pasta), com teto por anexo e no total; o log leva caminho e tamanho, nunca o conteúdo. Segredo não é recusado pelo nome: risco aceito pelo usuário (D-14) |
| R-02 | a explicação de uma falha leva dados de outra pessoa | ✅ fechado (S-31…S-34) | a conversa de uma execução só abre para o dono dela, e o contexto leva o erro e o diagnóstico daquela execução, nunca o log inteiro; execução importada não oferece o assistente (D-19) |
| R-03 | a revisão vira um texto solto que ninguém lê | ✅ fechado (S-24…S-27, S-74…S-76) | os achados são estruturados (gravidade, passo, texto), aparecem na revisão da ativação, no editor e na lista, e cada um leva ao passo no editor |
| R-04 | a proposta no desenho engana sobre o que muda | ✅ fechado (S-43…S-48) | a comparação é por nome de passo e pelo corpo de cada um; um passo renomeado aparece como removido e adicionado, e a legenda diz isso |
| R-05 | o custo de abrir uma sessão por clique (pedidos prontos, revisão) | ✅ fechado | um pedido pronto é um turno da conversa aberta do editor, não uma sessão nova; a revisão e a falha abrem uma conversa só quando a pessoa pede, e os achados de uma versão não são pedidos de novo (S-76) |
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

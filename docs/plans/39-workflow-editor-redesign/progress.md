# Plano 39 — Progresso

Onde estamos, e o histórico de validação. O [plano](README.md) é o contrato; **este arquivo é
o diário**. Não misture: plano que vira diário perde a função de contrato.

Os contadores abaixo são recalculados por `pnpm plan progress`, que na mesma execução atualiza
o [progresso geral](../progress.md). Não os mantenha à mão.

---

## Estado atual

**Fase corrente:** — (plano concluído em 2026-12-15)
**Última atualização:** 2026-12-15
**Bloqueios:** nenhum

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
| [F0](F0-norms.md) | B-01…B-04 | 4/4 | ✅ |
| [F1](F1-backend.md) | B-05…B-08 | 4/4 | ✅ |
| [F2](F2-editor-layout.md) | B-09…B-15 | 7/7 | ✅ |
| [F3](F3-live-assistant.md) | B-16…B-19 | 4/4 | ✅ |
| [F4](F4-e2e.md) | B-20, B-21 | 2/2 | ✅ |
| **Total** | **B-01…B-21** | **21/21** | ✅ |

---

## Cenários

| | Total | ⬜ | 🟡 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Matriz](scenarios.md) | 101 | 0 | 0 | 101 | 0 |

---

## Decisões

Decisão em aberto impede **começar** a fase que depende dela — ver
[decisions.md](decisions.md).

| | Total | 🔲 | 🔄 | ✅ | ⛔ |
|---|---|---|---|---|---|
| [Decisões](decisions.md) | 21 | 0 | 0 | 21 | 0 |

---

## Histórico de validação

Um registro por **ciclo**, conforme o
[Estágio 3 do protocolo](../../architecture/shared/11-validation-protocol.md#estágio-3--loop-de-correção).

| # | Data | Fase | Portão que falhou | Causa | Correção | Resultado |
|---|---|---|---|---|---|---|
| 1 | 2026-12-15 | F0 | 7 — cobertura | `session-changes.spec.ts` · S-118 do plano 08 (o arquivo reescrito lido como uma versão inteira), o teste não determinístico que a memória registra — nenhuma linha do plano 39 no caminho; os 6 portões antes dele, verdes | nenhuma; o próximo `pnpm verify` roda com a F1 aplicada e fecha as duas fases | ❌ |
| 2 | 2026-12-15 | F0, F1 | 7 — cobertura | `engines-api.spec.ts` não subiu o container (`containerd … DeadlineExceeded`): eu rodava, na cópia de rascunho, testes de integração com containers ao mesmo tempo que o verify — a regra da memória é não carregar a máquina durante ele; os outros 906 arquivos, verdes | nada a corrigir no código; nada roda ao lado do próximo verify, que já leva a F2 | ❌ |
| 3 | 2026-12-15 | F0, F1, F2 | 7 — cobertura | ramos de `workflow-builder.payload.ts` em 83 %: com o esboço (D-08), uma proposta YAML do nosso formato sempre desenha, e nenhum teste chegava mais à proposta sem grafo (um texto que nem é YAML) | o teste de unidade do mapeador com essa proposta | ❌ |
| 4 | 2026-12-15 | F0…F3 | — | — | — | ✅ `pnpm verify` exit 0 (o portão 7 em 1 710 s) |
| 5 | 2026-12-15 | F4 | — (os specs do editor e do assistente) | o e2e achou quatro defeitos que os testes de unidade não viam: (1) o cliente WebSocket só entrega aos observadores as respostas de assinatura de uma lista, e `workflowBuilder.watching` não estava nela — o *watch* nunca abria no navegador; (2) uma resposta HTTP de pedido, mais velha, sobrescrevia o estado que o *watch* já trouxera (turno rápido); (3) a versão salva com erro de esquema não se desenhava pelo esboço (`ofVersion` lia sem ele); (4) a vista Lista do desenho se perdia ao trocar de modo ou abrir o assistente; e a correção e a paleta agiam antes do texto estar pronto, sem dizer nada | (1) `workflowBuilder.watching` na lista; (2) a resposta do pedido só entra se nenhum aviso do *watch* chegou depois do envio; (3) o `read()` do validador lê pelo esboço; (4) a vista do desenho guardada com a disposição; Corrigir e a paleta desligados até o texto estar pronto | ✅ os três specs: 16/16 |
| 6 | 2026-12-15 | F4 (`verify:full`) | 9 — e2e | 32·S-224 (fora do plano): a execução do `wait-twice` ficou em Running os 15 s da asserção, sem mostrar Waiting; 317/318 verdes. Sozinho, o spec passou 8/8 (S-224 em 31,6 s). O plano 33 já o viu cair sob a carga da suíte (ciclo 23 de lá); o *watch* das execuções, refatorado na F1 para o `WatchStreams`, guarda o comportamento | nenhuma no código: intermitência sob carga, fora do plano; reinício desde o portão 1 | ❌ |
| 7 | 2026-12-15 | F4 (`verify:full`) | — | — | — | ✅ `pnpm verify:full` exit 0: os 11 portões verdes (cobertura em 1 704 s, e2e do web 322/322) |
| 8 | 2026-12-15 | F4 (`test:e2e:mobile`) | — (e2e do app) | 65/66: 17·S-116 (fora do plano) leu a permissão de push como `denied` em vez de `notAsked`, a intermitência registrada desde o plano 31; os testes do app deste plano (os tipos gerados, o rótulo `answer`) passaram | nenhuma no código: `devices_test` sozinho passou 4/4 | ✅ fechado pelo critério dos planos 31, 32, 35 e 36 |

---

## Decisões tomadas durante a execução

Decisão que altera o plano entra aqui **e** no documento normativo correspondente.

| Data | Decisão | Motivo | Afetou |
|---|---|---|---|
| 2026-12-15 | o `starter` das ações (B-06) e a contagem `sent` dos turnos (parte da B-07) entram na F0 | o contrato da F0 os torna obrigatórios, e o backend não compila sem quem os produza; deixá-los opcionais enfraqueceria o contrato | F0, F1 |
| 2026-12-15 | o guard gerado aceita um `kind` de `fix` desconhecido (o contrato é aberto para a frente, como o resto); o editor não oferece correção para ele | os guards gerados não conferem `enum` | S-08 |
| 2026-12-15 | a garantia do D-11: prompt que a coluna não casa vira a linha "prompt do editor" | histórico parcial ou turnos além do teto desalinhariam a contagem | D-11, B-18 |
| 2026-12-15 | F0, F1 e F2 fechadas pelo mesmo `pnpm verify` (o ciclo 2 caiu por carga que eu mesmo pus na máquina; a F2 estava pronta na cópia) | o verify da F0 caiu só no S-118 não determinístico (ciclo 1); a F1 já estava pronta na cópia, e um verify a mais custa ~45 min sem provar nada novo | F0, F1 |
| 2026-12-15 | o `answer` **não** entra nos tipos "só leitura" do risco | a resposta estruturada nunca passa pela permissão (o CLI a deixa passar), e o teste de paridade do risco (28 · S-49) fixa que nenhuma ferramenta muda de risco sem decisão | B-08 |
| 2026-12-15 | encerrar a conversa pela pessoa também a leva a `ended`, com o motivo `closed` | outra aba que olhava a conversa precisa saber que ela acabou (S-37) | B-07 |
| 2026-12-15 | o esboço troca o corpo do passo quebrado pelo **`starter` da própria ação** | o tipo do nó sai certo sem caso especial, e o `starter` já é testado como válido (S-27); a leitura é a porta `WorkflowSourceReader` de sempre, sem dependência nova | B-05 |
| 2026-12-15 | uma ação desconhecida não reprova no esquema (é "indisponível", plano 32 · S-14): o texto se desenha normalmente, e o S-18 passa a ser um passo que nem é um mapa | é o comportamento do validador desde o 32 | S-18 |
| 2026-12-15 | pedido do usuário: **depois de rodar o plano 39, criar os planos 40 a 44** com a matriz de cada um | — | D-20, D-21 |
| 2026-12-15 | o nó mostra, embaixo do nome, o **tipo** do passo (a palavra do `kind`), não o rótulo da ação | a feature `workflow-flow` não monta chave de i18n em tempo de execução (o `i18n:check` não as vê), e o rótulo da ação é do catálogo do editor; o tipo diz o mesmo a quem lê o desenho | B-14, S-65 |
| 2026-12-15 | o modo do editor se chama **Visual** e **Texto** | "Desenho" já é o nome da vista do canvas (Desenho / Lista) — dois botões com o mesmo nome na mesma tela | B-10 |
| 2026-12-15 | o `Button` do sistema visual ganha a variante `ghost` e o tamanho `sm` (32 px em `md+`, 44 px abaixo), e o `PressedChoice` o tamanho `sm` | as barras densas de uma tela de trabalho; os botões de 40 px eram parte do "pobre" das capturas | B-10, web/03 |
| 2026-12-15 | o texto some do modo Visual (está a um clique, no modo Texto); os testes do 36 que liam a caixa de texto leem o modelo (`textOfWorkflow`) ou abrem no modo Texto | o molde do D-02: o canvas e o inspetor ganham a tela; o texto continua a fonte, no mesmo modelo, com o mesmo histórico | B-11, S-49, S-50 |
| 2026-12-15 | sem plural com sufixo (`_one`/`_other`) nos textos novos: uma frase com o número | o `i18n:check` não entende os sufixos, e os textos do projeto já seguem esse padrão | B-19 |
| 2026-12-15 | a resposta de cada pedido aparece antes do pedido seguinte (no lugar do prompt dele) e a do último, no cartão de baixo, com a proposta | a resposta estruturada não é uma mensagem da sessão: assim cada resposta fica no seu turno sem casar ferramentas com turnos | B-18 |
| 2026-12-15 | "Encerrar" sai da caixa e vai para o cabeçalho da coluna, com confirmação; na caixa, "Parar" toma o lugar de "Enviar" enquanto o agente trabalha | D-13 | B-18 |
| 2026-12-15 | o fluxo numerado do socket (`openNumberedStream`) ganha o corpo da abertura e a recusa (`onRefused`): a recusa não é pedida de novo até o socket voltar | o *watch* do assistente nomeia a conversa, e uma conversa que sumiu é recusada | B-17 |
| 2026-12-15 | F0 a F3 fechadas pelo mesmo `pnpm verify` | o ciclo 3 caiu num ramo de cobertura de uma linha; a F3 estava pronta e testada | F0…F3 |
| 2026-12-15 | a gravação escrita à mão `builder-reading-turn` (o assistente lê um arquivo antes de propor), na lista `HAND_WRITTEN` | as gravações do 38 não tinham ferramenta: o e2e do S-100 precisa ver um cartão de ferramenta ao vivo | B-20, S-100 |
| 2026-12-15 | a vista do desenho (Desenho/Lista) é guardada por visitante, como os tamanhos | trocar de modo ou abrir o assistente remonta o desenho, e a escolha da pessoa se perdia | B-13 |

---

## Escopo reduzido ou adiado

Tirar coisa do escopo é decisão legítima; **omitir que tirou, não**.

| Data | O que saiu | Por quê | Para onde foi |
|---|---|---|---|
| 2026-12-15 | as 41 features a mais que o usuário escolheu, em três rodadas | um plano só não fecharia uma validação completa em semanas | planos 40 a 44 ([D-20](decisions.md#f0--normas-contrato-e-desenho), [D-21](decisions.md#f0--normas-contrato-e-desenho)) |

---

## Riscos — acompanhamento

Riscos do [plano](README.md#riscos-e-decisões-em-aberto).

| # | Risco | Estado | Observação |
|---|---|---|---|
| R-01 | o esboço desenha algo que o texto não diz | ✅ fechado: o esboço troca só o corpo do passo quebrado, e o nó leva a marca de erro (S-13…S-18) | o esboço só troca o corpo do passo quebrado |
| R-02 | o prompt montado pelo backend aparece na conversa | ✅ fechado: a coluna troca cada prompt pelo pedido da pessoa, contado por `sent` (S-84), e o e2e confere (S-100) | troca por `sent` (D-11) |
| R-03 | o watch perde um evento | ✅ fechado: o watch reabre e relê pelo `GET` (S-31, S-87); o e2e achou e corrigiu o watch descartado no cliente (ciclo 5) | reabre e relê pelo `GET` |
| R-04 | a tela nova quebra o e2e do 36 e do 38 | ✅ fechado: os specs do 36 e do 38 atualizados na F4, e o e2e do web 322/322 (ciclo 7) | specs atualizados na fase que muda a tela |
| R-05 | a cor de categoria reprova o contraste | ✅ fechado: o teste de contraste dos tokens (S-11) e o axe nos dois modos (S-99) | teste de contraste e axe |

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

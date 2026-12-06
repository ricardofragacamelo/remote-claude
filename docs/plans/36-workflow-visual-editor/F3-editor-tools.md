# F3 — Ferramentas do editor

Plano: [36 — Editor e fluxo visual](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F2](F2-yaml-sync.md), e da decisão [D-12](decisions.md#f3--ferramentas-do-editor) (🔲)
para a B-20 e a B-21.
**Entrega:** dá para escrever um workflow inteiro sem abrir o texto — formulário, paleta, arestas,
posição —, salvar como versão nova, resolver um conflito de gravação, navegar no histórico de
versões e testar o fluxo antes de ativar.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-15 — O formulário do nó 🔲

`NodeForm`, gerado do catálogo da B-07 para a ação do nó selecionado: um controle por tipo de campo
(texto, número, duração, enum, lista, caminho, template, permissões, esquema de saída), o (?) de
ajuda em cada campo com a chave do catálogo, e a validação do campo antes de ir para o texto
(duração, teto da instalação, obrigatório — S-74).

- Cada mudança é a operação "mudar campo" da B-11: só aquele valor muda no texto (S-71).
- Campo de template completa `{{ steps.` com os passos que rodam **antes** deste (pelo grafo) e
  `{{ inputs.` com os declarados (S-72).
- Campo de caminho usa o seletor de pasta do plano 07, restrito às raízes permitidas (S-73).
- Campo que exige capacidade de motor (saída estruturada) avisa quando o motor escolhido não a tem,
  com o nome vindo do diretório de motores (S-75) — nunca escrito no código.

Integration: S-70…S-75.

### B-16 — Paleta e arestas 🔲

- `ActionPalette`: as ações do catálogo, arrastáveis para o canvas e alcançáveis por teclado
  (abrir, escolher a ação, escolher depois de qual passo — S-77). O passo novo nasce com nome único
  sugerido e os obrigatórios marcados (S-76).
- Ligar dois nós no canvas é a operação "ligar"; `EdgeConditionEditor` edita o `when` de um ramo com
  caminho, operador (os da proposta §6.7), valor e `all`/`any`/`not` (S-78).
- Ramo depois do "senão" é recusado com a explicação; ligar um nó a ele mesmo pede o `maxVisits`
  antes (S-79). Desligar a única saída volta ao `next` omitido (S-80).

Integration: S-76…S-80.

### B-17 — Posição manual e reorganizar 🔲

Arrastar um nó grava a posição no bloco `layout` (operação da B-11, no fim do gesto, não a cada
pixel). "Reorganizar" pede confirmação e remove o bloco, voltando ao layout automático (S-81);
repetir não muda nada (S-82). Recolher e expandir grupo é estado da vista, guardado com a
disposição do editor, e não toca o texto (S-83).

Integration: S-81…S-83.

### B-18 — Salvar, salvar e ativar, conflito 🔲

- "Salvar" envia o texto com `If-Match` da versão lida (`PUT /workflows/:id`, plano 32); a resposta
  é a versão nova, inativa, e o editor fica limpo (S-84). Conteúdo igual não cria versão (S-85).
  Texto inválido é salvo e marcado, e "Salvar e ativar" fica desligado com o motivo (S-86).
- "Salvar e ativar" salva e abre **a revisão de ativação do plano 32** — este plano não faz outra
  (S-87).
- `412 WORKFLOW_CHANGED` (conflito de versão, do 32): `SaveConflictDialog` com o diff entre o texto local e a versão salva depois (o
  `DiffPane` do plano 07) e as três saídas da [D-11](decisions.md#f3--ferramentas-do-editor) (S-88).
- Evento `workflow.definitionChanged` do workflow aberto, vindo de outra tela, mostra o aviso na
  hora (S-89). Workflow apagado: `404`, e a oferta de copiar o texto para um workflow novo (S-90).

Integration: S-84…S-87, S-89, S-90; o S-88 é e2e (F6).

### B-19 — Histórico de versões 🔲

`VersionHistory`, sobre as rotas de versões do plano 32: a lista (número, quando, quem, origem —
editor, importação, modelo, restauração —, a ativa marcada, quantas execuções usaram), o diff entre
duas quaisquer no `DiffPane`, abrir uma versão em somente leitura, **restaurar** (cria a versão
seguinte com aquele texto, inativa — S-93) e **ativar uma anterior** pela revisão de ativação
(S-94). Uma versão só: sem a escolha de diff (S-95).

Integration: S-91…S-95.

### B-20 — Dry-run no backend 🔲

`POST /workflows/:id/dry-run` (e o mesmo sobre texto não salvo, [D-13](decisions.md#f3--ferramentas-do-editor)),
com `domain/workflow/services/dry-run.ts`:

- usa os avaliadores de condição e de template do plano 32, com **portas nulas**: não abre sessão,
  não notifica, não cria execução, não grava trilha de execução, não conta no `maxRunsPerHour`
  (S-97) — só o log `debug` do pedido;
- percorre o fluxo com os inputs dados, expande os lotes dos contêineres a partir dos inputs, e
  devolve o caminho por lote com os prompts interpolados (S-96);
- condição sobre saída que ninguém produziu segue a [D-12](decisions.md#f3--ferramentas-do-editor):
  o `example` do esquema quando há (S-99); senão, a resposta para na condição e diz o que falta
  escolher, e o pedido seguinte leva as escolhas já feitas (S-100);
- template com caminho inexistente é erro **do passo** no resultado, e o resto continua (S-101);
  laço respeita o `maxVisits` (S-102); um teto de passos simulados segura o que a validação não
  pegou (`WORKFLOW_DRY_RUN_STEP_LIMIT`, S-103);
- inputs que não batem com o declarado: `400` com `details[]` (S-104).

Unit e integration: S-96…S-104, S-106.

### B-21 — O painel "Testar" 🔲

`DryRunPanel` e hook `useDryRun`: o formulário dos inputs, gerado do `inputs` do workflow e
pré-preenchido com os `example`; o caminho destacado no canvas; a lista dos passos na ordem com o
prompt de cada um; na condição pendente, a escolha do ramo, e "seguir sempre o primeiro" (S-105,
S-100).

Integration: S-100, S-105.

---

## Cenários cobertos

S-70…S-106 (o S-88 fecha na [F6](F6-e2e.md)).

---

## Critério de conclusão

```bash
pnpm verify
```

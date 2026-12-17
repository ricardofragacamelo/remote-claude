# F3 — Web — dados e teste

Plano: [42 — Dados, teste e execução no editor de workflow](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** F2.
**Entrega:** no editor, os dados disponíveis e o completar, o teste a partir de um passo com falhas
simuladas, os casos de teste, o rascunho automático e os avisos de boas práticas.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-09 — Os dados disponíveis 🔲

- `useDataScope` (hook → service → api) pede o escopo do passo escolhido, com espera curta depois da
  edição.
- Os campos do inspetor **já** completam e inserem valores desde 2026-12-17 (ADR-035): as sugestões do
  `template` e o **Inserir um valor** do `longTemplate`, alimentados no cliente pelos passos anteriores e
  pelas entradas (`useFieldContext`). Esta task troca essa fonte pelo escopo do backend, nos mesmos
  controles, sem um segundo inseridor ([D-16](decisions.md#f0--normas-e-contrato)).
- O painel **Dados disponíveis** no inspetor tem os grupos Entradas, Passos anteriores, Talvez,
  Lote e Execução, cada item com tipo, descrição e exemplo.
- Clicar insere ou copia (D-10).

### B-10 — O completar de templates 🔲

- O provedor de completar do editor de texto (`monaco-engine`) e os campos de texto do inspetor
  oferecem o escopo dentro de `{{ … }}` (D-10). Nos campos, é o completar que já existe (a lista do
  `template` e o "Inserir um valor" do `longTemplate`), agora com o tipo, a descrição e o grupo de cada
  item ([D-16](decisions.md#f0--normas-e-contrato)).
- No texto, o passo é o que contém o cursor.
- Fora de um passo, só as entradas.

### B-11 — Testar a partir de um passo e simular falha 🔲

- O `DryRunPanel` ganha **Começar em** (o passo escolhido, ou o primeiro) e a lista **Falhar estes
  passos**.
- O menu do nó (plano 40) ganha "Testar a partir daqui" e "Simular falha aqui".
- O desenho do resultado marca a falha simulada com a marca própria.
- A pergunta de valor de uma referência sem exemplo ganha o campo de valor (D-02).

### B-12 — Os casos de teste 🔲

- O `DryRunPanel` ganha **Guardar como caso**: nome, as entradas, as escolhas, as falhas, o início
  e, opcionalmente, o caminho obtido como o esperado.
- A lista dos casos tem **Rodar todos**, com o resultado de cada um (passou, ou divergiu no passo
  X), e abrir, renomear e apagar.
- `useTestCases` invalida o cache ao mudar.

### B-13 — O rascunho automático 🔲

- `lib/workflow-draft.ts` guarda, lê, expira e limita os rascunhos (D-09).
- `useWorkflowDraft` grava na pausa e apaga ao salvar.
- A faixa de recuperação tem o diff, e Recuperar entra no histórico do plano 40 como uma edição.
- Um erro do `localStorage` (cheio ou bloqueado) é logado, e o editor segue sem rascunho, com o
  aviso uma vez.

### B-14 — As boas práticas no editor 🔲

- O painel de problemas do plano 39 ganha a seção **Avisos**, abaixo dos erros, com a cor de aviso.
- Cada aviso tem a explicação, o **Corrigir** quando há e **Ignorar nesta sessão**.
- A barra mostra "Válido · 2 avisos".
- A lâmpada do texto oferece as correções dos avisos como as dos erros.

---

## Cenários cobertos

S-61…S-92, S-138.

## Critério de conclusão

```bash
pnpm verify
```

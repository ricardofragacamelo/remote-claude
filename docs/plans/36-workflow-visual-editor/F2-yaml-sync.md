# F2 — YAML sincronizado

Plano: [36 — Editor e fluxo visual](README.md) · Cenários: [scenarios.md](scenarios.md) · Progresso: [progress.md](progress.md)

**Depende de:** [F1](F1-canvas.md), e da decisão [D-04](decisions.md#f0--normas-adr-e-contrato) (🔲) só
para a B-14.
**Entrega:** o canvas e o texto são duas vistas do mesmo texto. Cada gesto no canvas é uma edição
do YAML que preserva comentário e formatação; editar o texto redesenha o canvas; seleção, erros e
desfazer servem aos dois lados.

**Por quê nesta ordem:** é a fase de maior risco do plano (R-02). As ferramentas da F3 — formulário,
paleta, arestas — são todas operações desta fase com uma tela por cima; sem ela verde, cada uma
seria escrita duas vezes.

---

## Tarefas

Estado da task no fim do título: 🔲 não iniciada · 🔄 em andamento · ✅ concluída · ⛔ bloqueada.
Sem marca, a task conta como 🔲. É daqui que `pnpm plan progress` tira os contadores.

### B-10 — O texto como fonte da verdade 🔲

Hook `useWorkflowDocument` no `workflow-editor`:

- o texto mora num `TextModel` da porta `CodeEditorEngine` do plano 07
  ([code-editor.ts](../../../web/src/features/editor/types/code-editor.ts)), com a linguagem YAML —
  Monaco do `md` para cima, o modo simplificado abaixo (S-46), pelo mesmo
  [engine-loader.ts](../../../web/src/features/editor/lib/engine-loader.ts);
- o `Document` da lib `yaml` é derivado do texto a cada mudança, nunca o contrário fora de uma
  operação;
- **um desfazer só** ([D-09](decisions.md#f2--yaml-sincronizado)): cada operação do canvas é aplicada
  com **uma** edição do `TextModel`, e o Ctrl+Z do Monaco desfaz o gesto inteiro; o canvas encaminha
  o atalho para o mesmo modelo;
- "sujo" é "a versão do modelo não é a salva" — desfazer até o salvo deixa limpo (S-44), como no
  editor de arquivos.

Unit: S-42…S-46.

### B-11 — As operações do canvas 🔲

`web/src/features/workflow-editor/lib/workflow-document.ts`, funções puras `(texto, operação) →
texto`, sobre o `Document`:

- acrescentar passo (depois de um, ou o primeiro de um workflow vazio — S-56), remover, mover entre
  grupos, ligar (escreve `next` ou acrescenta ramo antes do "senão"), desligar, mudar campo, gravar
  posição no bloco `layout` (criado no fim se não existir);
- **renomear** atualiza `next`, `goto`, `onError`, `onExhausted` e os caminhos de template
  `steps.<nome>.…`, na mesma edição; nome repetido, vazio ou reservado é recusado sem tocar o texto
  ([D-10](decisions.md#f2--yaml-sincronizado));
- **remover** um passo referenciado devolve a lista de referências para a confirmação, e confirmado
  deixa as referências como estão — a validação as marca;
- operação que não muda nada não gera edição (S-57).

O teste que segura o R-02: para cada operação, um texto com comentários (acima, na linha, no fim),
aspas dos três estilos e blocos `|` e `>`, e a asserção de que **tudo fora do trecho editado sai
byte a byte igual**. Se a lib reformatar o que não foi tocado, a operação passa a aplicar a edição
mínima por intervalo de texto, com o mesmo teste.

Unit: S-47…S-57.

### B-12 — Seleção e erros nos dois lados 🔲

- Clicar num nó revela e destaca no Monaco o intervalo de linhas que o grafo traz; o cursor dentro
  de um passo seleciona o nó dele (S-58).
- Os `errors[]` da validação (com `line`/`column`, da B-03) viram marcadores do Monaco, marca no nó
  (ícone e texto) e uma lista de erros; clicar na lista leva ao texto e ao nó (S-59). Erro de campo
  de topo não marca nó (S-60).

Integration: S-58…S-61.

### B-13 — Texto → canvas 🔲

Hook `useWorkflowValidation`: a cada mudança do texto, depois de um debounce, `POST
/workflows/validate` com o texto, e o `graph` e os `errors` da resposta redesenham.

- Um pedido em voo por vez: o anterior é cancelado (S-64), e resposta velha é descartada pelo
  número do pedido (S-65).
- Texto que não parseia: o canvas mantém o último grafo válido, acinzentado, com o aviso "o texto
  não se lê — o desenho mostra a última versão que se leu", e a edição pelo canvas fica desligada até
  o texto voltar a se ler (S-63). O texto nunca é tocado por isso.
- Backend fora: aviso de conexão, texto e grafo mantidos (S-66). Texto acima do teto: o motivo, não
  um travamento (S-67).
- Log `debug` de cada pedido (tamanho, tempo, número de erros), sem o texto.

Integration: S-62…S-67.

### B-14 — O Monaco para o formato 🔲

Conforme a [D-04](decisions.md#f0--normas-adr-e-contrato): completar `action:` com as ações do
catálogo e sugerir os campos obrigatórios da escolhida; explicar um campo ao passar o mouse com a
ajuda traduzida do catálogo. Pelo `monaco-yaml` com o JSON Schema gerado, se a medida da D-04
aprovar; senão, por um provedor de completar e de hover registrado no adaptador Monaco do plano
07, lendo o catálogo da B-07. Os marcadores de erro são sempre os do backend (B-12) — uma validação
só.

Integration: S-68, S-69.

---

## Cenários cobertos

S-42…S-69.

---

## Critério de conclusão

```bash
pnpm verify
```

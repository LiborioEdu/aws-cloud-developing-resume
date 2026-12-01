# Dossiê de Documentação Oficial para Estudo — React Frontend: Módulo 11 (Seção 11 — Entenda os Hooks do React, Aulas 167 a 186)

> **Escopo do Documento:** Pesquisa completa da referência oficial de Hooks do React (`react.dev/reference/react/hooks`), cobrindo **Regras dos Hooks**, `useState`, `useReducer`, `useEffect` (3 modos + cleanup + `StrictMode`), `useContext`, `useRef` (contador/estado mutável sem re-render vs. DOM), `useCallback` + `React.memo`, `useMemo`, `useLayoutEffect`, `useImperativeHandle` + `forwardRef` (incluindo nota do React 19), Custom Hooks (`usePrevious`) e `useDebugValue` no React DevTools, acompanhado de **tabela comparativa completa**, armadilhas clássicas (*stale closures*, *over-memoization*, dependências faltantes) e laboratório prático para a **Seção 11 (Aulas 167 a 186)** da nota `"Curso react"`.
> **Continuidade:** Dá sequência direta ao Módulo 10 (`pesquisa_react_modulo_10.md` — Projeto MiniBlog com Firebase Auth & Firestore).

---

## 1. Mapa de Referências da Documentação Oficial (`react.dev`)

| Hook / Conceito (Aulas 167–186) | Página Oficial na Documentação | URL Oficial |
| :--- | :--- | :--- |
| **Regras dos Hooks** | React Docs — Rules of Hooks | `https://react.dev/reference/rules/rules-of-hooks` |
| **`useState` e `useReducer`** | React Docs — `useState` & `useReducer` Reference | `https://react.dev/reference/react/useState` e `https://react.dev/reference/react/useReducer` |
| **`useEffect` & `StrictMode`** | React Docs — `useEffect` Reference & `<StrictMode>` | `https://react.dev/reference/react/useEffect` e `https://react.dev/reference/react/StrictMode` |
| **`useContext` e `useRef`** | React Docs — `useContext` & `useRef` Reference | `https://react.dev/reference/react/useContext` e `https://react.dev/reference/react/useRef` |
| **`useCallback`, `useMemo` & `React.memo`** | React Docs — `useCallback`, `useMemo` & `memo` Reference | `https://react.dev/reference/react/useCallback` e `https://react.dev/reference/react/useMemo` |
| **`useLayoutEffect`** | React Docs — `useLayoutEffect` Reference | `https://react.dev/reference/react/useLayoutEffect` |
| **`useImperativeHandle` & `forwardRef`** | React Docs — `useImperativeHandle` & `forwardRef` (React 19 `ref` as prop) | `https://react.dev/reference/react/useImperativeHandle` |
| **Custom Hooks & `useDebugValue`** | React Docs — Reusing Logic with Custom Hooks & `useDebugValue` | `https://react.dev/reference/react/useDebugValue` |

---

## 2. Regras dos Hooks, `useState` e `useReducer` (Aulas 167 a 171)

### 2.1 Por Que Existem as 2 Regras dos Hooks?
Internamente, o React mantém uma **lista ligada (linked list) de células de estado** no nó Fiber de cada componente. Ele **não identifica** os Hooks pelo nome da variável (`userName`, `age`), mas exclusivamente pela **ordem sequencial de chamada** em cada render:
1. **Regra 1 (Top-Level Only):** Nunca chame Hooks dentro de `if`, `for`, `while`, retornos condicionais precoces (`if (!id) return null; useState(...)`) ou callbacks de eventos. Se uma condição pular o 2º Hook em um render, o 3º Hook lerá a memória do 2º e corromperá o estado inteiro.
2. **Regra 2 (React Functions Only):** Chame Hooks apenas em **Componentes Funcionais React** ou em **Custom Hooks** (`use*`).

### 2.2 `useState`: Re-render, Automatic Batching e Functional Updates (Aulas 168–169)
- **Automatic Batching (React 18+):** Quando vários `setState` são chamados no mesmo evento (e até dentro de `setTimeout`, `fetch().then()` ou eventos nativos a partir do React 18), o React **agrupa todas as atualizações em um único re-render** para máxima performance.
- **Functional Updates (`prev => ...`):** Obrigatório sempre que o novo valor depende do valor anterior (`setCount((prev) => prev + 1)`), prevenindo bugs de *snapshot* e *stale closure*.
- **Lazy Initializer (`useState(() => readLocalStorage())`):** Passar uma função (e não o retorno dela!) executa o cálculo pesado apenas na montagem inicial.

### 2.3 `useReducer`: Reducer Puro, Ações (`type`/`payload`) e Quando Escolher `useReducer` vs. `useState` (Aulas 170–171)
- **Assinatura Oficial:**
  ```jsx
  const [state, dispatch] = useReducer(reducerFn, initialState, initFn?);
  ```
- **Anatomia:** A função `reducerFn(state, action)` deve ser **100% pura** (sem chamadas HTTP, sem `Math.random()`, sem mutar `state` diretamente). Recebe o estado atual e um objeto `action` (por convenção `{ type: 'ADD', payload: ... }`) e retorna o próximo estado.

```jsx
// Exemplo de Produção das Aulas 170–171: Lista de Tarefas com useReducer (type + payload)
import { useReducer, useState } from 'react';

const initialTasks = [
  { id: 1, text: 'Estudar useReducer' },
  { id: 2, text: 'Revisar cleanup do useEffect' },
];

function taskReducer(state, action) {
  switch (action.type) {
    case 'ADD':
      return [...state, { id: action.payload.id, text: action.payload.text }];
    case 'DELETE':
      return state.filter((task) => task.id !== action.payload);
    case 'CLEAR_ALL':
      return [];
    default:
      return state;
  }
}

export function HookUseReducerDemo() {
  const [taskText, setTaskText] = useState('');
  const [tasks, dispatchTasks] = useReducer(taskReducer, initialTasks);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!taskText.trim()) return;
    dispatchTasks({
      type: 'ADD',
      payload: { id: Date.now(), text: taskText.trim() },
    });
    setTaskText('');
  };

  return (
    <section>
      <form onSubmit={handleSubmit}>
        <input value={taskText} onChange={(e) => setTaskText(e.target.value)} />
        <button type="submit">Adicionar</button>
      </form>
      <ul>
        {tasks.map((task) => (
          <li key={task.id} onDoubleClick={() => dispatchTasks({ type: 'DELETE', payload: task.id })}>
            {task.text}
          </li>
        ))}
      </ul>
    </section>
  );
}
```

**Critério de Decisão (`useState` vs. `useReducer`):**
- Use **`useState`** para valores independentes e simples (booleano de modal, texto de input, contador simples).
- Use **`useReducer`** quando houver **várias transições complexas sobre o mesmo estado**, quando o próximo estado depender de múltiplas propriedades anteriores, ou quando quiser **testar a lógica de transição de estado de forma isolada** (já que `taskReducer` é uma função JavaScript pura!).

---

## 3. `useEffect`: Os 3 Modos, Cleanup Anti-Memory Leak e `StrictMode` (Aulas 172 a 175)

### 3.1 Os 3 Modos do Array de Dependências do `useEffect`
| Sintaxe | Quando Executa? | Caso de Uso |
| :--- | :--- | :--- |
| **`useEffect(fn)`** *(sem array)* | Após a montagem **e após TODOS os re-renders** do componente | Raro em produção (telemetria muito específica); cuidado com loops infinitos se chamar `setState` dentro |
| **`useEffect(fn, [])`** *(array vazio)* | **Apenas uma vez** após a montagem inicial (Mount) | Busca inicial de API (`GET`), assinatura de WebSocket / `onAuthStateChanged` / event listeners globais |
| **`useEffect(fn, [a, b])`** *(com dependências)* | Na montagem inicial **e sempre que `a` ou `b` mudarem** (comparados via `Object.is`) | Sincronizar busca com termo de pesquisa, carregar produto pelo `:id` da URL, salvar preferência no `localStorage` |

### 3.2 Função de Cleanup Contra Memory Leaks (Aula 175)
Sempre que um `useEffect` cria um recurso persistente (`setInterval`, `setTimeout`, `window.addEventListener`, `fetch` com `AbortController`, `onSnapshot` do Firebase), ele **deve retornar uma função de limpeza (`cleanup`)**:
- O React executa a função de cleanup **em dois momentos**:
  1. **Antes** de rodar o efeito novamente (quando uma dependência mudar);
  2. Quando o componente é **desmontado** da tela (ex.: usuário clicou em outra rota no React Router).

```jsx
// Aula 175: Cleanup obrigatório de timer / listener evitando Memory Leak ao trocar de página
useEffect(() => {
  const timer = setTimeout(() => {
    console.log('Executou após 2 segundos!');
  }, 2000);

  // Se o usuário sair da página em 500ms, cancela o timer imediatamente!
  return () => clearTimeout(timer);
}, [anotherNumber]);
```

### 3.3 Por Que o `useEffect` Roda DUAS VEZES em Desenvolvimento? (`<React.StrictMode>`)
No React 18/19 em ambiente de desenvolvimento (`npm run dev`), o `<React.StrictMode>` executa intencionalmente o ciclo:
> **Mount → Run Effect → Cleanup Effect → Remount → Run Effect novamente**

Isso **não é um bug** (e **não acontece** no build de produção `npm run build`). O React faz esse teste de estresse justamente para expor imediatamente se você esqueceu de implementar a função de **cleanup** (por exemplo, se o seu `useEffect` abrir 2 conexões WebSocket ou disparar 2 timers simultâneos sem cancelar o primeiro!).

---

## 4. `useContext` e `useRef` (Aulas 176 a 178)

### 4.1 `useContext` (Revisão Integrada — Aula 176)
Consome o valor do `<Context.Provider>` mais próximo acima na árvore sem *Prop Drilling*. Sempre envolver em um Custom Hook com verificação de nulidade (`if (!ctx) throw new Error(...)`) e memoizar o `value` do Provider com `useMemo`.

### 4.2 Os 2 Casos de Uso Reais do `useRef` (Aulas 177 e 178)
`const myRef = useRef(initialValue)` retorna um objeto mutável `{ current: initialValue }` que **persiste durante todo o ciclo de vida do componente** e cuja mutação (`myRef.current = novoValor`) **NÃO dispara re-renderização**:

1. **Caso 1 — Valor Mutável Sem Re-render (Aula 177):**
   - Ideal para contar quantas vezes um componente renderizou (sem causar loop infinito!), guardar o ID de um `setInterval`, armazenar o **valor anterior** de uma prop/state (`usePrevious`) ou guardar uma flag `isCancelledRef`.
   ```jsx
   // Aula 177: Contador de renderizações com useRef (com useState causaria loop infinito!)
   const numberRef = useRef(0);
   useEffect(() => {
     numberRef.current = numberRef.current + 1;
   });
   ```
2. **Caso 2 — Acesso Imperativo a Elementos do DOM (Aula 178):**
   - Passando `<input ref={inputRef} />`, o React atribui o nó DOM real a `inputRef.current`, permitindo chamar métodos imperativos nativos do browser: `inputRef.current.focus()`, `scrollIntoView()`, `play()/pause()` em `<video>` ou `getBoundingClientRect()`.

> **Regra da Documentação Oficial (`react.dev`):** Evite ler ou escrever `ref.current` diretamente **durante o corpo da renderização** (exceto inicialização *lazy*), pois quebra a pureza do componente. Leia/escreva `ref.current` dentro de `useEffect` ou handlers de eventos (`onClick`, `onSubmit`).

---

## 5. Hooks de Performance e Casos Avançados: `useCallback`, `useMemo`, `useLayoutEffect` e `useImperativeHandle` (Aulas 179 a 183)

### 5.1 `useCallback` + `React.memo` (Aula 179)
Em JavaScript, toda vez que um componente Pai re-renderiza, todas as funções declaradas dentro dele são **recriadas com um novo endereço de memória** (`fnRender1 !== fnRender2`).
- Se passarmos essa função como prop para um componente Filho pesado (ex.: `<List getItems={getItemsFromDatabase} />`), mesmo que o Filho esteja envolvido em `React.memo(List)` (ou tenha um `useEffect(..., [getItems])`), a prop `getItems` muda de referência a cada render do Pai e faz o Filho re-executar sem necessidade!
- **`useCallback(fn, [deps])`** devolve a **mesma referência de função em cache** enquanto `deps` não mudarem:

```jsx
// Aula 179: Estabilizando a referência da função com useCallback + filho memoizado
import { useState, useCallback, memo, useEffect } from 'react';

const List = memo(function List({ getItems }) {
  const [myItems, setMyItems] = useState([]);

  useEffect(() => {
    console.log('Buscando itens do DB...');
    setMyItems(getItems());
  }, [getItems]);

  return <ul>{myItems.map((item) => <li key={item}>{item}</li>)}</ul>;
});

export function HookUseCallbackDemo() {
  const [counter, setCounter] = useState(0);

  // Sem useCallback, clicar em "+1" recriaria `getItemsFromDatabase` e dispararia o useEffect do <List />!
  const getItemsFromDatabase = useCallback(() => {
    return ['a', 'b', 'c'];
  }, []);

  return (
    <div>
      <List getItems={getItemsFromDatabase} />
      <button onClick={() => setCounter((c) => c + 1)}>Alterar counter ({counter})</button>
    </div>
  );
}
```

### 5.2 `useMemo`: Cálculos Pesados e Igualdade Referencial (Aula 180)
Enquanto `useCallback` memoiza a **própria função**, **`useMemo(() => computeValue(), [deps])`** executa a função e memoiza o **valor retornado** por ela:
1. **Evitar recálculo caro (CPU-bound):** Filtrar/ordenar um array de 10.000 produtos apenas quando `products` ou `filterText` mudarem (e não quando o usuário abrir um tooltip na mesma tela).
2. **Preservar igualdade referencial de Arrays/Objetos usados em `useEffect` ou `Context.Provider`:**
   ```jsx
   // Aula 180: Sem useMemo, o array ['0', '100', '200'] cria nova referência em TODO render
   // e dispara o useEffect abaixo infinitamente/desnecessariamente!
   const premiumNumbers = useMemo(() => ['0', '100', '200'], []);

   useEffect(() => {
     console.log('premiumNumbers foi alterado!');
   }, [premiumNumbers]);
   ```

> **Armadilha do *Over-Memoization*:** Memoizar expressões baratas (`useMemo(() => a + b, [a, b])`) ou callbacks passados para tags HTML nativas (`<button onClick={...}>`) **piora** a performance (custo extra de memória e comparação de arrays de dependência a cada render) e polui o código. Use `useMemo`/`useCallback` apenas quando houver cálculo caro mensurável, filho envolvido em `React.memo`, valor de `Context.Provider` ou dependência de outro `useEffect`.

### 5.3 `useLayoutEffect`: Antes do Browser Paint vs. `useEffect` (Aula 181)
A assinatura de `useLayoutEffect(setup, deps)` é idêntica à do `useEffect`, mas o **momento de execução** no ciclo de renderização do navegador é diferente:

```
  Render (Virtual DOM) ──► Commit (Atualiza DOM) ──► [ useLayoutEffect (SÍNCRONO!) ] ──► Browser Paint (Tela) ──► [ useEffect (ASSÍNCRONO) ]
```

- **`useEffect` (99% dos casos):** Roda **depois** que o navegador já pintou os pixels na tela (não bloqueia a pintura visual).
- **`useLayoutEffect` (Casos específicos de medição de layout):** Roda **sincronamente logo após a mutação do DOM e ANTES do navegador pintar a tela**. Serve para medir dimensões reais de um elemento (`getBoundingClientRect()`) e reposicionar um Tooltip/Popover antes que o usuário veja um "pulo" visual (*visual flicker*).
- **Armadilha:** Código lento dentro de `useLayoutEffect` **trava a pintura da tela** (degrada INP/LCP). Além disso, no SSR o React emite aviso se usado diretamente sem guarda de ambiente cliente.

### 5.4 `useImperativeHandle` + `forwardRef` (e Nota Oficial do React 19 — Aula 182)
Por padrão, um componente Pai não consegue acessar diretamente uma `ref` apontando para o DOM interno de um componente Filho customizado — e muitas vezes você **não quer** expor o nó DOM `<input>` inteiro, mas apenas **1 ou 2 métodos controlados** (ex.: `validate()` ou `focusAndHighlight()`):
- **Padrão React 18 (`forwardRef` + `useImperativeHandle`):**
  ```jsx
  // src/components/SomeComponent.jsx (Aula 182 — Compatível com React 18)
  import { forwardRef, useRef, useImperativeHandle } from 'react';

  export const SomeComponent = forwardRef(function SomeComponent(props, ref) {
    const localInputRef = useRef(null);

    // Expõe ao Pai APENAS o método `validate()`, encapsulando o DOM interno!
    useImperativeHandle(ref, () => ({
      validate() {
        if (localInputRef.current.value.length > 3) {
          localInputRef.current.value = '';
        }
      },
      focus() {
        localInputRef.current.focus();
      },
    }));

    return (
      <div>
        <p>Insira no máximo 3 caracteres:</p>
        <input type="text" ref={localInputRef} />
      </div>
    );
  });
  ```
- **Nota Oficial sobre o React 19 (`ref` como prop comum):** A partir do **React 19**, não é mais necessário envolver o componente em `forwardRef` — você pode receber `ref` diretamente na desestruturação de props: `export function SomeComponent({ ref, ...props }) { useImperativeHandle(ref, () => ({ ... })); }`. O `forwardRef` foi mantido por retrocompatibilidade em bases React 18.

---

## 6. Custom Hooks (`usePrevious`), React DevTools e `useDebugValue` (Aulas 183 a 186)

### 6.1 Criando o Custom Hook `usePrevious` + `useDebugValue` (Aulas 183–185)
Um clássico da documentação do React e da Seção 11 é o Custom Hook **`usePrevious(value)`**, que armazena o valor que uma variável tinha na **renderização anterior** combinando `useRef` + `useEffect`, e utiliza **`useDebugValue`** para exibir um rótulo legível no **React Developer Tools** (extensão do Chrome/Firefox):

```javascript
// src/hooks/usePrevious.js (Aulas 183–185 — Custom Hook + useDebugValue)
import { useEffect, useRef, useDebugValue } from 'react';

export function usePrevious(value) {
  const ref = useRef();

  // useDebugValue exibe informações úteis exclusivamente na aba Components do React DevTools.
  // Aceita um 2º argumento formatador lazy (só executa quando o DevTools está aberto inspecionando!).
  useDebugValue('--- CUSTOM HOOK usePrevious ---');
  useDebugValue(value, (currentVal) => `O valor anterior guardado é: ${ref.current} (atual: ${currentVal})`);

  useEffect(() => {
    // Como useEffect roda APÓS o render, na linha `return ref.current` abaixo ainda devolvemos
    // o valor do render anterior; só depois do paint atualizamos `ref.current` para o próximo render!
    ref.current = value;
  }, [value]);

  return ref.current;
}
```

> **Atenção:** `useDebugValue` só faz sentido dentro de **Custom Hooks** (reutilizáveis ou bibliotecas). Não adicione em todo Custom Hook trivial; use-o principalmente quando o hook gerencia estado interno complexo e passe a **função formatadora** como 2º argumento (`useDebugValue(val, formatFn)`) para não gastar CPU formatando strings quando o DevTools estiver fechado.

---

## 7. Tabela Comparativa Completa de Todos os Hooks da Seção 11

| Hook | Categoria | Dispara Re-render? | Quando Executa / Retorno | Caso de Uso Principal |
| :--- | :--- | :--- | :--- | :--- |
| **`useState`** | Estado | **Sim** (ao chamar `setState`) | `[value, setValue]` | Estado local simples e independente |
| **`useReducer`** | Estado | **Sim** (ao chamar `dispatch`) | `[state, dispatch]` | Estado complexo, múltiplas ações (`switch/case`), regras puras testáveis |
| **`useEffect`** | Efeito Colateral | Não (exceto se chamar `setState` dentro) | **Após** o Browser Paint (assíncrono) | Fetch de API, timers, listeners, `localStorage`, sincronização externa |
| **`useLayoutEffect`** | Efeito Colateral | Não (bloqueia o paint se chamar `setState`) | **Antes** do Browser Paint (síncrono) | Medir DOM (`getBoundingClientRect`) e evitar flicker em tooltips/popovers |
| **`useContext`** | Contexto | **Sim** (quando `value` do Provider muda) | Valor atual do `Context` | Ler dados globais (Tema, Auth, Idioma) sem Prop Drilling |
| **`useRef`** | Referência | **Não** | `{ current: initialValue }` | Acessar elementos DOM (`focus()`) ou guardar valores mutáveis sem re-render |
| **`useCallback`** | Performance | Não | Mesma **referência de função** em cache | Estabilizar callbacks passados para filhos com `React.memo` ou deps de `useEffect` |
| **`useMemo`** | Performance | Não | Mesmo **resultado calculado** em cache | Evitar cálculos pesados ou estabilizar objetos/arrays de referência |
| **`useImperativeHandle`** | Referência Avançada | Não | Personaliza o objeto exposto na `ref` | Expor API imperativa controlada (`validate()`, `focus()`) de um componente filho |
| **`useDebugValue`** | Depuração | Não | `void` (exibido só no React DevTools) | Rotular estado interno de Custom Hooks complexos no React DevTools |

---

## 8. Armadilhas Clássicas dos Hooks e Ideias para Laboratório Prático (Aula 186)

### 8.1 Armadilhas Clássicas (Checklist de Revisão)
1. **Stale Closure (Fechamento Obsoleto):** Um `setInterval` dentro de `useEffect(..., [])` faz `setCount(count + 1)` e o contador trava eternamente em `1`, pois `count` ficou congelado em `0` na closure do 1º render. **Correção:** usar *functional update* `setCount((c) => c + 1)`.
2. **Mentir nas Dependências do `useEffect`:** Omitir variáveis usadas dentro do efeito para "calar" o linter (`eslint-disable-next-line react-hooks/exhaustive-deps`) cria bugs silenciosos de dados desatualizados. Se o efeito dispara demais, estabilize a função com `useCallback`, mova a lógica para dentro do efeito ou use *functional update*.
3. **Loop Infinito no `useEffect`:** Chamar `setState` incondicionalmente dentro de um `useEffect` sem array de dependências (ou passando um objeto/array literal recriado a cada render no array de dependências).
4. **Over-Memoization:** Envolver todo cálculo simples em `useMemo` e toda função em `useCallback` sem medir gargalo no React DevTools Profiler.

### 8.2 Ideia de Laboratório Prático da Seção 11 — *"Hooks Playground Interativo"*
Construir uma página única de laboratório com 4 painéis práticos:
1. **Painel `useReducer` + `usePrevious`:** Carrinho/To-Do com ações `ADD`, `TOGGLE`, `DELETE` e `UNDO` (usando `usePrevious` para exibir o histórico imediato e inspecionar `useDebugValue` no React DevTools);
2. **Painel `useEffect` + Cleanup:** Cronômetro com `setInterval` e botão de montar/desmontar comprovando zero vazamento de timers no console sob `<StrictMode>`;
3. **Painel `useMemo` + `useCallback` + `React.memo`:** Filtro instantâneo de uma lista grande com contador de renders via `useRef` exibindo que alternar um contador não relacionado não re-renderiza a lista filha;
4. **Painel `useImperativeHandle` + `useLayoutEffect`:** Campo de input customizado que expõe `focusAndClear()` ao componente Pai + caixa de texto que mede sua própria largura real via `useLayoutEffect` antes da pintura.

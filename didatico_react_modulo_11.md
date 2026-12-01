# React Frontend — Módulo 11 (`react-modulo-11`): 11. Guia Completo dos Hooks do React — Arquitetura Interna, Ciclo de Vida, Performance e Custom Hooks (Seção 11 — Aulas 167 a 186)

> **Referência de Formatação para o Antigravity Design:** Este documento segue exatamente o padrão didático de **documentação para estudo** estabelecido em `modules/react-modulo-01.html`, `modules/react-modulo-02.html` e nos módulos 3 a 10, contendo o identificador de módulo `react-modulo-11`, as 6 âncoras oficiais (`#react11-regras-usestate-usereducer`, `#react11-useeffect-cleanup`, `#react11-usecontext-useref`, `#react11-performance-hooks`, `#react11-layout-imperative-debug`, `#react11-lab`), explicações conceituais aprofundadas sobre a arquitetura interna do React, matriz comparativa completa dos 10 Hooks, blocos de código JSX comentados e callouts `.callout-alerta` e `.callout-dica`.

---

<span class="anchor" id="react-modulo-11"></span>
# 11. Guia Completo dos Hooks do React

---

<span class="anchor-h2" id="react11-regras-usestate-usereducer"></span>
## 1. Regras dos Hooks, `useState` Avançado e `useReducer` com Actions (Aulas 167 a 171)

Nos módulos anteriores você já utilizou Hooks no dia a dia (`useState`, `useEffect`, `useRef`, `useContext`, `useReducer`). Agora, na **Seção 11**, damos um salto de nível: vamos compreender **como os Hooks funcionam por baixo dos panos** no motor do React (*React Fiber*), dominar todos os **10 Hooks fundamentais da biblioteca**, aprender quando **otimizar performance** (e quando **não** otimizar!) e eliminar de vez os bugs mais traiçoeiros da carreira React (*stale closures*, loops infinitos, *memory leaks* e *over-memoization*).

### 1.1 Por Que Existem as 2 Regras dos Hooks? (Arquitetura Interna no React Fiber)

Muita gente decora as "Regras dos Hooks" sem entender o motivo técnico real por trás delas. Entender o modelo mental interno torna a regra impossível de esquecer:

Internamente, o React **não identifica seus Hooks pelo nome da variável** (`const [email, setEmail] = useState('')`). Quando o JavaScript executa sua função de componente, o React vê apenas chamadas sequenciais a funções (`useState`, `useState`, `useEffect`, `useRef`). Para saber qual estado pertence a qual chamada entre uma renderização e outra, o React armazena os estados em uma **lista ligada ordenada (Linked List)** dentro do nó **Fiber** daquele componente:

```text
Render 1 (Montagem):
  Posição 0 → useState('')          // Célula 0: email = ''
  Posição 1 → useState(true)        // Célula 1: isOpen = true
  Posição 2 → useEffect(syncTitle)  // Célula 2: efeito do título

Render 2 (CORROMPIDO — se alguém colocou a Posição 0 dentro de um `if (false)`):
  Posição 0 → PULADA!
  Posição 1 → useState(true)        // ❌ Lê a Célula 0 (email = '') em vez de `isOpen`!
  Posição 2 → useEffect(syncTitle)  // ❌ Lê a Célula 1 (boolean) como se fosse efeito → CRASH!
```

É exatamente por causa dessa lista ligada indexada pela **ordem de execução** que existem as **2 Regras Invioláveis dos Hooks**:

1. **Regra 1 — Chame Hooks apenas no nível superior (*Top-Level Only*):** Nunca invoque Hooks dentro de condicionais (`if/else`), laços (`for`, `while`, `.map()`), callbacks de eventos (`onClick`) ou **após um `return` condicional precoce** (ex.: `if (loading) return <p>Carregando...</p>; useEffect(...)`).
2. **Regra 2 — Chame Hooks apenas em funções React:** Invoque Hooks exclusivamente dentro de **Componentes Funcionais React** (PascalCase) ou dentro de **Custom Hooks** (funções cujo nome começa obrigatoriamente com `use`, como `usePrevious` ou `useFetch`). Nunca chame Hooks em funções utilitárias JavaScript comuns.

<div class="callout-alerta">
  <p><strong>⚠️ Armadilha Clássica — Early Return Antes de um Hook:</strong> Um erro muito comum é escrever <code>if (!user) return &lt;Navigate to="/login" /&gt;;</code> na linha 10 do componente e declarar um <code>useEffect</code> ou <code>useMemo</code> na linha 15. Quando <code>user</code> mudar de <code>null</code> para um objeto válido, o número de Hooks executados muda entre renders e o React dispara o erro fatal: <em>"Rendered more hooks than during the previous render"</em>. <strong>Sempre declare TODOS os Hooks no topo absoluto do componente</strong> antes de qualquer <code>return</code> condicional!</p>
</div>

### 1.2 `useState` Avançado: Snapshots, Automatic Batching e Lazy Initializer (Aulas 168 e 169)

Um `useState` guarda um valor persistente entre renderizações e retorna a tupla `[valorAtual, funcaoSetter]`. Ao dominar três comportamentos internos do `useState`, você evita 90% dos bugs de estado assíncrono:

1. **Estado como *Snapshot* + Functional Updates (`prev => ...`):** Em uma mesma renderização, a variável de estado é uma constante congelada (*snapshot*). Chamar `setCount(count + 1)` três vezes seguidas lê o mesmo `count` (ex.: `0 + 1`, `0 + 1`, `0 + 1`), resultando em `1` em vez de `3`. Usando a forma funcional **`setCount((prev) => prev + 1)`**, o React enfileira cada função na fila de atualizações e entrega o valor mais recente para a próxima, resultando corretamente em `3`.
2. **Automatic Batching (React 18+):** Quando você chama múltiplos `setState` dentro do mesmo evento — e, a partir do React 18, também dentro de `setTimeout`, Promises (`fetch().then()`) e event listeners nativos — o React **agrupa (faz batch) todas as atualizações em um único re-render** no final do bloco, evitando repinturas desnecessárias.
3. **Lazy Initializer (`useState(() => ...)`):** Se o estado inicial depende de algo custoso (ler `localStorage.getItem(...)` e fazer `JSON.parse()`, ou gerar uma lista grande), passar `useState(loadFromStorage())` executa `loadFromStorage()` em **toda re-renderização** (e descarta o retorno depois da primeira!). Passando a **referência da função** — `useState(() => loadFromStorage())` — o React a executa **somente uma vez**, na montagem inicial.

```jsx
// Exemplo avançado de useState: Lazy Initializer + Automatic Batching + Functional Update
import { useState } from 'react';

function loadSavedCount() {
  console.log('Lendo localStorage (só executa 1x na montagem!)');
  const saved = localStorage.getItem('lab_counter');
  return saved ? Number(saved) : 0;
}

export function AdvancedUseStateDemo() {
  // ✅ Lazy Initializer: passa a função, NÃO `loadSavedCount()`
  const [count, setCount] = useState(() => loadSavedCount());
  const [lastUpdated, setLastUpdated] = useState('Nunca');

  const handleTripleIncrement = () => {
    // ✅ Functional Updates: enfileira +1, +1, +1 corretamente (soma +3!)
    // ✅ Automatic Batching: esses 4 setters disparam APENAS 1 único re-render!
    setCount((prev) => prev + 1);
    setCount((prev) => prev + 1);
    setCount((prev) => prev + 1);
    setLastUpdated(new Date().toLocaleTimeString('pt-BR'));
  };

  return (
    <div>
      <p>Contador: <strong>{count}</strong> (última atualização: {lastUpdated})</p>
      <button onClick={handleTripleIncrement}>Somar +3 (Batching)</button>
    </div>
  );
}
```

### 1.3 `useReducer`: Estado Complexo, Reducers Puros e Ações (`type` + `payload`) (Aulas 170 e 171)

Enquanto o `useState` altera o estado diretamente via `setValue(novoValor)`, o **`useReducer`** centraliza **todas as regras de transição de estado** em uma única função pura chamada **reducer**:

```jsx
const [state, dispatch] = useReducer(reducerFn, initialState, initFn?);
```

- **`reducerFn(state, action)`:** Deve ser uma função JavaScript **100% pura** — para o mesmo `state` e a mesma `action`, deve sempre retornar exatamente o mesmo próximo estado, sem mutar `state` diretamente (nada de `state.push(...)`), sem chamar APIs e sem usar `Math.random()` ou `Date.now()` dentro dela (gere IDs/timestamps *antes* de chamar `dispatch` e envie no `payload`).
- **`dispatch(action)`:** Função estável (nunca muda de referência entre renders — o React garante!) usada para "despachar" a intenção do usuário no formato convencional `{ type: 'NOME_DA_ACAO', payload: dados }`.

```jsx
// Aulas 170–171: Gerenciador de Tarefas com useReducer (type + payload)
import { useReducer, useState } from 'react';

const initialTasks = [
  { id: 1, text: 'Dominar o ciclo de vida do useEffect', done: false },
  { id: 2, text: 'Aprender quando usar useReducer vs useState', done: true },
];

// Função pura: pode até ser exportada e testada unitariamente sem montar React!
function taskReducer(state, action) {
  switch (action.type) {
    case 'ADD':
      return [
        ...state,
        { id: action.payload.id, text: action.payload.text, done: false },
      ];

    case 'TOGGLE':
      return state.map((task) =>
        task.id === action.payload ? { ...task, done: !task.done } : task
      );

    case 'DELETE':
      return state.filter((task) => task.id !== action.payload);

    case 'CLEAR_COMPLETED':
      return state.filter((task) => !task.done);

    default:
      // Boa prática: retornar o estado atual (ou lançar erro em dev) para ações desconhecidas
      return state;
  }
}

export function HookUseReducerDemo() {
  const [taskText, setTaskText] = useState('');
  const [tasks, dispatchTasks] = useReducer(taskReducer, initialTasks);

  const handleSubmit = (e) => {
    e.preventDefault();
    const cleaned = taskText.trim();
    if (!cleaned) return;

    // ID gerado fora do reducer para manter `taskReducer` 100% puro e previsível
    dispatchTasks({
      type: 'ADD',
      payload: { id: Date.now(), text: cleaned },
    });

    setTaskText('');
  };

  return (
    <section>
      <form onSubmit={handleSubmit}>
        <input
          type="text"
          value={taskText}
          onChange={(e) => setTaskText(e.target.value)}
          placeholder="Nova tarefa..."
        />
        <button type="submit">Adicionar</button>
        <button
          type="button"
          onClick={() => dispatchTasks({ type: 'CLEAR_COMPLETED' })}
        >
          Limpar Concluídas
        </button>
      </form>

      <ul>
        {tasks.map((task) => (
          <li
            key={task.id}
            style={{ textDecoration: task.done ? 'line-through' : 'none', cursor: 'pointer' }}
            onClick={() => dispatchTasks({ type: 'TOGGLE', payload: task.id })}
            onDoubleClick={() => dispatchTasks({ type: 'DELETE', payload: task.id })}
            title="Clique para marcar/desmarcar | Duplo clique para excluir"
          >
            {task.text}
          </li>
        ))}
      </ul>
    </section>
  );
}
```

### 1.4 Tabela Comparativa: Quando Escolher `useState` vs. `useReducer`?

| Critério | `useState` | `useReducer` |
| :--- | :--- | :--- |
| **Formato do dado** | Primitivos simples (`string`, `number`, `boolean`) ou objetos pequenos independentes | Objetos/arrays complexos com vários subcampos que mudam juntos (`loading`, `data`, `error`) |
| **Quantidade de transições** | 1 ou 2 formas simples de alterar o valor | Múltiplas operações de negócio (`ADD`, `TOGGLE`, `DELETE`, `RESET`, `SORT`) |
| **Legibilidade** | Conciso e direto no próprio handler | Desacopla **"o que aconteceu"** (`dispatch({ type })`) de **"como o estado muda"** (`reducer`) |
| **Testabilidade** | Requer testar o componente inteiro renderizado | A função `reducer(state, action)` é JS puro — testável em milissegundos com Vitest/Jest |
| **Estabilidade do setter** | `setState` tem referência estável | `dispatch` tem referência estável (excelente para passar via Context ou filhos com `React.memo`) |

---

<span class="anchor-h2" id="react11-useeffect-cleanup"></span>
## 2. `useEffect`: Dependências, Cleanup contra Memory Leaks e `StrictMode` (Aulas 172 a 175)

Componentes React devem ser **puros durante a renderização**: recebem `props` e `state` e devolvem JSX. Tudo o que "escapa" do mundo puro do React para conversar com **sistemas externos** — chamadas HTTP (`fetch`), temporizadores (`setInterval`/`setTimeout`), ouvintes do navegador (`window.addEventListener`), WebSockets, Firestore (`onSnapshot`), manipulação direta de `document.title` ou `localStorage` — é um **Efeito Colateral (*Side Effect*)** e pertence ao **`useEffect`**.

### 2.1 Os 3 Modos do Array de Dependências do `useEffect`

O comportamento do `useEffect` é controlado pelo seu segundo argumento (o array de dependências), onde o React compara cada item entre renders usando **`Object.is(prevDep, nextDep)`**:

| Sintaxe | Quando Executa? | Caso de Uso Real |
| :--- | :--- | :--- |
| **`useEffect(fn)`** *(sem array)* | Após a montagem **e após TODOS os re-renders** do componente | Raro em produção (ex.: telemetria/contador de renders com `useRef`). **Perigoso** se chamar `setState` dentro! |
| **`useEffect(fn, [])`** *(array vazio)* | **Apenas 1 vez** após a montagem inicial (*Mount*) | Fetch inicial de dados estáticos, conectar WebSocket/Firebase Auth, registrar listeners globais (`keydown`, `resize`) |
| **`useEffect(fn, [a, b])`** *(com dependências)* | Na montagem inicial **e sempre que `a` ou `b` mudarem** | Buscar produto ao mudar `:id` da URL, refazer busca ao mudar `query`, sincronizar tema no `localStorage` |

### 2.2 Função de Cleanup Contra *Memory Leaks* (Aula 175)

Sempre que um efeito inicia um processo que continua vivo em segundo plano (timer, listener de janela, requisição HTTP lenta ou assinatura de banco de dados), ele **precisa retornar uma função de limpeza (*cleanup*)**:

```text
Fluxo do Cleanup no React:
  1. Dependência muda:  [Cleanup do efeito ANTERIOR] ──► [Executa NOVO efeito]
  2. Componente desmonta (usuário muda de rota): [Cleanup do último efeito]
```

Veja dois padrões obrigatórios de produção: cancelando **timers** (`clearTimeout`/`clearInterval`) e cancelando **requisições HTTP obsoletas** com `AbortController` (prevenindo *Race Conditions* quando o usuário digita rápido ou troca de página):

```jsx
// Aula 175: Cleanup obrigatório de Timer + Cleanup de Fetch com AbortController
import { useEffect, useState } from 'react';

export function UserProfileWatcher({ userId }) {
  const [profile, setProfile] = useState(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  // Exemplo 1: Cleanup de setInterval (sem isso, cada troca de rota acumula timers fantasmas!)
  useEffect(() => {
    const intervalId = setInterval(() => {
      // ✅ Functional update evita Stale Closure!
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);

    // Cleanup: cancela o intervalo ao desmontar o componente
    return () => {
      clearInterval(intervalId);
    };
  }, []);

  // Exemplo 2: Cleanup de requisição HTTP com AbortController (evita Race Condition!)
  useEffect(() => {
    const controller = new AbortController();

    async function loadUser() {
      try {
        const res = await fetch(`https://jsonplaceholder.typicode.com/users/${userId}`, {
          signal: controller.signal,
        });
        const data = await res.json();
        setProfile(data);
      } catch (err) {
        // Ignora erro intencional de cancelamento quando userId muda antes da resposta chegar
        if (err.name !== 'AbortError') {
          console.error('Erro ao buscar usuário:', err);
        }
      }
    }

    loadUser();

    // Se `userId` mudar de 1 para 2 antes da resposta de 1 chegar, aborta a requisição antiga!
    return () => controller.abort();
  }, [userId]);

  return (
    <div>
      <p>Tempo nesta tela: {elapsedSeconds}s</p>
      <p>Usuário ativo: {profile ? profile.name : 'Carregando...'}</p>
    </div>
  );
}
```

### 2.3 Por Que o `useEffect` Roda DUAS VEZES em Desenvolvimento? (`<React.StrictMode>`)

Se você colocou um `console.log` dentro de um `useEffect(..., [])` no React 18/19 rodando `npm run dev` e viu a mensagem aparecer **duas vezes**, calma: **isso não é um bug!**

Em modo de desenvolvimento (`StrictMode` ativo no `main.jsx`), o React executa intencionalmente um ciclo extra de verificação de resiliência:

```text
[StrictMode em DEV]
  Mount ──► Executa Effect #1 ──► Executa Cleanup #1 ──► Remount ──► Executa Effect #2
```

- **Objetivo do React:** Expor imediatamente, ainda no computador do desenvolvedor, se o seu efeito **esqueceu de implementar o cleanup** (ex.: se abriu 2 conexões WebSocket, registrou 2 ouvintes de teclado duplicados ou deixou 2 timers rodando simultaneamente).
- **Em produção (`npm run build`):** O `<StrictMode>` é automaticamente removido e o efeito executa **apenas 1 vez**.

<div class="callout-alerta">
  <p><strong>⚠️ 3 Armadilhas Fatais do <code>useEffect</code> (Stale Closures, Loops Infinitos e Dependências Faltantes):</strong></p>
  <ul>
    <li><strong>1. Stale Closure (Fechamento Obsoleto):</strong> Escrever <code>setInterval(() =&gt; setCount(count + 1), 1000)</code> dentro de <code>useEffect(..., [])</code> faz o contador travar eternamente em <code>1</code>, porque a função capturou <code>count = 0</code> do 1º render! <strong>Solução:</strong> use sempre <em>functional update</em> <code>setCount((prev) =&gt; prev + 1)</code>.</li>
    <li><strong>2. Loop Infinito:</strong> Chamar <code>setState</code> incondicionalmente dentro de um <code>useEffect</code> <strong>sem array de dependências</strong>, ou colocar no array um objeto/array literal recriado a cada render (ex.: <code>const filters = { active: true }; useEffect(..., [filters])</code> — como <code>{} !== {}</code> em JS, dispara em loop infinito!).</li>
    <li><strong>3. Mentir nas Dependências (<code>eslint-disable-next-line react-hooks/exhaustive-deps</code>):</strong> Silenciar o linter omitindo variáveis realmente lidas dentro do efeito gera bugs silenciosos de dados desatualizados. Se o efeito está disparando demais, a correção real é mover a função para dentro do efeito, usar <code>useCallback</code>/<code>useMemo</code> ou usar <em>functional update</em> — nunca esconder dependências!</li>
  </ul>
</div>

<div class="callout-dica">
  <p><strong>💡 Regra de Ouro da <code>react.dev</code> — Você Talvez Não Precise de um <code>useEffect</code>:</strong> Nunca use <code>useEffect</code> apenas para calcular um valor derivado de outro estado ou prop (ex.: <code>fullName = firstName + ' ' + lastName</code> ou filtrar uma lista). Calcule diretamente durante o corpo do render (ou com <code>useMemo</code> se o cálculo for realmente pesado). Isso elimina um ciclo inteiro de re-renderização extra e deixa o código muito mais simples!</p>
</div>

---

<span class="anchor-h2" id="react11-usecontext-useref"></span>
## 3. `useContext` e `useRef`: Valores Mutáveis vs. Acesso ao DOM (Aulas 176 a 178)

### 3.1 `useContext`: Revisão de Boas Práticas (Aula 176)

Como vimos em detalhes no Módulo 9, o `useContext(MeuContexto)` permite que qualquer componente na árvore leia dados globais (Tema, Autenticação, Idioma, Carrinho) do `<MeuContexto.Provider>` mais próximo acima dele, eliminando o *Prop Drilling*.

Três regras práticas de produção ao combinar `useContext` com os demais Hooks deste módulo:
1. **Sempre encapsule em um Custom Hook** (`useTheme()`, `useAuth()`) com validação de segurança (`if (!context) throw new Error('useTheme deve ser usado dentro de ThemeProvider')`).
2. **Memoize o objeto `value` do Provider com `useMemo`** (Seção 4 abaixo) para evitar que todos os consumidores re-renderizem à toa quando o componente Pai do Provider atualizar um estado não relacionado.
3. **Atenção ao re-render:** Todo componente que chama `useContext` **re-renderiza automaticamente** sempre que a referência do `value` do Provider muda — portanto, evite colocar estados que mudam a cada tecla digitada em um contexto gigante compartilhado pela aplicação inteira.

### 3.2 `useRef`: A "Caixa Mutável" Que Não Dispara Re-render (Aulas 177 e 178)

Ao chamar `const myRef = useRef(initialValue)`, o React cria um objeto JavaScript simples **`{ current: initialValue }`** e entrega **exatamente a mesma referência de objeto** em todas as renderizações seguintes do componente.

A grande diferença arquitetural em relação ao `useState`:
> **Alterar `myRef.current = novoValor` é síncrono e NÃO dispara re-renderização do componente!**

Por isso, o `useRef` possui **2 casos de uso bem definidos** na prática profissional:

#### Caso 1 — Persistir Valores Mutáveis Sem Re-render (Aula 177)
Perfeito para dados que o componente precisa "lembrar" entre renderizações, mas que **não precisam redesenhar a tela** quando mudam:
- Contar quantas vezes um componente renderizou (para auditoria de performance — fazer isso com `useState` causaria um loop infinito!);
- Armazenar o ID de um `setInterval` / `setTimeout` para cancelá-lo em um botão "Pausar";
- Guardar o valor anterior de um estado (`usePrevious`, que construiremos na Seção 5);
- Guardar flags de controle assíncrono (`isCancelledRef`, como fizemos no MiniBlog).

#### Caso 2 — Acesso Imperativo a Elementos Reais do DOM (Aula 178)
Quando vinculamos a ref à prop especial `ref` de uma tag HTML nativa (`<input ref={inputRef} />`), o React preenche `inputRef.current` com o **nó DOM real do navegador** após o *commit*, liberando APIs imperativas nativas:
- Dar foco em campos de formulário (`inputRef.current.focus()`);
- Rolar suavemente até uma seção (`sectionRef.current.scrollIntoView({ behavior: 'smooth' })`);
- Controlar mídia (`videoRef.current.play()` / `.pause()`);
- Medir dimensões e coordenadas na tela (`boxRef.current.getBoundingClientRect()`).

```jsx
// Aulas 177 e 178: Os 2 casos de uso do useRef no mesmo componente
import { useEffect, useRef, useState } from 'react';

export function HookUseRefDemo() {
  // Caso 1: Contador de renderizações (mutar `.current` NÃO causa loop infinito!)
  const renderCountRef = useRef(0);

  // Caso 2: Referência direta ao elemento <input> real no DOM
  const inputRef = useRef(null);

  const [text, setText] = useState('');
  const [messages, setMessages] = useState([]);

  // Atualiza o contador após cada render (NÃO durante o corpo do render!)
  useEffect(() => {
    renderCountRef.current += 1;
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!text.trim()) {
      // Acesso imperativo ao DOM: devolve o foco ao campo vazio
      inputRef.current?.focus();
      return;
    }

    setMessages((prev) => [...prev, text.trim()]);
    setText('');

    // Mantém o cursor no input para digitação contínua rápida
    inputRef.current?.focus();
  };

  return (
    <section>
      {/* Nota: ler `renderCountRef.current` aqui exibe o valor conhecido no momento do render */}
      <p>Mensagens enviadas: {messages.length}</p>

      <form onSubmit={handleSubmit}>
        <input
          ref={inputRef}
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Digite uma nota e aperte Enter..."
        />
        <button type="submit">Enviar</button>
      </form>

      <button
        type="button"
        onClick={() => alert(`Este componente já renderizou ${renderCountRef.current} vezes!`)}
      >
        Inspecionar total de renders (via useRef)
      </button>
    </section>
  );
}
```

### 3.3 Tabela Comparativa: `useState` vs. `useRef`

| Característica | `useState` | `useRef` |
| :--- | :--- | :--- |
| **Retorno** | `[value, setValue]` | `{ current: initialValue }` |
| **Alterar o valor dispara re-render?** | **Sim** (agenda nova renderização na fila) | **Não** (mutação silenciosa em memória) |
| **Mutabilidade** | **Imutável** (sempre crie um novo valor/referência via `setValue`) | **Mutável** (`ref.current = novoValor` direto) |
| **Momento da atualização** | Assíncrona/agendada (valor atual muda no próximo render) | **Imediata/Síncrona** (já visível na linha seguinte) |
| **Pode ser lido no JSX?** | **Sim** — é a fonte da verdade da interface visual | **Evite** — use apenas em efeitos e handlers de eventos |

<div class="callout-alerta">
  <p><strong>⚠️ Regra Oficial da <code>react.dev</code> — Não Leia nem Escreva <code>ref.current</code> Durante o Render:</strong> Fazer <code>renderCountRef.current += 1</code> solto no corpo do componente (fora de <code>useEffect</code> ou de um handler <code>onClick</code>) viola a pureza da renderização — sob <code>&lt;StrictMode&gt;</code> ou recursos concorrentes do React 18/19, o valor ficará duplicado ou inconsistente. Sempre manipule <code>ref.current</code> dentro de <code>useEffect</code>, <code>useLayoutEffect</code> ou handlers de eventos!</p>
</div>

---

<span class="anchor-h2" id="react11-performance-hooks"></span>
## 4. Otimização com `useCallback`, `useMemo` e `React.memo` (Aulas 179 e 180)

Antes de aprender a usar `useCallback` e `useMemo`, você precisa entender um conceito fundamental do JavaScript: **Igualdade Referencial**.

Em JavaScript, primitivos são comparados por **valor**, enquanto objetos, arrays e funções são comparados por **endereço de memória (referência)**:

```javascript
// Primitivos → comparação por VALOR
5 === 5               // true
'react' === 'react'   // true

// Objetos, Arrays e Funções → comparação por REFERÊNCIA DE MEMÓRIA
({ a: 1 } === { a: 1 })           // false!
(['a', 'b'] === ['a', 'b'])       // false!
((() => {}) === (() => {}))       // false!
```

Quando um componente Pai re-renderiza, **todas as funções, objetos e arrays declarados dentro do corpo dele são recriados com novos endereços de memória**. Na maioria das telas isso custa microssegundos e não é problema algum. Porém, torna-se gargalo em **3 cenários específicos**:
1. Você passa uma função ou objeto como prop para um **componente Filho pesado envolvido em `React.memo`** (que pula re-renders se as props forem iguais via `Object.is`);
2. Você passa uma função, array ou objeto no **array de dependências de um `useEffect`** (causando disparos desnecessários ou loops infinitos);
3. Você executa um **cálculo CPU-bound caro** (ex.: filtrar e ordenar 10.000 registros) dentro do render toda vez que um estado não relacionado muda.

### 4.1 `useCallback` + `React.memo`: Estabilizando Referências de Funções (Aula 179)

- **`React.memo(Componente)`:** Envolve um componente Filho para que o React **pule sua re-renderização** se todas as props recebidas tiverem exatamente a mesma referência (`Object.is`) do render anterior.
- **`useCallback(fn, [deps])`:** Guarda a **própria definição da função** em cache e devolve o **mesmo endereço de memória** enquanto nenhuma dependência de `[deps]` mudar.

> Repare que `useCallback` sozinho (sem `React.memo` no Filho ou sem `fn` como dependência de um `useEffect`) **não impede** o Filho de re-renderizar! Os dois trabalham em dupla.

```jsx
// Aula 179: Dupla de performance `React.memo` + `useCallback`
import { memo, useCallback, useEffect, useState } from 'react';

// React.memo: só re-renderiza <List /> se a referência da prop `getItems` mudar!
const List = memo(function List({ getItems }) {
  const [myItems, setMyItems] = useState([]);

  useEffect(() => {
    console.log('📦 [List] Buscando itens no banco de dados...');
    setMyItems(getItems());
  }, [getItems]);

  return (
    <ul>
      {myItems.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
});

export function HookUseCallbackDemo() {
  const [counter, setCounter] = useState(0);
  const [category, setCategory] = useState('frontend');

  // ✅ Sem useCallback, clicar no botão `counter + 1` recriaria `getItemsFromDatabase`
  // e dispararia o useEffect de <List /> (e uma chamada de API!) sem necessidade!
  // ✅ Com useCallback([category]), a função só muda de referência quando `category` mudar.
  const getItemsFromDatabase = useCallback(() => {
    if (category === 'frontend') return ['React', 'Vite', 'TypeScript'];
    return ['Node.js', 'PostgreSQL', 'Redis'];
  }, [category]);

  return (
    <section>
      <p>Contador independente: <strong>{counter}</strong></p>
      <button onClick={() => setCounter((prev) => prev + 1)}>
        Incrementar Contador (NÃO re-renderiza &lt;List /&gt;)
      </button>

      <button
        onClick={() => setCategory((c) => (c === 'frontend' ? 'backend' : 'frontend'))}
      >
        Trocar Categoria ({category})
      </button>

      <List getItems={getItemsFromDatabase} />
    </section>
  );
}
```

### 4.2 `useMemo`: Cacheando Valores Calculados e Estabilizando Arrays/Objetos (Aula 180)

Enquanto `useCallback(fn, deps)` retorna a **função em si** sem executá-la, **`useMemo(() => calculo(), deps)` executa a função e retorna o resultado calculado em cache** enquanto `deps` não mudarem.

*(Curiosidade técnica da especificação: `useCallback(fn, deps)` é literalmente equivalente a `useMemo(() => fn, deps)`!)*

Os dois grandes casos de uso do `useMemo`:

```jsx
// Aula 180: (1) Estabilizar referência de Array para useEffect e (2) Cachear filtro pesado
import { useEffect, useMemo, useState } from 'react';

// Simula catálogo grande com 5.000 itens
const CATALOG = Array.from({ length: 5000 }, (_, i) => ({
  id: i + 1,
  name: `Componente React #${i + 1}`,
  premium: i % 100 === 0,
}));

export function HookUseMemoDemo() {
  const [search, setSearch] = useState('');
  const [darkMode, setDarkMode] = useState(false);

  // Caso 1: Estabilizando a referência de um array literal usado em `useEffect`
  // Sem useMemo, ['0', '100', '200'] teria nova referência a cada tecla e dispararia o efeito sempre!
  const premiumNumbers = useMemo(() => ['0', '100', '200'], []);

  useEffect(() => {
    console.log('💎 Lista premiumNumbers inicializada/alterada:', premiumNumbers);
  }, [premiumNumbers]);

  // Caso 2: Evitando refiltrar 5.000 itens quando apenas `darkMode` alternar!
  const filteredCatalog = useMemo(() => {
    console.log('🔍 Recalculando filtro sobre 5.000 itens...');
    const normalized = search.trim().toLowerCase();
    return CATALOG.filter((item) =>
      item.name.toLowerCase().includes(normalized)
    );
  }, [search]); // Só recalcula quando `search` mudar!

  return (
    <section
      style={{
        background: darkMode ? '#1e293b' : '#f8fafc',
        color: darkMode ? '#f8fafc' : '#0f172a',
        padding: '1rem',
      }}
    >
      <input
        type="text"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Filtrar entre 5.000 itens..."
      />

      {/* Alternar o tema NÃO dispara o recálculo de `filteredCatalog`! */}
      <button onClick={() => setDarkMode((prev) => !prev)}>
        Tema: {darkMode ? 'Escuro' : 'Claro'}
      </button>

      <p>Resultados encontrados: <strong>{filteredCatalog.length}</strong></p>
      <p>Números VIP: {premiumNumbers.join(', ')}</p>
    </section>
  );
}
```

### 4.3 Tabela Comparativa: `useCallback` vs. `useMemo` vs. `React.memo`

| Ferramenta | O Que Memoiza? | Tipo | Quando Usar? |
| :--- | :--- | :--- | :--- |
| **`useCallback(fn, deps)`** | A **própria função** (`fn`) | Hook | Passar callbacks para filhos com `React.memo`, ou estabilizar função usada nas deps de um `useEffect` |
| **`useMemo(() => val, deps)`** | O **valor retornado** (`val`) | Hook | Cálculos CPU-bound pesados (filtros/ordenações grandes), valor de `<Context.Provider value={...}>` ou objetos/arrays em deps de `useEffect` |
| **`React.memo(Component)`** | O **resultado renderizado** do componente | HOC (*Higher-Order Component*) | Componentes filhos pesados que recebem frequentemente as mesmas props quando o Pai re-renderiza |

<div class="callout-alerta">
  <p><strong>⚠️ Armadilha do <em>Over-Memoization</em> (Otimização Prematura):</strong> Envolver cálculos triviais (<code>useMemo(() =&gt; price * qty, [price, qty])</code>) ou handlers simples em tags HTML nativas (<code>&lt;button onClick={useCallback(...)}&gt;</code>) <strong>NÃO deixa seu app mais rápido — deixa mais lento!</strong> Cada <code>useMemo</code>/<code>useCallback</code> consome memória extra para guardar o cache anterior, retém closures antigas na RAM e obriga o React a percorrer e comparar arrays de dependência em todo render. <strong>Regra de Ouro:</strong> só memoize quando (a) medir lentidão real no <strong>React DevTools Profiler</strong>, (b) estabilizar props de filhos com <code>React.memo</code>, (c) estabilizar <code>value</code> de um <code>Context.Provider</code> ou (d) estabilizar uma dependência de <code>useEffect</code>.</p>
</div>

---

<span class="anchor-h2" id="react11-layout-imperative-debug"></span>
## 5. `useLayoutEffect`, `useImperativeHandle`, Custom Hooks e `useDebugValue` (Aulas 181 a 186)

Chegamos aos Hooks mais avançados da biblioteca — usados em **Design Systems**, bibliotecas de componentes reutilizáveis, tooltips precisos e ferramentas de depuração profissional.

### 5.1 `useLayoutEffect`: Antes do Browser Paint vs. `useEffect` (Aula 181)

A assinatura de `useLayoutEffect(setup, deps)` é **idêntica** à do `useEffect`. A única — e crucial — diferença é o **instante exato** em que o navegador executa o callback no pipeline de renderização:

```text
Pipeline de Renderização do React + Navegador:

  1. Render (JSX → Virtual DOM)
        │
        ▼
  2. Commit (React aplica alterações no DOM real)
        │
        ▼
  3. [ useLayoutEffect ]  ◄── SÍNCRONO! Bloqueia o navegador ANTES de pintar pixels
        │
        ▼
  4. Browser Paint (Pixels aparecem na tela para o usuário)
        │
        ▼
  5. [ useEffect ]        ◄── ASSÍNCRONO! Roda DEPOIS da tela já pintada (99% dos casos)
```

- **Quando usar `useEffect` (99% das vezes):** Chamadas HTTP, logs, timers, `localStorage`, sincronização externa. Como roda depois do *paint*, a interface responde instantaneamente.
- **Quando usar `useLayoutEffect` (1% — medição visual de layout):** Quando você precisa renderizar um elemento (ex.: um **Tooltip** ou **Popover**), medir imediatamente suas dimensões reais no DOM via `getBoundingClientRect()` e reposicioná-lo **antes que o usuário enxergue o primeiro frame** — evitando o famoso "pulo visual" (*layout flicker*).

```jsx
// Aula 181: Medindo largura real no DOM com useLayoutEffect antes da pintura na tela
import { useLayoutEffect, useRef, useState } from 'react';

export function MeasuredBanner({ text }) {
  const boxRef = useRef(null);
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });

  // Roda sincronamente ANTES do browser pintar: zero "piscada" de 0px → 420px!
  useLayoutEffect(() => {
    if (!boxRef.current) return;
    const { width, height } = boxRef.current.getBoundingClientRect();
    setDimensions({
      width: Math.round(width),
      height: Math.round(height),
    });
  }, [text]);

  return (
    <div>
      <div
        ref={boxRef}
        style={{ display: 'inline-block', padding: '12px 20px', border: '1px solid #38bdf8' }}
      >
        {text}
      </div>
      <p>
        Dimensão medida antes do paint: <strong>{dimensions.width}px × {dimensions.height}px</strong>
      </p>
    </div>
  );
}
```

<div class="callout-alerta">
  <p><strong>⚠️ Cuidado com Performance e SSR no <code>useLayoutEffect</code>:</strong> Porque o <code>useLayoutEffect</code> roda de forma <strong>síncrona bloqueando a pintura do navegador</strong>, qualquer código lento dentro dele congela a tela e prejudica diretamente Core Web Vitals como <strong>INP</strong> e <strong>LCP</strong>. Além disso, em aplicações com <strong>Server-Side Rendering (Next.js / Remix)</strong>, não existe DOM no servidor e o React emite um aviso se <code>useLayoutEffect</code> rodar no server. Prefira <code>useEffect</code> sempre que não houver medição geométrica real de layout!</p>
</div>

### 5.2 `useImperativeHandle` + `forwardRef` (e Evolução no React 19 — Aula 182)

Em React, o fluxo de dados padrão é **declarativo** (de cima para baixo via `props`). Mas às vezes um componente Pai precisa acionar um comando imperativo em um componente Filho encapsulado — por exemplo, chamar `validate()` ou `focusAndClear()` em um `<FancyInput />` customizado — **sem entregar ao Pai acesso irrestrito ao nó `<input>` interno** (evitando que o Pai quebre estilos ou manipule o DOM indevidamente).

O **`useImperativeHandle(ref, createHandle, [deps])`** permite escolher exatamente **qual API controlada** será exposta na `ref` do Pai:

```jsx
// Aula 182: Padrão React 18 — forwardRef + useImperativeHandle
// src/components/ValidatedInput.jsx
import { forwardRef, useImperativeHandle, useRef } from 'react';

export const ValidatedInput = forwardRef(function ValidatedInput({ maxChars = 3 }, ref) {
  // Ref interna privada: o Pai NÃO tem acesso direto a este nó DOM!
  const localInputRef = useRef(null);

  // Define a interface pública imperativa que o Pai enxergará em `componentRef.current`
  useImperativeHandle(
    ref,
    () => ({
      validate() {
        if (!localInputRef.current) return false;
        if (localInputRef.current.value.length > maxChars) {
          localInputRef.current.value = '';
          localInputRef.current.focus();
          return false; // Inválido: limpou e devolveu o foco
        }
        return true;
      },
      focusAndClear() {
        if (!localInputRef.current) return;
        localInputRef.current.value = '';
        localInputRef.current.focus();
      },
    }),
    [maxChars]
  );

  return (
    <div>
      <label>Insira no máximo {maxChars} caracteres: </label>
      <input type="text" ref={localInputRef} />
    </div>
  );
});
```

```jsx
// Consumindo o componente no Pai:
import { useRef } from 'react';
import { ValidatedInput } from './ValidatedInput';

export function HookUseImperativeHandleDemo() {
  const inputHandleRef = useRef(null);

  return (
    <section>
      <ValidatedInput ref={inputHandleRef} maxChars={3} />
      <button onClick={() => inputHandleRef.current?.validate()}>
        Validar (máx. 3 chars)
      </button>
      <button onClick={() => inputHandleRef.current?.focusAndClear()}>
        Limpar e Focar
      </button>
    </section>
  );
}
```

<div class="callout-dica">
  <p><strong>💡 Novidade Oficial do React 19 — <code>ref</code> Como Prop Comum (Sem <code>forwardRef</code>):</strong> No <strong>React 18</strong>, componentes funcionais precisavam ser envolvidos em <code>forwardRef((props, ref) =&gt; ...)</code> para receber uma <code>ref</code>. A partir do <strong>React 19</strong>, <code>ref</code> passou a ser uma <strong>prop comum</strong> aceita diretamente na assinatura da função: <code>export function ValidatedInput({ maxChars = 3, ref }) { useImperativeHandle(ref, ...); }</code>. Conhecer as duas formas é essencial, pois a maioria dos projetos corporativos ainda migra entre React 18 e 19!</p>
</div>

### 5.3 Custom Hooks (`usePrevious`) e Depuração com `useDebugValue` no React DevTools (Aulas 183 a 185)

**Custom Hooks** são funções JavaScript que começam obrigatoriamente com o prefixo **`use`** e compõem Hooks nativos do React para **reaproveitar lógica com estado** (lembrando que cada componente que invoca o Custom Hook ganha sua própria instância isolada de estado!).

Um clássico absoluto da documentação do React e da Seção 11 é o **`usePrevious(value)`**, que lembra qual era o valor de uma variável na **renderização anterior**, combinado com **`useDebugValue`** para exibir informações amigáveis na aba *Components* da extensão **React Developer Tools**:

```javascript
// src/hooks/usePrevious.js (Aulas 183–185 — Custom Hook + useDebugValue com formatador lazy)
import { useDebugValue, useEffect, useRef } from 'react';

export function usePrevious(value) {
  const ref = useRef(undefined);

  // useDebugValue aparece EXCLUSIVAMENTE na aba Components do React DevTools.
  // ✅ Boa prática: passe a função formatadora como 2º argumento!
  // Assim o React só executa a formatação quando o DevTools estiver aberto inspecionando este hook.
  useDebugValue(value, (current) => `Anterior: ${ref.current ?? '—'} | Atual: ${current}`);

  useEffect(() => {
    // Como useEffect roda DEPOIS do return abaixo, o componente recebe primeiro
    // o valor antigo de `ref.current`, e só após o paint atualizamos `ref.current`
    // para ficar pronto na PRÓXIMA renderização!
    ref.current = value;
  }, [value]);

  return ref.current;
}
```

```jsx
// Usando o Custom Hook usePrevious no componente:
import { useState } from 'react';
import { usePrevious } from '../hooks/usePrevious';

export function CustomHookDemo() {
  const [number, setNumber] = useState(0);
  const previousNumber = usePrevious(number);

  return (
    <section>
      <p>Valor Atual: <strong>{number}</strong></p>
      <p>Valor Anterior (via usePrevious): <strong>{previousNumber ?? 'Nenhum ainda'}</strong></p>
      <button onClick={() => setNumber(Math.floor(Math.random() * 100))}>
        Sortear Novo Número
      </button>
    </section>
  );
}
```

<div class="callout-dica">
  <p><strong>💡 Quando Usar <code>useDebugValue</code>?</strong> A própria documentação oficial da <code>react.dev</code> recomenda <strong>não</strong> sair colocando <code>useDebugValue</code> em todo Custom Hook trivial. Ele brilha em <strong>Custom Hooks compartilhados ou bibliotecas internas</strong> com estado complexo (ex.: <code>useOnlineStatus</code>, <code>usePrevious</code>, <code>useMediaQuery</code>, <code>useFetch</code>) — e sempre usando o <strong>2º argumento formatador lazy</strong> para ter custo zero de CPU quando o React DevTools estiver fechado.</p>
</div>

### 5.4 Matriz Comparativa Completa dos 10 Hooks da Seção 11

Guarde esta tabela como **mapa mental de consulta rápida** para entrevistas técnicas e arquitetura no dia a dia:

| Hook | Categoria | Dispara Re-render? | Retorno / Momento de Execução | Caso de Uso Principal |
| :--- | :--- | :--- | :--- | :--- |
| **`useState`** | Estado | **Sim** (ao chamar `setState`) | `[value, setValue]` | Estado local simples e independente; suporta *functional update* e *lazy initializer* |
| **`useReducer`** | Estado | **Sim** (ao chamar `dispatch`) | `[state, dispatch]` | Estado complexo com múltiplas transições (`switch/case`), regras puras e testáveis |
| **`useEffect`** | Efeito Colateral | Não *(exceto se chamar setter dentro)* | **Após** o Browser Paint *(assíncrono)* | Fetch de API, timers, listeners, WebSockets, Firestore, `localStorage` (sempre com cleanup!) |
| **`useLayoutEffect`** | Efeito Colateral | Não *(bloqueia o paint se chamar setter)* | **Antes** do Browser Paint *(síncrono)* | Medir DOM (`getBoundingClientRect`) e reposicionar tooltips/popovers sem *flicker* |
| **`useContext`** | Contexto | **Sim** *(quando `value` do Provider muda)* | Valor atual do `Context` | Consumir estado global (Auth, Tema, Idioma) sem *Prop Drilling* |
| **`useRef`** | Referência | **Não** | `{ current: initialValue }` | Acesso imperativo ao DOM (`focus()`, `scrollIntoView()`) ou guardar valores mutáveis sem re-render |
| **`useCallback`** | Performance | Não | Mesma **referência de função** em cache | Estabilizar callbacks passados para filhos com `React.memo` ou deps de `useEffect` |
| **`useMemo`** | Performance | Não | Mesmo **resultado calculado** em cache | Evitar cálculos pesados ou estabilizar objetos/arrays (ex.: `value` de Context Provider) |
| **`useImperativeHandle`** | Referência Avançada | Não | Personaliza o objeto exposto na `ref` | Expor API imperativa mínima e controlada (`validate()`, `focusAndClear()`) de um filho |
| **`useDebugValue`** | Depuração | Não | `void` *(visível só no React DevTools)* | Exibir rótulo legível do estado interno de Custom Hooks complexos no React DevTools |

---

<span class="anchor-h2" id="react11-lab"></span>
## 6. Laboratório Prático Guiado: Painel de Diagnóstico e Otimização com Hooks (Aula 186)

Para consolidar todos os **10 Hooks** da Seção 11 em um único laboratório vivo — onde você consegue **enxergar na prática** o efeito do cleanup sob `<StrictMode>`, a economia real de re-renders com `React.memo + useCallback + useMemo` e a depuração com `useDebugValue` — vamos construir o **Hooks Diagnostic Lab**.

### 6.1 Arquitetura do Laboratório (4 Painéis Interativos)

Crie um projeto Vite (`npm create vite@latest hooks-lab -- --template react`) e estruture os 4 painéis na página principal:

1. **Painel 1 (`useReducer` + `usePrevious` + `useDebugValue`):** Lista de tarefas com ações `ADD`, `TOGGLE`, `DELETE` e `CLEAR_ALL`, exibindo o total anterior de tarefas via `usePrevious` e inspecionável na aba *Components* do React DevTools.
2. **Painel 2 (`useEffect` + Cleanup + `<StrictMode>`):** Cronômetro montável/desmontável (`<LiveStopwatch />`) que registra logs no console no *mount* e no *cleanup*, provando **zero vazamento de memória** quando você desmonta o componente.
3. **Painel 3 (`useMemo` + `useCallback` + `React.memo` + `useRef`):** Busca em uma lista de 3.000 itens com um componente filho `<OptimizedList />` que exibe um contador de renderizações (`useRef`) — comprovando que incrementar um contador externo **não re-renderiza** a lista filtrada nem refaz o filtro!
4. **Painel 4 (`useImperativeHandle` + `useLayoutEffect`):** Campo de código curto (`<CodeInput />`) que expõe apenas `focusAndClear()` ao Pai + caixa dinâmica cuja largura real em pixels é medida antes do paint com `useLayoutEffect`.

### 6.2 Código Completo do Laboratório (`src/App.jsx`)

```jsx
// src/App.jsx — Laboratório Integrado dos 10 Hooks da Seção 11
import {
  forwardRef,
  memo,
  useCallback,
  useDebugValue,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';

// ============================================================================
// CUSTOM HOOK: usePrevious + useDebugValue (inspecione no React DevTools!)
// ============================================================================
function usePrevious(value) {
  const ref = useRef(undefined);
  useDebugValue(value, (curr) => `anterior=${ref.current ?? '∅'} → atual=${curr}`);

  useEffect(() => {
    ref.current = value;
  }, [value]);

  return ref.current;
}

// ============================================================================
// PAINEL 1: useReducer (Reducer 100% puro)
// ============================================================================
function tasksReducer(state, action) {
  switch (action.type) {
    case 'ADD':
      return [...state, { id: action.payload.id, title: action.payload.title, done: false }];
    case 'TOGGLE':
      return state.map((t) => (t.id === action.payload ? { ...t, done: !t.done } : t));
    case 'DELETE':
      return state.filter((t) => t.id !== action.payload);
    default:
      return state;
  }
}

// ============================================================================
// PAINEL 2: useEffect com Cleanup rigoroso (testado sob React.StrictMode)
// ============================================================================
function LiveStopwatch() {
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    console.log('▶️ [Stopwatch] Timer INICIADO');
    const id = setInterval(() => {
      // ✅ Functional update: imune a Stale Closure!
      setSeconds((prev) => prev + 1);
    }, 1000);

    // ✅ Cleanup: garante que nenhum timer fantasma sobreviva ao desmontar!
    return () => {
      console.log('⏹️ [Stopwatch] Cleanup executado — clearInterval concluído!');
      clearInterval(id);
    };
  }, []);

  return <p>⏱️ Cronômetro ativo: <strong>{seconds}s</strong> (abra o Console!)</p>;
}

// ============================================================================
// PAINEL 3: Filho Memoizado (React.memo) + Contador de Renders com useRef
// ============================================================================
const OptimizedList = memo(function OptimizedList({ items, onSelectItem }) {
  const renderCountRef = useRef(0);

  useEffect(() => {
    renderCountRef.current += 1;
    console.log(`⚡ [OptimizedList] Renderização #${renderCountRef.current}`);
  });

  return (
    <div>
      <p>Exibindo os primeiros 5 de <strong>{items.length}</strong> itens filtrados:</p>
      <ul>
        {items.slice(0, 5).map((item) => (
          <li key={item.id}>
            {item.label}{' '}
            <button type="button" onClick={() => onSelectItem(item.label)}>
              Selecionar
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
});

// ============================================================================
// PAINEL 4: useImperativeHandle + forwardRef (compatível React 18 e 19)
// ============================================================================
const ControlledCodeInput = forwardRef(function ControlledCodeInput(_, ref) {
  const inputRef = useRef(null);

  useImperativeHandle(ref, () => ({
    focusAndClear() {
      if (!inputRef.current) return;
      inputRef.current.value = '';
      inputRef.current.focus();
    },
    readValue() {
      return inputRef.current?.value ?? '';
    },
  }));

  return <input ref={inputRef} type="text" placeholder="Digite um código rápido..." />;
});

// Base estática fora do componente para não recriar 3.000 itens a cada render
const DATASET = Array.from({ length: 3000 }, (_, i) => ({
  id: i + 1,
  label: `Hook Lab Item #${i + 1}`,
}));

// ============================================================================
// APLICAÇÃO PRINCIPAL DO LABORATÓRIO
// ============================================================================
export default function App() {
  // Painel 1 — useReducer + usePrevious
  const [taskInput, setTaskInput] = useState('');
  const [tasks, dispatch] = useReducer(tasksReducer, [
    { id: 1, title: 'Verificar cleanup no Console', done: false },
  ]);
  const prevTaskCount = usePrevious(tasks.length);

  // Painel 2 — Montar/Desmontar Cronômetro
  const [showStopwatch, setShowStopwatch] = useState(true);

  // Painel 3 — useMemo + useCallback + Estado não relacionado
  const [filter, setFilter] = useState('');
  const [unrelatedCounter, setUnrelatedCounter] = useState(0);
  const [selectedLabel, setSelectedLabel] = useState('Nenhum');

  const filteredItems = useMemo(() => {
    console.log('🧮 [useMemo] Recalculando filtro sobre 3.000 itens...');
    const q = filter.trim().toLowerCase();
    return DATASET.filter((item) => item.label.toLowerCase().includes(q));
  }, [filter]);

  const handleSelectItem = useCallback((label) => {
    setSelectedLabel(label);
  }, []);

  // Painel 4 — useImperativeHandle + useLayoutEffect
  const codeInputRef = useRef(null);
  const bannerRef = useRef(null);
  const [bannerText, setBannerText] = useState('Hooks Lab');
  const [bannerWidth, setBannerWidth] = useState(0);

  useLayoutEffect(() => {
    if (!bannerRef.current) return;
    setBannerWidth(Math.round(bannerRef.current.getBoundingClientRect().width));
  }, [bannerText]);

  const handleAddTask = (e) => {
    e.preventDefault();
    if (!taskInput.trim()) return;
    dispatch({ type: 'ADD', payload: { id: Date.now(), title: taskInput.trim() } });
    setTaskInput('');
  };

  return (
    <main style={{ maxWidth: 820, margin: '2rem auto', fontFamily: 'sans-serif', lineHeight: 1.6 }}>
      <h1>🔬 Painel de Diagnóstico e Otimização — Hooks do React</h1>

      {/* PAINEL 1 */}
      <section style={{ border: '1px solid #cbd5e1', padding: '1rem', marginBottom: '1rem' }}>
        <h2>1. useReducer + usePrevious + useDebugValue</h2>
        <p>
          Total atual: <strong>{tasks.length}</strong> | Total anterior:{' '}
          <strong>{prevTaskCount ?? '—'}</strong>
        </p>
        <form onSubmit={handleAddTask}>
          <input
            value={taskInput}
            onChange={(e) => setTaskInput(e.target.value)}
            placeholder="Nova tarefa..."
          />
          <button type="submit">Adicionar</button>
        </form>
        <ul>
          {tasks.map((t) => (
            <li key={t.id}>
              <span
                onClick={() => dispatch({ type: 'TOGGLE', payload: t.id })}
                style={{ cursor: 'pointer', textDecoration: t.done ? 'line-through' : 'none' }}
              >
                {t.title}
              </span>{' '}
              <button onClick={() => dispatch({ type: 'DELETE', payload: t.id })}>Excluir</button>
            </li>
          ))}
        </ul>
      </section>

      {/* PAINEL 2 */}
      <section style={{ border: '1px solid #cbd5e1', padding: '1rem', marginBottom: '1rem' }}>
        <h2>2. useEffect + Cleanup + StrictMode</h2>
        <button onClick={() => setShowStopwatch((prev) => !prev)}>
          {showStopwatch ? 'Desmontar Cronômetro (Testar Cleanup)' : 'Montar Cronômetro'}
        </button>
        {showStopwatch && <LiveStopwatch />}
      </section>

      {/* PAINEL 3 */}
      <section style={{ border: '1px solid #cbd5e1', padding: '1rem', marginBottom: '1rem' }}>
        <h2>3. useMemo + useCallback + React.memo + useRef</h2>
        <p>
          Contador externo: <strong>{unrelatedCounter}</strong>{' '}
          <button onClick={() => setUnrelatedCounter((c) => c + 1)}>
            Incrementar +1 (Veja o Console: &lt;OptimizedList /&gt; NÃO re-renderiza!)
          </button>
        </p>
        <input
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Filtrar entre 3.000 itens..."
        />
        <p>Item selecionado: <strong>{selectedLabel}</strong></p>
        <OptimizedList items={filteredItems} onSelectItem={handleSelectItem} />
      </section>

      {/* PAINEL 4 */}
      <section style={{ border: '1px solid #cbd5e1', padding: '1rem' }}>
        <h2>4. useImperativeHandle + useLayoutEffect</h2>
        <div style={{ marginBottom: '0.75rem' }}>
          <ControlledCodeInput ref={codeInputRef} />{' '}
          <button onClick={() => alert(`Valor lido via handle: "${codeInputRef.current?.readValue()}"`)}>
            Ler Valor
          </button>{' '}
          <button onClick={() => codeInputRef.current?.focusAndClear()}>
            Limpar e Focar (Imperativo)
          </button>
        </div>

        <div>
          <input
            value={bannerText}
            onChange={(e) => setBannerText(e.target.value)}
            placeholder="Altere o texto para medir a largura..."
          />
          <div style={{ marginTop: '0.5rem' }}>
            <span
              ref={bannerRef}
              style={{ display: 'inline-block', padding: '6px 14px', background: '#e0f2fe', color: '#0c4a6e' }}
            >
              {bannerText || '(vazio)'}
            </span>
            <p>Largura medida sincronamente antes do paint: <strong>{bannerWidth}px</strong></p>
          </div>
        </div>
      </section>
    </main>
  );
}
```

### 6.3 Roteiro de Experimentos Práticos (Comprove no DevTools!)

1. **Experimento do `<StrictMode>` (Painel 2):** Com o Console aberto, recarregue a página e observe `▶️ INICIADO` → `⏹️ Cleanup` → `▶️ INICIADO`. Em seguida clique em **"Desmontar Cronômetro"** e confirme que o timer para imediatamente (`⏹️ Cleanup`) sem nenhum erro ou contagem fantasma.
2. **Experimento de Performance (Painel 3):** Clique 5 vezes no botão **"Incrementar +1"** e observe o Console: nem `🧮 [useMemo]` nem `⚡ [OptimizedList]` disparam! Agora **remova temporariamente o `useCallback`** de `handleSelectItem` e clique novamente em "+1" — veja `<OptimizedList />` quebrar a memoização e re-renderizar a cada clique!
3. **Experimento do `useDebugValue` (Painel 1):** Instale a extensão **React Developer Tools**, abra a aba **Components**, selecione `<App />` e expanda o item `Previous` na seção *Hooks* — observe a etiqueta formatada `anterior=... → atual=...` exibida ao vivo!

<div class="callout-dica">
  <p><strong>✅ Checklist de Autoavaliação — Módulo 11 (Hooks do React):</strong></p>
  <ul>
    <li>Consigo explicar por que os Hooks dependem da <strong>ordem fixa de chamadas</strong> (lista ligada no React Fiber) e nunca coloco Hooks após um <code>return</code> condicional ou dentro de <code>if/for</code>?</li>
    <li>Sei usar <em>functional updates</em> (<code>prev =&gt; ...</code>) e <em>lazy initializers</em> (<code>useState(() =&gt; ...)</code>), além de saber quando migrar de <code>useState</code> para um <code>useReducer</code> puro?</li>
    <li>Escrevo funções de <strong>cleanup</strong> obrigatórias (<code>clearInterval</code>, <code>AbortController</code>, <code>unsubscribe</code>) no <code>useEffect</code> e entendo por que o <code>&lt;StrictMode&gt;</code> executa efeitos duas vezes em desenvolvimento?</li>
    <li>Sei distinguir claramente quando usar <code>useRef</code> (sem re-render ou DOM) versus <code>useState</code> (com re-render) e nunca muto <code>ref.current</code> solto durante o corpo do render?</li>
    <li>Sei combinar <code>React.memo</code> + <code>useCallback</code> + <code>useMemo</code> nos gargalos reais sem cair na armadilha do <em>over-memoization</em>?</li>
    <li>Entendo a diferença de timing entre <code>useLayoutEffect</code> (antes do paint) e <code>useEffect</code> (depois do paint), sei expor APIs controladas com <code>useImperativeHandle</code> e criar Custom Hooks depuráveis com <code>useDebugValue</code>?</li>
  </ul>
</div>

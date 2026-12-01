# React Frontend — Módulo 9 (`react-modulo-9`): 9. Context API do React — Estado Compartilhado, Custom Hooks e `useReducer` (Seção 9 — Aulas 116 a 124)

> **Referência de Formatação para o Antigravity Design:** Este documento segue exatamente o padrão didático de **documentação para estudo** estabelecido em `modules/react-modulo-01.html`, `modules/react-modulo-02.html` e nos módulos 3 a 8, contendo o identificador de módulo `react-modulo-9`, as 5 âncoras oficiais (`#react9-intro-prop-drilling`, `#react9-create-provider`, `#react9-alterando-custom-hook`, `#react9-context-usereducer`, `#react9-lab`), explicações conceituais profundas, tabelas comparativas, blocos de código JSX comentados e callouts `.callout-alerta` e `.callout-dica`.

---

<span class="anchor" id="react-modulo-9"></span>
# 9. Context API do React — Estado Compartilhado, Custom Hooks e `useReducer`

---

<span class="anchor-h2" id="react9-intro-prop-drilling"></span>
## 1. O que é Context API, Prop Drilling e Quando Usar (Aulas 116 e 117)

Nos módulos anteriores, aprendemos que o fluxo natural de dados no React é **unidirecional de cima para baixo (Pai $\rightarrow$ Filho)** por meio de `props`, e que quando dois irmãos precisam dividir o mesmo dado, elevamos o estado para o pai comum (*State Lift*).

Esse modelo funciona perfeitamente para componentes próximos. Porém, quando nossa aplicação cresce e passa a ter **várias páginas roteadas com React Router** e árvores de componentes com 4, 5 ou 6 níveis de profundidade, surge um problema estrutural clássico: o **Prop Drilling**.

### 1.1 O Problema do *Prop Drilling* (Perfuração de Props)

Imagine que a sua aplicação precisa saber qual é o **usuário autenticado (`user`)** ou qual é o **tema visual (`light` / `dark`)** tanto no `<UserMenu />` (que fica lá no fundo do cabeçalho) quanto nas páginas `<Home />`, `<About />` e `<Products />`. Sem a Context API, você seria obrigado a "perfurar" toda a árvore passando a prop manualmente por componentes intermediários que **nem sequer utilizam aquele dado**:

```text
<App user={user} />                          ← Dono do estado
  └─ <Layout user={user} />                  ← NÃO usa `user`, apenas repassa!
       └─ <Header user={user} />             ← NÃO usa `user`, apenas repassa!
            └─ <Navbar user={user} />        ← NÃO usa `user`, apenas repassa!
                 └─ <UserMenu user={user} /> ← Finalmente consome `user`!
```

**Quais são os 3 danos do *Prop Drilling* excessivo?**
1. **Acoplamento Indevido:** Componentes genéricos de layout (`Layout`, `Header`, `Navbar`) ficam presos a propriedades que não pertencem à responsabilidade deles.
2. **Manutenção Frágil:** Se você precisar renomear `user` para `currentUser` ou adicionar uma nova função `logout`, terá que abrir e editar todos os arquivos da cadeia intermediária.
3. **Compartilhamento Rígido Entre Páginas:** Compartilhar estados vivos entre páginas distintas (`/`, `/about`, `/products`) torna o `App.jsx` inchado e difícil de escalar.

### 1.2 O que é a Context API?

A **Context API** é um recurso nativo embutido no próprio React (sem instalar nenhuma biblioteca externa) que cria um **canal direto de compartilhamento de dados** para toda uma subárvore de componentes:
- Um componente ancestral (**Provider**) declara e fornece um valor global/compartilhado;
- **Qualquer componente descendente**, não importa em qual nível ou em qual página do React Router ele esteja, acessa esse valor diretamente com o Hook **`useContext()`**, pulando completamente os componentes intermediários!

### 1.3 Quando Usar Context API vs. Props vs. Composição (`children`)? (Documentação Oficial `react.dev`)

A documentação oficial do React traz um alerta fundamental na seção *"Before you use context"*: **não use Context API só para economizar duas linhas de props!** Antes de criar um novo Contexto, siga esta escada de decisão arquitetural:

| Estratégia | Quando Escolher? | Exemplo Real de Aplicação |
| :--- | :--- | :--- |
| **1. Props Diretas** | Dados trafegando por **1 ou 2 níveis** (Pai $\rightarrow$ Filho). Mantém o componente 100% reutilizável e com entradas explícitas. | `<ProductCard name={p.name} price={p.price} />` |
| **2. Composição (`children`)** | Um componente intermediário (`Layout`, `Card`, `Sidebar`) só repassa props para um único filho interno. Passe o filho já montado via `children`! | `<Layout><UserMenu user={user} /></Layout>` |
| **3. Context API** | O mesmo dado precisa ser lido/alterado por **muitos componentes em diferentes profundidades e páginas** da aplicação. | **Tema (`light`/`dark`), Autenticação (`user`), Idioma (`i18n`), Preferências de UI, Contador/Carrinho compartilhado entre rotas** |

<div class="callout-dica">
  <p><strong>💡 Regra de Ouro de Arquitetura:</strong> Se um componente depende de um Contexto específico, ele deixa de ser 100% independente fora daquele Provider. Por isso, mantenha componentes visuais atômicos (como <code>&lt;Button /&gt;</code>, <code>&lt;ProductCard /&gt;</code> e <code>&lt;Input /&gt;</code>) recebendo <strong>props puras</strong>, e consuma a <strong>Context API</strong> nas páginas (<code>src/pages/</code>) e nos componentes conectados ao domínio da aplicação!</p>
</div>

---

<span class="anchor-h2" id="react9-create-provider"></span>
## 2. Criando Context, Provider Customizado e `useContext` (Aulas 118 e 119)

Para organizar a Context API de forma escalável no projeto, seguimos a convenção profissional de criar uma pasta dedicada **`src/context/`**, onde cada domínio ganha seu próprio arquivo (ex: `CounterContext.jsx`, `TitleColorContext.jsx`).

### 2.1 Os 3 Passos Fundamentais para Criar e Consumir um Contexto (Aulas 118 e 119)

#### Passo 1 — Criar o Contexto e o Provider Customizado (`src/context/CounterContext.jsx`)
Em vez de deixar `useState` jogado no `main.jsx` ou `App.jsx`, criamos um **Provider Customizado (`CounterContextProvider`)** que:
1. Instancia o contexto com **`export const CounterContext = createContext(null)`**;
2. Encapsula o estado (`const [counter, setCounter] = useState(5)`) e recebe a prop especial **`{ children }`**;
3. Envolve `{children}` com **`<CounterContext.Provider value={{ counter, setCounter }}>`**, expondo tanto o valor quanto o setter para toda a árvore interna!

```jsx
// Arquivo: src/context/CounterContext.jsx (Aula 118)
import { createContext, useState } from 'react';

// 1. Cria o objeto de Contexto.
// Passar `null` como valor padrão (defaultValue) é uma boa prática sênior:
// permite detectar imediatamente se algum componente tentar ler o contexto FORA do Provider!
export const CounterContext = createContext(null);

// 2. Cria o Provider Customizado que encapsula o estado e abraça {children}
export function CounterContextProvider({ children }) {
  const [counter, setCounter] = useState(5);

  return (
    <CounterContext.Provider value={{ counter, setCounter }}>
      {children}
    </CounterContext.Provider>
  );
}
```

#### Passo 2 — Envolver a Árvore da Aplicação com o Provider (`src/main.jsx`)
Para que todas as páginas (`Home`, `About`, `Products`) enxerguem o contexto, abraçamos o `<App />` com `<CounterContextProvider>` no arquivo de inicialização da aplicação (`src/main.jsx` no Vite ou `src/index.js` no CRA):

```jsx
// Arquivo: src/main.jsx (Aula 118 — Disponibilizando o Contexto para toda a SPA)
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './index.css';

import { CounterContextProvider } from './context/CounterContext';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {/* Todos os componentes e rotas dentro de <App /> agora podem acessar CounterContext! */}
    <CounterContextProvider>
      <App />
    </CounterContextProvider>
  </React.StrictMode>
);
```

#### Passo 3 — Consumir o Valor em Qualquer Página com `useContext` (Aula 119)
Em qualquer página da aplicação (`Home.jsx`, `About.jsx`, `Products.jsx`), importamos o Hook `useContext` e o objeto `CounterContext`, desestruturando os dados expostos na prop `value`:

```jsx
// Arquivo: src/pages/Home.jsx (Aula 119 — Consumo direto com useContext)
import { useContext } from 'react';
import { CounterContext } from '../context/CounterContext';

function Home() {
  // Lê diretamente o objeto `value` fornecido pelo <CounterContextProvider> ancestral!
  const { counter } = useContext(CounterContext);

  return (
    <div>
      <h1>Home</h1>
      <p>Valor do contador vindo do Contexto: <strong>{counter}</strong></p>
    </div>
  );
}

export default Home;
```

<div class="callout-alerta">
  <p><strong>⚠️ Atenção ao Erro de Consumo Fora do Provider:</strong></p>
  <p>Se você esquecer de envolver o <code>&lt;App /&gt;</code> com <code>&lt;CounterContextProvider&gt;</code> no <code>main.jsx</code>, o <code>useContext(CounterContext)</code> devolverá o valor padrão <code>null</code> e a desestruturação <code>const { counter } = useContext(CounterContext)</code> quebrará a tela com <code>TypeError: Cannot destructure property 'counter' of 'useContext(...)' as it is null</code>! Na próxima seção, vamos blindar isso com um <strong>Custom Hook</strong>!</p>
</div>

<div class="callout-dica">
  <p><strong>💡 Nota de Versão (React 18 vs. React 19):</strong> No React 18, a sintaxe obrigatória para renderizar o provedor é <code>&lt;CounterContext.Provider value={...}&gt;</code>. A partir do React 19, o próprio <code>&lt;CounterContext value={...}&gt;</code> também passou a funcionar como atalho, mas <code>&lt;CounterContext.Provider&gt;</code> continua 100% suportado e garante compatibilidade universal em todos os projetos.</p>
</div>

---

<span class="anchor-h2" id="react9-alterando-custom-hook"></span>
## 3. Alterando Estado no Contexto e Custom Hook `useCounterContext` (Aulas 120 e 121)

Um contexto não serve apenas para leitura estática — seu verdadeiro poder aparece quando **um componente altera o estado compartilhado** e **todas as outras páginas e componentes da aplicação refletem essa mudança imediatamente**!

### 3.1 Alterando o Valor do Contexto a Partir de um Componente Isolado (Aula 120)

Como o `CounterContextProvider` disponibilizou `{ counter, setCounter }` na prop `value`, podemos criar um componente `src/components/ChangeCounter.jsx` dedicado a modificar o valor do contador. Ao clicar no botão na `Home`, o `counter` sobe de `5` para `6`; se você navegar via React Router para `/about` ou `/products`, verá que o valor **`6` permanece preservado e sincronizado** em todas as telas!

```jsx
// Arquivo: src/components/ChangeCounter.jsx (Aulas 120 e 121)
import { useCounterContext } from '../hooks/useCounterContext';

function ChangeCounter() {
  const { counter, setCounter } = useCounterContext();

  return (
    <div>
      {/* Usa Previous State (prev => prev + 1) para incremento seguro */}
      <button onClick={() => setCounter((prev) => prev + 1)}>
        Adicionar valor ao contador (Atual: {counter})
      </button>
    </div>
  );
}

export default ChangeCounter;
```

### 3.2 Refatorando o Consumo com Custom Hook (`useCounterContext`) e Guarda Fail-Fast (Aula 121)

Perceba que, na Aula 119, toda página que queria ler o contador precisava fazer **dois imports repetitivos** (`useContext` do React + `CounterContext` do arquivo de contexto) e não possuía nenhuma validação amigável caso o Provider estivesse ausente.

O padrão profissional adotado em projetos reais é criar um **Custom Hook de Contexto** em **`src/hooks/useCounterContext.js`**:

```javascript
// Arquivo: src/hooks/useCounterContext.js (Aula 121 — Custom Hook com Guarda Fail-Fast)
import { useContext } from 'react';
import { CounterContext } from '../context/CounterContext';

export const useCounterContext = () => {
  const context = useContext(CounterContext);

  // Guarda Fail-Fast: se for usado fora do <CounterContextProvider>, lança erro descritivo na hora!
  if (!context) {
    throw new Error(
      'Contexto não encontrado! Certifique-se de usar useCounterContext() dentro de <CounterContextProvider>.'
    );
  }

  return context;
};
```

### 3.3 Tabela Comparativa: `useContext` Direto vs. Custom Hook (`useCounterContext`)

| Aspecto | `useContext(CounterContext)` Direto (Aula 119) | Custom Hook `useCounterContext()` (Aula 121 — Padrão Ouro) |
| :--- | :--- | :--- |
| **Imports por Componente** | **2 imports** (`useContext` + `CounterContext`) | **Apenas 1 import** (`useCounterContext`) |
| **Proteção Contra Falta de Provider** | Quebra com erro genérico `Cannot destructure property of null` | Lança erro explícito apontando exatamente qual Provider está faltando |
| **Encapsulamento e Manutenção** | Se o contexto mudar de arquivo ou estrutura, exige editar todos os consumidores | Mudança isolada dentro de um único arquivo (`src/hooks/useCounterContext.js`) |

---

<span class="anchor-h2" id="react9-context-usereducer"></span>
## 4. Contexto Complexo com `useReducer` e Performance (Aulas 122 e 123)

Quando o contexto gerencia apenas um valor primitivo simples (como um número `counter`), um único `useState` resolve perfeitamente. Mas e quando o contexto precisa gerenciar **várias propriedades conectadas ou regras de transição mais sofisticadas** — como cor do título, tamanho da fonte, tema global ou os itens e descontos de um carrinho de compras?

Para esse cenário, a documentação oficial do React (`react.dev/learn/scaling-up-with-reducer-and-context`) recomenda o casamento de duas ferramentas nativas: **Context API + `useReducer`**.

### 4.1 Como Funciona o `useReducer` dentro de um Contexto? (`TitleColorContext` — Aulas 122 e 123)

O Hook **`const [state, dispatch] = useReducer(reducerFn, initialState)`** funciona de forma semelhante ao padrão Redux:
1. **`initialState`:** O objeto inicial do estado (ex: `{ color: 'purple' }`).
2. **`reducerFn(state, action)`:** Uma **função pura** que recebe o estado atual (`state`) e um objeto de ação (`action`, contendo `type` e opcionalmente `payload`), usa um `switch (action.type)` e **retorna obrigatoriamente um novo objeto de estado** (imutabilidade com `{ ...state, ... }`).
3. **`dispatch({ type: 'RED' })`:** Em vez de expor vários `setAlgumaCoisa` soltos, o contexto expõe a função `dispatch`. Qualquer componente dispara ações semânticas (`dispatch({ type: 'RED' })`, `dispatch({ type: 'BLUE' })`) e toda a lógica de como o estado muda fica centralizada e auditável dentro do `reducer`!

```jsx
// 1. Arquivo: src/context/TitleColorContext.jsx (Aulas 122 e 123 — Context + useReducer + useMemo)
import { createContext, useReducer, useMemo } from 'react';

export const TitleColorContext = createContext(null);

// Função Reducer Pura: concentra todas as transições válidas de estado em um único lugar
export const titleColorReducer = (state, action) => {
  switch (action.type) {
    case 'RED':
      return { ...state, color: 'red' };
    case 'BLUE':
      return { ...state, color: 'blue' };
    case 'PURPLE':
      return { ...state, color: 'purple' };
    default:
      // OBRIGATÓRIO: devolve o estado atual intacto para ações desconhecidas
      return state;
  }
};

export function TitleColorContextProvider({ children }) {
  // Inicializa o reducer com a cor padrão 'purple'
  const [state, dispatch] = useReducer(titleColorReducer, { color: 'purple' });

  // OTIMIZAÇÃO OFICIAL: memoiza o objeto `value` com useMemo para evitar re-renders
  // desnecessários nos filhos quando o componente pai do Provider re-renderizar!
  const value = useMemo(() => ({ ...state, dispatch }), [state]);

  return (
    <TitleColorContext.Provider value={value}>
      {children}
    </TitleColorContext.Provider>
  );
}
```

```javascript
// 2. Arquivo: src/hooks/useTitleColorContext.js (Custom Hook do Contexto Complexo)
import { useContext } from 'react';
import { TitleColorContext } from '../context/TitleColorContext';

export const useTitleColorContext = () => {
  const context = useContext(TitleColorContext);

  if (!context) {
    throw new Error(
      'useTitleColorContext() deve ser utilizado dentro de um <TitleColorContextProvider>!'
    );
  }

  return context;
};
```

```jsx
// 3. Arquivo: src/pages/Home.jsx (Consumindo CounterContext + TitleColorContext via Custom Hooks)
import ChangeCounter from '../components/ChangeCounter';
import { useCounterContext } from '../hooks/useCounterContext';
import { useTitleColorContext } from '../hooks/useTitleColorContext';

function Home() {
  const { counter } = useCounterContext();
  const { color, dispatch } = useTitleColorContext();

  // Aula 123: Alterando o contexto complexo disparando uma action via dispatch
  const setTitleColor = (colorType) => {
    dispatch({ type: colorType });
  };

  return (
    <div>
      {/* A cor do título muda dinamicamente em todas as páginas que consumirem color! */}
      <h1 style={{ color }}>Home</h1>
      <p>Valor do contador: {counter}</p>

      {/* Alterando o contexto simples (useState) */}
      <ChangeCounter />

      {/* Alterando o contexto complexo (useReducer) */}
      <div style={{ marginTop: '16px' }}>
        <button onClick={() => setTitleColor('RED')}>Vermelho</button>
        <button onClick={() => setTitleColor('BLUE')}>Azul</button>
        <button onClick={() => setTitleColor('PURPLE')}>Roxo (Padrão)</button>
      </div>
    </div>
  );
}

export default Home;
```

### 4.2 Performance na Context API: Como Evitar Re-renders em Cascata

Existe uma característica fundamental da Context API que todo desenvolvedor React precisa conhecer: **toda vez que a referência da prop `value` de um `<Provider value={...}>` muda (`!Object.is(prev, next)`), 100% dos componentes que chamam `useContext()` naquele contexto re-renderizam**, mesmo que utilizem apenas uma função ou uma fatia do objeto que não mudou!

**As 3 Boas Práticas Oficiais (`react.dev`) para Manter a Context API Rápida:**
1. **Sempre memoizar objetos no `value` com `useMemo`:** Passar `value={{ counter, setCounter }}` inline cria um novo objeto `{}` a cada render do componente pai do Provider. Usar `useMemo(() => ({ counter, setCounter }), [counter])` evita re-renders falsos.
2. **Separar `StateContext` e `DispatchContext` (Split Context Pattern):** Como a função `dispatch` devolvida pelo `useReducer` **nunca muda de referência durante toda a vida da aplicação**, colocá-la em um contexto separado (`TitleColorDispatchContext`) faz com que componentes que **apenas disparam ações** (como barras de botões) **nunca re-renderizem quando o estado muda**!
3. **Criar Contextos Pequenos por Domínio:** Nunca crie um único `MegaAppContext` juntando tema, usuário, carrinho e texto digitado em um input de busca! Divida em contextos independentes (`CounterContext`, `TitleColorContext`, `AuthContext`).

<div class="callout-alerta">
  <p><strong>⚠️ Duas Armadilhas Fatais ao Escrever um <code>reducer</code>:</strong></p>
  <ol>
    <li><strong>Mutar o estado diretamente (<code>state.color = 'red'; return state;</code>):</strong> Como a referência do objeto em memória não mudou, o React acha que o estado permanece igual e <strong>não atualiza a tela</strong>! Sempre retorne um <strong>novo objeto</strong> com Spread: <code>return { ...state, color: 'red' };</code>.</li>
    <li><strong>Esquecer a cláusula <code>default:</code> no <code>switch</code>:</strong> Se alguém digitar errado <code>dispatch({ type: 'REED' })</code> e não houver <code>default: return state;</code> (ou um erro explícito), o reducer retornará <code>undefined</code> e destruirá o estado do contexto inteiro!</li>
  </ol>
</div>

### 4.3 Tabela Comparativa: `Context + useState` vs. `Context + useReducer`

| Critério | Context API + `useState` (`CounterContext`) | Context API + `useReducer` (`TitleColorContext`) |
| :--- | :--- | :--- |
| **Complexidade do Estado** | Ideal para 1 valor simples (contador, booleano, string) | Ideal para objetos complexos com múltiplas propriedades e regras |
| **Como os Filhos Alteram o Estado** | Chamam `setCounter(...)` diretamente | Disparam ações semânticas `dispatch({ type: 'RED', payload })` |
| **Onde Ficam as Regras de Negócio?** | Espalhadas nos componentes que chamam `setState` | **Centralizadas e puras** dentro da função `reducer(state, action)` |
| **Estabilidade para Split Context** | `setState` é estável | `dispatch` é 100% estável e permite separar `StateContext` de `DispatchContext` |

---

<span class="anchor-h2" id="react9-lab"></span>
## 5. Laboratório Prático Guiado — Tarefa 8: Sistema Global de Tema e Preferências com Context API + `useReducer` (`#react9-lab`)

Para consolidar 100% da **Seção 9 (Aulas 116 a 124)** integrando com o **React Router** do Módulo 8, vamos construir na **Tarefa 8** um **Sistema Global de Preferências e Tema (`ThemeAndPrefsContext`)** utilizando o padrão avançado oficial da documentação do React: **Context API + `useReducer` + Separação de `StateContext` e `DispatchContext` + Custom Hooks com Guarda Fail-Fast**!

### 5.1 Requisitos do Laboratório Prático (Tarefa 8)

1. Criar `src/context/ThemeAndPrefsContext.jsx` gerenciando o estado inicial `{ theme: 'light', fontSize: 16, accentColor: '#2563eb' }` via **`useReducer`**.
2. Implementar 5 ações no `themePrefsReducer`:
   - `TOGGLE_THEME` (alterna `'light'` $\leftrightarrow$ `'dark'`);
   - `INCREASE_FONT` e `DECREASE_FONT` (com trava segura entre `12px` e `24px`);
   - `SET_ACCENT_COLOR` (lendo a nova cor de `action.payload`);
   - `RESET_PREFS` (volta ao estado inicial).
3. Aplicar o **Split Context Pattern** (separando `ThemePrefsStateContext` e `ThemePrefsDispatchContext`) e exportar dois Custom Hooks protegidos: `useThemePrefsState()` e `useThemePrefsDispatch()`.
4. Consumir o estado em pelo menos **2 páginas roteadas distintas** (`Home` e `Settings` via React Router) comprovando que alterar o tema/fonte em `Settings` atualiza instantaneamente toda a aplicação sem *Prop Drilling*.

### 5.2 Passo 1: O Contexto Split com `useReducer` (`src/context/ThemeAndPrefsContext.jsx`)

```jsx
// Arquivo: src/context/ThemeAndPrefsContext.jsx (Gabarito da Tarefa 8)
import { createContext, useContext, useReducer, useMemo } from 'react';

const INITIAL_PREFS = {
  theme: 'light',
  fontSize: 16,
  accentColor: '#2563eb',
};

// Split Context Pattern: separa leitura (State) de escrita (Dispatch) para máxima performance!
const ThemePrefsStateContext = createContext(null);
const ThemePrefsDispatchContext = createContext(null);

function themePrefsReducer(state, action) {
  switch (action.type) {
    case 'TOGGLE_THEME':
      return {
        ...state,
        theme: state.theme === 'light' ? 'dark' : 'light',
      };
    case 'INCREASE_FONT':
      return {
        ...state,
        fontSize: Math.min(24, state.fontSize + 2),
      };
    case 'DECREASE_FONT':
      return {
        ...state,
        fontSize: Math.max(12, state.fontSize - 2),
      };
    case 'SET_ACCENT_COLOR':
      return {
        ...state,
        accentColor: action.payload,
      };
    case 'RESET_PREFS':
      return INITIAL_PREFS;
    default:
      throw new Error(`Ação não suportada no themePrefsReducer: ${action.type}`);
  }
}

export function ThemeAndPrefsProvider({ children }) {
  const [state, dispatch] = useReducer(themePrefsReducer, INITIAL_PREFS);
  const memoizedState = useMemo(() => state, [state]);

  return (
    <ThemePrefsStateContext.Provider value={memoizedState}>
      <ThemePrefsDispatchContext.Provider value={dispatch}>
        {children}
      </ThemePrefsDispatchContext.Provider>
    </ThemePrefsStateContext.Provider>
  );
}

// Custom Hook 1: Para componentes que precisam LER tema, fonte e cor
export function useThemePrefsState() {
  const context = useContext(ThemePrefsStateContext);
  if (!context) {
    throw new Error('useThemePrefsState deve ser usado dentro de <ThemeAndPrefsProvider>!');
  }
  return context;
}

// Custom Hook 2: Para componentes que APENAS disparam ações (zero re-renders extras!)
export function useThemePrefsDispatch() {
  const context = useContext(ThemePrefsDispatchContext);
  if (!context) {
    throw new Error('useThemePrefsDispatch deve ser usado dentro de <ThemeAndPrefsProvider>!');
  }
  return context;
}
```

### 5.3 Passo 2: Painel de Controles (`PrefsControls.jsx`) e Consumo nas Páginas

```jsx
// Arquivo: src/components/PrefsControls.jsx
// Este componente só consome o DISPATCH — ele não re-renderiza quando o tema ou a fonte mudam!
import { useThemePrefsDispatch } from '../context/ThemeAndPrefsContext';

function PrefsControls() {
  const dispatch = useThemePrefsDispatch();

  return (
    <div className="prefs-toolbar">
      <button onClick={() => dispatch({ type: 'TOGGLE_THEME' })}>
        Alternar Tema (Claro / Escuro)
      </button>
      <button onClick={() => dispatch({ type: 'INCREASE_FONT' })}>A+</button>
      <button onClick={() => dispatch({ type: 'DECREASE_FONT' })}>A-</button>
      <button onClick={() => dispatch({ type: 'SET_ACCENT_COLOR', payload: '#dc2626' })}>
        Destaque Vermelho
      </button>
      <button onClick={() => dispatch({ type: 'SET_ACCENT_COLOR', payload: '#16a34a' })}>
        Destaque Verde
      </button>
      <button onClick={() => dispatch({ type: 'RESET_PREFS' })}>Resetar Padrões</button>
    </div>
  );
}

export default PrefsControls;
```

```jsx
// Arquivo: src/pages/Home.jsx (Consumindo o estado global de tema/fonte sem Prop Drilling)
import { useThemePrefsState } from '../context/ThemeAndPrefsContext';
import PrefsControls from '../components/PrefsControls';

function Home() {
  const { theme, fontSize, accentColor } = useThemePrefsState();
  const isDark = theme === 'dark';

  return (
    <main
      style={{
        backgroundColor: isDark ? '#0f172a' : '#ffffff',
        color: isDark ? '#f8fafc' : '#0f172a',
        fontSize: `${fontSize}px`,
        padding: '24px',
        borderRadius: '8px',
      }}
    >
      <h1 style={{ color: accentColor }}>Home — Tema Global ({theme})</h1>
      <p>
        Altere as preferências abaixo e navegue para outra página (ex: /about): o tema, o
        tamanho da fonte ({fontSize}px) e a cor de destaque permanecem sincronizados!
      </p>
      <PrefsControls />
    </main>
  );
}

export default Home;
```

<div class="callout-dica">
  <p><strong>🎯 Checklist de Autoavaliação do Módulo 9 (Conclusão da Seção — Aula 124):</strong></p>
  <ul>
    <li>Você sabe explicar o que é <strong>Prop Drilling</strong> e quando preferir <em>Props/Composição (<code>children</code>)</em> antes de recorrer à Context API?</li>
    <li>Você domina a criação de um Provider customizado em <code>src/context/</code> envolvendo o <code>&lt;App /&gt;</code> no <code>src/main.jsx</code>?</li>
    <li>Você sempre encapsula o <code>useContext</code> em um <strong>Custom Hook</strong> (<code>useCounterContext</code>) com validação <em>Fail-Fast</em> caso o componente seja renderizado fora do Provider?</li>
    <li>Você sabe estruturar contextos complexos combinando <strong>Context API + <code>useReducer</code></strong> (com função pura, <code>switch (action.type)</code> e retorno imutável com <code>{ ...state }</code>)?</li>
    <li>Você entende como <code>useMemo</code> no <code>value</code> e a separação entre <code>StateContext</code> e <code>DispatchContext</code> evitam re-renders desnecessários na árvore React?</li>
  </ul>
</div>

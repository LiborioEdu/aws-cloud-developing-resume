# Dossiê de Documentação Oficial para Estudo — React Frontend: Módulo 9 (Seção 9 — Context API do React, Aulas 116 a 124)

> **Escopo do Documento:** Pesquisa completa de documentação oficial (`react.dev` — Passing Data Deeply with Context, `createContext`, `useContext`, Scaling Up with Reducer and Context e `useReducer`), modelo mental de *Prop Drilling* vs. Composição vs. Context API, criação de Providers customizados (`CounterContextProvider`), Custom Hooks de consumo com guarda de erro (`useCounterContext`), contextos complexos com `useReducer` (`TitleColorContext`), otimização de re-renders (`useMemo` / separação de contextos de estado e `dispatch`), armadilhas (*pitfalls*) e ideias/gabarito da **Tarefa 8** para a **Seção 9: Context API do React (Aulas 116 a 124)** da nota `"Curso react"`.
> **Continuidade:** Dá sequência direta ao Módulo 8 (`pesquisa_react_modulo_08.md` — React Router v6+).

---

## 1. Mapa de Referências da Documentação Oficial (`react.dev`)

| Tópico do Módulo 9 (Aulas 116–124) | Página Oficial na Documentação | URL Oficial |
| :--- | :--- | :--- |
| **Aulas 116–117:** O que é Context API, Prop Drilling e Composition vs. Context | React Docs — Passing Data Deeply with Context (Before you use context) | `https://react.dev/learn/passing-data-deeply-with-context` |
| **Aula 118:** Criando Context e Provider Customizado | React Docs — `createContext` API Reference | `https://react.dev/reference/react/createContext` |
| **Aulas 119–121:** Consumindo, Alterando Contexto e Custom Hooks | React Docs — `useContext` API Reference (Updating data & Optimizing re-renders) | `https://react.dev/reference/react/useContext` |
| **Aulas 122–123:** Contexto Complexo com `useReducer` | React Docs — Scaling Up with Reducer and Context | `https://react.dev/learn/scaling-up-with-reducer-and-context` |
| **Aulas 122–123:** Assinatura e Regras do `useReducer` | React Docs — `useReducer` API Reference | `https://react.dev/reference/react/useReducer` |

---

## 2. O Que é Context API, Prop Drilling e Context vs. Composition/Props (Aulas 116 e 117)

### 2.1 O Problema do *Prop Drilling*
No React, o fluxo padrão de dados é **top-down (Pai → Filho)** via `props`. Quando um dado global (como o usuário autenticado, o tema claro/escuro, o idioma ou um contador compartilhado entre páginas) precisa chegar a um componente que está 4 ou 5 níveis abaixo na árvore de componentes, surge o **Prop Drilling** (*perfuração de props*):

```
   <App user={user} />                     (Dono do dado)
     └─ <Layout user={user} />             (NÃO usa `user`, só repassa!)
          └─ <Header user={user} />        (NÃO usa `user`, só repassa!)
               └─ <Navbar user={user} />   (NÃO usa `user`, só repassa!)
                    └─ <UserMenu user={user} />  (Finalmente consome `user`!)
```

- **Problemas causados pelo Prop Drilling excessivo:**
  1. Componentes intermediários (`Layout`, `Header`, `Navbar`) ficam acoplados a props que eles mesmos não usam;
  2. Renomear ou mudar a assinatura da prop obriga a editar toda a cadeia intermediária;
  3. O compartilhamento entre páginas diferentes roteadas pelo React Router fica rígido e verboso.

### 2.2 O Que é a Context API?
A **Context API** é um recurso nativo do React que cria um canal de "teletransporte" de dados para uma subárvore inteira de componentes: um componente ancestral (**Provider**) disponibiliza um valor, e **qualquer componente descendente** em qualquer profundidade pode ler esse valor diretamente via **`useContext(MeuContexto)`**, pulando os componentes intermediários.

### 2.3 Quando Usar Context vs. Props / Composition (`react.dev`: *"Before you use context"*)
A documentação oficial do React alerta explicitamente: **Context é tentador, mas fácil de usar em excesso.** Antes de criar um Contexto, avalie nesta ordem:

| Abordagem | Quando Usar | Exemplo Prático |
| :--- | :--- | :--- |
| **1. Props Diretas** | Passagem de 1 ou 2 níveis entre Pai e Filho. Deixa explícito qual dado entra no componente. | `<ProductCard title={p.name} price={p.price} />` |
| **2. Component Composition (`children`)** | Um componente intermediário (`Layout`, `Sidebar`) só repassa props para um único filho interno. Passe o filho já montado via `children`! | `<Layout><UserMenu user={user} /></Layout>` |
| **3. Context API** | O mesmo dado precisa ser lido por **muitos componentes em diferentes níveis e páginas** da aplicação. | Tema (`light`/`dark`), Usuário Autenticado, Idioma (`i18n`), Roteamento (`react-router-dom`), Preferências de UI e Estado Global Compartilhado. |

---

## 3. Criando Context (`createContext`), Provider Customizado e Consumo (`useContext`) (Aulas 118 e 119)

### 3.1 Anatomia de `createContext` e do `CounterContextProvider` (Aula 118)
Por convenção de arquitetura, criamos uma pasta dedicada **`src/context/`** para os contextos da aplicação. Em vez de usar `<CounterContext.Provider value={...}>` espalhando `useState` dentro do `main.jsx` ou `App.jsx`, o padrão profissional é exportar um **Provider Customizado (`CounterContextProvider`)** que encapsula o estado e recebe `{ children }`:

```jsx
// src/context/CounterContext.jsx (Aula 118 — Criação do Context e Provider Customizado)
import { createContext, useState } from 'react';

// 1. Cria o objeto de Contexto.
// Passar `null` (ou `undefined`) como defaultValue permite detectar quando um componente
// tenta consumir o contexto FORA do Provider (validado no Custom Hook da Aula 121!).
export const CounterContext = createContext(null);

// 2. Cria o Provider Customizado encapsulando o estado e expondo via prop `value`
export function CounterContextProvider({ children }) {
  const [counter, setCounter] = useState(5);

  return (
    <CounterContext.Provider value={{ counter, setCounter }}>
      {children}
    </CounterContext.Provider>
  );
}
```

> **Nota sobre React 19 vs. React 18:** No React 18 (e versões anteriores), a sintaxe obrigatória é `<CounterContext.Provider value={...}>`. A partir do React 19, o próprio `<CounterContext value={...}>` também é aceito como atalho, mas `<CounterContext.Provider>` continua totalmente suportado e é o padrão de compatibilidade universal.

### 3.2 Envolvendo a Aplicação no `src/main.jsx` (Aula 118)
Para que **todas as páginas e componentes** (inclusive rotas do React Router) tenham acesso ao contexto, envolvemos o `<App />` com o Provider no ponto de entrada (`src/main.jsx` ou `src/index.js`):

```jsx
// src/main.jsx (Envolvendo a árvore da aplicação com os Providers)
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { CounterContextProvider } from './context/CounterContext';
import { TitleColorContextProvider } from './context/TitleColorContext';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <CounterContextProvider>
      <TitleColorContextProvider>
        <App />
      </TitleColorContextProvider>
    </CounterContextProvider>
  </React.StrictMode>
);
```

### 3.3 Consumindo o Contexto com `useContext` (Aula 119)
Qualquer página (`Home.jsx`, `About.jsx`, `Products.jsx`) pode ler diretamente o valor compartilhado chamando `useContext(CounterContext)`:

```jsx
// src/pages/Home.jsx (Aula 119 — Consumo direto via useContext antes da refatoração para Custom Hook)
import { useContext } from 'react';
import { CounterContext } from '../context/CounterContext';

export function Home() {
  const { counter } = useContext(CounterContext);

  return (
    <div>
      <h1>Home</h1>
      <p>Valor do contador vindo do Contexto: {counter}</p>
    </div>
  );
}
```

---

## 4. Alterando Valores no Contexto e Custom Hook (`useCounterContext`) (Aulas 120 e 121)

### 4.1 Alterando o Estado Compartilhado a Partir de Qualquer Componente (Aula 120)
Como o `CounterContextProvider` exportou tanto o valor (`counter`) quanto a função atualizadora (`setCounter`) no objeto `value={{ counter, setCounter }}`, um componente separado (como `src/components/ChangeCounter.jsx`) pode incrementar o contador e **todas as páginas que leem `counter` re-renderizam automaticamente com o novo valor** — inclusive ao navegar entre `/`, `/about` e `/products` via React Router!

```jsx
// src/components/ChangeCounter.jsx (Aula 120 — Alterando valor no contexto)
import { useCounterContext } from '../hooks/useCounterContext';

export function ChangeCounter() {
  const { counter, setCounter } = useCounterContext();

  return (
    <div>
      <button onClick={() => setCounter((prev) => prev + 1)}>
        Adicionar +1 ao contador (Atual: {counter})
      </button>
    </div>
  );
}
```

### 4.2 Refatorando para um Custom Hook (`useCounterContext`) com Validação de Provider (Aula 121)
Consumir `useContext(CounterContext)` diretamente em 15 arquivos diferentes obriga cada arquivo a fazer **2 imports** (`useContext` + `CounterContext`) e não protege contra o erro silencioso de esquecer o `<CounterContextProvider>` no `main.jsx`.

**Padrão Oficial de Produção (Aula 121):** Encapsular o consumo em um Custom Hook em `src/hooks/useCounterContext.js` com **validação explícita (Fail-Fast Guard)**:

```javascript
// src/hooks/useCounterContext.js (Aula 121 — Custom Hook com validação de uso fora do Provider)
import { useContext } from 'react';
import { CounterContext } from '../context/CounterContext';

export function useCounterContext() {
  const context = useContext(CounterContext);

  if (!context) {
    throw new Error(
      'useCounterContext() deve ser utilizado dentro de um <CounterContextProvider>!'
    );
  }

  return context;
}
```

- **Benefícios imediatos:**
  1. Os componentes importam apenas `useCounterContext` (1 import em vez de 2);
  2. Se um desenvolvedor usar `<Home />` em um teste unitário ou outra tela esquecendo o `<CounterContextProvider>`, o erro aponta a causa raiz exata na hora em vez de lançar `TypeError: Cannot destructure property 'counter' of 'useContext(...)' as it is null`.

---

## 5. Contexto Complexo: Combinando Context API + `useReducer` (`TitleColorContext`) (Aulas 122 e 123)

### 5.1 Por Que Combinar Context API com `useReducer`?
Quando um contexto deixa de guardar apenas um número simples (`counter`) e passa a gerenciar **múltiplas propriedades inter-relacionadas ou várias transições de estado** (ex.: cor do título, tamanho da fonte, tema, carrinho de compras com adicionar/remover/cupom/limpar), espalhar múltiplos `setState` para fora do Provider quebra o encapsulamento das regras de negócio.

Na documentação oficial (`react.dev/learn/scaling-up-with-reducer-and-context`), a arquitetura recomendada é combinar:
- **`useReducer(reducer, initialState)`:** Centraliza todas as regras de transição de estado em uma função pura `reducer(state, action)` usando `switch (action.type)` — garantindo que o estado só mude através de **ações explícitas e previsíveis** (`dispatch({ type: 'RED' })`);
- **Context API:** Distribui o `state` atual e a função `dispatch` para toda a árvore de componentes.

### 5.2 Anatomia do `TitleColorContext` (Aulas 122 e 123)

```jsx
// src/context/TitleColorContext.jsx (Aulas 122 e 123 — Context API + useReducer)
import { createContext, useReducer, useMemo } from 'react';

export const TitleColorContext = createContext(null);

// Função Reducer pura: recebe (stateAtual, action) e retorna OBRIGATORIAMENTE um novo objeto de estado
export const titleColorReducer = (state, action) => {
  switch (action.type) {
    case 'RED':
      return { ...state, color: 'red' };
    case 'BLUE':
      return { ...state, color: 'blue' };
    case 'PURPLE':
      return { ...state, color: 'purple' };
    case 'RESET':
      return { ...state, color: 'purple' };
    default:
      return state;
  }
};

export function TitleColorContextProvider({ children }) {
  const [state, dispatch] = useReducer(titleColorReducer, { color: 'purple' });

  // Otimização de Produção (react.dev): memoiza o objeto `value` para evitar re-renders
  // desnecessários nos consumidores caso o componente pai do Provider re-renderize!
  const contextValue = useMemo(() => ({ ...state, dispatch }), [state]);

  console.log('Title color context state:', state);

  return (
    <TitleColorContext.Provider value={contextValue}>
      {children}
    </TitleColorContext.Provider>
  );
}
```

```javascript
// src/hooks/useTitleColorContext.js (Custom Hook de consumo com guarda)
import { useContext } from 'react';
import { TitleColorContext } from '../context/TitleColorContext';

export function useTitleColorContext() {
  const context = useContext(TitleColorContext);

  if (!context) {
    throw new Error(
      'useTitleColorContext() deve ser utilizado dentro de um <TitleColorContextProvider>!'
    );
  }

  return context;
}
```

```jsx
// src/pages/Home.jsx (Aulas 121, 122 e 123 — Consumindo ambos os Contextos e disparando dispatch)
import { ChangeCounter } from '../components/ChangeCounter';
import { useCounterContext } from '../hooks/useCounterContext';
import { useTitleColorContext } from '../hooks/useTitleColorContext';

export function Home() {
  // 1. Contexto simples com useState (via Custom Hook)
  const { counter } = useCounterContext();

  // 2. Contexto complexo com useReducer (via Custom Hook)
  const { color, dispatch } = useTitleColorContext();

  // Aula 123: Alterando o contexto complexo enviando a action via dispatch
  const setTitleColor = (colorType) => {
    dispatch({ type: colorType });
  };

  return (
    <div>
      <h1 style={{ color }}>Home</h1>
      <p>Valor do contador: {counter}</p>

      {/* Alterando contexto simples */}
      <ChangeCounter />

      {/* Alterando contexto complexo via dispatch */}
      <div>
        <button onClick={() => setTitleColor('RED')}>Vermelho</button>
        <button onClick={() => setTitleColor('BLUE')}>Azul</button>
        <button onClick={() => setTitleColor('RESET')}>Resetar (Roxo)</button>
      </div>
    </div>
  );
}
```

### 5.3 Cuidados Críticos com Re-renders na Context API (Documentação Oficial `react.dev`)
Quando o `value` de um `<Context.Provider value={...}>` muda (comparado via `Object.is`), **TODOS os componentes descendentes que chamam `useContext(Context)` re-renderizam automaticamente**, mesmo que usem apenas uma propriedade que não mudou!

**As 3 Técnicas Oficiais para Evitar Re-renders Excessivos:**
1. **Memoizar o objeto `value` com `useMemo`:**
   - Se você passa `value={{ counter, setCounter }}` inline, toda vez que o componente ancestral do Provider re-renderizar, um **novo objeto literal `{}`** é criado na memória (`prevObj !== nextObj`), forçando re-render em toda a aplicação. Envolver com `useMemo(() => ({ counter, setCounter }), [counter])` estabiliza a referência!
2. **Separar Contexto de Estado e Contexto de Dispatch (Padrão `react.dev/learn/scaling-up-with-reducer-and-context`):**
   - A função `dispatch` retornada por `useReducer` tem **identidade 100% estável garantida pelo React** (nunca muda entre renders!).
   - Se você criar dois contextos — `TitleColorStateContext` (só o `state`) e `TitleColorDispatchContext` (só o `dispatch`) —, os componentes que **apenas disparam ações** (como botões de trocar cor/tema) **NUNCA re-renderizam quando o estado muda**!
   ```jsx
   const TitleColorStateContext = createContext(null);
   const TitleColorDispatchContext = createContext(null);

   export function TitleColorProvider({ children }) {
     const [state, dispatch] = useReducer(titleColorReducer, { color: 'purple' });
     return (
       <TitleColorStateContext.Provider value={state}>
         <TitleColorDispatchContext.Provider value={dispatch}>
           {children}
         </TitleColorDispatchContext.Provider>
       </TitleColorStateContext.Provider>
     );
   }
   ```
3. **Dividir Contextos por Domínio e Frequência de Atualização:**
   - Nunca crie um único `AppGlobalContext` misturando dados que quase nunca mudam (`theme`, `authUser`) com dados de alta frequência (`mousePosition`, `searchInput`, `cartTimer`).

---

## 6. Ideias e Requisitos Práticos — Tarefa 8 (Aula 124)

### 6.1 Proposta de Laboratório Prático da Tarefa 8: *Sistema Global de Preferências & Tema + Carrinho / Notificações com Context API + `useReducer`*
Para consolidar todos os pilares da Seção 9 (Aulas 116 a 124) de forma prática e aplicável a um projeto real (inclusive integrando com o React Router da Seção 8):

- **Requisitos Obrigatórios da Tarefa 8:**
  1. Criar um contexto complexo **`ThemeAndPrefsContext`** (em `src/context/ThemeAndPrefsContext.jsx`) usando **`createContext` + `useReducer`** gerenciando pelo menos 3 propriedades no estado inicial: `{ theme: 'light', fontSize: 16, accentColor: '#2563eb' }`;
  2. Implementar ações no `reducer` para:
     - `TOGGLE_THEME` (alterna entre `'light'` e `'dark'`);
     - `INCREASE_FONT` / `DECREASE_FONT` (com limites seguros entre `12px` e `24px`);
     - `SET_ACCENT_COLOR` (recebendo `action.payload`);
     - `RESET_PREFS` (restaura os padrões iniciais);
  3. Criar o Custom Hook **`useThemeAndPrefs()`** (em `src/hooks/useThemeAndPrefs.js`) com validação obrigatória caso seja usado fora do Provider;
  4. Separar ou memoizar o `value` com `useMemo` (ou separar `StateContext` e `DispatchContext`) para demonstrar domínio de performance;
  5. Consumir o estado em **pelo menos 2 páginas diferentes** (`Home` e `About`/`Settings` via React Router) comprovando que alterar o tema e o tamanho da fonte na página de Configurações reflete instantaneamente na Home e na Navbar sem *Prop Drilling*.

### 6.2 Gabarito de Referência da Tarefa 8 (`src/context/ThemeAndPrefsContext.jsx`)

```jsx
// src/context/ThemeAndPrefsContext.jsx (Gabarito da Tarefa 8 — Context + useReducer + Split/Memo)
import { createContext, useContext, useReducer, useMemo } from 'react';

const INITIAL_PREFS = {
  theme: 'light',
  fontSize: 16,
  accentColor: '#2563eb',
};

const ThemePrefsStateContext = createContext(null);
const ThemePrefsDispatchContext = createContext(null);

function themePrefsReducer(state, action) {
  switch (action.type) {
    case 'TOGGLE_THEME':
      return { ...state, theme: state.theme === 'light' ? 'dark' : 'light' };
    case 'INCREASE_FONT':
      return { ...state, fontSize: Math.min(24, state.fontSize + 2) };
    case 'DECREASE_FONT':
      return { ...state, fontSize: Math.max(12, state.fontSize - 2) };
    case 'SET_ACCENT_COLOR':
      return { ...state, accentColor: action.payload };
    case 'RESET_PREFS':
      return INITIAL_PREFS;
    default:
      throw new Error(`Ação desconhecida no themePrefsReducer: ${action.type}`);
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

export function useThemePrefsState() {
  const ctx = useContext(ThemePrefsStateContext);
  if (!ctx) {
    throw new Error('useThemePrefsState deve ser usado dentro de <ThemeAndPrefsProvider>');
  }
  return ctx;
}

export function useThemePrefsDispatch() {
  const ctx = useContext(ThemePrefsDispatchContext);
  if (!ctx) {
    throw new Error('useThemePrefsDispatch deve ser usado dentro de <ThemeAndPrefsProvider>');
  }
  return ctx;
}
```

---

## 7. Resumo de Armadilhas (Checklist de Revisão para o Módulo 9)

| # | Armadilha Comum (Bug) | Por Que Acontece | Correção Recomendada |
| :--- | :--- | :--- | :--- |
| **1** | `Cannot destructure property 'counter' of 'useContext(...)' as it is null` | O componente consumiu o contexto fora da árvore envolvida pelo `<CounterContextProvider>` no `main.jsx` | Envolver `<App />` com o Provider e usar Custom Hook com guarda `if (!context) throw new Error(...)` |
| **2** | Mutar o `state` dentro do `reducer` (`state.color = 'red'; return state;`) | O `useReducer` compara referências (`Object.is(prevState, nextState)`). Se retornar a mesma referência mutada, o React **não re-renderiza** | Retornar sempre um **novo objeto** usando spread: `return { ...state, color: 'red' };` |
| **3** | Re-renderização em cascata de toda a árvore a cada render do pai do Provider | Passar um objeto literal novo inline `value={{ state, dispatch }}` sem `useMemo` | Memoizar o `value` com `useMemo` ou separar `StateContext` e `DispatchContext` |
| **4** | Usar Context API para estado que só pertence a 1 formulário local ou lista simples | Polui a árvore global de Providers e acopla componentes reutilizáveis ao contexto | Manter estado local com `useState` e usar **Props / Composition (`children`)** antes de recorrer a Context |
| **5** | Esquecer o `default:` no `switch (action.type)` do reducer | Se uma `action.type` for disparada com erro de digitação (`'REED'`), o reducer retorna `undefined` e apaga o estado inteiro! | Sempre definir `default: return state;` (ou lançar erro em dev) |

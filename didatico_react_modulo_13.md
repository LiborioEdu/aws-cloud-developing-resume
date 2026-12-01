# React Frontend — Módulo 13 — FINAL (`react-modulo-13`): 13. React com TypeScript, ES6+, APIs REST & Projeto MoviesLib com TMDB (Seções 15 a 20 — Aulas 317 a 378)

> **Referência de Formatação para o Antigravity Design:** Este documento conclui a trilha **React Frontend** seguindo exatamente o padrão didático de **documentação para estudo** estabelecido nos módulos anteriores (`modules/react-modulo-01.html`, `02.html` e `didatico_react_modulo_03.md` a `12.md`), contendo o identificador `react-modulo-13`, as 6 âncoras oficiais (`#react13-es6-moderno`, `#react13-apis-rest`, `#react13-react-typescript`, `#react13-todo-ts-modal`, `#react13-api-tmdb`, `#react13-lab`), tabelas de referência (ES6+, Verbos & Status Codes HTTP, `interface` vs. `type`, eventos/hooks React+TS e endpoints TMDB), blocos de código JS/JSX/TSX comentados e callouts `.callout-alerta` e `.callout-dica`.

---

<span class="anchor" id="react-modulo-13"></span>
# 13. React com TypeScript, ES6+, APIs REST & Projeto TMDB (Módulo Final)

---

<span class="anchor-h2" id="react13-es6-moderno"></span>
## 1. Apêndice A — JavaScript Moderno ES6+ Essencial para React (Seção 15)

Todo código React idiomático — de *props destructuring* a atualizações imutáveis de estado e renderização de listas — apoia-se diretamente nos recursos introduzidos a partir do **ECMAScript 2015 (ES6+)**. Este apêndice consolida a base linguística para consulta rápida sempre que você revisar ou refatorar código React.

### 1.1 `var` vs. `let` vs. `const`, Escopo de Bloco e *Temporal Dead Zone (TDZ)*

| Característica | `var` (Legado — Evitar) | `let` (ES6+) | `const` (ES6+ — Padrão) |
| :--- | :--- | :--- | :--- |
| **Escopo** | Função (*function-scoped* — vaza de `if`/`for`!) | **Bloco** (`{ ... }`) | **Bloco** (`{ ... }`) |
| **Hoisting / TDZ** | Içada e inicializada como `undefined` | Içada na **Temporal Dead Zone (TDZ)** (`ReferenceError` se lida antes) | Içada na **Temporal Dead Zone (TDZ)** (`ReferenceError` se lida antes) |
| **Reatribuição** | Permitida | Permitida | **Proibida** (`TypeError` ao reatribuir a referência) |
| **Uso no React** | Nunca | Contadores de loop, variáveis temporárias reatribuídas | **95% das declarações** (estados `[val, setVal]`, componentes, funções, props) |

### 1.2 Arrow Functions (`=>`), `this` Léxico, Métodos Funcionais Imutáveis e Classes

Diferente das funções tradicionais (`function () {}`), cujo valor de `this` varia dinamicamente conforme *quem chamou* a função, uma **Arrow Function herda o `this` léxico do escopo pai onde foi declarada** — eliminando bugs clássicos de callbacks e a necessidade do antigo `.bind(this)`.

Além disso, no React evitamos métodos que **mutam** arrays originais (`push`, `pop`, `splice`, `sort` in-place) e construímos toda a lógica sobre os métodos funcionais **imutáveis** (`filter`, `map`, `reduce`), combinados com **Destructuring**, **Template Literals** e **Spread/Rest (`...`)**:

```javascript
// Apêndice A: Kit de sobrevivência ES6+ usado em 100% dos projetos React
const products = [
  { id: 1, name: 'Teclado Mecânico', price: 250, available: true },
  { id: 2, name: 'Mouse Gamer', price: 120, available: false },
  { id: 3, name: 'Monitor 4K', price: 1200, available: true },
];

// 1. Encadeamento imutável: filter → map + Destructuring + Template Literal
const availableLabels = products
  .filter((product) => product.available)
  .map(({ name, price }) => `${name} — R$ ${price.toFixed(2)}`);

// 2. reduce: agrega um array inteiro em um único valor (ex.: total do carrinho)
const totalAvailable = products
  .filter((p) => p.available)
  .reduce((acc, item) => acc + item.price, 0); // 1450

// 3. Rest (...) coleta o restante; Spread (...) cria cópia rasa imutável
const [firstProduct, ...otherProducts] = products;
const discountedFirst = { ...firstProduct, price: 229.9 }; // NÃO altera `firstProduct`!

// 4. Retorno implícito de objeto literal em Arrow Function exige parênteses ({ ... })!
const createBadge = (label, active = true) => ({ label, active });

// 5. Classes ES6 e Herança com extends / super
class Product {
  constructor(name, price) {
    this.name = name;
    this.price = price;
  }

  priceWithDiscount(percent) {
    return this.price * ((100 - percent) / 100);
  }
}

class PhysicalProduct extends Product {
  constructor(name, price, colors) {
    super(name, price); // Obrigatório chamar super() antes de acessar `this`
    this.colors = colors;
  }
}
```

### 1.3 Tabela Resumo: Onde Cada Recurso ES6+ Aparece no React

| Recurso ES6+ | Sintaxe | Uso Direto no Dia a Dia com React |
| :--- | :--- | :--- |
| **Destructuring** | `function Card({ title, price })` | Desestruturar `props`, retorno de `useState`/`useParams` e respostas JSON |
| **Spread (`...`)** | `setTasks((prev) => [...prev, newTask])` | Adicionar/atualizar itens em estados de array e objeto sem mutar o estado anterior |
| **Rest (`...`)** | `function Button({ variant, ...rest })` | Repassar atributos HTML nativos (`disabled`, `type`, `onClick`) em componentes de UI |
| **Template Literals** | `` `${apiUrl}/movie/${id}?${apiKey}` `` | Montar URLs dinâmicas de APIs REST e classes condicionais no `className` |
| **`map` / `filter` / `reduce`** | `items.filter(...).map((item) => <Li />)` | Renderizar listas com `key`, remover itens e somar totais derivados |
| **Optional Chaining & Nullish** | `movie?.genres?.[0]?.name ?? 'N/A'` | Ler propriedades aninhadas de APIs sem disparar `Cannot read properties of undefined` |

<div class="callout-alerta">
  <p><strong>⚠️ 2 Pegadinhas Clássicas do ES6+ no React:</strong></p>
  <ol>
    <li><strong><code>const</code> NÃO congela objetos/arrays:</strong> <code>const</code> impede reatribuir a variável (<code>user = {}</code>), mas não impede mutar propriedades internas (<code>user.name = 'Ana'</code>). No React, mutar um objeto dentro de <code>const</code> quebra a detecção de mudanças do <code>useState</code> — sempre crie nova referência via spread <code>{ ...user, name: 'Ana' }</code>!</li>
    <li><strong>Objeto literal em Arrow Function sem parênteses:</strong> Escrever <code>const fn = (x) =&gt; { id: x }</code> faz o JavaScript interpretar <code>{ ... }</code> como corpo de função e retornar <code>undefined</code>. Para retorno implícito de objeto, envolva em parênteses: <code>const fn = (x) =&gt; ({ id: x })</code>.</li>
  </ol>
</div>

---

<span class="anchor-h2" id="react13-apis-rest"></span>
## 2. Apêndice B — APIs REST/RESTful, Verbos e Status HTTP (Seção 16)

Em arquiteturas web modernas, o Front-end React (SPA) é completamente desacoplado do Back-end: eles conversam pela rede trocando representações **JSON** através do protocolo **HTTP**, seguindo o estilo arquitetural **REST** (*Representational State Transfer*).

### 2.1 Verbos (Métodos) HTTP e Semântica CRUD

| Verbo HTTP | Operação CRUD | Envia Body? | Seguro (*Safe*)? | Idempotente? | Exemplo Real de Endpoint |
| :--- | :--- | :---: | :---: | :---: | :--- |
| **`GET`** | Leitura (*Read*) | Não | Sim | Sim | `GET /3/movie/top_rated` |
| **`POST`** | Criação (*Create*) | Sim | Não | **Não** *(chamar 2x cria 2 registros)* | `POST /api/users/register` |
| **`PUT`** | Substituição Completa (*Replace*) | Sim | Não | Sim | `PUT /api/tasks/42` |
| **`PATCH`** | Atualização Parcial (*Update*) | Sim | Não | Condicional | `PATCH /api/tasks/42` |
| **`DELETE`** | Remoção (*Delete*) | Opcional | Não | Sim | `DELETE /api/tasks/42` |

### 2.2 Tabela de Referência de HTTP Status Codes (`2xx` a `5xx`)

Saber ler rapidamente o código de status retornado na aba **Network** do DevTools ou no Postman/Insomnia economiza horas de depuração:

| Faixa | Categoria | Códigos Essenciais e Como o Front-end React Deve Reagir |
| :--- | :--- | :--- |
| **`2xx`** | **Sucesso** | **`200 OK`** (leitura/atualização concluída), **`201 Created`** (recurso criado via `POST`), **`204 No Content`** (`DELETE` sem corpo JSON — atenção: **não** chame `res.json()` em um `204`!) |
| **`3xx`** | **Redirecionamento** | **`301 Moved Permanently`**, **`302 Found`**, **`304 Not Modified`** (navegador reaproveita resposta em cache) |
| **`4xx`** | **Erro do Cliente** | **`400 Bad Request`** (JSON malformado), **`401 Unauthorized`** (token JWT/API key ausente ou expirado → redirecionar para `/login`), **`403 Forbidden`** (autenticado, mas sem permissão), **`404 Not Found`** (recurso/URL inexistente), **`422 Unprocessable Entity`** (erros de validação de formulário), **`429 Too Many Requests`** (*rate limit* atingido) |
| **`5xx`** | **Erro do Servidor** | **`500 Internal Server Error`**, **`502 Bad Gateway`**, **`503 Service Unavailable`**, **`504 Gateway Timeout`** → exibir mensagem amigável com botão *"Tentar novamente"* |

<div class="callout-alerta">
  <p><strong>⚠️ Armadilha Universal do <code>fetch()</code> — Status <code>401</code>/<code>404</code>/<code>500</code> NÃO Caem no <code>catch</code>!</strong><br>
  A API nativa <code>fetch()</code> só rejeita a Promise quando há falha de rede (offline, DNS inválido, bloqueio de CORS ou <code>AbortController</code>). Se o servidor responder <code>401 Unauthorized</code> ou <code>404 Not Found</code>, a Promise resolve normalmente! Por isso, <strong>SEMPRE valide <code>if (!res.ok) throw new Error(...)</code></strong> antes de ler <code>await res.json()</code>!</p>
</div>

<div class="callout-dica">
  <p><strong>💡 Fluxo Profissional com Postman / Insomnia Antes de Codar no React:</strong> Nunca escreva um <code>useEffect</code> de integração "às cegas". Primeiro crie uma <em>Collection</em> no Postman ou Insomnia com variáveis de ambiente (<code>{{baseUrl}}</code>, <code>{{token}}</code>), valide os cabeçalhos (<code>Content-Type</code>, <code>Authorization: Bearer</code>), teste Query Strings (<code>?query=matrix</code>) e copie o <strong>contrato exato do JSON de sucesso e de erro</strong> — esse contrato virará diretamente suas <code>interfaces</code> no TypeScript!</p>
</div>

---

<span class="anchor-h2" id="react13-react-typescript"></span>
## 3. React com TypeScript: Props, Eventos, Hooks e Context Tipados (Seções 17 e 18)

O **TypeScript** adiciona **tipagem estática em tempo de compilação** ao JavaScript. Em projetos React reais, isso elimina uma categoria inteira de bugs silenciosos em produção (passar prop com nome errado, esquecer que um estado pode ser `null`, ler uma propriedade que não existe no retorno da API) e transforma o **autocomplete do VS Code** em documentação viva!

```bash
# Setup oficial Vite + React + TypeScript (gera tsconfig.json, vite-env.d.ts e .tsx)
npm create vite@latest react-ts-app -- --template react-ts
```

### 3.1 `interface` vs. `type` e `enum` vs. *Union Types* Literais

| Critério | `interface` | `type` (Type Alias) |
| :--- | :--- | :--- |
| **Melhor uso no React** | Contratos de objetos, modelos de API (`IMovie`, `ITask`) e **Props de componentes** (`interface Props { ... }`) | **Union Types** (`type Status = 'idle' \| 'loading' \| 'error'`), interseções (`&`), tuplas e assinaturas de funções |
| **Extensibilidade** | Herança limpa via `interface AdminProps extends UserProps` + *declaration merging* | Composição via interseção `type AdminProps = UserProps & { role: string }` |
| **Primitivos / Uniões** | Não suporta primitivos nem uniões diretas | Suporta qualquer tipo TypeScript |

<div class="callout-dica">
  <p><strong>💡 Prefira <em>Union Types Literais</em> em Vez de <code>enum</code> no TypeScript Moderno:</strong> Um <code>enum Category { JS = 'JavaScript', TS = 'TypeScript' }</code> gera código JavaScript extra em tempo de execução e não é compatível com modos modernos como <code>erasableSyntaxOnly</code> (TS 5.8+). Já <code>type Category = 'JavaScript' | 'TypeScript' | 'Python';</code> tem <strong>zero custo no bundle final</strong>, oferece autocomplete idêntico e é o padrão recomendado nos projetos React atuais!</p>
</div>

### 3.2 Tabela de Referência: Tipando Hooks, Props e Eventos no React + TypeScript

| Recurso React | Sintaxe Tipada no TypeScript (`.tsx`) | Observação Importante |
| :--- | :--- | :--- |
| **Props + `children`** | `interface CardProps { title: string; children: React.ReactNode; }` | `React.ReactNode` aceita JSX, strings, números, fragmentos e `null` |
| **`useState` com primitivo** | `const [count, setCount] = useState(0);` | Inferência automática (`number`) — não precisa redundância |
| **`useState` com array ou `null`** | `const [tasks, setTasks] = useState<ITask[]>([]);`<br>`const [user, setUser] = useState<IUser \| null>(null);` | **Obrigatório passar o generic `<T>`!** Sem ele, `[]` é inferido como `never[]`! |
| **Setter passado via Prop** | `setTasks: React.Dispatch<React.SetStateAction<ITask[]>>` | Mantém suporte a valor direto **e** *functional update* (`prev => ...`) |
| **`useRef` para elemento DOM** | `const inputRef = useRef<HTMLInputElement>(null);` | Inicialize com `null` e acesse com `inputRef.current?.focus()` |
| **Evento de `<input>`** | `(e: React.ChangeEvent<HTMLInputElement>) => ...` | Dá autocomplete exato em `e.target.value` e `e.target.files` |
| **Evento de `<form>`** | `(e: React.FormEvent<HTMLFormElement>) => ...` | Dá autocomplete em `e.preventDefault()` |
| **Evento de `<button>`** | `(e: React.MouseEvent<HTMLButtonElement>) => ...` | Útil para `e.stopPropagation()` e coordenadas de clique |
| **Context API Tipada** | `createContext<IAppContext \| null>(null)` | Sempre encapsular em um Custom Hook com *type guard* eliminando `null` |

### 3.3 Context API 100% Tipada com Custom Hook (*Type Guard*)

```tsx
// src/context/AppContext.tsx — Padrão oficial React + TypeScript (sem `any` e sem `!` perigoso)
import { createContext, useContext, ReactNode } from 'react';

export interface IAppContext {
  language: 'JavaScript' | 'TypeScript';
  framework: string;
  projectsCount: number;
}

// Valor padrão `null` obriga o consumidor a passar pelo Custom Hook seguro abaixo
export const AppContext = createContext<IAppContext | null>(null);

interface AppProviderProps {
  children: ReactNode;
}

export function AppProvider({ children }: AppProviderProps) {
  const contextValue: IAppContext = {
    language: 'TypeScript',
    framework: 'React 18+',
    projectsCount: 13,
  };

  return <AppContext.Provider value={contextValue}>{children}</AppContext.Provider>;
}

// Custom Hook com Type Narrowing: garante retorno `IAppContext` (nunca `null`!)
export function useAppContext(): IAppContext {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useAppContext deve ser utilizado dentro de <AppProvider>');
  }
  return ctx;
}
```

<div class="callout-alerta">
  <p><strong>⚠️ Armadilha do <code>useState([])</code> Sem Generic no TypeScript Strict:</strong> Se você escrever <code>const [tasks, setTasks] = useState([]);</code> com <code>"strict": true</code> no <code>tsconfig.json</code>, o TypeScript infere o tipo <strong><code>never[]</code></strong> e bloqueará qualquer tentativa futura de chamar <code>setTasks([...tasks, novaTarefa])</code>! Sempre declare explicitamente o generic para arrays vazios e estados anuláveis: <code>useState&lt;ITask[]&gt;([])</code> e <code>useState&lt;ITask | null&gt;(null)</code>. E fuja de <code>any</code> em eventos — use <code>ChangeEvent</code> e <code>FormEvent</code>!</p>
</div>

---

<span class="anchor-h2" id="react13-todo-ts-modal"></span>
## 4. Projeto To-Do List em React + TypeScript com Modal (Seção 19)

O projeto **To-Do List React+TS** coloca a tipagem estrita à prova com um padrão muito comum em aplicações corporativas: **reaproveitar o mesmo componente `<TaskForm />`** tanto para **Criar** uma nova tarefa na página principal quanto para **Editar** uma tarefa existente dentro de um **`<Modal />`** reutilizável!

### 4.1 Contrato de Domínio (`src/interfaces/Task.ts`)

```typescript
// src/interfaces/Task.ts
export interface ITask {
  id: number;
  title: string;
  difficulty: number;
}
```

### 4.2 Componente `<TaskForm />` Reutilizável (Criação + Edição Tipadas)

Observe como as props opcionais (`?`) permitem que o mesmo formulário funcione nos dois modos com validação total do compilador TypeScript:

```tsx
// src/components/TaskForm.tsx — Formulário dual (Criar/Editar) com eventos 100% tipados
import React, { useState, useEffect, ChangeEvent, FormEvent } from 'react';
import { ITask } from '../interfaces/Task';

interface TaskFormProps {
  btnText: string;
  taskList: ITask[];
  setTaskList?: React.Dispatch<React.SetStateAction<ITask[]>>;
  task?: ITask | null; // Presente apenas no modo Edição (dentro do Modal)
  handleUpdate?: (id: number, title: string, difficulty: number) => void;
}

export function TaskForm({
  btnText,
  taskList,
  setTaskList,
  task,
  handleUpdate,
}: TaskFormProps) {
  const [id, setId] = useState<number>(0);
  const [title, setTitle] = useState<string>('');
  const [difficulty, setDifficulty] = useState<number>(0);

  // Sincroniza os campos do formulário sempre que uma tarefa for selecionada para edição
  useEffect(() => {
    if (task) {
      setId(task.id);
      setTitle(task.title);
      setDifficulty(task.difficulty);
    }
  }, [task]);

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const cleanedTitle = title.trim();
    if (!cleanedTitle) return;

    if (handleUpdate) {
      // Modo Edição (Modal)
      handleUpdate(id, cleanedTitle, difficulty);
    } else if (setTaskList) {
      // Modo Criação (Página Principal)
      const newTask: ITask = {
        id: Date.now(),
        title: cleanedTitle,
        difficulty,
      };
      setTaskList((prev) => [...prev, newTask]);
      setTitle('');
      setDifficulty(0);
    }
  };

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.name === 'title') {
      setTitle(e.target.value);
    } else {
      setDifficulty(Number(e.target.value) || 0);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <div>
        <label htmlFor="title">Título:</label>
        <input
          id="title"
          type="text"
          name="title"
          placeholder="Título da tarefa"
          value={title}
          onChange={handleChange}
          required
        />
      </div>

      <div>
        <label htmlFor="difficulty">Dificuldade (0 a 10):</label>
        <input
          id="difficulty"
          type="number"
          name="difficulty"
          min={0}
          max={10}
          value={difficulty}
          onChange={handleChange}
        />
      </div>

      <button type="submit">{btnText}</button>
    </form>
  );
}
```

### 4.3 Componente `<Modal />` Declarativo e Acessível (`src/components/Modal.tsx`)

Em vez de manipular classes CSS diretamente no DOM via `document.querySelector('#modal').classList.add('hide')` (abordagem imperativa), em React moderno controlamos o Modal **declarativamente** via prop booleana `isOpen` + `children: React.ReactNode`:

```tsx
// src/components/Modal.tsx — Modal declarativo, tipado e com proteção de Event Bubbling
import React from 'react';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
}

export function Modal({ isOpen, onClose, title = 'Editar Tarefa', children }: ModalProps) {
  // Se fechado, não monta o conteúdo no DOM (evita custos e mantém acessibilidade limpa)
  if (!isOpen) return null;

  return (
    <div
      className="modal-overlay"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      {/* ⚠️ CRÍTICO: e.stopPropagation() impede que cliques dentro do formulário fechem o Modal! */}
      <div className="modal-content" onClick={(e: React.MouseEvent<HTMLDivElement>) => e.stopPropagation()}>
        <header>
          <h2>{title}</h2>
          <button type="button" onClick={onClose} aria-label="Fechar modal">
            ✕
          </button>
        </header>
        {children}
      </div>
    </div>
  );
}
```

<div class="callout-alerta">
  <p><strong>⚠️ Armadilha do <em>Event Bubbling</em> em Modais:</strong> Como o <code>onClick={onClose}</code> está no fundo escuro externo (<code>.modal-overlay</code>) para fechar o modal ao clicar fora, qualquer clique dentro de um <code>&lt;input&gt;</code> ou botão interno sobe (<em>bubbles</em>) pela árvore do DOM até o overlay e <strong>fecha o modal no meio da digitação</strong> se você esquecer <code>onClick={(e) =&gt; e.stopPropagation()}</code> no container interno <code>.modal-content</code>!</p>
</div>

---

<span class="anchor-h2" id="react13-api-tmdb"></span>
## 5. Projeto MoviesLib: Consumo da API do TMDB com React (Seção 20)

O **MoviesLib** é um catálogo interativo de filmes alimentado em tempo real pela API pública profissional do **The Movie Database (TMDB v3)** — integrando **React Router v6+** (`Home`, `/movie/:id` e `/search?q=...`), variáveis de ambiente no **Vite**, tratamento de imagens remotas com fallback e formatação internacional de moedas via `Intl.NumberFormat`.

### 5.1 Configuração Segura das Variáveis de Ambiente (`.env.local`)

Crie uma conta gratuita em `themoviedb.org`, gere sua chave de API v3 nas configurações de desenvolvedor e configure `.env.local` (fora do Git!):

```bash
# .env.local (Na raiz do projeto Vite — prefixo VITE_ obrigatório!)
VITE_API_KEY=api_key=SUA_CHAVE_TMDB_AQUI
VITE_API=https://api.themoviedb.org/3/movie/
VITE_SEARCH=https://api.themoviedb.org/3/search/movie
VITE_IMG=https://image.tmdb.org/t/p/w500/
```

<div class="callout-dica">
  <p><strong>💡 Dica de Autenticação Moderna TMDB v3:</strong> Além do parâmetro <code>?api_key=...</code> usado nas aulas, a documentação atual do TMDB também suporta — e recomenda — enviar o <strong>API Read Access Token</strong> no cabeçalho HTTP: <code>headers: { Authorization: `Bearer ${import.meta.env.VITE_TMDB_TOKEN}`, accept: 'application/json' }</code>, evitando expor a credencial na query string da URL!</p>
</div>

### 5.2 Tabela de Endpoints e Imagens Oficiais do TMDB v3

| Tela / Rota SPA | Endpoint TMDB v3 | Campos Principais Retornados |
| :--- | :--- | :--- |
| **Home (`/`) — Top Rated** | `GET https://api.themoviedb.org/3/movie/top_rated?api_key=...&language=pt-BR` | `{ page, results: Movie[], total_pages }` |
| **Detalhes (`/movie/:id`)** | `GET https://api.themoviedb.org/3/movie/{id}?api_key=...&language=pt-BR` | `title`, `tagline`, `budget`, `revenue`, `runtime`, `overview`, `vote_average`, `poster_path` |
| **Busca (`/search?q=...`)** | `GET https://api.themoviedb.org/3/search/movie?api_key=...&query={termo}&language=pt-BR` | Mesma estrutura paginada de `top_rated` (use sempre `encodeURIComponent(query)`) |
| **Pôster do Filme** | `https://image.tmdb.org/t/p/w500/{movie.poster_path}` | Se `poster_path === null`, renderize um placeholder local para evitar erro 404 |

### 5.3 Página de Detalhes do Filme (`/movie/:id`) com `AbortController` e `Intl.NumberFormat`

```jsx
// src/pages/Movie.jsx — Consumo robusto do endpoint /movie/{id} do TMDB
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';

const moviesURL = import.meta.env.VITE_API;
const apiKey = import.meta.env.VITE_API_KEY;
const imageUrl = import.meta.env.VITE_IMG;

// Formatação monetária nativa do JS (evita bibliotecas pesadas só para formatar dólares!)
const formatCurrency = (value) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(value || 0);

export function Movie() {
  const { id } = useParams();
  const [movie, setMovie] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const controller = new AbortController();

    async function fetchMovieDetails() {
      setLoading(true);
      setError(null);

      try {
        const res = await fetch(`${moviesURL}${id}?${apiKey}&language=pt-BR`, {
          signal: controller.signal,
        });

        // ✅ Valida HTTP status (ex.: 401 chave inválida ou 404 filme inexistente)
        if (!res.ok) {
          throw new Error(`Falha ao carregar filme (HTTP ${res.status})`);
        }

        const data = await res.json();
        setMovie(data);
      } catch (err) {
        if (err.name !== 'AbortError') {
          setError(err.message);
        }
      } finally {
        setLoading(false);
      }
    }

    fetchMovieDetails();
    return () => controller.abort(); // Cleanup evita Race Condition ao trocar rapidamente de filme!
  }, [id]);

  if (loading) return <p>Carregando detalhes do filme...</p>;
  if (error) return <p role="alert">Erro: {error}</p>;
  if (!movie) return <p>Filme não encontrado.</p>;

  return (
    <article className="movie-page">
      <img
        src={movie.poster_path ? `${imageUrl}${movie.poster_path}` : '/placeholder-poster.png'}
        alt={movie.title}
      />
      <h1>{movie.title}</h1>
      {movie.tagline && <p className="tagline">"{movie.tagline}"</p>}

      <div className="movie-metrics">
        <p><strong>Nota média:</strong> ⭐ {movie.vote_average.toFixed(1)}</p>
        <p><strong>Orçamento:</strong> {formatCurrency(movie.budget)}</p>
        <p><strong>Receita:</strong> {formatCurrency(movie.revenue)}</p>
        <p><strong>Duração:</strong> {movie.runtime} minutos</p>
      </div>

      <section>
        <h2>Sinopse</h2>
        <p>{movie.overview || 'Sinopse indisponível em português.'}</p>
      </section>
    </article>
  );
}
```

<div class="callout-alerta">
  <p><strong>⚠️ 2 Armadilhas Clássicas ao Consumir a API do TMDB com Vite:</strong></p>
  <ol>
    <li><strong>Esquecer o prefixo <code>VITE_</code> ou não reiniciar o servidor:</strong> <code>import.meta.env.API_KEY</code> sempre retorna <code>undefined</code> no Vite! Toda variável pública precisa começar com <code>VITE_</code>, e após editar <code>.env.local</code> você deve reiniciar o <code>npm run dev</code>.</li>
    <li><strong>URL quebrada <code>.../w500null</code>:</strong> Filmes antigos ou independentes frequentemente retornam <code>poster_path: null</code>. Concatenar direto <code>`${imageUrl}${movie.poster_path}`</code> dispara dezenas de erros 404 na aba Network — use sempre a guarda <code>movie.poster_path ? ... : '/placeholder-poster.png'</code>!</li>
  </ol>
</div>

---

<span class="anchor-h2" id="react13-lab"></span>
## 6. Laboratório Final Integrado: MoviesLib em TypeScript e Encerramento da Trilha

Para coroar todos os **13 módulos da trilha React Frontend**, o projeto final integrador une as **Seções 17–19 (React + TypeScript)** com a **Seção 20 (MoviesLib + API TMDB)**, **Context API + `useReducer`** e **Deploy SPA na Vercel**!

### 6.1 Desafio Prático Integrador — *MoviesLib Pro em React + TypeScript*

1. **Inicialize o projeto em TypeScript estrito:**
   ```bash
   npm create vite@latest movieslib-ts -- --template react-ts
   cd movieslib-ts
   npm install react-router-dom react-icons
   ```
2. **Crie os contratos tipados da API do TMDB (`src/types/tmdb.ts`):**
   ```typescript
   // src/types/tmdb.ts — Contratos de resposta da API TMDB v3
   export interface IMovieSummary {
     id: number;
     title: string;
     poster_path: string | null;
     vote_average: number;
     release_date: string;
   }

   export interface IMovieDetails extends IMovieSummary {
     tagline: string;
     overview: string;
     budget: number;
     revenue: number;
     runtime: number;
   }

   // Interface genérica reutilizável para qualquer endpoint paginado do TMDB (top_rated, search, etc.)
   export interface ITmdbPagedResponse<T> {
     page: number;
     results: T[];
     total_pages: number;
     total_results: number;
   }
   ```
3. **Implemente a página de Busca Tipada (`/search?q=...`) (`src/pages/Search.tsx`):**
   ```tsx
   // src/pages/Search.tsx — Busca tipada com useSearchParams + encodeURIComponent + AbortController
   import { useEffect, useState } from 'react';
   import { useSearchParams, Link } from 'react-router-dom';
   import { IMovieSummary, ITmdbPagedResponse } from '../types/tmdb';

   const searchURL = import.meta.env.VITE_SEARCH as string;
   const apiKey = import.meta.env.VITE_API_KEY as string;
   const imageUrl = import.meta.env.VITE_IMG as string;

   export function Search() {
     const [searchParams] = useSearchParams();
     const query = searchParams.get('q') ?? '';

     const [movies, setMovies] = useState<IMovieSummary[]>([]);
     const [loading, setLoading] = useState<boolean>(false);

     useEffect(() => {
       if (!query.trim()) {
         setMovies([]);
         return;
       }

       const controller = new AbortController();

       async function searchMovies() {
         setLoading(true);
         try {
           const url = `${searchURL}?${apiKey}&query=${encodeURIComponent(query)}&language=pt-BR`;
           const res = await fetch(url, { signal: controller.signal });
           if (!res.ok) throw new Error(`HTTP ${res.status}`);

           const data: ITmdbPagedResponse<IMovieSummary> = await res.json();
           setMovies(data.results);
         } catch (err) {
           if (err instanceof Error && err.name !== 'AbortError') {
             console.error('Erro na busca TMDB:', err.message);
           }
         } finally {
           setLoading(false);
         }
       }

       searchMovies();
       return () => controller.abort();
     }, [query]);

     return (
       <section>
         <h2>Resultados para: <em>{query}</em></h2>
         {loading && <p>Buscando filmes...</p>}
         {!loading && movies.length === 0 && <p>Nenhum filme encontrado.</p>}

         <div className="movies-grid">
           {movies.map((movie) => (
             <article key={movie.id}>
               <img
                 src={movie.poster_path ? `${imageUrl}${movie.poster_path}` : '/placeholder-poster.png'}
                 alt={movie.title}
               />
               <h3>{movie.title}</h3>
               <p>⭐ {movie.vote_average.toFixed(1)}</p>
               <Link to={`/movie/${movie.id}`}>Ver detalhes</Link>
             </article>
           ))}
         </div>
       </section>
     );
   }
   ```
4. **Expansão de Portfólio (Favoritos + Deploy Real):**
   - Adicione um **`FavoritesContext.tsx`** tipado (`createContext<IFavoritesContext | null>(null)` + `useReducer` + sincronização com `localStorage`) para favoritar e desfavoritar filmes direto nos cards e na página `/movie/:id`.
   - Adicione `vercel.json` com `rewrites` para `/index.html`, configure as variáveis `VITE_*` na **Vercel**, publique seu projeto e teste recarregar (`F5`) diretamente em `/movie/278` (*Um Sonho de Liberdade*) sem erro 404!

<div class="callout-dica">
  <p><strong>🎓 Encerramento Oficial da Trilha React Frontend (Módulos 1 a 13 — Aulas 1 a 378):</strong></p>
  <p>Parabéns por chegar ao fim de toda a documentação de estudo da trilha <strong>React Frontend</strong>! Ao longo destes 13 módulos, você dominou a jornada completa de um engenheiro Front-end moderno:</p>
  <ul>
    <li><strong>Fundamentos &amp; UI (Módulos 1–5):</strong> JSX, Componentes, Props, Listas, <code>useState</code>, CSS Modules e Formulários Controlados.</li>
    <li><strong>Arquitetura Reativa &amp; Roteamento (Módulos 6–9):</strong> Máquina de Estados (Secret Word), HTTP + Custom Hooks (<code>useFetch</code>), React Router v6+ e Context API.</li>
    <li><strong>Full-Stack, Performance &amp; Produção (Módulos 10–13):</strong> Firebase Auth/Firestore (MiniBlog), os 10 Hooks do React a fundo, MERN + Redux Toolkit (ReactGram), Deploy SPA (GitHub Pages/Vercel), ES6+, REST, TypeScript estrito e integração profissional com APIs externas (TMDB MoviesLib).</li>
  </ul>
</div>

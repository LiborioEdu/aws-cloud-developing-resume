# Dossiê de Documentação Oficial para Estudo — React Frontend: Módulo 13 — FINAL (Seções 15 a 20: JavaScript ES6+, APIs REST, React com TypeScript + To-Do List TS & Projeto MoviesLib com API do TMDB, Aulas 317 a 378)

> **Escopo do Documento:** Pesquisa completa de documentação oficial (`developer.mozilla.org`, `typescriptlang.org`, `react.dev/learn/typescript` e `developer.themoviedb.org`), cobrindo **Apêndice A (JavaScript Moderno ES6+)**, **Apêndice B (APIs REST/RESTful, Verbos e Status Codes)**, **Seções 17–19 (React com TypeScript & Projeto To-Do List React+TS com Modal)** e **Seção 20 (Projeto MoviesLib com API do TMDB)**, além de tabelas de referência, armadilhas clássicas e proposta de laboratório prático final para as **Seções 15 a 20 (Aulas 317 a 378)** da nota `"Curso react"`.
> **Fechamento da Trilha:** Conclui o ciclo completo dos 13 módulos da trilha React Frontend (das Aulas 1 a 378).

---

## 1. Mapa de Referências da Documentação Oficial

| Tópico do Módulo 13 (Aulas 317–378) | Página Oficial na Documentação | URL Oficial |
| :--- | :--- | :--- |
| **Apêndice A (ES6+):** `let`/`const`, TDZ, Arrow Functions, `map`/`filter`/`reduce`, Classes | MDN Web Docs — JavaScript Guide (`let`, `const`, Arrow Functions, Array methods, Classes) | `https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/let` |
| **Apêndice B (HTTP & REST):** Verbos HTTP e Status Codes (`2xx`–`5xx`) | MDN Web Docs — HTTP Request Methods & HTTP Response Status Codes | `https://developer.mozilla.org/en-US/docs/Web/HTTP/Status` e `https://developer.mozilla.org/en-US/docs/Web/HTTP/Methods` |
| **Seções 17–19 (React + TypeScript):** Tipagem de Hooks, Props, Eventos e Context | React Docs — Using TypeScript & TypeScript Handbook (`interface` vs `type`) | `https://react.dev/learn/typescript` e `https://www.typescriptlang.org/docs/handbook/2/everyday-types.html` |
| **Seção 20 (API do TMDB):** Autenticação, Endpoints e Imagens `w500` | TMDB Developer Docs — Getting Started, Movie Lists, Details, Search & Images | `https://developer.themoviedb.org/docs/getting-started` e `https://developer.themoviedb.org/docs/image-basics` |

---

## 2. Apêndice A — JavaScript Moderno (ES6+) Essencial para React (Seção 15)

### 2.1 `let` / `const`, Escopo de Bloco e *Temporal Dead Zone (TDZ)*
- **`var` (legado):** Possui escopo de função (vaza de blocos `if`/`for`) e sofre *hoisting* sendo inicializada como `undefined`.
- **`let` e `const` (ES6+):** Possuem **escopo de bloco (`{ ... }`)** e entram na **Temporal Dead Zone (TDZ)** do início do bloco até a linha da declaração (tentar acessá-las antes lança `ReferenceError`).
- **`const` impede reatribuição da ligação (*binding*)**, não imutabilidade profunda: você não pode fazer `const obj = {}; obj = {}`, mas em JS puro `obj.x = 1` compila (no React, mantemos imutabilidade com spread `{ ...obj, x: 1 }`).

### 2.2 Arrow Functions e o `this` Léxico
- Sintaxe enxuta com retorno implícito: `const sum = (a, b) => a + b;` (para retornar objeto literal implicitamente, envolva em parênteses: `const makeUser = (name) => ({ name });`).
- **`this` Léxico:** Diferente de `function () {}` (cujo `this` depende de *quem chamou* a função), uma **Arrow Function herda o `this` do escopo pai onde foi definida**, eliminando a necessidade do antigo `.bind(this)` em callbacks e listeners.

### 2.3 Métodos Funcionais Imutáveis (`filter`, `map`, `reduce`), Template Literals, Destructuring, Spread/Rest e Classes
```javascript
const products = [
  { id: 1, name: 'Teclado', price: 250, available: true },
  { id: 2, name: 'Mouse', price: 120, available: false },
  { id: 3, name: 'Monitor', price: 1200, available: true },
];

// 1. filter + map + reduce (cadeia imutável fundamental em React)
const availableLabels = products
  .filter((p) => p.available)
  .map(({ name, price }) => `${name}: R$ ${price.toFixed(2)}`); // Destructuring + Template Literal

const totalAvailable = products
  .filter((p) => p.available)
  .reduce((acc, item) => acc + item.price, 0); // 1450

// 2. Spread (...) para cópia/mesclagem imutável e Rest (...) para coletar excedentes
const [firstProduct, ...remainingProducts] = products;
const updatedFirst = { ...firstProduct, price: 229.9 };

// 3. Classes ES6 e Herança com extends / super
class Product {
  constructor(name, price) {
    this.name = name;
    this.price = price;
  }
  productWithDiscount(percent) {
    return this.price * ((100 - percent) / 100);
  }
}

class ProductWithAttributes extends Product {
  constructor(name, price, colors) {
    super(name, price);
    this.colors = colors;
  }
}
```

---

## 3. Apêndice B — Introdução a APIs REST / RESTful (Seção 16)

### 3.1 Arquitetura SPA + API REST JSON e Verbos HTTP
Em uma arquitetura moderna desacoplada, o Front-end React (SPA) se comunica com o Back-end (Node/Express, Django DRF, Firebase, TMDB) trocando payloads **JSON** sobre **HTTP**:

| Verbo HTTP | Operação CRUD | Tem Body? | Seguro (*Safe*)? | Idempotente? | Exemplo de Endpoint |
| :--- | :--- | :---: | :---: | :---: | :--- |
| **`GET`** | Leitura (Read) | Não | Sim | Sim | `GET /api/movies/top_rated` |
| **`POST`** | Criação (Create) | Sim | Não | **Não** | `POST /api/users/register` |
| **`PUT`** | Substituição Completa | Sim | Não | Sim | `PUT /api/tasks/42` |
| **`PATCH`** | Atualização Parcial | Sim | Não | Condicional | `PATCH /api/tasks/42` |
| **`DELETE`** | Remoção (Delete) | Opcional | Não | Sim | `DELETE /api/tasks/42` |

### 3.2 Tabela de Referência de HTTP Status Codes
| Faixa | Categoria | Códigos Principais para o Front-end React |
| :--- | :--- | :--- |
| **`2xx`** | **Sucesso** | `200 OK` (GET/PUT/PATCH), `201 Created` (POST criou recurso), `204 No Content` (DELETE sem body) |
| **`3xx`** | **Redirecionamento** | `301 Moved Permanently`, `302 Found`, `304 Not Modified` (cache HTTP válido) |
| **`4xx`** | **Erro do Cliente** | `400 Bad Request` (payload inválido), `401 Unauthorized` (token ausente/expirado), `403 Forbidden` (sem permissão), `404 Not Found`, `422 Unprocessable Entity` (validação), `429 Too Many Requests` (rate limit) |
| **`5xx`** | **Erro do Servidor** | `500 Internal Server Error`, `502 Bad Gateway`, `503 Service Unavailable`, `504 Gateway Timeout` |

### 3.3 Fluxo de Testes com Postman / Insomnia
Antes de escrever `fetch()` no React, valide o contrato da API no **Postman** ou **Insomnia**:
1. Organize *Collections* por domínio (`Auth`, `Movies`, `Tasks`) com *Environment Variables* (`{{baseUrl}}`, `{{token}}`);
2. Teste cabeçalhos (`Content-Type: application/json`, `Authorization: Bearer {{token}}`), Query Params (`?query=matrix`) e inspecione tanto o **Status Code** quanto o **formato exato do JSON de erro e de sucesso**.

---

## 4. React com TypeScript & Projeto To-Do List React+TS (Seções 17 a 19)

### 4.1 Setup Vite `react-ts`, `interface` vs. `type` e `enum` vs. *Union Types*
- **Setup Moderno:** `npm create vite@latest todo-react-ts -- --template react-ts` (gera `tsconfig.json`, `vite-env.d.ts` e extensões `.ts` / `.tsx`).
- **`interface` vs. `type`:**
  - **`interface`:** Ideal para contratos de objetos e Props de componentes (`interface Props { ... }`), pois suporta extensão limpa (`extends`) e *declaration merging*.
  - **`type`:** Obrigatório para **Union Types** (`type Status = 'pending' | 'done'`), interseções (`&`), tuplas e aliases de primitivos.
- **`enum` vs. Union Types (`'TS' | 'JS' | 'P'`):**
  - `enum` gera código JavaScript extra em runtime; **Union Types literais** (`type Category = 'JS' | 'TS' | 'Python'`) têm **zero overhead em runtime**, excelente autocomplete no VS Code e são preferidos em projetos TypeScript modernos (especialmente com `erasableSyntaxOnly` no TS 5.8+).

### 4.2 Tipagem de Props, `useState<ITask[]>`, Eventos (`ChangeEvent`/`FormEvent`) e Context API Tipada

```tsx
// src/interfaces/Task.ts
export interface ITask {
  id: number;
  title: string;
  difficulty: number;
}
```

```tsx
// Exemplo de Context API Tipada com Custom Hook (Seção 18)
import { createContext, useContext } from 'react';

export interface IAppContext {
  language: string;
  framework: string;
  projects: number;
}

export const AppContext = createContext<IAppContext | null>(null);

export function useAppContext(): IAppContext {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useAppContext deve ser usado dentro de <AppContext.Provider>');
  return ctx;
}
```

### 4.3 Arquitetura do Projeto To-Do List React+TS (`TaskForm`, `TaskList` e `Modal` de Edição — Seção 19)
O projeto **To-Do List React+TS** reaproveita o mesmo componente **`<TaskForm />`** tanto para **Criar** quanto para **Editar** (dentro do `<Modal />`), usando props opcionais (`task?: ITask | null` e `handleUpdate?(id: number, title: string, difficulty: number): void`):

```tsx
// src/components/TaskForm.tsx (Eventos tipados React.ChangeEvent e React.FormEvent)
import React, { useState, useEffect, ChangeEvent, FormEvent } from 'react';
import { ITask } from '../interfaces/Task';

interface Props {
  btnText: string;
  taskList: ITask[];
  setTaskList?: React.Dispatch<React.SetStateAction<ITask[]>>;
  task?: ITask | null;
  handleUpdate?(id: number, title: string, difficulty: number): void;
}

export function TaskForm({ btnText, taskList, setTaskList, task, handleUpdate }: Props) {
  const [id, setId] = useState<number>(0);
  const [title, setTitle] = useState<string>('');
  const [difficulty, setDifficulty] = useState<number>(0);

  useEffect(() => {
    if (task) {
      setId(task.id);
      setTitle(task.title);
      setDifficulty(task.difficulty);
    }
  }, [task]);

  const addOrUpdateTaskHandler = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!title.trim()) return;

    if (handleUpdate) {
      handleUpdate(id, title, difficulty);
    } else if (setTaskList) {
      const newTask: ITask = {
        id: Math.floor(Math.random() * 100000),
        title: title.trim(),
        difficulty,
      };
      setTaskList([...taskList, newTask]);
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
    <form onSubmit={addOrUpdateTaskHandler}>
      <label>
        <span>Título:</span>
        <input type="text" name="title" value={title} onChange={handleChange} required />
      </label>
      <label>
        <span>Dificuldade:</span>
        <input type="number" name="difficulty" value={difficulty} onChange={handleChange} min={0} max={10} />
      </label>
      <input type="submit" value={btnText} />
    </form>
  );
}
```

```tsx
// src/components/Modal.tsx (Padrão do Modal de Edição controlando abertura via prop booleana em vez de manipulação manual de DOM)
import React from 'react';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
}

export function Modal({ isOpen, onClose, title = 'Editar Tarefa', children }: ModalProps) {
  if (!isOpen) return null;

  return (
    <div className="modal-overlay" onClick={onClose} role="dialog" aria-modal="true">
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  );
}
```

---

## 5. Projeto MoviesLib — React com API do TMDB (Seção 20)

### 5.1 Autenticação Segura com `.env` e Base URLs Oficiais do TMDB
A API v3 do **The Movie Database (TMDB)** aceita autenticação via **`api_key` na query string** (padrão clássico do curso) ou via header **`Authorization: Bearer <API_READ_ACCESS_TOKEN>`** (recomendado pela documentação atual da TMDB):

```bash
# .env.local (Vite — prefixo obrigatório VITE_)
VITE_API_KEY=api_key=SEU_TOKEN_AQUI
VITE_API=https://api.themoviedb.org/3/movie/
VITE_SEARCH=https://api.themoviedb.org/3/search/movie
VITE_IMG=https://image.tmdb.org/t/p/w500/
```

### 5.2 Tabela de Endpoints e Imagens do TMDB Utilizados no Projeto

| Tela / Rota | Endpoint Oficial TMDB v3 | Observações de Consumo |
| :--- | :--- | :--- |
| **Home (`/`)** | `GET https://api.themoviedb.org/3/movie/top_rated?api_key=...&language=pt-BR` | Retorna `{ page, results: Movie[], total_pages }` |
| **Detalhes (`/movie/:id`)** | `GET https://api.themoviedb.org/3/movie/{id}?api_key=...&language=pt-BR` | Retorna `budget`, `revenue`, `runtime`, `tagline`, `overview`, `vote_average` |
| **Busca (`/search?q=...`)** | `GET https://api.themoviedb.org/3/search/movie?api_key=...&query={termo}&language=pt-BR` | Ler `q` com `useSearchParams()` e encodar com `encodeURIComponent(query)` |
| **Pôster do Filme** | `https://image.tmdb.org/t/p/w500/{movie.poster_path}` | Se `poster_path` for `null`, exibir imagem placeholder para evitar 404 |

### 5.3 Código de Produção — Página de Detalhes do Filme (`/movie/:id` com Formatação Monetária e `AbortController`)

```jsx
// src/pages/Movie.jsx (Seção 20 — Detalhes do Filme TMDB)
import { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';

const moviesURL = import.meta.env.VITE_API;
const apiKey = import.meta.env.VITE_API_KEY;
const imageUrl = import.meta.env.VITE_IMG;

const formatCurrency = (number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(number || 0);

export function Movie() {
  const { id } = useParams();
  const [movie, setMovie] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();

    async function fetchMovie() {
      setLoading(true);
      try {
        const res = await fetch(`${moviesURL}${id}?${apiKey}&language=pt-BR`, {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error(`TMDB HTTP ${res.status}`);
        const data = await res.json();
        setMovie(data);
      } catch (err) {
        if (err.name !== 'AbortError') console.error(err);
      } finally {
        setLoading(false);
      }
    }

    fetchMovie();
    return () => controller.abort();
  }, [id]);

  if (loading) return <p>Carregando detalhes do filme...</p>;
  if (!movie) return <p>Filme não encontrado.</p>;

  return (
    <article className="movie-page">
      <img
        src={movie.poster_path ? `${imageUrl}${movie.poster_path}` : '/placeholder-poster.png'}
        alt={movie.title}
      />
      <h1>{movie.title}</h1>
      <p className="tagline">{movie.tagline}</p>
      <p><strong>Orçamento:</strong> {formatCurrency(movie.budget)}</p>
      <p><strong>Receita:</strong> {formatCurrency(movie.revenue)}</p>
      <p><strong>Duração:</strong> {movie.runtime} minutos</p>
      <p><strong>Sinopse:</strong> {movie.overview}</p>
    </article>
  );
}
```

---

## 6. Armadilhas Clássicas e Ideia de Laboratório Prático Final

### 6.1 Armadilhas Clássicas do Módulo 13
1. **Esquecer o prefixo `VITE_` no `.env` do projeto TMDB:** `import.meta.env.API_KEY` retorna `undefined` no navegador; toda variável exposta ao Vite precisa começar com `VITE_` e exige reiniciar `npm run dev` após editar `.env`.
2. **Usar `any` em eventos ou `useState([])` sem generic no TypeScript:** `const [tasks, setTasks] = useState([])` infere o tipo `never[]` no TS strict! Sempre passe o generic: `useState<ITask[]>([])`.
3. **Concatenar `image.tmdb.org/t/p/w500` quando `movie.poster_path` é `null`:** Gera URL quebrada `.../w500null` com `HTTP 404`. Sempre faça guarda `movie.poster_path ? ... : fallback`.
4. **Esquecer `e.stopPropagation()` dentro do conteúdo do Modal:** Clicar dentro de um `<input>` do formulário de edição propaga o evento *bubble* para o backdrop e fecha o modal no meio da digitação!
5. **Comparar `res.ok` na API do TMDB:** Uma `api_key` expirada/errada retorna `HTTP 401` — o `fetch` só rejeita sem rede; valide sempre `if (!res.ok)`.

### 6.2 Ideia de Laboratório Prático Final — *"MoviesLib em TypeScript (Unindo Seções 17–20)"*
Como projeto integrador de fechamento da trilha React Frontend:
1. Criar o projeto **MoviesLib** usando o template **`react-ts`** (TypeScript estrito), definindo interfaces `IMovieSummary`, `IMovieDetails` e `ITmdbPagedResponse<T>`;
2. Implementar a busca tipada (`/search?q=...`) com `useSearchParams` + `useNavigate`, detalhes (`/movie/:id`) com `useParams<{ id: string }>()` e favoritos persistidos via **Context API tipada + `useReducer` + `localStorage`**;
3. Publicar o build final na **Vercel** configurando as variáveis `VITE_*` no painel e adicionando `vercel.json` com `rewrites` para zero 404 em reload.

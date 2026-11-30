# Dossiê de Documentação Oficial para Estudo — React Frontend: Módulo 8 (Seção 8 — React Router, Aulas 102 a 115)

> **Escopo do Documento:** Pesquisa completa de documentação oficial (`reactrouter.com` v6+ e MDN History API), configuração de roteamento Client-Side em SPAs (`BrowserRouter`, `Routes`, `Route`), solução do problema de compatibilidade do `json-server` (`0.17.4` para busca `?q=`), navegação com `<Link>` e `<NavLink>`, rotas dinâmicas (`:id` + `useParams`), Nested Routes (`/products/:id/info` e `<Outlet />`), página 404 (`path="*"`), Search Params (`useSearchParams` + `useNavigate`), redirecionamento (`<Navigate />`), armadilhas (*pitfalls*) e gabarito comentado da **Tarefa 7** para a **Seção 8: React Router (Aulas 102 a 115)** da nota `"Curso react"`.
> **Continuidade:** Dá sequência direta ao Módulo 7 (`pesquisa_react_modulo_07.md` — Requisições HTTP com React e Custom Hook `useFetch`).

---

## 1. Mapa de Referências da Documentação Oficial (`reactrouter.com`)

| Tópico do Módulo 8 (Aulas 102–115) | Página Oficial na Documentação | URL Oficial |
| :--- | :--- | :--- |
| **Aulas 102–105:** `BrowserRouter`, `Routes` e `Route` | React Router Docs — Configuring Routes & `<BrowserRouter>` | `https://reactrouter.com/en/main/router-components/browser-router` |
| **Aulas 106 & 112:** `<Link>` vs. `<NavLink>` (`isActive`) | React Router Docs — `<Link>` and `<NavLink>` Components | `https://reactrouter.com/en/main/components/nav-link` |
| **Aulas 108–109:** Rotas Dinâmicas (`:id`) e `useParams()` | React Router Docs — `useParams` Hook (Dynamic Segments) | `https://reactrouter.com/en/main/hooks/use-params` |
| **Aulas 110–111:** Nested Routes e Rota 404 (`path="*"`) | React Router Docs — Nested Routes & Splats (`*`) | `https://reactrouter.com/en/main/start/overview#nested-routes` |
| **Aula 113:** Busca com `useSearchParams` e `useNavigate` | React Router Docs — `useSearchParams` & `useNavigate` Hooks | `https://reactrouter.com/en/main/hooks/use-search-params` |
| **Aula 114:** Redirecionamento Declarativo (`<Navigate />`) | React Router Docs — `<Navigate>` Component | `https://reactrouter.com/en/main/components/navigate` |

---

## 2. O Que é React Router, Compatibilidade com `json-server` e Setup Base (Aulas 102 a 105)

### 2.1 Como Funciona o Roteamento Client-Side em uma SPA (Aula 102)
Em sites tradicionais Multi-Page Application (MPA), clicar em `/products/1` faz o navegador descartar a página atual, pedir um novo documento HTML ao servidor e recarregar todos os scripts e CSS do zero.
Em uma **Single-Page Application (SPA)** com **React Router (`react-router-dom`)**:
1. O navegador carrega um único `index.html` inicial;
2. O React Router utiliza a **HTML5 History API (`window.history.pushState` e evento `popstate`)** para alterar a URL na barra de endereços do navegador **sem disparar nenhuma requisição de documento HTTP**;
3. O componente `<Routes>` observa a URL atual e troca instantaneamente o componente de página montado (`src/pages/Home.jsx` → `src/pages/Product.jsx`), preservando estados globais, barra de navegação, carrinho de compras e conexões ativas!

### 2.2 Atenção Crítica: O Problema de Compatibilidade do `json-server` (Aula 103)
Durante a Seção 8 (especialmente na **Aula 113 — Search Params**, que faz buscas na API com `http://localhost:3000/products?q=camisa`), existe uma diferença crítica entre versões do `json-server`:
- **O Problema (`json-server` v1.0.0-alpha / beta):** A versão `1.x` removeu o parâmetro de busca textual global `?q=termo` e mudou o comportamento da flag `--watch`. Se você instalar `npm i json-server` sem especificar versão, a busca `GET /products?q=camisa` ignora o filtro `?q=` e devolve todos os produtos!
- **A Solução Oficial (Aula 103):** Instalar e fixar a versão estável **`0.17.4`** do `json-server`:
  ```bash
  npm install json-server@0.17.4 react-router-dom
  ```

### 2.3 Arquitetura de Pastas (`src/pages/` vs. `src/components/`) e Configuração Base (Aulas 104 e 105)
A partir do momento em que adicionamos o React Router, dividimos os componentes em dois diretórios semânticos:
- **`src/pages/`:** Componentes que representam uma **rota/tela completa** (`Home.jsx`, `About.jsx`, `Product.jsx`, `Info.jsx`, `Search.jsx`, `NotFound.jsx`).
- **`src/components/`:** Componentes reutilizáveis que compõem o layout ou aparecem em várias páginas (`Navbar.jsx`, `SearchForm.jsx`, `Footer.jsx`).

```
   ┌────────────────────────────────────────────────────────────┐
   │                      <BrowserRouter>                       │
   │  ┌──────────────────────────────────────────────────────┐  │
   │  │ <Navbar />      (Fixo no topo em todas as páginas)   │  │
   │  │ <SearchForm />  (Fixo no topo — usa useNavigate())   │  │
   │  └──────────────────────────────────────────────────────┘  │
   │  ┌──────────────────────────────────────────────────────┐  │
   │  │ <Routes>        (Área dinâmica trocada pela URL)     │  │
   │  │   • path="/"                  → <Home />             │  │
   │  │   • path="/about"             → <About />            │  │
   │  │   • path="/products/:id"      → <Product />          │  │
   │  │   • path="/products/:id/info" → <Info />             │  │
   │  │   • path="/search"            → <Search />           │  │
   │  │   • path="/company"           → <Navigate to="/about"/>│ │
   │  │   • path="*"                  → <NotFound />         │  │
   │  └──────────────────────────────────────────────────────┘  │
   └────────────────────────────────────────────────────────────┘
```

> **Regra de Ouro do `<BrowserRouter>`:** Qualquer componente que utilize `<Link>`, `<NavLink>`, `useNavigate()`, `useParams()` ou `useSearchParams()` (como a `<Navbar />` e o `<SearchForm />`) **DEVE estar dentro de `<BrowserRouter>`**, mesmo que fique fora de `<Routes>`!

---

## 3. Navegação Entre Páginas: `<Link>` vs. `<NavLink>` (Aulas 106 e 112)

### 3.1 Por Que Nunca Usar `<a href="...">` para Rotas Internas? (Aula 106)
- Se você usar `<a href="/about">Sobre</a>`, o navegador faz um **Full Page Reload**, destruindo toda a memória JavaScript da SPA.
- O componente **`<Link to="/about">Sobre</Link>`** renderiza uma tag `<a>` semântica e acessível no DOM final (permitindo abrir em nova aba com `Ctrl+Click`), mas intercepta o clique normal com `e.preventDefault()` e navega instantaneamente via React Router.

### 3.2 Estilizando o Link da Página Atual com `<NavLink>` (Aula 112)
Para dar feedback visual ao usuário sobre qual página do menu está ativa no momento, substituímos `<Link>` por **`<NavLink>`**:
1. **Comportamento Padrão Automático:** Quando a URL atual bate com a prop `to` do `<NavLink to="/about">`, o React Router v6 adiciona automaticamente a classe CSS **`active`** ao elemento (`<a class="active" aria-current="page">`). Basta estilizar `.active` no `Navbar.css`!
2. **Customização via Callback (`isActive`):** Se quiser usar nomes de classes customizados (ou CSS Modules), a prop `className` do `<NavLink>` aceita uma função que recebe `{ isActive }`:
   ```jsx
   <NavLink
     to="/about"
     className={({ isActive }) => (isActive ? 'esta-ativo' : 'nao-ativo')}
   >
     Sobre
   </NavLink>
   ```

```css
/* src/components/Navbar.css (Aulas 106 e 112) */
nav {
  display: flex;
  justify-content: center;
  gap: 12px;
  margin-bottom: 24px;
}

nav a {
  margin: 0 10px;
  padding: 6px 12px;
  text-decoration: none;
  color: #000;
  border-radius: 4px;
  transition: all 0.2s ease;
}

nav a:hover {
  color: #ccc;
}

/* Classe .active injetada automaticamente pelo <NavLink> na rota ativa */
.active {
  background-color: #000;
  color: #fff;
}
```

```jsx
// src/components/Navbar.jsx (Aulas 106 e 112)
import { NavLink } from 'react-router-dom';
import './Navbar.css';

export function Navbar() {
  return (
    <nav>
      {/* Aula 106 usava <Link>; Aula 112 evolui para <NavLink> */}
      <NavLink to="/">Home</NavLink>
      <NavLink to="/about">Sobre</NavLink>
    </nav>
  );
}
```

---

## 4. Carregando Dados, Rotas Dinâmicas (`:id` + `useParams`) e Produto Individual (Aulas 107 a 109)

### 4.1 Listagem na `<Home />` com Links Dinâmicos (Aula 107)
Na página `src/pages/Home.jsx`, reutilizamos o Custom Hook `useFetch('http://localhost:3000/products')` criado no Módulo 7 e geramos um `<Link to={`/products/${item.id}`}>Detalhes</Link>` para cada produto:

```jsx
// src/pages/Home.jsx (Aula 107)
import { Link } from 'react-router-dom';
import { useFetch } from '../hooks/useFetch';
import './Home.css';

export function Home() {
  const url = 'http://localhost:3000/products';
  const { data: items, loading, error } = useFetch(url);

  return (
    <div>
      <h1>Produtos</h1>
      {error && <p>{error}</p>}
      {loading && <p>Carregando...</p>}
      <ul className="products">
        {items &&
          items.map((item) => (
            <li key={item.id}>
              <h2>{item.name}</h2>
              <p>R$: {item.price}</p>
              {/* Aula 108: Rota dinâmica apontando para o ID do produto */}
              <Link to={`/products/${item.id}`}>Detalhes</Link>
            </li>
          ))}
      </ul>
    </div>
  );
}
```

### 4.2 Rota Dinâmica (`path="/products/:id"`) e Hook `useParams()` (Aulas 108 e 109)
1. **No `App.jsx`:** Declaramos o parâmetro dinâmico com dois-pontos (`:id`):
   ```jsx
   <Route path="/products/:id" element={<Product />} />
   ```
2. **No `src/pages/Product.jsx`:** O Hook **`useParams()`** retorna um objeto contendo todos os parâmetros dinâmicos da URL atual. Se o nome na rota é `:id`, desestruturamos **`const { id } = useParams()`**:
3. **Carregamento Individual (Aula 109):** Concatenamos o `id` na URL da API (`http://localhost:3000/products/${id}`) e passamos para o `useFetch(url)`:

```jsx
// src/pages/Product.jsx (Aulas 108, 109 e 110)
import { Link, useParams } from 'react-router-dom';
import { useFetch } from '../hooks/useFetch';

export function Product() {
  // Aula 108: Extrai o parâmetro :id definido na <Route path="/products/:id" />
  const { id } = useParams();

  // Aula 109: Carregamento de dado individual na API pelo ID
  const url = `http://localhost:3000/products/${id}`;
  const { data: product, loading, error } = useFetch(url);

  return (
    <>
      <p>ID do produto: {id}</p>
      {error && <p>Ocorreu um erro ao carregar o produto...</p>}
      {loading && <p>Carregando produto...</p>}
      {product && (
        <div>
          <h1>{product.name}</h1>
          <p>R${product.price}</p>
          {/* Aula 110: Link para Nested Route (Rota Aninhada) */}
          <Link to={`/products/${product.id}/info`}>Mais informações</Link>
        </div>
      )}
    </>
  );
}
```

---

## 5. Nested Routes (`/products/:id/info`) e Página 404 (`path="*"`) (Aulas 110 e 111)

### 5.1 Nested Routes — Rotas Aninhadas (Aula 110)
Quando uma funcionalidade pertence semanticamente a um recurso específico (ex.: `/products/1/info` ou `/products/1/reviews`), criamos uma **Nested Route**:
- No `App.jsx`, adicionamos `<Route path="/products/:id/info" element={<Info />} />`.
- No componente `src/pages/Info.jsx`, também usamos `const { id } = useParams()` para saber a qual produto aquelas informações adicionais pertencem!

```jsx
// src/pages/Info.jsx (Aula 110)
import { useParams } from 'react-router-dom';

export function Info() {
  const { id } = useParams();

  return (
    <div>
      <h1>Mais informações sobre o produto: {id}</h1>
    </div>
  );
}
```

### 5.2 Página 404 (Not Found) com Wildcard `path="*"` (Aula 111)
Quando o usuário digita uma URL que não existe na aplicação (ex.: `/pagina-que-nao-existe`), se não houver uma rota coringa, o React Router renderiza uma tela em branco e emite um warning no console: `No routes matched location`.
- Ao declarar **`<Route path="*" element={<NotFound />} />`** no `<Routes>`, o asterisco (`*` — *Splat / Wildcard Route*) tem a menor especificidade do algoritmo de ranking do React Router v6: ele só é acionado quando **nenhuma outra rota** casou com a URL!

```jsx
// src/pages/NotFound.jsx (Aula 111)
import { Link } from 'react-router-dom';

export function NotFound() {
  return (
    <div>
      <h1>404</h1>
      <p>Não há nada aqui =)</p>
      <Link to="/">Voltar para a Home</Link>
    </div>
  );
}
```

---

## 6. Search Params (`useSearchParams` + `useNavigate`) e Redirect (`<Navigate />`) (Aulas 113 e 114)

### 6.1 Sistema de Busca Completo com `useNavigate` e `useSearchParams` (Aula 113)
O sistema de busca em uma SPA com React Router divide-se em dois componentes desacoplados que conversam através da **Query String da URL (`/search?q=termo`)**:
1. **O Formulário de Busca (`src/components/SearchForm.jsx`):**
   - Captura o texto digitado em `const [query, setQuery] = useState('')`.
   - Ao submeter (`handleSubmit`), previne o reload (`e.preventDefault()`) e usa o Hook **`useNavigate()`** para redirecionar programaticamente o usuário para a rota de busca com o query param `q`:
     ```javascript
     navigate('/search?q=' + encodeURIComponent(query));
     ```
2. **A Página de Resultados (`src/pages/Search.jsx`):**
   - Usa o Hook **`const [searchParams] = useSearchParams()`** para ler os parâmetros após a interrogação `?` na URL (`q=camisa`).
   - Constrói a URL de consulta para o `json-server`:
     ```javascript
     const url = 'http://localhost:3000/products?' + searchParams;
     ```
   - Passa `url` para o `useFetch(url)`. Como `useFetch` tem `[url, callFetch]` no array de dependências do `useEffect`, **toda vez que o usuário buscar outra palavra na barra superior, `searchParams` muda → `url` muda → o `useFetch` busca os novos resultados automaticamente!**

```jsx
// src/components/SearchForm.jsx (Aula 113)
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

export function SearchForm() {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!query.trim()) return;
    navigate('/search?q=' + query);
  };

  return (
    <form onSubmit={handleSubmit}>
      <input
        type="text"
        placeholder="Buscar produtos..."
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <input type="submit" value="Buscar" />
    </form>
  );
}
```

```jsx
// src/pages/Search.jsx (Aula 113)
import { Link, useSearchParams } from 'react-router-dom';
import { useFetch } from '../hooks/useFetch';

export function Search() {
  const [searchParams] = useSearchParams();

  // No json-server@0.17.4, GET /products?q=termo filtra qualquer produto que contenha o termo!
  const url = 'http://localhost:3000/products?' + searchParams;
  const { data: items, loading, error } = useFetch(url);

  return (
    <div>
      <h1>Resultados disponíveis</h1>
      {loading && <p>Carregando resultados...</p>}
      {error && <p>{error}</p>}
      <ul className="products">
        {items &&
          items.map((item) => (
            <li key={item.id}>
              <h2>{item.name}</h2>
              <p>R$: {item.price}</p>
              <Link to={`/products/${item.id}`}>Detalhes</Link>
            </li>
          ))}
      </ul>
    </div>
  );
}
```

### 6.2 Redirecionamento de URL com `<Navigate />` (Aula 114)
Imagine que a empresa tinha uma página antiga divulgada em anúncios chamada `/company`, que agora foi unificada na página `/about`. Para não quebrar links antigos nem exibir erro 404 aos clientes, usamos o componente **`<Navigate to="/about" />`** dentro da `<Route>`:

```jsx
{/* Aula 114: Redirect declarativo no React Router v6+ */}
<Route path="/company" element={<Navigate to="/about" />} />
```

---

## 7. Código Completo do `src/App.jsx` Consolidando Todas as Rotas da Seção 8 (Aulas 102 a 115)

```jsx
// src/App.jsx (Consolidação Completa do Módulo 8 — React Router v6+)
import './App.css';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';

// Components fixos do layout
import { Navbar } from './components/Navbar';
import { SearchForm } from './components/SearchForm';

// Pages roteadas
import { Home } from './pages/Home';
import { About } from './pages/About';
import { Product } from './pages/Product';
import { Info } from './pages/Info';
import { Search } from './pages/Search';
import { NotFound } from './pages/NotFound';

export default function App() {
  return (
    <div className="App">
      <h1>React Router</h1>
      <BrowserRouter>
        {/* Aula 106 & 112: Navbar possui elementos do React Router, por isso fica DENTRO de BrowserRouter */}
        <Navbar />

        {/* Aula 113: Formulário de Busca global usando useNavigate */}
        <SearchForm />

        <Routes>
          {/* Aula 105: Rotas estáticas base */}
          <Route path="/" element={<Home />} />
          <Route path="/about" element={<About />} />

          {/* Aula 110: Nested Route (Rota Aninhada de Informações do Produto) */}
          <Route path="/products/:id/info" element={<Info />} />

          {/* Aula 108 & 109: Rota Dinâmica de Detalhes do Produto */}
          <Route path="/products/:id" element={<Product />} />

          {/* Aula 113: Página de Busca lendo Query String com useSearchParams */}
          <Route path="/search" element={<Search />} />

          {/* Aula 114: Redirect de URL legada (/company -> /about) */}
          <Route path="/company" element={<Navigate to="/about" />} />

          {/* Aula 111: No Match Route (Página 404 Not Found) */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </div>
  );
}
```

---

## 8. Tarefa 7: Desafio sobre Projetos em React com Dependências e Roteamento

### 8.1 Requisitos Práticos de Fixação
1. Configurar um projeto React com `react-router-dom` e `json-server@0.17.4` contendo pelo menos 3 rotas principais (`/`, `/items/:id` e `*` para 404);
2. Exibir uma `<Navbar />` com `<NavLink>` destacando visualmente a rota ativa;
3. Consumir a listagem via `useFetch` na Home e navegar para a página de detalhes individual (`/items/:id`) extraindo o `id` com `useParams()`.

---

## 9. Resumo de Armadilhas (Checklist de Revisão para o Módulo 8)

| # | Armadilha Comum (Bug) | Por Que Acontece | Correção Recomendada |
| :--- | :--- | :--- | :--- |
| **1** | Erro: `useNavigate() may be used only in the context of a <Router> component` (ou `<Link>` quebra) | `<Navbar />` ou `<SearchForm />` foi colocado **fora** (acima) da tag `<BrowserRouter>` no `App.jsx` | Colocar `<Navbar />` e `<SearchForm />` **dentro** de `<BrowserRouter>` (logo acima de `<Routes>`) |
| **2** | Busca `/search?q=camisa` no `json-server` retorna todos os produtos sem filtrar nada | Foi instalado o `json-server` v1.0.0-alpha/beta (que removeu o filtro `?q=`) em vez da versão `0.17.4` | Rodar `npm install json-server@0.17.4` |
| **3** | Usar sintaxe antiga do React Router v5 (`<Switch>`, `component={Home}`, `<Redirect>`) | O React Router v6+ substituiu essas APIs e lança erro se tentar importar `Switch` ou `Redirect` | Usar `<Routes>`, `<Route path="/" element={<Home />} />` e `<Navigate to="..." />` |
| **4** | O nome desestruturado em `const { productId } = useParams()` vem como `undefined` | Na `<Route path="/products/:id" />` o parâmetro foi batizado de `:id`, mas o `useParams` tentou ler `productId` | O nome da chave em `useParams()` deve ser **idêntico** ao nome após os `:` na `<Route>` (`const { id } = useParams()`) |
| **5** | Clicar em outro produto ou fazer uma nova busca em `/search` não atualiza os dados na tela | No `useFetch.js`, esqueceu de colocar **`url`** no array de dependências do `useEffect(..., [url, callFetch])` | Sempre incluir `url` no array de dependências do `useEffect` de busca do `useFetch` |

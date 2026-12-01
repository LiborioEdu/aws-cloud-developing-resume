# React Frontend — Módulo 8 (`react-modulo-8`): 8. React Router — Roteamento em SPAs, Rotas Dinâmicas, Nested Routes e Busca (Seção 8 — Aulas 102 a 115)

> **Referência de Formatação para o Antigravity Design:** Este documento segue exatamente o padrão didático de **documentação para estudo** estabelecido em `modules/react-modulo-01.html`, `modules/react-modulo-02.html` e nos módulos 3 a 7, contendo o identificador de módulo `react-modulo-8`, as 6 âncoras oficiais (`#react8-intro-setup`, `#react8-link-navlink`, `#react8-rotas-dinamicas`, `#react8-nested-404`, `#react8-search-redirect`, `#react8-lab`), explicações conceituais profundas, tabelas comparativas, blocos de código CSS/JSX comentados e callouts `.callout-alerta` e `.callout-dica`.

---

<span class="anchor" id="react-modulo-8"></span>
# 8. React Router — Roteamento em SPAs, Rotas Dinâmicas, Nested Routes e Busca

---

<span class="anchor-h2" id="react8-intro-setup"></span>
## 1. Introdução a SPAs, Instalação e `BrowserRouter`/`Routes`/`Route` (Aulas 102 a 105)

Até o Módulo 7, todas as nossas aplicações React possuíam uma única tela (ou alternavam componentes manualmente por meio de um estado `gameStage`, como fizemos no *Secret Word*). Em aplicações web reais — como um e-commerce, um painel administrativo ou uma rede social —, os usuários precisam de **URLs reais, compartilháveis e navegáveis pelos botões "Voltar" e "Avançar" do navegador** (`/`, `/about`, `/products/1`, `/search?q=camisa`).

Como o React é uma biblioteca focada exclusivamente na interface (View), ele não traz um roteador embutido. A biblioteca padrão oficial da indústria para gerenciar rotas em aplicações React é o **React Router (`react-router-dom`)**.

### 1.1 Como Funciona o Roteamento Client-Side em uma SPA? (Aula 102)

Para dominar o React Router, é essencial compreender a diferença arquitetural entre um site tradicional (**MPA — Multi-Page Application**) e uma **SPA (Single-Page Application)** roteada no cliente:

- **No Modelo Tradicional (MPA):** Quando o usuário clica em `/products/1`, o navegador **destrói completamente a página atual**, faz uma requisição HTTP ao servidor pedindo um novo arquivo HTML completo, baixa novamente CSS/JS e reconstrói o DOM do zero (causando o "piscar" branco da tela).
- **Na SPA com React Router (Client-Side Routing):**
  1. O servidor entrega apenas **um único `index.html`** na entrada;
  2. Quando o usuário navega para `/about` ou `/products/1`, o React Router intercepta a navegação e usa a **HTML5 History API nativa do navegador (`window.history.pushState` e evento `popstate`)** para atualizar o endereço na barra do browser **sem disparar nenhum recarregamento de página**;
  3. O motor do React Router identifica qual componente corresponde à nova URL e troca cirurgicamente apenas a área dinâmica da tela, mantendo intactos a barra de navegação (`<Navbar />`), o estado global da aplicação e o histórico de navegação!

### 1.2 Instalação e o Alerta Crítico de Compatibilidade do `json-server` (Aulas 103 e 104)

Neste módulo, integramos o **React Router (`react-router-dom` v6+)** diretamente com a nossa API Fake do Módulo 7 (`json-server`) e o Custom Hook `useFetch`.

```bash
# 1. Criação do projeto com Vite
npm create vite@latest react-router-estudo -- --template react
cd react-router-estudo

# 2. Instalação do React Router DOM e da versão estável compatível do json-server
npm install react-router-dom json-server@0.17.4
```

<div class="callout-alerta">
  <p><strong>⚠️ Armadilha Crítica da Aula 103 (Versão do <code>json-server</code> na Busca <code>?q=</code>):</strong></p>
  <p>As versões mais recentes do <code>json-server</code> (<code>v1.0.0-alpha</code> / <code>beta</code>) removeram o suporte ao parâmetro de busca global por texto <code>?q=termo</code> (usado na Aula 113 em <code>GET /products?q=camisa</code>). Se você rodar apenas <code>npm install json-server</code> sem fixar a versão, a página de busca retornará <strong>todos os produtos sem filtrar nada</strong>! <strong>Fixe sempre a versão estável <code>json-server@0.17.4</code></strong> para garantir compatibilidade 100% com filtros <code>?q=</code> e a flag <code>--watch</code>.</p>
</div>

### 1.3 Organização de Pastas (`src/pages/` vs. `src/components/`) e Anatomia de `<BrowserRouter>`, `<Routes>` e `<Route>` (Aula 105)

A partir do momento em que a aplicação possui múltiplas rotas, adotamos a separação arquitetural de diretórios padrão de mercado:
- **`src/pages/`**: Guarda os componentes que representam **telas inteiras associadas a uma rota** (`Home.jsx`, `About.jsx`, `Product.jsx`, `Info.jsx`, `Search.jsx`, `NotFound.jsx`).
- **`src/components/`**: Guarda blocos reutilizáveis de interface ou elementos fixos de layout (`Navbar.jsx`, `SearchForm.jsx`, `Footer.jsx`).
- **`src/hooks/`**: Guarda Custom Hooks compartilhados entre páginas (`useFetch.js`).

#### A Tríade Fundamental do React Router v6+:
1. **`<BrowserRouter>`:** É o provedor de contexto raiz que sincroniza sua aplicação React com a barra de endereços do navegador (`window.location` e History API).
2. **`<Routes>`:** Container que analisa a URL atual e escolhe **exatamente uma única `<Route>`** (a mais específica, usando algoritmo inteligente de ranking) para renderizar. *(Substituiu o antigo `<Switch>` do v5).*
3. **`<Route path="..." element={<Componente />} />`:** Define o mapeamento entre o caminho da URL (`path`) e o elemento JSX (`element`) que será montado quando a URL coincidir.

```jsx
// Arquivo: src/App.jsx (Configuração Base — Aula 105)
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import './App.css';

// Importação das Páginas (src/pages/)
import Home from './pages/Home';
import About from './pages/About';

function App() {
  return (
    <div className="App">
      {/* Elementos fora de <BrowserRouter> aparecem em todas as páginas, mas NÃO podem usar hooks do Router */}
      <h1>React Router — Loja SPA</h1>

      <BrowserRouter>
        {/* Tudo o que fica dentro de <BrowserRouter> e fora de <Routes> (como Navbar e SearchForm)
            permanece fixo em todas as telas E tem acesso ao contexto de roteamento! */}
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/about" element={<About />} />
        </Routes>
      </BrowserRouter>
    </div>
  );
}

export default App;
```

### 1.4 Tabela Comparativa: Site Tradicional (MPA) vs. SPA com React Router v6+

| Critério Arquitetural | Site Tradicional (MPA com `<a href>`) | SPA com React Router v6+ (`<BrowserRouter>`) |
| :--- | :--- | :--- |
| **Troca de Página** | Recarrega o documento HTML inteiro do servidor | Troca apenas o componente dentro de `<Routes>` via JS |
| **Velocidade Percebida** | Lenta ("piscar" branco + re-download de scripts/fontes) | **Instantânea** (transição fluida sem reload) |
| **Preservação de Estado** | Todo estado JavaScript em memória é apagado ao navegar | Estados de layout (`Navbar`), contextos e dados em memória são preservados |
| **API Subjacente** | Navegação padrão do browser (HTTP GET de página) | HTML5 History API (`pushState` / `popstate`) |

<div class="callout-alerta">
  <p><strong>⚠️ Erro Clássico de Hierarquia do <code>&lt;BrowserRouter&gt;</code>:</strong></p>
  <p>Se você colocar um componente que usa <code>&lt;Link&gt;</code>, <code>&lt;NavLink&gt;</code> ou <code>useNavigate()</code> (como a <code>&lt;Navbar /&gt;</code> ou o <code>&lt;SearchForm /&gt;</code>) <strong>fora (acima) da tag <code>&lt;BrowserRouter&gt;</code></strong>, o React lançará imediatamente o erro fatal: <code>useNavigate() may be used only in the context of a &lt;Router&gt; component</code>! Todo elemento que interage com rotas deve estar <strong>dentro</strong> de <code>&lt;BrowserRouter&gt;</code>.</p>
</div>

---

<span class="anchor-h2" id="react8-link-navlink"></span>
## 2. Navegação Declarativa com `Link` e Estado Ativo com `NavLink` (Aulas 106 e 112)

Com as rotas `/` e `/about` configuradas, precisamos oferecer uma barra de navegação (`<Navbar />`) para que o usuário transite entre as telas sem digitar URLs na mão.

### 2.1 Por Que Nunca Usar `<a href="/about">` para Rotas Internas? (`<Link>` — Aula 106)

Se você criar um menu com a tag HTML comum `<a href="/about">Sobre</a>`, clicar nele ordenará ao navegador que faça um **Full Page Reload**, jogando fora todo o benefício da SPA e reiniciando seus estados!

Para navegar entre rotas internas da aplicação, usamos o componente **`<Link to="/about">Sobre</Link>`** do `react-router-dom`:
- No HTML final renderizado, o `<Link>` gera uma tag `<a>` 100% semântica e acessível (permitindo clique com o botão direito, *"Abrir em nova guia"* com `Ctrl+Click` e rastreamento por mecanismos de busca);
- Porém, no clique esquerdo comum, ele executa internamente `e.preventDefault()`, atualiza a URL pela History API e avisa o `<Routes>` para trocar a tela instantaneamente!

### 2.2 Destacando a Página Atual com `<NavLink>` e `isActive` (Aula 112)

Em barras de navegação profissionais, o usuário precisa saber visualmente **em qual página ele está agora** (ex: o link da aba ativa fica com fundo preto e texto branco). Enquanto o `<Link>` comum não sabe se sua rota está ativa, o componente **`<NavLink>`** foi criado especificamente para menus de navegação:

1. **Injeção Automática da Classe `.active` (Padrão do React Router v6+):**
   - Sempre que a URL atual do navegador corresponde ao atributo `to` de um `<NavLink>`, o React Router adiciona automaticamente `class="active"` e `aria-current="page"` (excelente para acessibilidade!) à tag `<a>` renderizada. Basta estilizar `.active` no seu `Navbar.css`!
2. **Customização Avançada com Callback `({ isActive }) => ...`:**
   - Se você estiver usando **CSS Modules** (`styles.ativo`) ou nomes de classes específicos, a prop `className` do `<NavLink>` aceita uma função que recebe o objeto `{ isActive }` como parâmetro:
     ```jsx
     <NavLink
       to="/about"
       className={({ isActive }) => (isActive ? 'esta-ativo' : 'nao-ativo')}
     >
       Sobre
     </NavLink>
     ```

### 2.3 Código Prático Comentado: Barra de Navegação Reativa (`Navbar.css` e `Navbar.jsx`)

```css
/* Arquivo: src/components/Navbar.css (Aulas 106 e 112) */
nav {
  display: flex;
  justify-content: center;
  gap: 12px;
  margin-bottom: 24px;
}

nav a {
  margin: 0 10px;
  padding: 6px 14px;
  text-decoration: none;
  color: #1e293b;
  font-weight: 600;
  border-radius: 6px;
  transition: all 0.2s ease;
}

nav a:hover {
  color: #64748b;
  background-color: #f1f5f9;
}

/* Aula 112: Classe .active adicionada automaticamente pelo <NavLink> quando a rota corresponde */
nav a.active {
  background-color: #000000;
  color: #ffffff;
}
```

```jsx
// Arquivo: src/components/Navbar.jsx (Aulas 106 e 112)
import { NavLink } from 'react-router-dom';
import './Navbar.css';

function Navbar() {
  return (
    <nav aria-label="Navegação Principal">
      {/* Na Aula 106 começamos com <Link to="/">; na Aula 112 evoluímos para <NavLink> */}
      {/* A prop `end` garante que "/" só fique ativo na Home exata e não em sub-rotas */}
      <NavLink to="/" end>
        Home
      </NavLink>
      <NavLink to="/about">Sobre</NavLink>
    </nav>
  );
}

export default Navbar;
```

### 2.4 Tabela Comparativa: `<a href>` vs. `<Link>` vs. `<NavLink>`

| Tag / Componente | Recarrega a Página? | Sabe se a Rota Está Ativa (`isActive`)? | Quando Utilizar? |
| :--- | :--- | :--- | :--- |
| **`<a href="https://...">`** | **Sim** (Full Page Reload) | ❌ Não | **Apenas para links externos** (redes sociais, sites de terceiros, download de PDFs) |
| **`<Link to="/products/1">`** | **Não** (SPA instantânea) | ❌ Não | **Links internos dentro do conteúdo** (botão "Detalhes" num card, link "Voltar para Home") |
| **`<NavLink to="/about">`** | **Não** (SPA instantânea) | **✅ Sim** (adiciona `.active` + `aria-current="page"`) | **Menus, Navbars, Sidebars e Abas** onde o item ativo precisa de destaque visual |

---

<span class="anchor-h2" id="react8-rotas-dinamicas"></span>
## 3. Rotas Dinâmicas com `useParams` e Carregamento de Dados Individuais (Aulas 107 a 109)

Em um catálogo com 500 produtos, obviamente não criaremos 500 rotas fixas (`/products/1`, `/products/2`, ..., `/products/500`). Em vez disso, criamos uma única **Rota Dinâmica** parametrizada que captura o ID diretamente da URL e busca na API apenas os dados daquele produto específico!

### 3.1 Carregando a Vitrine na `<Home />` e Gerando Links Dinâmicos (Aula 107)

Reaproveitamos o Custom Hook `useFetch` construído no Módulo 7 para listar os produtos na página `Home.jsx`. Para cada item retornado pelo `.map()`, renderizamos um `<Link>` usando *Template String* apontando para a rota do respectivo ID (`/products/${item.id}`):

```jsx
// Arquivo: src/pages/Home.jsx (Aulas 107 e 108)
import { Link } from 'react-router-dom';
import { useFetch } from '../hooks/useFetch';
import './Home.css';

function Home() {
  const url = 'http://localhost:3000/products';
  const { data: items, loading, error } = useFetch(url);

  return (
    <div>
      <h1>Produtos em Destaque</h1>

      {error && <p className="error">{error}</p>}
      {loading && <p>Carregando catálogo...</p>}

      <ul className="products">
        {items &&
          items.map((item) => (
            <li key={item.id}>
              <h2>{item.name}</h2>
              <p>R$: {item.price}</p>
              {/* Link dinâmico enviando o ID real do produto na URL */}
              <Link to={`/products/${item.id}`}>Detalhes</Link>
            </li>
          ))}
      </ul>
    </div>
  );
}

export default Home;
```

### 3.2 Declarando o Parâmetro `:id` e Extraindo com `useParams()` (Aulas 108 e 109)

O mecanismo de rotas dinâmicas funciona em **três passos sincronizados**:
1. **Na declaração da `<Route>` (em `App.jsx`):** Colocamos dois-pontos (`:`) antes do nome do segmento dinâmico:
   ```jsx
   <Route path="/products/:id" element={<Product />} />
   ```
   O `:id` atua como um espaço reservado (*placeholder*): qualquer URL como `/products/1`, `/products/2` ou `/products/abc-99` será roteada para o componente `<Product />`.
2. **Na leitura com `useParams()` (em `src/pages/Product.jsx`):** O Hook **`useParams()`** devolve um objeto contendo todos os segmentos dinâmicos extraídos da URL atual como **strings**. Se a rota declarou `:id`, desestruturamos **`const { id } = useParams()`**.
3. **Na requisição individual com `useFetch` (Aula 109):** Montamos a URL individual da API REST (`http://localhost:3000/products/${id}`) e passamos para o `useFetch(url)`:

```jsx
// Arquivo: src/pages/Product.jsx (Aulas 108, 109 e 110)
import { Link, useParams } from 'react-router-dom';
import { useFetch } from '../hooks/useFetch';

function Product() {
  // 1. Aula 108: Resgata o parâmetro :id da URL atual (sempre vem como string!)
  const { id } = useParams();

  // 2. Aula 109: Busca na API exclusivamente o objeto do produto com este ID
  const url = `http://localhost:3000/products/${id}`;
  const { data: product, loading, error } = useFetch(url);

  return (
    <section className="product-detail">
      <p>ID do produto na URL: <strong>{id}</strong></p>

      {error && <p>Ocorreu um erro ao carregar o produto...</p>}
      {loading && <p>Carregando detalhes do produto...</p>}

      {product && (
        <div className="product-card-detail">
          <h1>{product.name}</h1>
          <p className="product-price">R$ {product.price}</p>

          {/* 3. Aula 110: Link para a Nested Route (Rota Aninhada de Mais Informações) */}
          <Link to={`/products/${product.id}/info`}>Mais informações</Link>
        </div>
      )}
    </section>
  );
}

export default Product;
```

<div class="callout-alerta">
  <p><strong>⚠️ Duas Armadilhas Comuns ao Usar <code>useParams()</code>:</strong></p>
  <ol>
    <li><strong>Nome diferente entre a <code>&lt;Route&gt;</code> e o <code>useParams()</code>:</strong> Se na rota você escreveu <code>path="/products/:id"</code>, mas no componente tentou desestruturar <code>const { productId } = useParams()</code>, o valor virá <code>undefined</code>! Os nomes devem ser <strong>exatamente iguais</strong>.</li>
    <li><strong>Esquecer <code>url</code> nas dependências do <code>useEffect</code> dentro do <code>useFetch</code>:</strong> Se o usuário navegar de <code>/products/1</code> diretamente para <code>/products/2</code>, o componente <code>&lt;Product /&gt;</code> continua montado e apenas o <code>id</code> (e portanto a <code>url</code>) muda. Garanta que o seu <code>useFetch.js</code> tenha <code>[url, callFetch]</code> nas dependências do <code>useEffect</code> para refazer a busca automaticamente!</li>
  </ol>
</div>

---

<span class="anchor-h2" id="react8-nested-404"></span>
## 4. Nested Routes, `<Outlet />` e Página 404 / No Match (Aulas 110 e 111)

Em aplicações reais, muitas rotas são sub-recursos de uma entidade maior (por exemplo: `/products/1/info`, `/products/1/reviews` ou `/dashboard/settings`), e toda aplicação precisa lidar graciosamente com URLs digitadas incorretamente pelos usuários.

### 4.1 Nested Routes (Rotas Aninhadas) — Abordagem Plana (Aula 110) vs. Layout Compartilhado com `<Outlet />`

No React Router v6+, existem **duas formas** de estruturar rotas aninhadas, dependendo se você deseja substituir a tela inteira ou manter o componente pai visível como moldura:

#### Forma 1 — Rota Aninhada de Tela Completa (Aula 110: `/products/:id/info`)
Quando clicar em *"Mais informações"* dentro de `/products/1` deve levar o usuário para uma nova tela dedicada `src/pages/Info.jsx`:
- No `App.jsx`, declaramos `<Route path="/products/:id/info" element={<Info />} />`.
- Dentro de `Info.jsx`, continuamos tendo acesso ao mesmo parâmetro dinâmico via `const { id } = useParams()`!

```jsx
// Arquivo: src/pages/Info.jsx (Aula 110)
import { Link, useParams } from 'react-router-dom';

function Info() {
  const { id } = useParams();

  return (
    <div>
      <h1>Mais informações sobre o produto: {id}</h1>
      <p>Especificações técnicas, garantia estendida e ficha detalhada do item #{id}.</p>
      <Link to={`/products/${id}`}>Voltar para o produto</Link>
    </div>
  );
}

export default Info;
```

#### Forma 2 — Nested Routes Hierárquicas com `<Outlet />` (Padrão Avançado de Layout do React Router v6+)
E se você quiser que a **página do Produto (`/products/:id`) permaneça fixa no topo** enquanto as sub-rotas (`/products/:id/info` e `/products/:id/reviews`) sejam renderizadas **dentro** dela, como abas de conteúdo?
- Basta aninhar as tags `<Route>` filhas dentro da `<Route>` pai e posicionar o componente **`<Outlet />`** onde o conteúdo filho deve aparecer:

```jsx
// Exemplo Avançado com <Outlet /> (Layout Compartilhado entre Pai e Sub-rotas)
import { Routes, Route, Outlet, Link } from 'react-router-dom';

// No App.jsx:
<Routes>
  <Route path="/products/:id" element={<ProductLayout />}>
    {/* Sub-rota filha renderizada dentro do <Outlet /> do ProductLayout! */}
    <Route path="info" element={<Info />} />
  </Route>
</Routes>

// No componente pai ProductLayout.jsx:
function ProductLayout() {
  return (
    <div className="product-shell">
      <h1>Cabeçalho Fixo do Produto</h1>
      <nav>
        <Link to="info">Ver Ficha Técnica (Abre no Outlet abaixo)</Link>
      </nav>
      {/* O <Outlet /> é o "espaço reservado" onde a <Route> filha ativa será renderizada! */}
      <Outlet />
    </div>
  );
}
```

### 4.2 Página 404 (No Match Route) com Wildcard `path="*"` (Aula 111)

Se um usuário acessar `/produtos-promocao-inexistente`, sem uma rota de captura o React Router exibe uma área em branco e imprime `No routes matched location` no console.

Para tratar qualquer endereço inválido de forma elegante, declaramos a **No Match Route (Rota Coringa)** usando o asterisco **`path="*"`** dentro de `<Routes>`:

```jsx
// No App.jsx:
<Route path="*" element={<NotFound />} />
```

```jsx
// Arquivo: src/pages/NotFound.jsx (Aula 111)
import { Link } from 'react-router-dom';

function NotFound() {
  return (
    <div className="not-found-page">
      <h1>404</h1>
      <p>Ops! Não há nada por aqui =)</p>
      <Link to="/">Voltar para a página inicial</Link>
    </div>
  );
}

export default NotFound;
```

<div class="callout-dica">
  <p><strong>💡 Por Que a Ordem das Rotas Não Quebra Mais o <code>path="*"</code> no React Router v6+?</strong></p>
  <p>No antigo React Router v5, se você colocasse uma rota genérica antes de uma específica, a genérica "engolia" a específica. A partir do <strong>React Router v6+</strong>, o componente <code>&lt;Routes&gt;</code> utiliza um <strong>algoritmo de pontuação (Route Ranking)</strong>: rotas estáticas (<code>/about</code>) têm prioridade maior que dinâmicas (<code>/products/:id</code>), que têm prioridade maior que o wildcard (<code>*</code>). Ainda assim, manter <code>&lt;Route path="*" /&gt;</code> na <strong>última linha</strong> de <code>&lt;Routes&gt;</code> é uma excelente convenção de legibilidade para a equipe!</p>
</div>

---

<span class="anchor-h2" id="react8-search-redirect"></span>
## 5. Parâmetros de Busca com `useSearchParams`, `useNavigate` e `<Navigate />` (Aulas 113 e 114)

Em um e-commerce real, o usuário precisa pesquisar produtos na barra de busca global (gerando URLs compartilháveis como `/search?q=camisa`) e ser redirecionado sem erros caso acesse URLs antigas da loja.

### 5.1 Fluxo Completo de Busca: `useNavigate()` + `useSearchParams()` (Aula 113)

O sistema de busca conecta dois componentes totalmente desacoplados usando a própria **URL (Query String)** como canal de comunicação:

1. **Passo 1 — Navegação Programática com `useNavigate()` (`src/components/SearchForm.jsx`):**
   - Diferente do `<Link>` (que exige um clique direto em uma âncora), quando precisamos redirecionar o usuário **como resultado de um código JavaScript** (após submeter um formulário, após fazer login ou após finalizar um pedido), utilizamos o Hook **`const navigate = useNavigate()`**.
   - No `handleSubmit`, executamos `navigate('/search?q=' + query)`.
2. **Passo 2 — Leitura da Query String com `useSearchParams()` (`src/pages/Search.jsx`):**
   - Na página `/search`, o Hook **`const [searchParams] = useSearchParams()`** encapsula a API nativa `URLSearchParams` do navegador, lendo tudo o que aparece depois da interrogação (`?q=camisa`).
   - Podemos ler um parâmetro isolado com `searchParams.get('q')` (ex: `"camisa"`) ou concatenar `searchParams` diretamente na URL da API do `json-server@0.17.4`:
     ```javascript
     const url = 'http://localhost:3000/products?' + searchParams;
     // Gera: "http://localhost:3000/products?q=camisa"
     ```
   - Ao passar essa `url` para o nosso `useFetch(url)`, cada nova pesquisa feita na barra superior altera a URL $\rightarrow$ altera `searchParams` $\rightarrow$ dispara automaticamente um novo `GET` filtrado na API!

```jsx
// 1. Arquivo: src/components/SearchForm.jsx (Aula 113 — Navegação Programática)
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

function SearchForm() {
  // Hook para redirecionar via código JavaScript (dentro de handlers/efeitos)
  const navigate = useNavigate();
  const [query, setQuery] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!query.trim()) return;

    // Redireciona o usuário para /search?q=<termo digitado>
    navigate('/search?q=' + encodeURIComponent(query.trim()));
  };

  return (
    <form onSubmit={handleSubmit} className="search-form">
      <input
        type="text"
        placeholder="Buscar produto pelo nome..."
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <input type="submit" value="Buscar" />
    </form>
  );
}

export default SearchForm;
```

```jsx
// 2. Arquivo: src/pages/Search.jsx (Aula 113 — Lendo Query Params da URL)
import { Link, useSearchParams } from 'react-router-dom';
import { useFetch } from '../hooks/useFetch';

function Search() {
  // Lê os parâmetros da Query String (ex: ?q=camisa)
  const [searchParams] = useSearchParams();
  const termoBuscado = searchParams.get('q');

  // Requer json-server@0.17.4 para filtrar corretamente via ?q=
  const url = 'http://localhost:3000/products?' + searchParams;
  const { data: items, loading, error } = useFetch(url);

  return (
    <div>
      <h1>Resultados disponíveis para: "{termoBuscado}"</h1>

      {loading && <p>Buscando produtos...</p>}
      {error && <p>{error}</p>}

      {items && items.length === 0 && (
        <p>Nenhum produto encontrado para este termo.</p>
      )}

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

export default Search;
```

### 5.2 Redirecionamento Declarativo com `<Navigate />` (Aula 114)

Imagine que a empresa mudou o endereço da página institucional de `/company` para `/about`, mas dezenas de e-mails e links externos ainda apontam para `/company`. Para redirecionar automaticamente qualquer visitante sem cair na página 404, declaramos uma `<Route>` apontando para o componente **`<Navigate />`** (que substituiu o antigo `<Redirect />` do React Router v5):

```jsx
{/* Aula 114: Redireciona /company para /about automaticamente */}
{/* A prop booleana `replace` substitui /company no histórico do browser,
    evitando que o botão "Voltar" prenda o usuário num loop de redirecionamento! */}
<Route path="/company" element={<Navigate to="/about" replace />} />
```

### 5.3 Tabela Comparativa: Formas de Navegação e Redirecionamento no React Router v6+

| Recurso | Tipo | Quando Utilizar? | Exemplo |
| :--- | :--- | :--- | :--- |
| **`<Link to="..." />`** | Declarativo (JSX) | Links comuns clicáveis pelo usuário | `<Link to="/products/1">Detalhes</Link>` |
| **`<NavLink to="..." />`** | Declarativo (JSX) | Links de menu que precisam de destaque visual ativo | `<NavLink to="/about">Sobre</NavLink>` |
| **`useNavigate()`** | Imperativo (Hook JS) | Redirecionar após submit de busca, login ou ação JS | `navigate('/search?q=' + query)` |
| **`<Navigate to="..." replace />`** | Declarativo (JSX) | Redirecionar URLs legadas ou bloquear rotas protegidas | `<Route path="/company" element={<Navigate to="/about" replace />} />` |

---

<span class="anchor-h2" id="react8-lab"></span>
## 6. Laboratório Prático Guiado — Tarefa 7: Mini Loja Multi-Páginas com React Router (`#react8-lab`)

Para consolidar 100% da **Seção 8 (Aulas 102 a 115)** e concluir a **Tarefa 7**, vamos montar a estrutura completa e integrada do nosso aplicativo de catálogo roteado conectando `BrowserRouter`, `Navbar` com `<NavLink>`, `SearchForm` com `useNavigate`, rotas estáticas, rota dinâmica (`/products/:id`), rota aninhada (`/products/:id/info`), busca (`/search`), redirecionamento (`/company` $\rightarrow$ `/about`) e página 404 (`path="*"`).

### 6.1 Requisitos do Laboratório Prático (Tarefa 7)

1. Configurar o projeto com `react-router-dom` e **`json-server@0.17.4`** servindo o arquivo `data/db.json` na porta `3000`.
2. Configurar a `<Navbar />` com `<NavLink>` e o `<SearchForm />` **dentro de `<BrowserRouter>`** e acima de `<Routes>`.
3. Implementar as rotas:
   - `/` $\rightarrow$ `<Home />` (listagem via `useFetch` com links para `/products/:id`);
   - `/about` $\rightarrow$ `<About />`;
   - `/products/:id` $\rightarrow$ `<Product />` (carregamento individual via `useParams` + `useFetch`);
   - `/products/:id/info` $\rightarrow$ `<Info />` (rota aninhada);
   - `/search` $\rightarrow$ `<Search />` (filtro na API via `useSearchParams`);
   - `/company` $\rightarrow$ `<Navigate to="/about" replace />` (redirecionamento de rota legada);
   - `*` $\rightarrow$ `<NotFound />` (página 404).

### 6.2 Código Completo Integrado do `src/App.jsx` (Consolidação da Seção 8)

```jsx
// Arquivo: src/App.jsx (Consolidação Completa do Módulo 8 — React Router v6+)
import './App.css';

// 1. Importação dos componentes centrais do React Router v6+
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';

// 2. Componentes fixos de layout (exibidos em todas as rotas)
import Navbar from './components/Navbar';
import SearchForm from './components/SearchForm';

// 3. Páginas roteadas (src/pages/)
import Home from './pages/Home';
import About from './pages/About';
import Product from './pages/Product';
import Info from './pages/Info';
import Search from './pages/Search';
import NotFound from './pages/NotFound';

function App() {
  return (
    <div className="App">
      <h1>React Router — Catálogo SPA</h1>

      <BrowserRouter>
        {/* Aulas 106 e 112: Barra de navegação com <NavLink> dentro do BrowserRouter */}
        <Navbar />

        {/* Aula 113: Barra de busca global usando useNavigate() */}
        <SearchForm />

        <Routes>
          {/* Aula 105: Rotas estáticas principais */}
          <Route path="/" element={<Home />} />
          <Route path="/about" element={<About />} />

          {/* Aula 110: Nested Route (Mais informações do produto) */}
          <Route path="/products/:id/info" element={<Info />} />

          {/* Aulas 108 e 109: Rota Dinâmica de Produto Individual */}
          <Route path="/products/:id" element={<Product />} />

          {/* Aula 113: Página de Resultados de Busca (?q=termo) */}
          <Route path="/search" element={<Search />} />

          {/* Aula 114: Redirect declarativo de URL antiga para nova */}
          <Route path="/company" element={<Navigate to="/about" replace />} />

          {/* Aula 111: Página 404 (No Match Route) para qualquer endereço inexistente */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </div>
  );
}

export default App;
```

### 6.3 Roteiro de Verificação (Testando Cada Funcionalidade no Navegador)

1. **Suba os dois serviços em terminais separados:**
   - Terminal 1: `npm run server` (`json-server@0.17.4` na porta `3000`);
   - Terminal 2: `npm run dev` (Vite/React na porta `5173`).
2. **Teste o `<NavLink>`:** Clique entre *Home* e *Sobre* e verifique no DevTools que a página **não recarrega** e que a classe `.active` alterna automaticamente.
3. **Teste Rota Dinâmica e Nested Route:** Na Home, clique em *"Detalhes"* de um produto (`/products/1`), confirme que apenas os dados do produto `1` são buscados na aba *Network* e depois clique em *"Mais informações"* (`/products/1/info`).
4. **Teste Search Params:** Digite `"Camisa"` na barra superior e aperte `Enter`. Verifique a URL `/search?q=Camisa` e a filtragem real retornada pelo `json-server@0.17.4`.
5. **Teste Redirect e 404:** Digite `/company` na barra de endereços e confirme o redirecionamento imediato para `/about`. Depois digite `/rota-maluca` e confirme a renderização amigável da página `<NotFound />`.

<div class="callout-dica">
  <p><strong>🎯 Checklist de Autoavaliação do Módulo 8 (Conclusão da Seção — Aula 115):</strong></p>
  <ul>
    <li>Você entende por que <code>&lt;Navbar /&gt;</code> e <code>&lt;SearchForm /&gt;</code> devem estar <strong>dentro</strong> de <code>&lt;BrowserRouter&gt;</code>, mesmo ficando fora de <code>&lt;Routes&gt;</code>?</li>
    <li>Você sabe a diferença entre <code>&lt;Link&gt;</code> (navegação comum) e <code>&lt;NavLink&gt;</code> (classe <code>.active</code> automática e callback <code>isActive</code>)?</li>
    <li>Você domina a criação de rotas dinâmicas (<code>path="/products/:id"</code>) e a extração do valor via <code>const { id } = useParams()</code>?</li>
    <li>Você sabe quando usar rotas aninhadas com <code>&lt;Outlet /&gt;</code> e como capturar qualquer URL inexistente com <code>&lt;Route path="*" element={&lt;NotFound /&gt;} /&gt;</code>?</li>
    <li>Você domina a combinação de <code>useNavigate()</code> (para redirecionar programaticamente para <code>/search?q=...</code>), <code>useSearchParams()</code> (para ler a query string) e <code>&lt;Navigate to="..." replace /&gt;</code>?</li>
  </ul>
</div>

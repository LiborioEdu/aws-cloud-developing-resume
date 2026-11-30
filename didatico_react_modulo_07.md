# React Frontend — Módulo 7 (`react-modulo-7`): 7. Requisições HTTP com React — JSON Server, `useEffect` e Custom Hook `useFetch` (Seção 7 — Aulas 90 a 101)

> **Referência de Formatação para o Antigravity Design:** Este documento segue exatamente o padrão didático de **documentação para estudo** estabelecido em `modules/react-modulo-01.html` e `modules/react-modulo-02.html`, contendo o identificador de módulo `react-modulo-7`, as 5 âncoras oficiais (`#react7-jsonserver-useeffect`, `#react7-get-post`, `#react7-custom-hook-usefetch`, `#react7-loading-erros`, `#react7-lab`), explicações conceituais profundas, tabelas comparativas, blocos de código JS/JSX comentados e callouts `.callout-alerta` e `.callout-dica`.

---

<span class="anchor" id="react-modulo-7"></span>
# 7. Requisições HTTP com React — JSON Server, `useEffect` e Custom Hook `useFetch`

---

<span class="anchor-h2" id="react7-jsonserver-useeffect"></span>
## 1. API Fake com JSON Server e Ciclo de Vida no `useEffect` (Aulas 90 a 92)

Até aqui, nossos componentes trabalhavam com arrays e objetos armazenados apenas na memória local do JavaScript. Em aplicações reais de mercado, o frontend React atua como um consumidor de **APIs RESTful** (construídas em Node.js, Python/Django, Java, Go ou AWS): ele busca dados do servidor (**`GET`**), envia novos cadastros (**`POST`**), atualiza informações (**`PUT` / `PATCH`**) e remove registros (**`DELETE`**) através do protocolo **HTTP**.

### 1.1 Simulando um Backend REST Completo com `json-server` (Aula 91)

Durante o desenvolvimento frontend (ou ao estudar requisições HTTP), nem sempre temos uma API backend pronta rodando. A ferramenta padrão da indústria para criar uma **API RESTful Fake 100% funcional em 30 segundos** a partir de um simples arquivo JSON é o pacote **`json-server`**:

1. **Instalação no Projeto:**
   ```bash
   npm install json-server
   ```
2. **Criação do Banco de Dados Local (`data/db.json`):**
   Na raiz do projeto, criamos uma pasta `data/` com o arquivo `db.json`. Cada chave principal do objeto JSON (`"products"`) transforma-se automaticamente em uma **rota REST completa** (`http://localhost:3000/products`):
   ```json
   {
     "products": [
       { "id": "1", "name": "Camisa", "price": 59.9 },
       { "id": "2", "name": "Calça vermelha", "price": 90 },
       { "id": "3", "name": "Boné aba reta", "price": 29.9 }
     ]
   }
   ```
3. **Configuração do Script `"server"` no `package.json`:**
   Adicionamos o atalho `"server"` dentro da seção `"scripts"` do `package.json`:
   ```json
   "scripts": {
     "dev": "vite",
     "build": "vite build",
     "server": "json-server --watch data/db.json --port 3000"
   }
   ```
   - Ao abrir dois terminais — um rodando **`npm run server`** (API na porta `3000`) e outro rodando **`npm run dev`** (React/Vite na porta `5173`) — você tem um ambiente Full-Stack completo! Qualquer `POST` ou `DELETE` disparado pelo React altera fisicamente o arquivo `data/db.json` em tempo real!

### 1.2 A Importância do `useEffect` nas Requisições HTTP (Aula 92)

Por que **jamais** podemos chamar `fetch('http://localhost:3000/products')` diretamente solto no corpo da função do componente?

Imagine o que acontece se você colocar um `fetch()` fora do `useEffect`:
1. O componente monta e executa `fetch()`;
2. Quando a resposta chega, o `.then()` chama `setProducts(dados)` para salvar os produtos no estado;
3. **Chamar `setProducts()` dispara uma nova renderização do componente!**
4. Na nova renderização, a função do componente roda do início ao fim novamente $\rightarrow$ encontra o `fetch()` solto $\rightarrow$ faz outra requisição HTTP $\rightarrow$ chama `setProducts()` de novo $\rightarrow$ **entra em um Loop Infinito de Requisições (Auto-DDoS)** que trava a aba do navegador em poucos segundos!

**A Solução — `useEffect` com Array de Dependências Vazio `[]`:**
Quando envelopamos a chamada HTTP de busca inicial dentro de `useEffect(() => { ... }, [])`, o array vazio `[]` no segundo argumento instrui o React: *"Execute esta requisição `GET` **apenas uma única vez**, logo após o componente ser montado na tela!"*

<div class="callout-alerta">
  <p><strong>⚠️ Armadilha Clássica: Por Que a Função do <code>useEffect</code> NÃO Pode Ser <code>async</code> Diretamente?</strong></p>
  <p>Muitos desenvolvedores tentam escrever <code>useEffect(async () =&gt; { ... }, [])</code> e recebem imediatamente um alerta vermelho do React no console:</p>
  <pre><code>{/* ❌ ERRADO: Nunca coloque async diretamente no callback do useEffect! */}
useEffect(async () =&gt; {
  const res = await fetch(url);
}, []);

{/* ✅ CORRETO: Crie uma função async interna dentro do useEffect e chame-a logo abaixo! */}
useEffect(() =&gt; {
  async function fetchData() {
    const res = await fetch(url);
    const data = await res.json();
    setProducts(data);
  }
  fetchData();
}, []);</code></pre>
  <p><strong>Motivo Técnico Oficial:</strong> Toda função marcada com <code>async</code> em JavaScript retorna obrigatoriamente uma <strong><code>Promise</code></strong>. Porém, o motor do React exige que o callback do <code>useEffect</code> retorne <strong>nada (<code>undefined</code>)</strong> ou uma <strong>função síncrona de limpeza (<em>cleanup function</em>)</strong>. Declarar a função <code>async</code> <em>dentro</em> do <code>useEffect</code> resolve o problema com elegância!</p>
</div>

### 1.3 Tabela de Rotas Geradas Automaticamente pelo `json-server`

| Verbo HTTP | URL da Requisição | Corpo (Body) Necessário? | Ação Executada no `data/db.json` |
| :--- | :--- | :--- | :--- |
| **`GET`** | `http://localhost:3000/products` | Não | Retorna o array JSON com todos os produtos cadastrados |
| **`GET`** | `http://localhost:3000/products/2` | Não | Retorna apenas o objeto do produto cujo `id` é `"2"` |
| **`POST`** | `http://localhost:3000/products` | **Sim** (`JSON.stringify({ name, price })`) | Cria um novo produto, gera o `id` automaticamente e retorna o objeto criado (`201 Created`) |
| **`DELETE`** | `http://localhost:3000/products/2` | Não | Remove permanentemente o produto de `id: "2"` do arquivo `db.json` |

---

<span class="anchor-h2" id="react7-get-post"></span>
## 2. Resgatando Dados (`GET`), Adicionando (`POST`) e Carregamento Dinâmico (Aulas 93 a 95)

Antes de abstrairmos as chamadas para um Custom Hook, é fundamental dominar na prática como o navegador conversa com a API usando a **Fetch API nativa do JavaScript (`fetch`)** combinada com **`async / await`** para buscar a lista inicial (`GET`), cadastrar novos itens via formulário (`POST`) e atualizar a tela instantaneamente sem recarregar a página.

### 2.1 Resgatando Dados da API com `GET` (Aula 93)

A operação de leitura (`GET`) é o comportamento padrão da função `fetch(url)` quando passamos apenas a URL. Ela ocorre em duas etapas assíncronas (`await`):
1. **`const res = await fetch(url)`**: Aguarda os cabeçalhos da resposta HTTP chegarem do servidor;
2. **`const data = await res.json()`**: Lê o fluxo de texto JSON do corpo da resposta e faz o *parse* para um Array ou Objeto JavaScript real, que salvamos no estado com **`setProducts(data)`**.

### 2.2 Enviando Novos Registros com `POST` (Aula 94)

Diferente do `GET` (que roda automaticamente ao abrir a página dentro do `useEffect`), uma requisição **`POST`** é disparada por uma **ação explícita do usuário** — especificamente, na função **`handleSubmit`** do nosso formulário!

Para enviar um `POST` com a função `fetch(url, configObject)`, passamos um **objeto de configuração** no segundo parâmetro contendo três propriedades obrigatórias:
1. **`method: "POST"`**: Informa ao servidor que estamos criando um novo recurso;
2. **`headers: { "Content-Type": "application/json" }`**: Avisa a API que os dados enviados no corpo da requisição estão formatados como JSON (sem esse cabeçalho, servidores como `json-server`, Express ou Django DRF ignoram o corpo enviado!);
3. **`body: JSON.stringify(product)`**: Converte o objeto JavaScript `{ name, price }` em uma **string de texto JSON** para trafegar pela rede HTTP.

### 2.3 Carregamento Dinâmico no State Pós-POST (Aula 95)

O que acontece logo após o `POST` salvar o novo produto no `db.json`? O produto foi salvo no servidor, mas se você não atualizar o estado `products` no React, **o usuário só verá o produto novo na lista se apertar `F5` no navegador!**

Em vez de fazer uma segunda requisição `GET` para baixar toda a lista de 500 produtos do servidor novamente, aproveitamos o padrão REST:
- Toda resposta de um `POST` bem-sucedido (`HTTP 201 Created`) **devolve no próprio corpo da resposta o objeto recém-criado já com o `id` gerado pelo servidor**!
- Basta extrair esse objeto com **`const addedProduct = await res.json()`** e adicioná-lo ao final do nosso estado local usando o **Previous State**:
  ```jsx
  setProducts((prevProducts) => [...prevProducts, addedProduct]);
  ```

### 2.4 Código Prático Comentado: Fluxo Completo `GET` + `POST` + Atualização Dinâmica (Aulas 93 a 95)

```jsx
// Arquivo: src/App.jsx (Versão das Aulas 93, 94 e 95 — Antes da Refatoração para Custom Hook)
import { useState, useEffect } from 'react';
import './App.css';

const url = 'http://localhost:3000/products';

function App() {
  const [products, setProducts] = useState([]);

  // States dos Controlled Inputs do formulário de novo produto
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');

  // AULA 93: Resgatando dados iniciais da API (GET) uma única vez na montagem
  useEffect(() => {
    async function fetchData() {
      const res = await fetch(url);
      const data = await res.json();
      setProducts(data);
    }

    fetchData();
  }, []);

  // AULA 94 e 95: Enviando novo produto (POST) e adicionando dinamicamente na tela
  const handleSubmit = async (e) => {
    e.preventDefault();

    // Monta o objeto com os nomes exatos das propriedades esperadas pela API
    const product = {
      name,
      price,
    };

    // 1. Dispara a requisição POST configurando método, cabeçalho JSON e body stringificado
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(product),
    });

    // 2. AULA 95 — Carregamento Dinâmico:
    // Lemos o produto recém-criado (que agora possui o `id` gerado pelo json-server)
    const addedProduct = await res.json();

    // Adicionamos o novo produto ao array atual na tela usando Previous State + Spread!
    setProducts((prevProducts) => [...prevProducts, addedProduct]);

    // 3. Limpamos os Controlled Inputs para o próximo cadastro
    setName('');
    setPrice('');
  };

  return (
    <div className="App">
      <h1>Lista de Produtos</h1>
      <ul>
        {products.map((product) => (
          <li key={product.id}>
            {product.name} - R$: {product.price}
          </li>
        ))}
      </ul>

      <div className="add-product">
        <form onSubmit={handleSubmit}>
          <label>
            Nome:
            <input
              type="text"
              value={name}
              name="name"
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label>
            Preço:
            <input
              type="number"
              value={price}
              name="price"
              onChange={(e) => setPrice(e.target.value)}
            />
          </label>
          <input type="submit" value="Criar" />
        </form>
      </div>
    </div>
  );
}

export default App;
```

---

<span class="anchor-h2" id="react7-custom-hook-usefetch"></span>
## 3. Custom Hook `useFetch`: Abstraindo `GET` e Refatorando o `POST` (Aulas 96 e 97)

Imagine que a sua aplicação cresceu e agora possui 15 telas diferentes (Produtos, Clientes, Pedidos, Categorias, Fornecedores...). Se você tiver que copiar e colar `useState`, `useEffect`, `fetch`, `headers` e `JSON.stringify` dentro de todas as 15 telas, o código ficará poluído e difícil de dar manutenção.

Para resolver isso, a arquitetura oficial do React utiliza **Custom Hooks**: criamos um arquivo dedicado **`src/hooks/useFetch.js`** que encapsula toda a inteligência de comunicação HTTP e pode ser reutilizado em qualquer componente com **uma única linha de código**!

### 3.1 O que é um Custom Hook e Como Ele Funciona? (Aula 96)

- Um **Custom Hook** é uma função JavaScript comum cujo nome começa obrigatoriamente com a palavra **`use`** (como `useFetch`, `useAuth`, `useForm`) e que utiliza Hooks nativos do React (`useState`, `useEffect`) em seu interior.
- **Abstraindo o `GET` (Aula 96):** O `useFetch(url)` recebe a URL da API como parâmetro, declara internamente `const [data, setData] = useState(null)`, faz o `fetch(url)` dentro de um `useEffect` e retorna `{ data }` para o componente!
- **Dica Sintática no Componente (`data: items`):** Quando desestruturamos o retorno no `App.jsx`, podemos **renomear** a propriedade genérica `data` para um nome semântico como `items` usando dois-pontos:
  ```jsx
  const { data: items } = useFetch(url);
  ```

<div class="callout-alerta">
  <p><strong>⚠️ Atenção ao Valor Inicial <code>null</code> do <code>useFetch</code>:</strong></p>
  <p>No Custom Hook <code>useFetch</code>, o estado <code>data</code> começa valendo <strong><code>null</code></strong> enquanto a resposta da API ainda não chegou. Se no JSX você escrever diretamente <code>{items.map(...)}</code> sem verificar se <code>items</code> já carregou, o React quebrará no primeiro render com o erro fatal: <code>TypeError: Cannot read properties of null (reading 'map')</code>! <strong>Sempre proteja o <code>.map()</code> com curto-circuito: <code>{items &amp;&amp; items.map(...)}</code>!</strong></p>
</div>

### 3.2 Refatorando o `POST` para Dentro do `useFetch` com `httpConfig` e `callFetch` (Aula 97)

Para que o nosso Custom Hook `useFetch` também execute requisições **`POST`** e atualize a lista automaticamente ao terminar, criamos uma máquina de estados reativa coordenada por **dois `useEffect`s** dentro do `useFetch.js`:

1. **A Função Auxiliar `httpConfig(data, method)`:**
   - O componente `App.jsx` não monta mais cabeçalhos nem chama `JSON.stringify`. Ele apenas chama `httpConfig(product, "POST")`.
   - Dentro do hook, `httpConfig` monta o objeto de configuração (`method`, `headers`, `body`) e salva nos estados `config` e `method`.
2. **O 2º `useEffect` (Vigia `[config, method, url]` e executa o `POST`):**
   - Assim que `config` é preenchido, esse efeito dispara `await fetch(url, config)`.
   - Quando o `POST` termina no servidor, ele salva a resposta no estado gatilho **`setCallFetch(json)`**!
3. **O 1º `useEffect` (Vigia `[url, callFetch]` e re-executa o `GET`):**
   - Como `callFetch` está na lista de dependências `[url, callFetch]` do primeiro `useEffect`, toda vez que um `POST` termina e altera `callFetch`, **o `useEffect` do `GET` roda novamente sozinho**, trazendo a lista atualizada do servidor!

### 3.3 Tabela da Máquina de Estados do Custom Hook `useFetch`

| Estado Interno no `useFetch` | Valor Inicial | Papel na Orquestração do Hook |
| :--- | :--- | :--- |
| **`data`** | `null` | Armazena o array ou objeto JSON retornado pelo `GET` |
| **`config`** | `null` | Guarda o objeto `{ method, headers, body }` montado por `httpConfig` |
| **`method`** | `null` | Identifica qual operação mutável deve rodar (`"POST"` ou `"DELETE"`) |
| **`callFetch`** | `false` | **Gatilho Reativo:** Muda de valor após cada `POST`/`DELETE` para acionar um novo `GET` |
| **`loading`** | `false` | Indica (`true`/`false`) se há uma requisição em andamento na rede (Aula 98) |
| **`error`** | `null` | Guarda a mensagem de erro caso a requisição falhe no bloco `catch` (Aula 100) |
| **`itemId`** | `null` | Guarda o ID do registro a ser excluído na rota `${url}/${itemId}` (Tarefa 6) |

---

<span class="anchor-h2" id="react7-loading-erros"></span>
## 4. Estado de Loading (`GET`/`POST`) e Tratamento de Erros com `Try/Catch` (Aulas 98 a 100)

Em um ambiente local (`localhost`), a resposta do `json-server` leva poucos milissegundos. Mas na internet real (especialmente em conexões móveis 4G), uma requisição HTTP pode demorar de `500ms` a `3 segundos`, ou até mesmo falhar caso o servidor caia ou a internet do usuário oscile.

Uma interface profissional **nunca deixa o usuário olhando para uma tela em branco sem feedback** e **nunca permite que o usuário clique 5 vezes seguidas no botão "Criar"** enquanto a requisição ainda está viajando pela rede.

### 4.1 Estado de Loading no `GET` e Bloqueio de Botão no `POST` (Aulas 98 e 99)

Dentro do `useFetch`, criamos o estado booleano **`const [loading, setLoading] = useState(false)`**:
1. **No início do `fetchData` (antes do `await fetch`):** Chamamos **`setLoading(true)`**.
2. **Ao terminar o `await res.json()`:** Chamamos **`setLoading(false)`**.
3. **Como usamos o `loading` no JSX do `App.jsx` (Aula 99):**
   - **Durante o carregamento da lista:** Exibimos `{loading && <p>Carregando dados...</p>}`.
   - **No botão de Submit do formulário (`POST`):** Enquanto `loading` for `true`, desabilitamos ou ocultamos o botão de envio (`{!loading && <input type="submit" value="Criar" />}` ou `<input type="submit" disabled value="Aguarde..." />`), **impedindo cliques duplos e cadastros duplicados no banco!**

### 4.2 Tratamento de Erros de Rede com `try / catch` (Aula 100)

O que acontece se o servidor backend (`json-server`) for desligado ou o usuário perder a conexão Wi-Fi? A função `await fetch(url)` lança uma exceção de rede! Se ela não for capturada, a aplicação React inteira sofre um crash na tela.

Para blindar o `useFetch`, envolvemos a chamada `await fetch(url)` em um bloco **`try / catch`** e criamos o estado **`const [error, setError] = useState(null)`**:

```javascript
// Aula 100: Estrutura Try / Catch dentro do useFetch
setLoading(true);

try {
  const res = await fetch(url);
  const json = await res.json();
  setData(json);
  setError(null); // Limpa qualquer erro anterior caso a conexão tenha voltado
} catch (error) {
  console.log(error.message);
  setError('Houve algum erro ao carregar os dados!');
}

setLoading(false);
```
No `App.jsx`, basta verificar:
- `{error && <p>{error}</p>}`: Exibe a mensagem amigável para o usuário;
- `{!error && <ul>...</ul>}`: Só tenta renderizar a lista se não houver erro!

<div class="callout-dica">
  <p><strong>💡 Detalhe Sênior sobre a Fetch API Nativa (Erros 404 e 500 vs. Falha de Rede):</strong></p>
  <p>A função <code>fetch()</code> nativa do navegador só pula automaticamente para o bloco <code>catch</code> quando ocorre uma <strong>falha física de rede ou DNS</strong> (ex: servidor desligado / sem internet). Se o servidor responder com erro de rota <code>HTTP 404 (Not Found)</code> ou erro interno <code>HTTP 500</code>, o <code>fetch</code> considera que a comunicação HTTP ocorreu e <strong>não lança exceção sozinho</strong>! Para capturar erros <code>4xx</code> e <code>5xx</code> no mesmo <code>catch</code>, adicione sempre a verificação <strong><code>if (!res.ok) throw new Error('Falha HTTP');</code></strong> logo abaixo do <code>await fetch(url)</code>.</p>
</div>

---

<span class="anchor-h2" id="react7-lab"></span>
## 5. Prática Guiada & Desafio (Tarefa 6: Método `DELETE` no `useFetch` e Aplicação Completa) (`#react7-lab`)

Para fechar o **Módulo 7 (Seção 7 — Aula 101)**, vamos resolver o desafio prático oficial **Tarefa 6**, expandindo o nosso Custom Hook **`useFetch.js`** para suportar a exclusão de registros via verbo HTTP **`DELETE`** e integrando o botão *"Excluir"* em cada produto da lista no `App.jsx`!

### 5.1 Enunciado Oficial da Tarefa 6 (Aula 101)

1. No Custom Hook **`src/hooks/useFetch.js`**, adicione um estado **`itemId`** para armazenar o ID do item que será deletado.
2. Na função **`httpConfig(data, method)`**, adicione uma condição `else if (method === "DELETE")` que configura o método `"DELETE"`, atualiza `setMethod("DELETE")` e salva o ID recebido em `setItemId(data)`.
3. No segundo `useEffect` do `useFetch.js`, adicione o tratamento para `else if (method === "DELETE")`, montando a URL de exclusão no padrão REST **`${url}/${itemId}`**, executando o `fetch(deleteUrl, config)` e atualizando `setCallFetch(json)` para recarregar a lista automaticamente.
4. No **`src/App.jsx`**, adicione um botão **"Excluir"** ao lado de cada produto renderizado e conecte-o a uma função `handleRemove(product.id)` que chama `httpConfig(id, "DELETE")`.

### 5.2 Passo 1: O Custom Hook `src/hooks/useFetch.js` Completo (GET + POST + Loading + Error + DELETE)

```javascript
// Arquivo: src/hooks/useFetch.js (Versão Final Completa — Aulas 96 a 101 + Tarefa 6)
import { useState, useEffect } from 'react';

export const useFetch = (url) => {
  const [data, setData] = useState(null);

  // Aula 97: States para controle de configuração e gatilho de re-fetch
  const [config, setConfig] = useState(null);
  const [method, setMethod] = useState(null);
  const [callFetch, setCallFetch] = useState(false);

  // Aula 98: State de carregamento (loading)
  const [loading, setLoading] = useState(false);

  // Aula 100: State para tratamento de erros (try/catch)
  const [error, setError] = useState(null);

  // Aula 101 (Tarefa 6): State para guardar o ID do produto a ser deletado
  const [itemId, setItemId] = useState(null);

  // Configurador universal para requisições de escrita (POST e DELETE)
  const httpConfig = (data, method) => {
    if (method === 'POST') {
      setConfig({
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(data),
      });
      setMethod('POST');
    } else if (method === 'DELETE') {
      // Tarefa 6: No DELETE não há body; o parâmetro `data` recebido é o próprio ID do item!
      setConfig({
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
        },
      });
      setMethod('DELETE');
      setItemId(data);
    }
  };

  // 1º useEffect: Executa o GET inicial e re-executa sempre que `callFetch` mudar
  useEffect(() => {
    const fetchData = async () => {
      // Aula 98: Ativa o loading antes de iniciar a chamada de rede
      setLoading(true);

      // Aula 100: Bloco Try/Catch para capturar quedas de servidor ou falhas HTTP
      try {
        const res = await fetch(url);
        if (!res.ok) {
          throw new Error(`Erro HTTP: ${res.status}`);
        }
        const json = await res.json();

        setData(json);
        setError(null);
      } catch (error) {
        console.log(error.message);
        setError('Houve algum erro ao carregar os dados!');
      }

      setLoading(false);
    };

    fetchData();
  }, [url, callFetch]);

  // 2º useEffect: Executa o POST (Aula 97) ou o DELETE (Aula 101 — Tarefa 6)
  useEffect(() => {
    const httpRequest = async () => {
      if (method === 'POST') {
        let fetchOptions = [url, config];
        const res = await fetch(...fetchOptions);
        const json = await res.json();

        // Aciona o gatilho para o 1º useEffect buscar a lista atualizada!
        setCallFetch(json);
      } else if (method === 'DELETE') {
        // Tarefa 6: Monta a rota RESTful com o ID do recurso (ex: http://localhost:3000/products/3)
        const deleteUrl = `${url}/${itemId}`;
        const res = await fetch(deleteUrl, config);
        const json = await res.json();

        // Aciona o gatilho para o 1º useEffect atualizar a lista sem o item removido!
        setCallFetch(json);
      }
    };

    httpRequest();
  }, [config, method, url, itemId]);

  return { data, httpConfig, loading, error };
};
```

### 5.3 Passo 2: O Componente `src/App.jsx` Completo Consumindo o `useFetch`

```jsx
// Arquivo: src/App.jsx (Implementação Completa — Aulas 90 a 101 + Gabarito da Tarefa 6)
import { useState } from 'react';
import './App.css';
import { useFetch } from './hooks/useFetch';

const url = 'http://localhost:3000/products';

function App() {
  // 1. Consumindo o nosso Custom Hook useFetch (renomeando data para items)
  const { data: items, httpConfig, loading, error } = useFetch(url);

  const [name, setName] = useState('');
  const [price, setPrice] = useState('');

  // 2. Aula 97: Cadastro de novo produto usando httpConfig(..., "POST")
  const handleSubmit = async (e) => {
    e.preventDefault();

    const product = {
      name,
      price,
    };

    httpConfig(product, 'POST');

    // Reset dos Controlled Inputs
    setName('');
    setPrice('');
  };

  // 3. Aula 101 (Tarefa 6): Exclusão de produto pelo ID usando httpConfig(id, "DELETE")
  const handleRemove = (id) => {
    httpConfig(id, 'DELETE');
  };

  return (
    <div className="App">
      <h1>Lista de Produtos</h1>

      {/* Aula 99: Exibição condicional do estado de Loading */}
      {loading && <p>Carregando dados...</p>}

      {/* Aula 100: Exibição condicional de Erro caso a API falhe */}
      {error && <p>{error}</p>}

      {/* Lista de produtos (só renderiza quando não há erro e items já está disponível) */}
      {!error && (
        <ul>
          {items &&
            items.map((product) => (
              <li key={product.id}>
                {product.name} - R$: {product.price}{' '}
                {/* Tarefa 6: Botão que dispara a remoção passando product.id */}
                <button onClick={() => handleRemove(product.id)}>
                  Excluir
                </button>
              </li>
            ))}
        </ul>
      )}

      <div className="add-product">
        <form onSubmit={handleSubmit}>
          <label>
            Nome:
            <input
              type="text"
              value={name}
              name="name"
              required
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label>
            Preço:
            <input
              type="number"
              value={price}
              name="price"
              required
              onChange={(e) => setPrice(e.target.value)}
            />
          </label>

          {/* Aula 99: Prevenção de duplo clique no POST enquanto loading estiver ativo */}
          {loading && <input type="submit" disabled value="Aguarde" />}
          {!loading && <input type="submit" value="Criar" />}
        </form>
      </div>
    </div>
  );
}

export default App;
```

<div class="callout-dica">
  <p><strong>🎯 Checklist de Autoavaliação do Módulo 7 (Conclusão da Seção — Aula 101):</strong></p>
  <ul>
    <li>Você sabe subir uma API REST local com <code>json-server --watch data/db.json</code> e explicar por que chamadas <code>fetch()</code> de carregamento inicial devem ficar dentro de <code>useEffect(..., [])</code>?</li>
    <li>Você sabe explicar por que <code>useEffect(async () =&gt; ...)</code> é proibido no React e como declarar a função <code>async</code> internamente?</li>
    <li>Você domina a montagem de uma requisição <code>POST</code> com <code>method: 'POST'</code>, <code>headers: { 'Content-Type': 'application/json' }</code> e <code>body: JSON.stringify(objeto)</code>?</li>
    <li>Você compreende como os dois <code>useEffect</code>s dentro do Custom Hook <code>useFetch</code> conversam através do estado gatilho <code>callFetch</code> para recarregar os dados automaticamente após um <code>POST</code> ou <code>DELETE</code>?</li>
    <li>Você sempre protege chamadas de rede com estado de <code>loading</code> (desabilitando o botão de submit contra cliques duplos) e blocos <code>try / catch</code> exibindo feedback de <code>error</code> amigável?</li>
  </ul>
</div>

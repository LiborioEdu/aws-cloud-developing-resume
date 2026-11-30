# Dossiê de Documentação Oficial para Estudo — React Frontend: Módulo 7 (Seção 7 — Requisições HTTP com React, Aulas 90 a 101)

> **Escopo do Documento:** Pesquisa completa de documentação oficial (`react.dev` — Synchronizing with Effects, Data Fetching, Custom Hooks `useFetch`, Loading/Error States e Race Conditions / `AbortController` + MDN Fetch API), ciclo completo de `GET`, `POST` e `DELETE` com `json-server`, padrões de código de produção, armadilhas (*pitfalls*) e gabarito comentado da **Tarefa 6 (Implementação do `DELETE` no `useFetch`)** para a **Seção 7: Requisições HTTP com React (Aulas 90 a 101)** da nota `"Curso react"`.
> **Continuidade:** Dá sequência direta ao Módulo 6 (`pesquisa_react_modulo_06.md` — Projeto Secret Word).

---

## 1. Mapa de Referências da Documentação Oficial (`react.dev` & MDN)

| Tópico do Módulo 7 (Aulas 90–101) | Página Oficial na Documentação | URL Oficial |
| :--- | :--- | :--- |
| **Aula 92:** Ciclo de Vida de Requisições com `useEffect` | React Docs — Fetching Data with Effects & Why can't Effect callback be `async`? | `https://react.dev/learn/synchronizing-with-effects#fetching-data` |
| **Aulas 93–95:** `fetch()` API (`GET`, `POST`, Headers e `JSON.stringify`) | MDN Web Docs — Using the Fetch API | `https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch` |
| **Aulas 96–97:** Criação do Custom Hook `useFetch` | React Docs — Reusing Logic with Custom Hooks | `https://react.dev/learn/reusing-logic-with-custom-hooks` |
| **Aulas 98–100:** Estados de `loading`, `disabled` e `try/catch` (`error`) | React Docs — Reacting to Input with State (Empty, Loading, Error, Success) | `https://react.dev/learn/reacting-to-input-with-state` |
| **Produção / Avançado:** Cleanup de Requisições com `AbortController` | MDN Web Docs — `AbortController` & React Effect Cleanup | `https://developer.mozilla.org/en-US/docs/Web/API/AbortController` |

---

## 2. Mock de API REST com `json-server` e Ciclo de Vida de Requisições no `useEffect` (Aulas 90 a 92)

### 2.1 Simulando um Back-end REST Completo com `json-server` (Aula 91)
Para desenvolver e testar o front-end React com chamadas HTTP reais (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`) sem precisar construir um back-end completo do zero durante a prototipação, utilizamos o pacote **`json-server`**:
1. **Arquivo de Banco de Dados (`data/db.json`):**
   ```json
   {
     "products": [
       { "id": "1", "name": "Camisa", "price": 59.9 },
       { "id": "2", "name": "Calça vermelha", "price": 90 },
       { "id": "3", "name": "Boné aba reta", "price": 29.9 }
     ]
   }
   ```
2. **Script no `package.json`:**
   ```json
   "scripts": {
     "dev": "vite",
     "server": "json-server --watch data/db.json --port 3000"
   }
   ```
   Ao rodar `npm run server`, o `json-server` sobe uma API RESTful em `http://localhost:3000/products` que persiste automaticamente no arquivo `data/db.json` qualquer `POST` ou `DELETE` enviado pelo React!

### 2.2 Por Que `fetch()` Nunca Deve Ficar Solto no Corpo do Componente? (Aula 92)
Se colocarmos uma chamada `fetch()` diretamente na raiz da função do componente (fora de um `useEffect` ou handler de evento):
```jsx
// ERRADO — LOOP INFINITO DE REQUISIÇÕES (Auto-DDoS!):
export function BrokenProducts() {
  const [products, setProducts] = useState([]);

  fetch('http://localhost:3000/products')
    .then((res) => res.json())
    .then((data) => setProducts(data)); // <- Dispara novo render -> chama fetch() de novo -> loop infinito!

  return <ul>...</ul>;
}
```
- **O que acontece:** `fetch()` termina → chama `setProducts(data)` → `setProducts` agenda uma nova renderização do componente → a função do componente roda de novo → chama `fetch()` de novo → **loop infinito** que trava o navegador e derruba a API!
- **A Solução (`useEffect` com array de dependências `[]`):** Colocar a busca dentro de `useEffect(() => { ... }, [])` garante que o `GET` inicial execute **apenas uma vez** após a montagem do componente.

### 2.3 Por Que a Função do `useEffect` NÃO Pode Ser `async` Diretamente?
Um erro muito comum é escrever:
```jsx
// ERRADO — O React emite um Warning grave!
useEffect(async () => {
  const res = await fetch(url);
  const data = await res.json();
  setProducts(data);
}, []);
```
- **Motivo Técnico Oficial (`react.dev`):** Em JavaScript, toda função marcada com `async` retorna implicitamente uma **`Promise`**. Porém, o contrato do `useEffect` exige que a função passada a ele retorne **`undefined` (nada)** ou uma **função de limpeza (`cleanup function`)**. Se ela retornar uma `Promise`, o React não consegue gerenciar o ciclo de cleanup!
- **Padrão Correto:** Declarar uma função `async function fetchData()` **dentro** do callback síncrono do `useEffect` e invocá-la logo em seguida:
  ```jsx
  useEffect(() => {
    async function fetchData() {
      const res = await fetch(url);
      const data = await res.json();
      setProducts(data);
    }
    fetchData();
  }, []);
  ```

---

## 3. Resgatando Dados (`GET`), Adicionando Dados (`POST`) e Carregamento Dinâmico (Aulas 93 a 95)

### 3.1 Anatomia do `GET` e do `POST` com `fetch` + `async / await`
1. **Resgatando Dados (`GET` — Aula 93):**
   - `const res = await fetch(url);` (o método padrão do `fetch` já é `"GET"`).
   - `const data = await res.json();` (converte o body JSON em array/objeto JavaScript).
   - `setProducts(data);`
2. **Adicionando Dados (`POST` — Aula 94):**
   - No `handleSubmit(e)` do formulário (após `e.preventDefault()`), montamos o objeto `const product = { name, price }` e passamos o segundo argumento de configuração do `fetch`:
     ```javascript
     const res = await fetch(url, {
       method: 'POST',
       headers: {
         'Content-Type': 'application/json',
       },
       body: JSON.stringify(product),
     });
     ```
3. **Carregamento Dinâmico Pós-POST sem Recarregar a Lista Inteira (Aula 95):**
   - Quando uma API RESTful (como o `json-server` ou o Django DRF) processa um `POST` com sucesso (`HTTP 201 Created`), ela devolve no corpo da resposta o **objeto recém-criado já com o `id` gerado pelo banco**: `{ id: "4", name: "Teclado Mecânico", price: "350" }`.
   - Em vez de fazer outro `GET` pesado na lista inteira, lemos `const addedProduct = await res.json();` e anexamos ao estado local usando **Previous State**:
     ```javascript
     setProducts((prevProducts) => [...prevProducts, addedProduct]);
     ```

### 3.2 Código Completo Antes da Refatoração para Custom Hook (Aulas 93 a 95)

```jsx
// Exemplo das Aulas 93, 94 e 95 (GET + POST + Atualização Dinâmica Local)
import { useState, useEffect } from 'react';

const url = 'http://localhost:3000/products';

export function ProductsManualFetch() {
  const [products, setProducts] = useState([]);
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');

  // Aula 93: Resgatando dados (GET) na montagem
  useEffect(() => {
    async function fetchData() {
      const res = await fetch(url);
      const data = await res.json();
      setProducts(data);
    }
    fetchData();
  }, []);

  // Aula 94 & 95: Adicionando produtos (POST) + Atualização dinâmica do state
  const handleSubmit = async (e) => {
    e.preventDefault();
    const product = { name, price };

    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(product),
    });

    // Aula 95: Lê o item criado (com ID) e adiciona de forma imutável ao array local
    const addedProduct = await res.json();
    setProducts((prevProducts) => [...prevProducts, addedProduct]);

    // Limpa os Controlled Inputs
    setName('');
    setPrice('');
  };

  return (
    <div>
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
```

---

## 4. Custom Hook `useFetch`: Refatorando `GET`, `POST`, `loading`, `error` e `DELETE` (Aulas 96 a 101)

### 4.1 O Que é um Custom Hook e Por Que Criar o `useFetch`? (Aula 96)
Na documentação oficial (`react.dev/learn/reusing-logic-with-custom-hooks`), um **Custom Hook** é uma função JavaScript cujo nome começa obrigatoriamente com o prefixo **`use`** (ex.: `useFetch`) e que encapsula a chamada de outros Hooks (`useState`, `useEffect`) para **compartilhar lógica com estado entre múltiplos componentes**.

Em vez de repetir `useState` de `data`, `loading`, `error`, `try/catch` e `useEffect` em todas as páginas do sistema (Produtos, Categorias, Pedidos, Clientes), isolamos toda essa máquina de estados HTTP dentro de `src/hooks/useFetch.js`!

### 4.2 Máquina de Estados Interna do `useFetch` (Aulas 96 a 101)
O `useFetch(url)` gerencia **7 estados coordenados** e **2 `useEffect`s**:

```
   Componente chama:
   httpConfig(data, "POST")  ou  httpConfig(id, "DELETE")
               │
               ▼
   ┌────────────────────────────────────────────────────────────┐
   │  1. httpConfig configura:                                  │
   │     • setConfig({ method, headers, body })                 │
   │     • setMethod("POST" | "DELETE")                         │
   │     • setItemId(id) (quando DELETE)                        │
   └─────────────────────────────┬──────────────────────────────┘
                                 │
                                 ▼
   ┌────────────────────────────────────────────────────────────┐
   │  2. useEffect de Mutação ([config, method, url, itemId])   │
   │     Executa fetch(url, config) (POST ou DELETE /url/:id)   │
   │     Ao concluir, faz: setCallFetch(json)                   │
   └─────────────────────────────┬──────────────────────────────┘
                                 │
                                 ▼
   ┌────────────────────────────────────────────────────────────┐
   │  3. useEffect de Busca ([url, callFetch])                  │
   │     Detecta que `callFetch` mudou!                         │
   │     Ativa `setLoading(true)`, faz o GET atualizado em      │
   │     `try/catch`, popula `setData(json)` e `setLoading(false)`│
   └────────────────────────────────────────────────────────────┘
```

### 4.3 Código Completo de Produção do `src/hooks/useFetch.js` (Incluindo a Tarefa 6 — `DELETE`)

```javascript
// src/hooks/useFetch.js (Aulas 96 a 101 — GET + POST + Loading + Error + Tarefa 6 DELETE)
import { useState, useEffect } from 'react';

export const useFetch = (url) => {
  const [data, setData] = useState(null);

  // Aula 97: Estados para refatorar o POST (e Tarefa 6: DELETE)
  const [config, setConfig] = useState(null);
  const [method, setMethod] = useState(null);
  const [callFetch, setCallFetch] = useState(false);

  // Aula 98: Estado de Loading
  const [loading, setLoading] = useState(false);

  // Aula 100: Tratamento de Erros
  const [error, setError] = useState(null);

  // Aula 101 (Tarefa 6): Estado para guardar o ID do item a ser removido no DELETE
  const [itemId, setItemId] = useState(null);

  const httpConfig = (payload, httpMethod) => {
    if (httpMethod === 'POST') {
      setConfig({
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });
      setMethod('POST');
    } else if (httpMethod === 'DELETE') {
      // Tarefa 6: Configuração do método DELETE recebendo o ID do produto
      setConfig({
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
        },
      });
      setMethod('DELETE');
      setItemId(payload);
    }
  };

  // 1º useEffect: Responsável pelo GET (roda na montagem e toda vez que `callFetch` muda após POST/DELETE)
  useEffect(() => {
    const controller = new AbortController();

    const fetchData = async () => {
      // Aula 98: Inicia loading e limpa erro anterior
      setLoading(true);
      setError(null);

      try {
        const res = await fetch(url, { signal: controller.signal });
        if (!res.ok) {
          throw new Error(`Erro HTTP ${res.status}`);
        }
        const json = await res.json();
        setData(json);
      } catch (err) {
        if (err.name === 'AbortError') return;
        console.error(err.message);
        // Aula 100: Mensagem amigável de erro para a UI
        setError('Houve algum erro ao carregar os dados!');
      } finally {
        setLoading(false);
      }
    };

    fetchData();

    return () => controller.abort();
  }, [url, callFetch]);

  // 2º useEffect: Responsável pelas mutações POST (Aula 97) e DELETE (Aula 101 — Tarefa 6)
  useEffect(() => {
    const httpRequest = async () => {
      if (method === 'POST') {
        setLoading(true);
        try {
          const res = await fetch(url, config);
          const json = await res.json();
          // Dispara novamente o 1º useEffect de GET!
          setCallFetch(json);
        } catch (err) {
          setError('Falha ao criar o registro.');
        } finally {
          setLoading(false);
        }
      } else if (method === 'DELETE') {
        setLoading(true);
        try {
          const deleteUrl = `${url}/${itemId}`;
          const res = await fetch(deleteUrl, config);
          const json = await res.json();
          // Dispara novamente o 1º useEffect de GET após excluir!
          setCallFetch(json);
        } catch (err) {
          setError('Falha ao remover o registro.');
        } finally {
          setLoading(false);
        }
      }
    };

    httpRequest();
  }, [config, method, url, itemId]);

  return { data, httpConfig, loading, error };
};
```

---

## 5. Tarefa 6 e Aplicação Completa Consumindo o `useFetch` (`src/App.jsx` — Aulas 96 a 101)

### 5.1 Requisitos Oficiais da Tarefa 6 (Aula 101)
1. No arquivo `useFetch.js`, expandir a função `httpConfig` e o `useEffect` de requisição para suportar o método **`"DELETE"`**, montando a URL `${url}/${itemId}` e atualizando `callFetch` ao final.
2. No `App.jsx`, adicionar um botão **"Excluir"** ao lado de cada produto listado.
3. Ao clicar em **"Excluir"**, invocar uma função `handleRemove(product.id)` que chama `httpConfig(id, "DELETE")`, removendo o item do `db.json` e atualizando a lista na tela automaticamente sem precisar recarregar a página.

### 5.2 Gabarito Completo do `src/App.jsx` Integrado com `useFetch` (GET + POST + Loading + Error + Tarefa 6 DELETE)

```jsx
// src/App.jsx (Implementação Completa das Aulas 96 a 101 + Gabarito da Tarefa 6)
import { useState } from 'react';
import './App.css';
import { useFetch } from './hooks/useFetch';

const url = 'http://localhost:3000/products';

export default function App() {
  // Aula 96: Renomeando `data` para `items` na desestruturação (`data: items`)
  const { data: items, httpConfig, loading, error } = useFetch(url);

  const [name, setName] = useState('');
  const [price, setPrice] = useState('');

  // Aula 97: Adicionando produto via httpConfig do Custom Hook
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim() || !price) return;

    const product = {
      name,
      price: Number(price),
    };

    httpConfig(product, 'POST');

    setName('');
    setPrice('');
  };

  // Aula 101 (Tarefa 6): Excluindo produto pelo ID via httpConfig
  const handleRemove = (id) => {
    httpConfig(id, 'DELETE');
  };

  return (
    <div className="App">
      <h1>Lista de Produtos</h1>

      {/* Aula 99: Feedback visual de Loading */}
      {loading && <p>Carregando dados...</p>}

      {/* Aula 100: Exibição de Erro amigável caso a API esteja fora do ar */}
      {error && <p className="error-msg">{error}</p>}

      {/* Aula 96 & 99: Só renderiza a lista se não houver erro e items já tiver carregado */}
      {!error && (
        <ul>
          {items &&
            items.map((product) => (
              <li key={product.id}>
                <span>
                  {product.name} - R$: {product.price}
                </span>
                {/* Aula 101 (Tarefa 6): Botão de exclusão passando o ID do produto */}
                <button
                  type="button"
                  onClick={() => handleRemove(product.id)}
                  disabled={loading}
                >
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
              step="0.01"
              value={price}
              name="price"
              required
              onChange={(e) => setPrice(e.target.value)}
            />
          </label>

          {/* Aula 99: Estado de Loading no POST (impede duplo clique / duplicação de registro) */}
          {loading ? (
            <input type="submit" disabled value="Aguarde..." />
          ) : (
            <input type="submit" value="Criar" />
          )}
        </form>
      </div>
    </div>
  );
}
```

---

## 6. Resumo de Armadilhas (Checklist de Revisão para o Módulo 7)

| # | Armadilha Comum (Bug) | Por Que Acontece | Correção Recomendada |
| :--- | :--- | :--- | :--- |
| **1** | `TypeError: Cannot read properties of null (reading 'map')` no primeiro render | O estado `data` no `useFetch` começa como `null` antes do `GET` terminar | Usar curto-circuito ou optional chaining: `{items && items.map(...)}` ou `{items?.map(...)}` |
| **2** | `useEffect(async () => ...)` gera Warning no console do React | Funções `async` retornam uma `Promise`, e o `useEffect` só aceita retorno `undefined` ou uma função de cleanup | Declarar `const fetchData = async () => { ... }` dentro do `useEffect` e chamá-la em seguida |
| **3** | `POST` no `json-server` cria um produto vazio `{ "id": 4 }` sem `name` nem `price` | Faltou enviar o header `'Content-Type': 'application/json'` ou faltou `JSON.stringify(product)` no `body` | Sempre declarar `headers: { 'Content-Type': 'application/json' }` junto com `body: JSON.stringify(data)` |
| **4** | `fetch()` não entra no `catch` quando o servidor retorna `HTTP 404` ou `HTTP 500` | A API `fetch` nativa só rejeita a Promise em falha de rede/DNS; status `4xx`/`5xx` resolvem normalmente com `res.ok === false` | Checar `if (!res.ok) throw new Error(...)` antes de `await res.json()` |
| **5** | Usuário clica 3x rápido em "Criar" em rede lenta e cadastra 3 produtos repetidos | O botão de submit continuou clicável enquanto a requisição `POST` estava em trânsito | Desabilitar o botão com `disabled={loading}` (ou renderizar `<input type="submit" disabled value="Aguarde..." />`) |

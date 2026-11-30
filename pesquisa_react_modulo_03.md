# Dossiê de Documentação Oficial para Estudo — React Frontend: Módulo 3 (Seção 3 — Avançando em React, Aulas 34 a 54)

> **Escopo do Documento:** Pesquisa completa de documentação oficial (`react.dev` e `vite.dev`), anatomia de APIs, modelo mental de execução (Render & Commit, Reconciliação, Batching), padrões de código de produção, comparativos arquiteturais, armadilhas (*pitfalls*) e gabarito comentado das **Tarefas 3 e 4** para a **Seção 3: Avançando em React (Aulas 34 a 54)** da nota `"Curso react"`.
> **Continuidade:** Dá sequência direta aos Módulos 1 (`modules/react-modulo-01.html` — Introdução) e 2 (`modules/react-modulo-02.html` — Fundamentos do React).

---

## 1. Mapa de Referências da Documentação Oficial (`react.dev` & `vite.dev`)

| Tópico do Módulo 3 (Aulas 34–54) | Página Oficial na Documentação | URL Oficial |
| :--- | :--- | :--- |
| **Aulas 35–36:** Imagens em `public/` vs. `src/assets/` | Vite Guide — Static Asset Handling (`public` Directory vs. Importing Asset as URL) | `https://vite.dev/guide/assets.html` |
| **Aulas 37–38:** O que são Hooks e `useState` | React Docs — State: A Component's Memory & `useState` Reference | `https://react.dev/learn/state-a-components-memory` e `https://react.dev/reference/react/useState` |
| **Aulas 39–40:** Renderização de Listas e `key` | React Docs — Rendering Lists & Why does React need keys? | `https://react.dev/learn/rendering-lists` |
| **Aula 41:** Previous State (`prev => ...`) e Batching | React Docs — Queueing a Series of State Updates (Updater Functions) | `https://react.dev/learn/queueing-a-series-of-state-updates` |
| **Aulas 42–43:** Renderização Condicional (`&&` e Ternário) | React Docs — Conditional Rendering (Logical `&&` Pitfall with `0`) | `https://react.dev/learn/conditional-rendering` |
| **Aulas 44–47:** Props, Destructuring e Reaproveitamento | React Docs — Passing Props to a Component | `https://react.dev/learn/passing-props-to-a-component` |
| **Aula 48:** React Fragments (`<>...</>` e `<Fragment>`) | React Docs — `<Fragment>` (`<>...</>`) Reference | `https://react.dev/reference/react/Fragment` |
| **Aula 49:** Prop `children` (Composição de Containers) | React Docs — Passing JSX as `children` | `https://react.dev/learn/passing-props-to-a-component#passing-jsx-as-children` |
| **Aulas 50–51:** Função como Prop e State Lift | React Docs — Sharing State Between Components (Lifting State Up) | `https://react.dev/learn/sharing-state-between-components` |

---

## 2. Imagens no React com Vite: `public/` vs. `src/assets/` (Aulas 34 a 36)

### 2.1 Fundamento Técnico e Pipeline de Build do Vite (Rollup / Esbuild)
Quando criamos uma aplicação React moderna com Vite (`npm create vite@latest`), existem dois diretórios distintos para arquivos estáticos (PNG, JPG, SVG, WebP), cada um com um comportamento de empacotamento diferente:

1. **Pasta `public/` (Acesso Direto pela Raiz `/` — Aula 35):**
   - Os arquivos dentro de `public/` **não passam pelo bundler JavaScript**. Eles são copiados exatamente como estão (*as-is*) para a raiz da pasta `dist/` no momento do `npm run build`.
   - São referenciados diretamente por string a partir da barra inicial `/`: `<img src="/img1.jpg" alt="Paisagem" />`.
   - **Quando usar:** `favicon.ico`, `robots.txt`, `manifest.json`, imagens de Open Graph com URL fixa ou ativos que precisam manter exatamente o mesmo nome de arquivo sem hash.

2. **Pasta `src/assets/` (Importação como Módulo ES — Aula 36):**
   - Os arquivos dentro de `src/assets/` fazem parte do **grafo de dependências do código** e são importados via `import`:
     ```jsx
     import CityImage from './assets/city.jpg';
     ```
   - Durante o `npm run build`, o Vite processa o arquivo e aplica **3 otimizações automáticas de produção**:
     1. **Cache Busting por Hash de Conteúdo:** Renomeia o arquivo para `dist/assets/city-a8f3b2c1.jpg`. Isso permite configurar cache HTTP de 1 ano (`Cache-Control: max-age=31536000, immutable`) no navegador/CDN; se a imagem mudar no futuro, o hash muda e o cliente baixa a nova versão imediatamente.
     2. **Inlining em Base64 para Arquivos Pequenos (`assetsInlineLimit: 4096`):** Imagens menores que 4KB (como ícones pequenos) são convertidas automaticamente em *Data URLs* (`data:image/png;base64,...`), economizando uma requisição HTTP inteira.
     3. **Validação em Tempo de Compilação:** Se você digitar o nome do arquivo errado em `import Logo from './assets/lgoo.png'`, o Vite acusa erro imediatamente no terminal/build, em vez de deixar uma imagem quebrada (`404 Not Found`) ir silenciosamente para produção.

### 2.2 Comparativo Direto: `public/` vs. `src/assets/`

| Critério | Pasta `public/` (`src="/foto.jpg"`) | Pasta `src/assets/` (`import Foto from './assets/foto.jpg'`) |
| :--- | :--- | :--- |
| **Sintaxe no JSX** | `src="/foto.jpg"` (string literal) | `src={Foto}` (interpolação de variável JS) |
| **Geração de Hash no Build** | **Não** (`dist/foto.jpg`) | **Sim** (`dist/assets/foto-8f92a1.jpg`) |
| **Verificação de Arquivo Inexistente** | Falha silenciosa (Erro 404 apenas no navegador) | Erro imediato no terminal do Vite / falha o build |
| **Inlining Automático (< 4KB)** | **Não** | **Sim** (exceto SVGs/arquivos > 4KB) |
| **Eliminação se não utilizado** | **Não** (todo o conteúdo de `public/` vai para `dist/`) | **Sim** (se nenhum componente importar a imagem, ela não entra no bundle) |

### 2.3 Exemplo Completo de Código (Aulas 35 e 36)

```jsx
// src/components/ManageAssetsDemo.jsx
import CityPhoto from '../assets/city.jpg';

export function ManageAssetsDemo() {
  return (
    <section>
      <h2>Gerenciamento de Imagens no React</h2>

      {/* Aula 35: Imagem na pasta public/ — acessada direto pela raiz "/" */}
      <figure>
        <img
          src="/img1.jpg"
          alt="Imagem servida a partir da pasta public"
          width={400}
          height={250}
        />
        <figcaption>Pasta public/: caminho estático "/img1.jpg"</figcaption>
      </figure>

      {/* Aula 36: Imagem em src/assets/ — importada como módulo ES com hash no build */}
      <figure>
        <img
          src={CityPhoto}
          alt="Cidade importada de src/assets"
          width={400}
          height={250}
        />
        <figcaption>Pasta src/assets/: variável importada {'{CityPhoto}'}</figcaption>
      </figure>
    </section>
  );
}
```

### 2.4 Armadilhas Comuns (Pitfalls)
- **Escrever `src="/public/img1.jpg"` ou `src="../public/img1.jpg"`:** No Vite, a pasta `public/` é servida na raiz `/`. Incluir a palavra `/public/` na URL gera `404` no build de produção (`dist/`). O correto é sempre `src="/img1.jpg"`.
- **Escrever `src="./assets/city.jpg"` como string direta no JSX:** No build de produção, `src/assets/` não existe como pasta pública; os arquivos foram renomeados com hash dentro de `dist/assets/`. Sempre use `import City from './assets/city.jpg'` (ou `new URL('./assets/city.jpg', import.meta.url).href` para caminhos dinâmicos).

---

## 3. Fundamentos de Hooks e `useState` na Prática (Aulas 37 e 38)

### 3.1 Por Que Variáveis Comuns (`let x = 10`) Não Atualizam a Interface?
Em JavaScript imperativo tradicional, alteramos uma variável e depois selecionamos manualmente o DOM (`document.getElementById(...).innerText = x`).
No **React (UI Declarativa)**, a interface é uma função pura do estado: $UI = f(\text{state})$.
Quando você altera uma variável local comum (`let someData = 10; someData = 15;`) dentro de um evento `onClick`:
1. **Variáveis locais não disparam uma nova renderização (Trigger):** O React não sabe que `someData` mudou, portanto não chama a função do componente novamente para atualizar a tela.
2. **Variáveis locais não persistem entre renderizações:** Mesmo que outro evento force o componente a re-renderizar, a função do componente executa do início ao fim novamente e a linha `let someData = 10;` **reinicializa a variável para `10`**, perdendo o valor `15`!

O Hook **`useState`** resolve os dois problemas simultaneamente:
1. **Memória Persistente (State Slot):** Armazena o valor em uma célula de memória interna na estrutura *Fiber* daquele componente (fora do escopo efêmero da função).
2. **Gatilho de Re-renderização (`setState`):** Ao chamar a função atualizadora (`setNumber(25)`), o React agenda uma nova renderização do componente com o novo valor e reconcilia o DOM.

### 3.2 Anatomia Oficial e as 2 Regras de Ouro dos Hooks
- **Assinatura Oficial:**
  ```jsx
  import { useState } from 'react';
  const [state, setState] = useState(initialState);
  ```
  - `initialState`: O valor que `state` terá na primeira renderização (ou uma função inicializadora *lazy* `() => computeExpensiveInitialState()`, que roda apenas no mount). Nas re-renderizações seguintes, `initialState` é ignorado e o React devolve o valor atual guardado na memória do Hook.
  - Retorno via **Array Destructuring** (`[valorAtual, funcaoAtualizadora]`): Como é um array (e não objeto), você pode dar qualquer nome semântico ao par (`[number, setNumber]`, `[userName, setUserName]`).

- **As 2 Regras Obrigatórias dos Hooks (Rules of Hooks):**
  1. **Chame Hooks apenas no Nível Superior (Top Level):** Nunca chame `useState` (ou qualquer Hook `use*`) dentro de `if / else`, loops `for`, ou funções aninhadas. O React identifica qual `useState` corresponde a qual fatia de memória pela **ordem exata e invariável das chamadas** em cada render!
  2. **Chame Hooks apenas dentro de Componentes Funcionais React ou Custom Hooks:** Nunca chame Hooks dentro de funções utilitárias JS comuns.

### 3.3 Exemplo de Código Comparativo (Aulas 37 e 38 — `ManageData.jsx`)

```jsx
// src/components/ManageData.jsx
import { useState } from 'react';

export function ManageData() {
  // 1. Variável comum: NÃO re-renderiza o componente e reseta a cada novo render
  let someData = 10;

  // 2. Hook useState: persiste entre renders e dispara re-renderização declarativa
  const [number, setNumber] = useState(15);

  return (
    <div>
      <div>
        <p>Valor de variável comum (someData): {someData}</p>
        <button
          onClick={() => {
            someData = 15;
            console.log('someData mudou na memória local para:', someData, 'mas a UI não atualiza!');
          }}
        >
          Mudar variável comum
        </button>
      </div>

      <hr />

      <div>
        <p>Valor gerenciado por useState (number): {number}</p>
        <button onClick={() => setNumber(25)}>
          Mudar o state com setNumber(25)
        </button>
      </div>
    </div>
  );
}
```

### 3.4 Armadilhas Comuns (Pitfalls)
- **Ler a variável de estado na linha imediatamente abaixo do `setState` esperando ver o valor novo:**
  ```jsx
  setNumber(25);
  console.log(number); // AINDA IMPRIME 15!
  ```
  Na documentação oficial (`react.dev/learn/state-as-a-snapshot`), o estado comporta-se como uma **fotografia (Snapshot)** daquela renderização. `setNumber(25)` não altera a constante `number` da execução atual; ele solicita uma **nova renderização** onde `number` nascerá valendo `25`.

---

## 4. Renderização de Listas (`.map()`) e a Propriedade `key` (Aulas 39 e 40)

### 4.1 Fundamento Técnico: Por Que `.map()` e Qual o Papel da `key` no Virtual DOM?
- No JSX, não podemos colocar um loop imperativo `for (...)` diretamente dentro de `{ ... }` porque chaves JSX aceitam apenas **expressões JavaScript** (que retornam um valor), e não instruções (*statements*).
- O método `Array.prototype.map((item, index) => <Elemento />)` é uma função pura que transforma cada item de um array de dados em um elemento React e retorna o novo array de elementos JSX pronto para o React renderizar.
- **O Papel da `key` na Reconciliação (Diffing Algorithm):**
  - Quando uma lista muda (um item é adicionado no topo, removido do meio ou reordenado), o React compara a árvore Virtual DOM antiga com a árvore Virtual DOM nova.
  - A prop especial **`key`** dá a cada elemento uma **identidade única e estável** entre renderizações:
    - Sem `key` (ou usando `index` como `key`), se você remover o primeiro item de uma lista de 100 elementos, os índices de todos os 99 elementos seguintes mudam (`1 -> 0`, `2 -> 1`, ...). O React pensa que todos os 99 itens mudaram de conteúdo e pode misturar o estado interno (como texto digitado em um `<input>` ou item selecionado) com o item errado!
    - Com uma **`key` baseada no ID único do banco de dados (`key={user.id}`)**, o React sabe exatamente que apenas o nó `id: 1` saiu e mantém os outros 99 nós DOM intactos em $O(N)$.

### 4.2 Regras da Documentação Oficial (`react.dev`) para `key`
1. **`key` deve ser única entre irmãos (siblings):** Não precisa ser globalmente única no sistema inteiro, apenas única dentro daquele `.map()` específico.
2. **`key` nunca deve mudar com o tempo:** Nunca gere chaves durante a renderização com `key={Math.random()}` ou `key={Date.now()}` — isso faz o React destruir e recriar todos os nós DOM do zero a cada render!
3. **`key` não é passada como prop para o componente filho:** Dentro do componente filho, `props.key` é `undefined`. Se o filho precisar do ID, passe explicitamente: `<UserCard key={user.id} id={user.id} />`.

### 4.3 Exemplo de Código (Aulas 39 e 40 — `ListRender.jsx`)

```jsx
// src/components/ListRender.jsx
import { useState } from 'react';

export function ListRender() {
  // Aula 39: Lista simples de strings (onde índice é usado apenas por falta de ID, mas desencorajado em listas mutáveis)
  const [list] = useState(['Matheus', 'Pedro', 'Josias', 'Maria']);

  // Aula 40: Lista de objetos reais com ID único vindo do domínio/banco de dados (Padrão de Produção)
  const [users] = useState([
    { id: 1, name: 'Matheus', age: 31 },
    { id: 7428, name: 'João', age: 28 },
    { id: 9912, name: 'Pedro', age: 44 },
  ]);

  return (
    <div>
      <h3>Lista Simples (Aula 39)</h3>
      <ul>
        {list.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>

      <h3>Lista com Chave Estável de ID (Aula 40 — Padrão Recomendado)</h3>
      <ul>
        {users.map((user) => (
          <li key={user.id}>
            {user.name} — {user.age} anos
          </li>
        ))}
      </ul>
    </div>
  );
}
```

---

## 5. Previous State (`setState(prev => ...)`) e Atualizações Funcionais (Aula 41)

### 5.1 Fundamento Técnico: Updater Function e Automatic Batching
Quando o próximo estado depende diretamente do estado anterior (como incrementar um contador, adicionar um item a uma lista ou filtrar e remover um usuário de um array):
- **Passar o valor direto (`setUsers(users.filter(...))`):** Lê a variável `users` capturada na *closure* do render atual. Se você fizer duas atualizações seguidas no mesmo evento:
  ```jsx
  // ERRADO: Ambas leem number === 0 do snapshot atual! O resultado final será 1, e não 2!
  setNumber(number + 1);
  setNumber(number + 1);
  ```
- **Passar uma Função Atualizadora (`setUsers((prevUsers) => prevUsers.filter(...))` — Previous State):**
  - O React coloca a função `(prev) => ...` em uma fila interna de atualizações e garante que `prev` seja sempre o **estado mais recente já processado na fila**, mesmo quando várias atualizações ocorrem em sequência (*Automatic Batching*) ou dentro de callbacks assíncronos!

### 5.2 Exemplo de Código da Aula 41 — Removendo Usuário Aleatório com `prevUsers`

```jsx
// src/components/PreviousStateDemo.jsx
import { useState } from 'react';

export function PreviousStateDemo() {
  const [users, setUsers] = useState([
    { id: 1, name: 'Matheus', age: 31 },
    { id: 2, name: 'João', age: 28 },
    { id: 3, name: 'Pedro', age: 44 },
  ]);

  const deleteRandomUser = () => {
    const randomNumber = Math.floor(Math.random() * 4); // Sorteia ID entre 0 e 3

    // Aula 41: Uso do Previous State (prevUsers) garantindo leitura do estado mais atualizado
    // e imutabilidade via .filter() (que retorna um NOVO array sem mutar o anterior)
    setUsers((prevUsers) => {
      console.log('Estado anterior garantido pelo React:', prevUsers);
      return prevUsers.filter((user) => randomNumber !== user.id);
    });
  };

  return (
    <div>
      <ul>
        {users.map((user) => (
          <li key={user.id}>
            ID {user.id}: {user.name} ({user.age} anos)
          </li>
        ))}
      </ul>
      <button onClick={deleteRandomUser}>Deletar usuário aleatório (ID 0..3)</button>
    </div>
  );
}
```

### 5.3 Armadilhas Comuns (Pitfalls)
- **Usar `.push()` ou `.splice()` dentro do `setUsers(prev => ...)`:**
  ```jsx
  // ERRADO: .splice() muta o array original `prevUsers` e retorna os itens removidos!
  setUsers((prevUsers) => {
    prevUsers.splice(0, 1);
    return prevUsers; // Mesma referência de memória (prevUsers === nextUsers) -> React NÃO re-renderiza!
  });
  ```
  No React, arrays no estado são **imutáveis**:
  - Para **adicionar**: `[...prevUsers, novoUsuario]`
  - Para **remover**: `prevUsers.filter(u => u.id !== idAlvo)`
  - Para **atualizar 1 item**: `prevUsers.map(u => u.id === idAlvo ? { ...u, age: u.age + 1 } : u)`

---

## 6. Renderização Condicional no JSX (`&&` e Operador Ternário) (Aulas 42 e 43)

### 6.1 Fundamento Técnico
No React, exibimos ou ocultamos partes da interface com base no estado usando expressões JavaScript nativas dentro de `{ ... }`:
1. **Condicional Simples com Curto-Circuito Lógico `&&` (Aula 42):**
   - Sintaxe: `{condicao && <Componente />}`
   - Quando `condicao` é `true`, o operador `&&` avalia e retorna o operando da direita (`<Componente />`).
   - Quando `condicao` é `false`, `null` ou `undefined`, o React não renderiza nada no DOM.
2. **Condicional com `if / else` usando Operador Ternário `? :` (Aula 43):**
   - Sintaxe: `{condicao ? <BlocoVerdadeiro /> : <BlocoFalso />}`
   - Permite alternar dinamicamente entre dois layouts (ex.: usuário autenticado vs. visitante, ou `"Nome João encontrado"` vs. `"Nome não encontrado"`).

### 6.2 Exemplo de Código (Aulas 42 e 43 — `ConditionalRender.jsx`)

```jsx
// src/components/ConditionalRender.jsx
import { useState } from 'react';

export function ConditionalRender() {
  const [x] = useState(true);
  const [name, setName] = useState('Matheus');

  return (
    <div>
      {/* Aula 42: Condicional simples com operador && */}
      <h3>Isso será exibido?</h3>
      {x && <p>Se x for true, sim!</p>}
      {!x && <p>Agora x é falso!</p>}

      {/* Aula 43: If / Else no JSX com Operador Ternário (? :) */}
      <h3>If Ternário</h3>
      {name === 'João' ? (
        <div>
          <p>O nome é João!</p>
        </div>
      ) : (
        <div>
          <p>Nome não encontrado (valor atual: {name})!</p>
        </div>
      )}

      <button onClick={() => setName('João')}>Mudar nome para João</button>
    </div>
  );
}
```

### 6.3 A Armadilha Clássica do Número `0` com `&&` (Documentação Oficial `react.dev`)
> **ATENÇÃO (Pitfall de Produção):** Nunca coloque um número diretamente à esquerda do `&&`!
> ```jsx
> // ERRADO: Se items.length for 0, o JavaScript retorna o número 0 no curto-circuito,
> // e o React renderiza literalmente o caractere "0" solto na tela!
> {items.length && <ItemList items={items} />}
>
> // CORRETO: Sempre converta a condição para um booleano explícito (true / false)
> {items.length > 0 && <ItemList items={items} />}
> ```
> Isso ocorre porque para o React `false`, `null` e `undefined` não renderizam nada, mas o número `0` é um nó de texto válido (como em `<p>Estoque: {0}</p>`).

---

## 7. Props, Destructuring, Reaproveitamento e Listas de Componentes (Aulas 44 a 47)

### 7.1 Fundamento Técnico: Fluxo de Dados Unidirecional (One-Way Data Binding)
- **Props (Propriedades — Aula 44):** São o mecanismo pelo qual um componente **Pai** passa dados e configurações para um componente **Filho** (assim como argumentos são passados para uma função JavaScript).
- **Imutabilidade das Props:** Um componente filho **jamais deve alterar suas próprias props** (`props.km = 0` lança erro ou causa bugs visuais). As props são *read-only* (somente leitura). Se o dado precisar mudar, ele deve ser um `state` no componente Pai.
- **Desestruturação (`Destructuring` — Aula 45):** Em vez de receber o objeto inteiro `function CarDetails(props)` e repetir `props.brand`, `props.km`, `props.color`, desestruturamos diretamente na assinatura da função:
  ```jsx
  export function CarDetails({ brand, km, color, newCar = false }) { ... }
  ```
- **Reaproveitamento de Componentes (Aula 46) e Renderização de Lista com Componente (Aula 47):**
  - Um único componente `<CarDetails />` pode ser instanciado dezenas de vezes manualmente ou dinamicamente dentro de um `cars.map((car) => <CarDetails key={car.id} ... />)`.

### 7.2 Exemplo de Código Completo (Aulas 44 a 47 — `ShowUserName.jsx` e `CarDetails.jsx`)

```jsx
// src/components/ShowUserName.jsx (Aula 44 — Props básico)
export function ShowUserName(props) {
  return (
    <div>
      <h2>O nome do usuário é: {props.name}</h2>
    </div>
  );
}
```

```jsx
// src/components/CarDetails.jsx (Aulas 45 e 46 — Destructuring de Props + Condicional)
export function CarDetails({ brand, km, color, newCar = false }) {
  return (
    <div className="car-card">
      <h2>Detalhes do carro</h2>
      <ul>
        <li>Marca: {brand}</li>
        <li>KM: {km}</li>
        <li>Cor: {color}</li>
      </ul>
      {newCar ? <p><strong>Este carro é zero KM (novo)!</strong></p> : <p>Carro seminovo/usado.</p>}
    </div>
  );
}
```

```jsx
// Uso no App.jsx (Aula 46: Reaproveitamento manual + Aula 47: Loop de array de objetos com componente)
import { CarDetails } from './components/CarDetails';

const cars = [
  { id: 1, brand: 'Ferrari', color: 'Amarela', newCar: true, km: 0 },
  { id: 2, brand: 'KIA', color: 'Branco', newCar: false, km: 34343 },
  { id: 3, brand: 'Renault', color: 'Azul', newCar: false, km: 234 },
];

export function CarsSection() {
  return (
    <section>
      {/* Aula 46: Reaproveitamento manual passando diferentes props */}
      <CarDetails brand="VW" km={100000} color="Azul" newCar={false} />
      <CarDetails brand="Ford" km={0} color="Vermelha" newCar={true} />

      {/* Aula 47: Renderização de lista com componente reutilizável (key fica no componente CarDetails!) */}
      <h3>Catálogo Dinâmico de Carros</h3>
      {cars.map((car) => (
        <CarDetails
          key={car.id}
          brand={car.brand}
          color={car.color}
          km={car.km}
          newCar={car.newCar}
        />
      ))}
    </section>
  );
}
```

### 7.3 Armadilhas Comuns (Pitfalls)
- **Colocar a `key` dentro do HTML interno de `CarDetails` em vez de na chamada `<CarDetails key={car.id} />` dentro do `.map()`:**
  - A `key` precisa estar sempre no **elemento raiz retornado diretamente pelo callback do `.map()`**. Colocar `<div key={id}>` apenas lá dentro do arquivo `CarDetails.jsx` não resolve o warning do React no `.map()` do componente Pai!
- **Passar números e booleanos entre aspas (`km="0"` e `newCar="false"`):**
  - Em JSX, `newCar="false"` passa a **string** `"false"`. Em JavaScript, qualquer string não-vazia é **truthy** (`Boolean("false") === true`), fazendo o carro usado aparecer como carro novo! Números e booleanos devem sempre ser passados entre chaves: `km={0}` e `newCar={false}`.

---

## 8. React Fragments, Prop `children`, Função como Prop e State Lift (Aulas 48 a 51)

### 8.1 React Fragments (`<>...</>` — Aula 48)
- **O Problema:** O JSX exige que todo componente retorne **um único elemento raiz** (pois uma função JS só pode retornar um único objeto `React.createElement`). Se envolvermos todos os componentes em `<div>` apenas para satisfazer o JSX, poluímos o DOM real com dezenas de `<div>` inúteis que **quebram layouts CSS Flexbox, CSS Grid e tabelas HTML (`<table><tr><td>`)**.
- **A Solução (`<>...</>` ou `<React.Fragment>`):** Agrupa múltiplos elementos irmãos no JSX sem gerar **nenhum nó extra** na árvore DOM real do navegador!
- **Quando usar a sintaxe explícita `<Fragment key={item.id}>`:** A sintaxe curta `<>...</>` não aceita atributos. Se você precisar retornar dois elementos irmãos diretamente dentro de um `.map()` (ex.: `<dt>` e `<dd>`), use `<Fragment key={item.id}>`.

```jsx
// src/components/FragmentDemo.jsx (Aula 48)
export function FragmentDemo({ propFragment }) {
  return (
    <>
      <h2>Primeiro título (sem div pai extra!)</h2>
      <h3>Segundo título</h3>
      <h4>{propFragment}</h4>
    </>
  );
}
```

### 8.2 A Prop Especial `children` (Composição de Containers — Aula 49)
- Quando você escreve conteúdo **entre a tag de abertura e a tag de fechamento** de um componente customizado (`<Container><p>Conteúdo interno</p></Container>`), o React injeta automaticamente esse JSX na propriedade **`children`** do componente `Container`.
- **Por que existe:** Permite criar componentes de layout (*Wrappers*, *Cards*, *Modals*, *Sidebars*) que definem a moldura, estilo e cabeçalho, sem precisar saber de antemão qual conteúdo interno será injetado dentro deles.

```jsx
// src/components/Container.jsx (Aula 49)
export function Container({ children, myValue }) {
  return (
    <div className="layout-box">
      <h2>Este é o título da moldura Container</h2>
      {/* Renderiza qualquer JSX passado entre <Container>...</Container> */}
      <div className="container-body">{children}</div>
      <p>O valor da prop extra é: {myValue}</p>
    </div>
  );
}
```

### 8.3 Função em Prop (Comunicação Filho → Pai — Aula 50)
- Como o fluxo de dados no React é unidirecional (Pai → Filho), como um botão clicado no **Filho** pode avisar o **Pai** ou executar uma lógica que pertence ao **Pai**?
- **Padrão Oficial:** O Pai declara a função (`function showMessage() { ... }`) e passa a **referência da função** como prop para o Filho (`<ExecuteFunction myFunction={showMessage} />`). Quando o usuário clica no botão do Filho, o Filho invoca `onClick={myFunction}`.

```jsx
// src/components/ExecuteFunction.jsx (Aula 50)
export function ExecuteFunction({ myFunction }) {
  return (
    <div>
      <button onClick={myFunction}>Clique aqui para executar a função do Pai!</button>
    </div>
  );
}
```

### 8.4 Elevação de Estado — State Lift (Compartilhando Estado Entre Irmãos — Aula 51)
- **O Problema Arquitetural:** Dois componentes irmãos (`<Message />`, que apenas exibe a mensagem atual, e `<ChangeMessageState />`, que contém os botões para trocar a mensagem) precisam trabalhar sobre o **mesmo estado**. Irmãos não conseguem passar props diretamente um para o outro.
- **A Solução (Lifting State Up):**
  1. **Elevamos o estado (`useState`) para o ancestral comum mais próximo** (ex.: `App.jsx`);
  2. Passamos o **valor do estado** via prop para o componente irmão que **consome/exibe** (`<Message msg={message} />`);
  3. Passamos a **função que altera o estado** via prop para o componente irmão que **modifica** (`<ChangeMessageState handleMessage={handleMessage} />`).

```
               ┌──────────────────────────────────────┐
               │       Componente Pai (App.jsx)       │
               │ const [message, setMessage] = ...    │
               └──────────┬────────────────┬──────────┘
                          │                │
         Passa o dado:    │                │ Passa a função alteradora:
         msg={message}    │                │ handleMessage={handleMessage}
                          ▼                ▼
               ┌──────────────────┐ ┌─────────────────────────┐
               │   <Message />    │ │ <ChangeMessageState />  │
               │ (Consome/Exibe)  │ │   (Dispara alteração)   │
               └──────────────────┘ └─────────────────────────┘
```

```jsx
// src/components/Message.jsx (Aula 51 — Irmão Consumidor)
export function Message({ msg }) {
  return (
    <div>
      <p>A mensagem atual é: <strong>{msg}</strong></p>
    </div>
  );
}

// src/components/ChangeMessageState.jsx (Aula 51 — Irmão Alterador)
export function ChangeMessageState({ handleMessage }) {
  const messages = ['Oi', 'Olá', 'Oi, tudo bem?'];

  return (
    <div>
      <button onClick={() => handleMessage(messages[0])}>1: Oi</button>
      <button onClick={() => handleMessage(messages[1])}>2: Olá</button>
      <button onClick={() => handleMessage(messages[2])}>3: Oi, tudo bem?</button>
    </div>
  );
}

// Uso no Pai (App.jsx) coordenando o State Lift:
// const [message, setMessage] = useState("");
// const handleMessage = (msg) => setMessage(msg);
// <Message msg={message} />
// <ChangeMessageState handleMessage={handleMessage} />
```

---

## 9. Tarefas Práticas de Fixação do Módulo 3 (Tarefas 3 e 4 — Aulas 34, 52 e 53)

### 9.1 Tarefa 3 — Estruturação de Recursos, Imagens e Estado Inicial
- **Requisitos Práticos de Estudo:**
  1. Configurar a estrutura de imagens utilizando tanto a pasta `public/` quanto `src/assets/`;
  2. Demonstrar a diferença prática entre uma variável estática e um estado reativo com `useState`;
  3. Praticar atualização funcional de estado (`prev => ...`) manipulando uma lista dinâmica com chaves `key` únicas.

### 9.2 Tarefa 4 — Desafio Prático Final da Seção 3 (`UserDetails` + CNH / Maioridade — Aulas 52 e 53)
- **Enunciado Oficial da Tarefa 4:**
  1. Crie um array de objetos compostos por pessoas, com as propriedades: **`id`**, **`name`** (nome), **`age`** (idade) e **`job`** (profissão) — incluindo pelo menos 3 pessoas (sendo ao menos uma menor de 18 anos).
  2. Crie um componente chamado **`UserDetails`**, que deve receber as propriedades de cada pessoa via `props` (usando *destructuring*).
  3. Renderize a lista de pessoas no `App.jsx` fazendo um loop (`.map()`) que instancia `<UserDetails key={user.id} ... />`.
  4. Dentro de `UserDetails`, faça uma **renderização condicional** que exibe se o usuário **pode ou não tirar carteira de habilitação (CNH)** com base na regra `age >= 18`.

- **Gabarito de Produção da Tarefa 4 (`UserDetails.jsx` e `App.jsx`):**

```jsx
// src/components/UserDetails.jsx (Gabarito da Tarefa 4 — Aulas 52 e 53)
export function UserDetails({ name, age, job }) {
  const canTakeDriverLicense = age >= 18;

  return (
    <article className="user-details-card">
      <h3>{name}</h3>
      <ul>
        <li>Idade: {age} anos</li>
        <li>Profissão: {job}</li>
      </ul>
      {canTakeDriverLicense ? (
        <p className="badge-ok">✅ Maior de idade: Pode tirar carteira de habilitação (CNH)!</p>
      ) : (
        <p className="badge-denied">❌ Menor de idade: Ainda NÃO pode tirar carteira de habilitação.</p>
      )}
    </article>
  );
}
```

```jsx
// Trecho no src/App.jsx integrando a Tarefa 4
import { UserDetails } from './components/UserDetails';

const people = [
  { id: 101, name: 'Eduardo', age: 29, job: 'Engenheiro de Software' },
  { id: 102, name: 'Mariana', age: 24, job: 'Designer UX/UI' },
  { id: 103, name: 'Lucas', age: 16, job: 'Estudante / Jovem Aprendiz' },
];

export function TarefaQuatroSection() {
  return (
    <section>
      <h2>Desafio Tarefa 4 — Lista de Usuários e Habilitação (CNH)</h2>
      {people.map((person) => (
        <UserDetails
          key={person.id}
          name={person.name}
          age={person.age}
          job={person.job}
        />
      ))}
    </section>
  );
}
```

---

## 10. Resumo de Armadilhas (Checklist de Revisão para o Módulo 3)

| # | Armadilha Comum (Bug) | Por Que Acontece | Correção Recomendada |
| :--- | :--- | :--- | :--- |
| **1** | `<img src="/public/logo.png" />` quebra em produção | O Vite copia o conteúdo de `public/` para a raiz `/` de `dist/` | Usar sempre `<img src="/logo.png" />` |
| **2** | Chamar `onClick={handleMessage('Oi')}` sem arrow function | Executa a função **imediatamente durante o render** e entra em loop infinito (`Too many re-renders`) | Envolver em função anônima: `onClick={() => handleMessage('Oi')}` |
| **3** | `{items.length && <Lista />}` imprime `"0"` na tela | Quando `length === 0`, o curto-circuito `0 && ...` avalia para `0`, que o React renderiza como texto | Comparar explicitamente: `{items.length > 0 && <Lista />}` |
| **4** | Usar índice `key={i}` em lista que sofre exclusão/ordenação | O React associa o estado DOM à posição `0, 1, 2` em vez da entidade real | Usar sempre o ID único da entidade: `key={user.id}` |
| **5** | Mutar o array no estado (`users.push(...)` ou `users.splice(...)`) | Mantém a mesma referência de memória; `Object.is(prev, next)` dá `true` e o React ignora o render | Criar nova referência com `.filter()`, `.map()` ou `[...prev, item]` |

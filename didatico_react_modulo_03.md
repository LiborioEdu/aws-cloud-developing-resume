# React Frontend — Módulo 3 (`react-modulo-3`): 3. Avançando em React — Hooks, Listas, Props e Composição (Seção 3 — Aulas 34 a 54)

> **Referência de Formatação para o Antigravity Design:** Este documento segue exatamente o padrão didático de **documentação para estudo** estabelecido em `modules/react-modulo-01.html` e `modules/react-modulo-02.html`, contendo o identificador de módulo `react-modulo-3`, as 8 âncoras oficiais (`#react3-imagens`, `#react3-hooks-usestate`, `#react3-listas-key`, `#react3-previous-state`, `#react3-condicional`, `#react3-props-destructuring`, `#react3-fragments-statelift`, `#react3-lab`), explicações conceituais profundas, tabelas comparativas, blocos de código JSX comentados e callouts `.callout-alerta` e `.callout-dica`.

---

<span class="anchor" id="react-modulo-3"></span>
# 3. Avançando em React — Hooks, Listas, Props e Composição

---

<span class="anchor-h2" id="react3-imagens"></span>
## 1. Imagens no React: Pasta `public/` vs. `src/assets/` (Aulas 35 e 36)

No desenvolvimento de interfaces modernas com **React e Vite**, o carregamento de recursos visuais (imagens `.jpg`, `.png`, `.webp` e vetores `.svg`) não ocorre de uma única forma. O template oficial do Vite divide o armazenamento de imagens em dois diretórios com comportamentos de compilação radicalmente distintos: a pasta **`public/`** (na raiz do projeto) e a pasta **`src/assets/`** (dentro do código-fonte).

Compreender como o empacotador (*bundler* Rollup/esbuild do Vite) trata cada uma dessas pastas durante o comando `npm run build` é essencial para evitar imagens quebradas (`Erro 404`) em produção e aproveitar otimizações automáticas de cache e performance.

### 1.1 Imagens na Pasta `public/` (Acesso Direto pela Raiz `/` — Aula 35)

A pasta `public/` funciona como um diretório de arquivos estáticos puros que **não passam pelo pipeline de compilação do JavaScript**:

- **Cópia Direta no Build (*As-Is*):** Quando você executa `npm run build`, o Vite simplesmente copia todos os arquivos de `public/` diretamente para a raiz da pasta final de produção (`dist/`), mantendo exatamente o mesmo nome de arquivo original.
- **Como Referenciar no JSX:** Como o conteúdo de `public/` é servido na raiz do servidor web (`http://localhost:5173/`), basta apontar o atributo `src` da tag `<img />` para uma **string literal iniciando com barra `/`**:
  ```jsx
  <img src="/img1.jpg" alt="Paisagem servida a partir da pasta public" />
  ```
- **Quando Utilizar `public/`:**
  - Arquivos exigidos em caminhos fixos na raiz do domínio: `favicon.ico`, `robots.txt`, `manifest.json`, imagens de compartilhamento social (*Open Graph* / `og-image.png`);
  - Arquivos referenciados dinamicamente por nome externo onde você **não deseja** que o Vite altere o nome do arquivo com hash.

<div class="callout-alerta">
  <p><strong>⚠️ Armadilha Clássica com a Pasta <code>public/</code>:</strong> Nunca escreva a palavra <code>/public/</code> dentro do atributo <code>src</code> (como <code>&lt;img src="/public/img1.jpg" /&gt;</code> ou <code>&lt;img src="../public/img1.jpg" /&gt;</code>)! Embora alguns servidores locais possam tolerar caminhos relativos em desenvolvimento, no pacote final de produção (pasta <code>dist/</code>) a subpasta <code>public</code> deixa de existir e seus arquivos sobem para a raiz <code>/</code>. <strong>O caminho correto é sempre <code>src="/img1.jpg"</code>.</strong></p>
</div>

### 1.2 Imagens na Pasta `src/assets/` (Importação como Módulo ES6 — Aula 36)

Os arquivos colocados dentro de `src/assets/` (ou em qualquer subpasta dentro de `src/`) são tratados pelo Vite como **módulos integrantes do grafo de dependências do seu código JavaScript**:

- **Como Referenciar no JSX:** Em vez de escrever o caminho da imagem como uma string direta na tag `<img />`, você **importa a imagem no topo do componente** usando a sintaxe `import` do ES6 (como se fosse um componente ou variável) e a injeta no atributo `src` usando **Template Expressions `{ }`**:
  ```jsx
  import CityPhoto from '../assets/city.jpg';
  // ...
  <img src={CityPhoto} alt="Vista da cidade" />
  ```
- **As 4 Grandes Vantagens Técnicas de `src/assets/` no Build de Produção:**
  1. **Cache Busting Automático com Hash de Conteúdo:** Durante o `npm run build`, o Vite analisa o conteúdo binário da imagem e gera um nome único com hash na pasta `dist/assets/` (ex: `city-a8f3b2c1.jpg`). Isso permite que servidores e CDNs façam cache da imagem no navegador do usuário por **1 ano inteiro**. Se você trocar a foto no futuro, o hash muda automaticamente e nenhum usuário fica preso vendo a foto antiga em cache!
  2. **Validação em Tempo de Compilação (Zero 404 Silencioso):** Se você errar a digitação do arquivo em `import CityPhoto from '../assets/citi.jpg'`, o Vite interrompe a compilação na hora e avisa no terminal qual arquivo está faltando, impedindo que uma imagem quebrada vá para produção.
  3. **Inlining Automático em Base64 (`< 4KB`):** Imagens e ícones muito pequenos (menores que `4096 bytes`) são convertidos automaticamente pelo Vite em strings *Data URL Base64* embutidas dentro do próprio JavaScript, eliminando requisições HTTP extras.
  4. **Eliminação de Arquivos Não Utilizados (*Dead Asset Elimination*):** Se você tiver 50 fotos de teste dentro de `src/assets/`, mas apenas 3 forem importadas nos seus componentes, o Vite incluirá **apenas as 3 fotos usadas** na pasta `dist/` final!

### 1.3 Exemplo Prático Completo: `public/` vs. `src/assets/` Lado a Lado

```jsx
// Arquivo: src/components/ExibicaoImagens.jsx
// 1. Importando a imagem de src/assets/ como uma variável JavaScript (Aula 36)
import CidadeImg from '../assets/city.jpg';

function ExibicaoImagens() {
  return (
    <section className="galeria-estudo">
      <h2>Gerenciamento de Imagens no React com Vite</h2>

      {/* AULA 35: Imagem localizada em public/img1.jpg */}
      {/* Acessada diretamente por string a partir da raiz "/" */}
      <figure className="card-imagem">
        <img
          src="/img1.jpg"
          alt="Paisagem natural carregada da pasta public"
          width={420}
          height={260}
        />
        <figcaption>
          <strong>Pasta public/:</strong> Acessada via string estática <code>src="/img1.jpg"</code>
        </figcaption>
      </figure>

      {/* AULA 36: Imagem localizada em src/assets/city.jpg */}
      {/* Importada no topo do arquivo e injetada via Template Expression {CidadeImg} */}
      <figure className="card-imagem">
        <img
          src={CidadeImg}
          alt="Paisagem urbana importada de src/assets"
          width={420}
          height={260}
        />
        <figcaption>
          <strong>Pasta src/assets/:</strong> Importada via ES Module <code>src=&#123;CidadeImg&#125;</code>
        </figcaption>
      </figure>
    </section>
  );
}

export default ExibicaoImagens;
```

### 1.4 Tabela Comparativa: Pasta `public/` vs. Pasta `src/assets/`

| Critério Técnico | Pasta `public/` (Aula 35) | Pasta `src/assets/` (Aula 36 — Padrão Recomendado) |
| :--- | :--- | :--- |
| **Sintaxe no Componente** | String literal: `<img src="/img1.jpg" />` | Import ES6 + Interpolação: `<img src={CidadeImg} />` |
| **Processamento pelo Vite** | **Nenhum:** Copiado sem alterações para `dist/` | **Completo:** Otimizado e incluído no grafo de módulos |
| **Nome do Arquivo no Build (`dist/`)** | Mantém o nome original (`dist/img1.jpg`) | Recebe hash de cache busting (`dist/assets/city-8f92a1.jpg`) |
| **Detecção de Arquivo Faltando** | **Falha silenciosa:** Só aparece o ícone de imagem quebrada (404) no navegador | **Falha imediata no Build/Terminal:** O Vite avisa na hora que o arquivo não existe |
| **Inlining Base64 (< 4KB)** | **Não** (sempre faz requisição HTTP separada) | **Sim** (embute arquivos < 4KB como Data URL automaticamente) |
| **Arquivos Não Usados no Código** | São copiados para produção mesmo sem uso | São ignorados no build final (economiza tamanho de deploy) |
| **Caso de Uso Ideal** | `favicon.ico`, `robots.txt`, `manifest.json`, OpenGraph fixo | **Logos, fotos de interface, ícones, banners e ilustrações de componentes** |

<div class="callout-dica">
  <p><strong>💡 Regra Prática de Engenharia:</strong> Na dúvida sobre onde salvar uma imagem da sua interface, <strong>prefira sempre <code>src/assets/</code></strong>. O tratamento via <code>import</code> funciona exatamente como uma variável comum: você pode passá-la via <em>props</em>, armazená-la em arrays de objetos e ter garantia total de que o arquivo existe e terá cache otimizado em produção.</p>
</div>

---

<span class="anchor-h2" id="react3-hooks-usestate"></span>
## 2. O que são Hooks e Gerenciamento de Estado com `useState` (Aulas 37 e 38)

Até o módulo anterior, nossos componentes exibiam informações estáticas. Porém, em aplicações reais, a tela precisa mudar dinamicamente após o carregamento: um contador que sobe ao clicar, um modal que abre, um carrinho que adiciona produtos ou um nome de usuário que é editado. No React, essa "memória viva" do componente é chamada de **Estado (State)** e é gerenciada através de **Hooks**.

### 2.1 Por que Variáveis Comuns (`let x = 10`) NÃO Atualizam a Tela no React? (Aula 37)

Um erro muito comum de quem vem do JavaScript tradicional é declarar uma variável com `let` dentro do componente e tentar alterá-la dentro de um evento `onClick`:

```jsx
// ❌ POR QUE ISSO NÃO FUNCIONA NO REACT?
let valorComum = 10;
// No clique: valorComum = 15;
```

Se você clicar no botão e inspecionar com `console.log(valorComum)`, verá que o número mudou para `15` na memória temporária da função, **mas na tela do navegador o número continuará congelado em `10`!** Isso acontece por dois motivos fundamentais da arquitetura do React:

1. **Mutações em variáveis locais não disparam Re-renderização (*No Trigger*):** O React é declarativo. Ele só redesenha a interface no Virtual DOM quando é explicitamente avisado de que o estado mudou. Alterar uma variável `let` comum é invisível para o motor do React.
2. **Variáveis locais são destruídas e recriadas a cada Renderização (*No Persistence*):** Um componente funcional é apenas uma função JavaScript. Toda vez que o React re-renderiza o componente, ele **executa a função inteira novamente do topo ao fim**. Na nova execução, a linha `let valorComum = 10;` roda de novo e **reseta a variável para `10`**, apagando qualquer alteração anterior!

### 2.2 O que são Hooks e como funciona o `useState`? (Aula 38)

Introduzidos no React 16.8, os **Hooks** (ganchos) são funções especiais fornecidas pelo próprio React — todas identificadas pelo prefixo **`use`** (`useState`, `useEffect`, `useRef`, `useContext`, `useMemo`) — que permitem "conectar" (*hook into*) recursos internos do motor do React (como memória de estado e ciclo de vida) a partir de componentes funcionais simples.

O **`useState`** é o Hook mais importante do React. Ele resolve os dois problemas das variáveis comuns de uma só vez:
1. **Reserva uma célula de memória persistente fora da função (no nó *Fiber* do componente):** O valor guardado no `useState` sobrevive intacto entre as re-renderizações.
2. **Fornece uma função atualizadora que dispara a Re-renderização:** Quando você chama a função `set...`, o React atualiza o valor na memória interna, re-executa a função do componente com o dado novo e atualiza cirurgicamente o DOM real!

#### Anatomia da Sintaxe do `useState`:
```jsx
import { useState } from 'react';

// Desestruturação de Array (Array Destructuring):
const [number, setNumber] = useState(15);
```
- **`import { useState } from 'react'`**: Importação nomeada obrigatória no topo do arquivo.
- **`useState(15)`**: O argumento passado entre parênteses (`15`) é o **Estado Inicial (*Initial State*)**. Ele é lido pelo React **apenas na primeira vez que o componente nasce na tela (Mount)**. Nas re-renderizações seguintes, esse argumento inicial é ignorado.
- **`const [number, setNumber]`**: O `useState` retorna sempre um **Array com exatamente 2 posições**:
  1. **Posição 0 (`number` — O Valor Atual do Estado):** Variável somente-leitura que contém o valor do estado nesta renderização.
  2. **Posição 1 (`setNumber` — A Função Atualizadora / *Setter*):** Função que você chama para alterar o estado e ordenar que o React re-renderize o componente (por convenção estrita, sempre nomeada como **`set` + NomeDaVariavel** em camelCase: `user` $\rightarrow$ `setUser`, `count` $\rightarrow$ `setCount`).

### 2.3 Código Prático Comentado: Variável Comum vs. `useState` (`ManageData.jsx`)

```jsx
// Arquivo: src/components/ManageData.jsx (Aulas 37 e 38)
import { useState } from 'react';

function ManageData() {
  // 1. Variável JavaScript comum: não possui reatividade no React
  let someData = 10;

  // 2. Estado Reativo com o Hook useState iniciando com o valor 15
  const [number, setNumber] = useState(15);

  return (
    <div className="painel-estado">
      {/* Experimento 1: Tentando mudar uma variável let comum */}
      <div className="bloco-teste">
        <p>Valor da variável comum (someData): <strong>{someData}</strong></p>
        <button
          onClick={() => {
            someData = 15;
            console.log('Variável mudou no console para:', someData, 'mas a tela NÃO atualiza!');
          }}
        >
          Mudar variável comum para 15
        </button>
      </div>

      <hr />

      {/* Experimento 2: Alterando o estado reativo com setNumber */}
      <div className="bloco-teste">
        <p>Valor do Estado com useState (number): <strong>{number}</strong></p>
        <button onClick={() => setNumber(25)}>
          Mudar o State para 25
        </button>
      </div>
    </div>
  );
}

export default ManageData;
```

### 2.4 As 2 Regras Estritas dos Hooks (Rules of Hooks)

Para que o React saiba exatamente a qual `useState` cada célula de memória pertence, a documentação oficial (`react.dev`) impõe **duas regras inegociáveis**:

1. **Regra 1 — Chame Hooks APENAS no Nível Superior (Top Level) do Componente:**
   - **Jamais** declare `useState` (ou qualquer outro Hook) dentro de blocos condicionais (`if / else`), laços de repetição (`for`, `while`) ou dentro de funções de clique aninhadas.
   - Os Hooks devem ficar sempre nas **primeiras linhas do corpo da função do componente**, antes de qualquer `return`. Isso garante que os Hooks sejam executados exatamente na mesma ordem em todas as renderizações.
2. **Regra 2 — Chame Hooks APENAS dentro de Componentes React ou Custom Hooks:**
   - Nunca chame `useState` em funções JavaScript auxiliares comuns que não sejam componentes React.

<div class="callout-alerta">
  <p><strong>⚠️ Armadilha Mental: O Estado é um Snapshot (Fotografia da Renderização Atual):</strong></p>
  <p>Se dentro de uma função de clique você escrever:</p>
  <pre><code>setNumber(25);
console.log(number); // Imprime 15 (e NÃO 25!)</code></pre>
  <p>Por que o <code>console.log</code> ainda mostra o valor antigo <code>15</code>? Porque chamar <code>setNumber(25)</code> <strong>não altera a constante <code>number</code> da execução atual</strong>! Ele agenda uma <strong>nova renderização</strong> da função <code>ManageData()</code>. Somente quando o React re-executar a função no próximo ciclo é que a nova constante <code>number</code> nascerá com o valor <code>25</code>.</p>
</div>

### 2.5 Tabela Comparativa: Variável Local (`let`) vs. Estado React (`useState`)

| Característica | Variável Local (`let valor = 10`) | Estado React (`const [valor, setValor] = useState(10)`) |
| :--- | :--- | :--- |
| **Onde fica armazenada?** | Na pilha de execução temporária (stack) da função | Na memória interna persistente do React (*Fiber Node*) |
| **Sobrevive a um Re-render?** | **Não:** É apagada e reinicializada para `10` a cada render | **Sim:** Mantém o último valor atualizado entre todos os renders |
| **Atualiza a Tela ao Mudar?** | **Não:** Mudar `valor = 20` não avisa o Virtual DOM | **Sim:** Chamar `setValor(20)` agenda re-render e atualiza o DOM |
| **Como deve ser modificada?** | Atribuição direta (`valor = 20`) | **Exclusivamente via função setter (`setValor(20)`)** — nunca `valor = 20` |
| **Quando utilizar?** | Cálculos temporários derivados durante o próprio render | Qualquer dado que muda com o tempo/interação e precisa refletir na UI |

---

<span class="anchor-h2" id="react3-listas-key"></span>
## 3. Renderização de Listas (`.map`) e a Propriedade `key` (Aulas 39 e 40)

Praticamente toda aplicação web real exibe coleções de dados: uma vitrine de produtos, uma tabela de clientes, um feed de comentários ou um menu de navegação. No React, não repetimos tags `<li>` ou cards manualmente; transformamos **arrays de dados JavaScript** em **arrays de elementos JSX** de forma dinâmica.

### 3.1 Por que usamos `.map()` em vez de `for` ou `forEach` no JSX? (Aula 39)

Como aprendemos nas *Template Expressions*, dentro das chaves `{ }` do JSX só podemos colocar **expressões que retornam um valor**:
- Um loop `for (let i = 0; i < lista.length; i++)` é uma declaração imperativa (*statement*) que não retorna nada $\rightarrow$ **causa erro de sintaxe no JSX**.
- O método `lista.forEach(...)` percorre o array, mas retorna sempre `undefined` $\rightarrow$ **não renderiza nada na tela**.
- O método **`lista.map((item) => <li key={...}>{item}</li>)`** percorre cada elemento do array original, aplica uma transformação e **retorna um novo array contendo os elementos JSX**, que o React sabe desenhar diretamente no DOM!

### 3.2 O Papel Vital da Propriedade `key` na Reconciliação (Aula 40)

Ao renderizar qualquer lista com `.map()` sem a propriedade `key`, o React exibe imediatamente um alerta vermelho no console do navegador:
> `Warning: Each child in a list should have a unique "key" prop.`

**Por que o React exige a propriedade `key`?**
1. **Identidade Única no Algoritmo de Diffing:** Quando um item é adicionado, removido ou muda de posição na lista, o React compara o Virtual DOM antigo com o novo. A `key` funciona como o **"CPF" (identificador único e permanente)** de cada item da lista.
2. **Cirurgia Precisa no DOM ($O(N)$):** Com uma `key` única atrelada ao dado (ex: `key={user.id}`), se você excluir o primeiro usuário de uma lista de 500 registros, o React identifica instantaneamente pelo ID que apenas o nó `id: 1` foi removido e **mantém os outros 499 elementos DOM intactos na tela**, sem precisar recriá-los!

#### As 3 Fontes de `key` (Da Pior para a Melhor):
1. **❌ Proibido — Chaves Aleatórias (`key={Math.random()}`):** Gera uma chave diferente a cada renderização, forçando o React a destruir e recriar toda a lista no DOM a cada clique, destruindo a performance e perdendo o foco de inputs.
2. **⚠️ Último Recurso — Índice do Array (`key={index}` — `0, 1, 2...`):** O segundo parâmetro do `.map((item, index) => ...)` fornece a posição numérica. Se a lista for **100% estática** (nunca muda de ordem, nunca filtra e nunca remove itens), o índice funciona. Mas se um item do topo ou do meio for removido, todos os índices seguintes mudam (`1` vira `0`, `2` vira `1`), enganando o React e causando bugs visuais graves em estados internos dos itens.
3. **✅ Padrão Ouro de Produção — ID Único do Dado (`key={user.id}`):** Todo registro vindo de uma API ou banco de dados possui um `id` único (ou `sku`, `cpf`, `slug`). Usar `key={user.id}` vincula o elemento visual à entidade real, independentemente da posição dela na lista!

### 3.3 Código Prático Comentado: Renderização de Listas e `key` (`ListRender.jsx`)

```jsx
// Arquivo: src/components/ListRender.jsx (Aulas 39 e 40)
import { useState } from 'react';

function ListRender() {
  // Aula 39: Array simples de strings (sem ID próprio)
  const [list] = useState(['Matheus', 'Pedro', 'Josias', 'Maria']);

  // Aula 40: Array de objetos estruturados com ID único (Padrão real de APIs e Bancos de Dados)
  const [users] = useState([
    { id: 1, name: 'Matheus', age: 31 },
    { id: 7428, name: 'João', age: 28 },
    { id: 9912, name: 'Pedro', age: 44 },
  ]);

  return (
    <div className="listas-container">
      {/* 1. Renderizando array simples usando o índice (i) como fallback */}
      <h3>Lista Simples de Nomes (Aula 39)</h3>
      <ul>
        {list.map((nome, i) => (
          <li key={i}>{nome}</li>
        ))}
      </ul>

      {/* 2. Renderizando array de objetos usando o ID único do registro (user.id) */}
      <h3>Lista de Usuários com Key Estável (Aula 40 — Recomendado)</h3>
      <ul>
        {users.map((user) => (
          <li key={user.id}>
            <strong>{user.name}</strong> — {user.age} anos (ID: {user.id})
          </li>
        ))}
      </ul>
    </div>
  );
}

export default ListRender;
```

### 3.4 Tabela Comparativa: Estratégias de `key` em Listas no React

| Estratégia de `key` | Sintaxe no `.map()` | Comportamento ao Remover ou Reordenar Itens | Veredito Arquitetural |
| :--- | :--- | :--- | :--- |
| **Sem `key`** | `<li>{user.name}</li>` | Dispara Warning no console e degrada reconciliação para índice | **Incorreto** (Nunca omitir a `key`) |
| **Valor Aleatório no Render** | `<li key={Math.random()}>` | Destrói e recria todos os nós DOM em todo render (perde foco e estado) | **Proibido** (Bug grave de performance) |
| **Índice do Array (`index`)** | `<li key={i}>` | Se a ordem mudar ou um item for deletado do meio, os índices deslocam e misturam estados | **Apenas para listas 100% estáticas** que nunca sofrem filtro/exclusão |
| **ID Único do Objeto (`id`)** | `<li key={user.id}>` | Identidade imutável: o React move ou remove apenas o nó exato no DOM | **Padrão Oficial de Produção** |

---

<span class="anchor-h2" id="react3-previous-state"></span>
## 4. Previous State: Atualização Funcional Segura (Aula 41)

Sempre que precisamos atualizar um estado cujo **novo valor depende do valor anterior** — por exemplo, remover um item de um array de usuários, adicionar um novo produto ao carrinho ou incrementar um contador — existe uma forma ingênua (sujeita a condições de corrida) e a forma profissional utilizando o **Previous State (*Updater Function*)**.

### 4.1 O que é o Previous State (`setState((prevState) => ...)`)?

A função atualizadora retornada pelo `useState` (como `setUsers` ou `setCount`) aceita dois tipos de argumento:
1. **Valor Direto:** `setCount(10)` — substitui o estado pelo valor fixo `10`.
2. **Função Atualizadora (*Updater Function* / Previous State):** `setUsers((prevUsers) => ...)` — você passa uma função callback cujo primeiro parâmetro (`prevUsers`) é preenchido automaticamente pelo React com o **estado mais recente e garantido da fila interna de atualizações**, e o retorno dessa função passa a ser o novo estado!

#### Por que o Previous State é Indispensável?
Quando você faz múltiplas atualizações seguidas ou atualiza o estado após operações assíncronas:
```jsx
// ❌ PROBLEMA (Lendo a variável 'count' direta do snapshot):
// Se count vale 0 e você chamar duas vezes no mesmo clique:
setCount(count + 1); // Lê 0 + 1 -> agenda 1
setCount(count + 1); // Ainda lê 0 + 1 do snapshot atual -> agenda 1! (Resultado final: 1)

// ✅ SOLUÇÃO COM PREVIOUS STATE (Updater Function):
setCount((prevCount) => prevCount + 1); // Recebe 0 -> retorna 1 para a fila
setCount((prevCount) => prevCount + 1); // Recebe 1 da fila -> retorna 2! (Resultado final: 2)
```

### 4.2 Código Prático da Aula 41: Excluindo Registros com `prevUsers` e `.filter()`

Na Aula 41, combinamos a renderização de lista (`users.map`) com uma função `deleteRandom` que sorteia um ID de `0` a `3` e remove o usuário correspondente da lista utilizando o **Previous State (`prevUsers`)** e o método imutável **`.filter()`**:

```jsx
// Arquivo: src/components/DeleteRandomUser.jsx (Aula 41 — Previous State)
import { useState } from 'react';

function DeleteRandomUser() {
  const [users, setUsers] = useState([
    { id: 1, name: 'Matheus', age: 31 },
    { id: 2, name: 'João', age: 28 },
    { id: 3, name: 'Pedro', age: 44 },
  ]);

  const deleteRandom = () => {
    // Sorteia um número inteiro aleatório entre 0 e 3
    const randomNumber = Math.floor(Math.random() * 4);

    // AULA 41: Passamos uma função (prevUsers) => ... para o setUsers!
    // O React garante que `prevUsers` contém a lista exata mais recente,
    // e o método `.filter()` retorna um NOVO array contendo apenas os usuários
    // cujo ID seja diferente do número sorteado.
    setUsers((prevUsers) => {
      console.log('Sorteado ID:', randomNumber, '| Lista antes da exclusão:', prevUsers);
      return prevUsers.filter((user) => randomNumber !== user.id);
    });
  };

  return (
    <div className="previous-state-demo">
      <h3>Gerenciamento de Lista com Previous State (Aula 41)</h3>
      <ul>
        {users.map((user) => (
          <li key={user.id}>
            ID {user.id}: <strong>{user.name}</strong> — {user.age} anos
          </li>
        ))}
      </ul>

      <button onClick={deleteRandom}>
        Deletar usuário aleatório (Sorteia ID de 0 a 3)
      </button>
    </div>
  );
}

export default DeleteRandomUser;
```

<div class="callout-alerta">
  <p><strong>⚠️ Regra de Ouro da Imutabilidade em Arrays no Estado:</strong></p>
  <p>Dentro de <code>setUsers((prevUsers) =&gt; ...)</code>, <strong>jamais utilize métodos que alteram o array original (*in-place*)</strong> como <code>prevUsers.push(...)</code>, <code>prevUsers.pop()</code>, <code>prevUsers.splice(...)</code> ou <code>prevUsers.sort()</code>! Se você modificar o mesmo array e retorná-lo, o endereço de memória permanece idêntico (<code>prevUsers === nextUsers</code>), e o React <strong>não atualizará a tela</strong>! Utilize sempre métodos que criam e retornam um <strong>novo array</strong>.</p>
</div>

### 4.3 Tabela de Referência: Operações Imutáveis em Arrays com Previous State

| Operação Desejada | ❌ Método Mutável (Proibido no State) | ✅ Padrão Imutável com Previous State (Recomendado) |
| :--- | :--- | :--- |
| **Adicionar item ao final** | `prev.push(novoItem)` | `setItems((prev) => [...prev, novoItem])` |
| **Adicionar item no início** | `prev.unshift(novoItem)` | `setItems((prev) => [novoItem, ...prev])` |
| **Remover item por ID** | `prev.splice(indice, 1)` | `setItems((prev) => prev.filter((item) => item.id !== idAlvo))` |
| **Atualizar 1 item por ID** | `prev[i].nome = "Novo"` | `setItems((prev) => prev.map((i) => i.id === idAlvo ? { ...i, nome: "Novo" } : i))` |
| **Ordenar a lista** | `prev.sort(...)` | `setItems((prev) => [...prev].sort(...))` *(copia com spread antes de ordenar)* |

---

<span class="anchor-h2" id="react3-condicional"></span>
## 5. Renderização Condicional e If/Else no JSX (Aulas 42 e 43)

Em interfaces dinâmicas, elementos visuais precisam aparecer, desaparecer ou mudar de formato de acordo com o estado da aplicação (ex: mostrar um spinner enquanto `carregando` for `true`, exibir o botão *"Painel Admin"* apenas se o usuário tiver permissão, ou mostrar uma mensagem de *"Lista vazia"*). Esse padrão é chamado de **Renderização Condicional**.

### 5.1 Condicional Simples com Operador Lógico `&&` (Curto-Circuito — Aula 42)

Quando você quer decidir apenas entre **"exibir um elemento"** ou **"não exibir nada"** (um `if` simples, sem `else`), a forma mais concisa no JSX é utilizar o operador lógico **`&&` (AND)**:

```jsx
{condicao && <p>Este parágrafo só existe no DOM se condicao for true!</p>}
```

**Como funciona no JavaScript?**
- Se o lado esquerdo (`condicao`) for **`true`**, o JavaScript avalia e retorna o lado direito (o elemento JSX `<p>...</p>`), que é desenhado na tela.
- Se o lado esquerdo for **`false`**, a avaliação para imediatamente por curto-circuito e retorna `false`. Como o React ignora booleanos (`false`, `null`, `undefined`) na renderização, **absolutamente nada é criado no HTML do navegador** (o elemento nem sequer existe no DOM).

### 5.2 Condicional Dupla (`If / Else`) com Operador Ternário `? :` (Aula 43)

Como não podemos escrever a instrução `if (...) { ... } else { ... }` dentro das chaves `{ }` do JSX, utilizamos a expressão nativa do JavaScript para decisões de dois caminhos: o **Operador Ternário (`condicao ? retornoSeVerdadeiro : retornoSeFalso`)**:

```jsx
{name === 'João' ? (
  <div>
    <p>O nome é João!</p>
  </div>
) : (
  <div>
    <p>Nome não encontrado!</p>
  </div>
)}
```
- **Antes da interrogação `?`**: A expressão booleana que será testada (`name === 'João'`).
- **Depois da interrogação `?` (1º bloco)**: O JSX que será renderizado se a condição for **verdadeira (`true`)**.
- **Depois dos dois-pontos `:` (2º bloco)**: O JSX que será renderizado se a condição for **falsa (`false`)**.

### 5.3 Código Prático Comentado: `&&` e Ternário Reativo (`ConditionalRender.jsx`)

```jsx
// Arquivo: src/components/ConditionalRender.jsx (Aulas 42 e 43)
import { useState } from 'react';

function ConditionalRender() {
  // Estado booleano para demonstrar condicional simples com && (Aula 42)
  const [x] = useState(true);

  // Estado de texto para demonstrar If/Else com Operador Ternário (Aula 43)
  const [name, setName] = useState('Matheus');

  return (
    <div className="condicional-container">
      {/* AULA 42: Condicional Simples com Curto-Circuito && */}
      <h3>1. Isso será exibido? (Operador &amp;&amp;)</h3>
      {x && <p>Se x for true, sim! Este elemento foi montado no DOM.</p>}
      {!x && <p>Agora x é falso!</p>}

      <hr />

      {/* AULA 43: If / Else declarativo no JSX com Operador Ternário (? :) */}
      <h3>2. If Ternário Reativo</h3>
      {name === 'João' ? (
        <div className="alerta-sucesso">
          <p>✅ O nome é João! Acesso liberado.</p>
        </div>
      ) : (
        <div className="alerta-aviso">
          <p>⚠️ Nome João não encontrado! (O nome atual no state é: <strong>{name}</strong>)</p>
        </div>
      )}

      {/* Ao clicar, atualiza o state para 'João', re-renderiza e inverte o ramo do ternário! */}
      <button onClick={() => setName('João')}>
        Clique aqui para mudar o nome para João
      </button>
    </div>
  );
}

export default ConditionalRender;
```

<div class="callout-alerta">
  <p><strong>⚠️ A Armadilha Clássica do Número <code>0</code> com o Operador <code>&amp;&amp;</code>:</strong></p>
  <p>Nunca coloque um número (como <code>lista.length</code>) diretamente à esquerda do operador <code>&amp;&amp;</code>:</p>
  <pre><code>{/* ❌ ERRADO: Quando a lista estiver vazia (length === 0), a expressão retorna o número 0,
    e o React imprimirá o dígito "0" solto e perdido no meio da sua tela! */}
{usuarios.length &amp;&amp; &lt;ListaUsuarios /&gt;}

{/* ✅ CORRETO: Sempre transforme o lado esquerdo em uma comparação booleana explícita (&gt; 0) */}
{usuarios.length &gt; 0 &amp;&amp; &lt;ListaUsuarios /&gt;}</code></pre>
  <p>Isso acontece porque, embora <code>0</code> seja <em>falsy</em> em JavaScript, para o React o número <code>0</code> é um valor numérico válido para exibição (como em <code>&lt;span&gt;Estoque: {0}&lt;/span&gt;</code>), enquanto o booleano <code>false</code> não renderiza nada!</p>
</div>

### 5.4 Tabela Comparativa: Técnicas de Renderização Condicional no React

| Técnica | Sintaxe | Quando Usar | Comportamento quando Falso |
| :--- | :--- | :--- | :--- |
| **Curto-Circuito Lógico (`&&`)** | `{isLogged && <Painel />}` | Quando há **apenas 1 caminho** (exibir ou ocultar totalmente) | Retorna `false` e não cria nenhum nó no DOM |
| **Operador Ternário (`? :`)** | `{isLogged ? <Painel /> : <Login />}` | Quando há **2 caminhos mutuamente exclusivos** (`if / else`) | Renderiza o segundo bloco após os dois-pontos `:` |
| **Early Return (`if` antes do JSX)** | `if (loading) return <Spinner />;` | No topo da função do componente para abortar o render principal cedo | Retorna o JSX alternativo antes de chegar ao `return` principal |
| **Atributo CSS (`hidden` / `display: none`)** | `<div style={{ display: open ? 'block' : 'none' }}>` | Quando você quer ocultar visualmente **sem desmontar** o elemento do DOM | O elemento continua existindo no HTML, apenas invisível |

---

<span class="anchor-h2" id="react3-props-destructuring"></span>
## 6. Props, Destructuring e Reaproveitamento de Componentes (Aulas 44 a 47)

Para que os componentes sejam verdadeiramente reutilizáveis — como um componente `<CarDetails />` capaz de exibir os dados de uma Ferrari, de um Ford ou de 500 carros vindos de uma API — eles não podem ter dados fixos (*hardcoded*) em seu interior. Eles precisam receber dados externos do seu componente Pai através de **Props (Propriedades)**.

### 6.1 O que são Props e o Fluxo Unidirecional de Dados (Aula 44)

- **Props são como argumentos de função:** Quando o componente Pai escreve `<ShowUserName name="Matheus" />`, o React empacota todos os atributos passados na tag em um único **objeto JavaScript chamado `props`** (`{ name: "Matheus" }`) e o entrega como primeiro parâmetro da função do componente Filho: `function ShowUserName(props)`.
- **Aceita Qualquer Tipo de Dado JS:** Você pode passar strings (`name="Matheus"`), números (`km={100000}`), booleanos (`newCar={true}`), arrays, objetos, estados (`name={userName}`) e até funções!
- **Regra da Imutabilidade (Read-Only):** O fluxo de dados no React é **Unidirecional (de Pai para Filho — *Top-Down*)**. Um componente Filho **nunca pode alterar suas próprias props** (`props.name = "Outro"` é proibido). As props são somente-leitura.

### 6.2 Desestruturando Props (`Destructuring` — Aula 45)

Em componentes que recebem 4, 5 ou mais propriedades, repetir `props.brand`, `props.km`, `props.color`, `props.newCar` em todo o JSX torna o código verboso. A prática padrão da indústria é aplicar o **Object Destructuring do ES6** diretamente nos parênteses da função do componente:

```jsx
// Em vez de: function CarDetails(props) { return <p>{props.brand}</p>; }
// Desestruturamos direto na assinatura (podendo inclusive definir valores padrão!):
function CarDetails({ brand, km, color, newCar = false }) {
  return <p>{brand} - {color}</p>;
}
```

### 6.3 Reaproveitamento Manual (Aula 46) e Renderização de Lista com Componente (Aula 47)

Uma vez que `<CarDetails />` está parametrizado via props, podemos reutilizá-lo de duas formas:
1. **Reaproveitamento Manual (Aula 46):** Instanciar `<CarDetails />` várias vezes seguidas passando diferentes combinações de props.
2. **Loop de Array de Objetos com Componente (Aula 47):** Combinar o `.map()` que aprendemos na Aula 40 com o componente `<CarDetails />`, transformando uma lista de objetos JSON em uma vitrine completa de componentes!

### 6.4 Código Prático Completo: `ShowUserName.jsx`, `CarDetails.jsx` e Loop no `App.jsx`

```jsx
// =========================================================================
// 1. Arquivo: src/components/ShowUserName.jsx (Aula 44 — Props Básico)
// =========================================================================
function ShowUserName(props) {
  return (
    <div>
      <h2>O nome do usuário é: {props.name}</h2>
    </div>
  );
}

export default ShowUserName;


// =========================================================================
// 2. Arquivo: src/components/CarDetails.jsx (Aulas 45 e 46 — Destructuring)
// =========================================================================
function CarDetails({ brand, km, color, newCar = false }) {
  return (
    <div className="car-card">
      <h3>Detalhes do Carro</h3>
      <ul>
        <li>Marca: <strong>{brand}</strong></li>
        <li>Quilometragem: {km} km</li>
        <li>Cor: {color}</li>
      </ul>
      {/* Renderização condicional baseada na prop booleana newCar */}
      {newCar ? (
        <p className="tag-novo">✨ Este carro é Novo (Zero KM)!</p>
      ) : (
        <p className="tag-usado">🚗 Este carro é Seminovo/Usado.</p>
      )}
    </div>
  );
}

export default CarDetails;


// =========================================================================
// 3. Arquivo: src/App.jsx (Aulas 44 a 47 — Integrando Props, Reuso e Map)
// =========================================================================
import { useState } from 'react';
import ShowUserName from './components/ShowUserName';
import CarDetails from './components/CarDetails';

function App() {
  const [userName] = useState('Maria');

  // Aula 47: Array de objetos simulando dados vindos de uma API de concessionária
  const cars = [
    { id: 1, brand: 'Ferrari', color: 'Amarela', newCar: true, km: 0 },
    { id: 2, brand: 'KIA', color: 'Branco', newCar: false, km: 34343 },
    { id: 3, brand: 'Renault', color: 'Azul', newCar: false, km: 234 },
  ];

  return (
    <div className="app-container">
      {/* Aula 44: Passando um state do Pai como prop para o Filho */}
      <ShowUserName name={userName} />

      {/* Aula 45 e 46: Reaproveitamento manual do mesmo componente com dados distintos */}
      <h2>1. Reaproveitamento Manual de Componentes (Aulas 45 e 46)</h2>
      <CarDetails brand="VW" km={100000} color="Azul" newCar={false} />
      <CarDetails brand="Ford" km={0} color="Vermelha" newCar={true} />
      <CarDetails brand="Fiat" km={4500} color="Branco" newCar={false} />

      <hr />

      {/* Aula 47: Loop de array de objetos renderizando o componente CarDetails */}
      <h2>2. Loop em Lista de Objetos com Componente (Aula 47)</h2>
      {cars.map((car) => (
        <CarDetails
          key={car.id}
          brand={car.brand}
          color={car.color}
          km={car.km}
          newCar={car.newCar}
        />
      ))}
    </div>
  );
}

export default App;
```

<div class="callout-alerta">
  <p><strong>⚠️ Duas Armadilhas Fatais ao Passar Props para Componentes:</strong></p>
  <ol>
    <li><strong>Passar números ou booleanos entre aspas (<code>km="0"</code> ou <code>newCar="false"</code>):</strong> Tudo o que é passado entre aspas no JSX chega ao componente Filho como uma <strong>string de texto</strong>! Em JavaScript, a string não-vazia <code>"false"</code> é avaliada como <strong><code>true</code> (truthy)</strong> em um <code>if</code> ou ternário — fazendo um carro usado aparecer como carro Zero KM! Sempre passe números, booleanos, variáveis e expressões entre chaves: <code>km={0}</code> e <code>newCar={false}</code>.</li>
    <li><strong>Colocar a prop <code>key</code> no lugar errado ao usar <code>.map()</code> com componentes:</strong> A propriedade <code>key={car.id}</code> deve ser colocada <strong>diretamente na tag <code>&lt;CarDetails key={car.id} ... /&gt;</code> dentro do <code>.map()</code></strong> do componente Pai, e não na <code>&lt;div&gt;</code> interna lá dentro do arquivo <code>CarDetails.jsx</code>.</li>
  </ol>
</div>

### 6.5 Tabela Comparativa: `Props` vs. `State` (`useState`)

| Dimensão | `Props` (Propriedades) | `State` (`useState` — Estado) |
| :--- | :--- | :--- |
| **Quem é o dono do dado?** | O **Componente Pai** (que passa o dado para baixo) | O **próprio componente** onde o `useState` foi declarado |
| **Pode ser alterado pelo componente que o recebe?** | **Não (Imutável / Somente-Leitura)** para o Filho | **Sim**, através da função atualizadora (`setState`) |
| **Direção do Fluxo** | Unidirecional de cima para baixo (Pai $\rightarrow$ Filho) | Interno ao componente (mas pode ser repassado aos filhos como prop!) |
| **Analogia em Programação** | Parâmetros recebidos por uma função: `fn(a, b)` | Variáveis privadas declaradas e mantidas dentro do escopo da classe/módulo |

---

<span class="anchor-h2" id="react3-fragments-statelift"></span>
## 7. Fragments, Prop `children`, Função como Prop e State Lift (Aulas 48 a 51)

Nesta seção avançada do Módulo 3, dominamos os quatro padrões de composição e comunicação entre componentes que sustentam qualquer arquitetura profissional em React.

### 7.1 React Fragments (`<> ... </>` — Aula 48)

Como vimos nas regras do JSX, um componente não pode retornar duas tags irmãs soltas na raiz. Porém, envolver tudo em uma `<div>` extra (`<div><h2>...</h2><h3>...</h3></div>`) muitas vezes cria problemas reais:
- **Quebra de CSS Flexbox e CSS Grid:** Um container pai com `display: flex` ou `display: grid` espera que os itens filhos sejam irmãos diretos; uma `<div>` intermediária estraga o alinhamento.
- **Invalidação de Semântica HTML:** Dentro de uma `<tr>` de tabela ou de uma `<ul>`, inserir uma `<div>` envolvendo elementos `<td>` ou `<li>` produz HTML inválido.

**A Solução — React Fragment (`<> ... </>`):**
As tags vazias `<>` e `</>` agrupam os elementos no JSX sem criar **absolutamente nenhum elemento extra no DOM real do navegador**!

```jsx
// Arquivo: src/components/Fragment.jsx (Aula 48)
function Fragment({ propFragment }) {
  // Os elementos h2, h3 e h4 serão injetados diretamente no elemento pai onde <Fragment /> for chamado!
  return (
    <>
      <h2>Primeiro título (sem div extra no DOM!)</h2>
      <h3>Segundo título</h3>
      <h4>{propFragment}</h4>
    </>
  );
}

export default Fragment;
```

<div class="callout-dica">
  <p><strong>💡 Quando usar <code>&lt;React.Fragment key={item.id}&gt;</code> por extenso?</strong> A sintaxe abreviada <code>&lt;&gt;...&lt;/&gt;</code> não aceita atributos. Se você estiver dentro de um <code>.map()</code> e precisar retornar dois elementos irmãos sem <code>&lt;div&gt;</code>, importe <code>{ Fragment } from 'react'</code> e escreva <code>&lt;Fragment key={item.id}&gt;...&lt;/Fragment&gt;</code>.</p>
</div>

### 7.2 A Propriedade Especial `children` (Composição de Containers — Aula 49)

Como criar um componente de moldura reutilizável — como um `<Container>`, um `<Card>`, um `<Modal>` ou um `<Layout>` — capaz de abraçar qualquer conteúdo HTML ou outros componentes que você colocar dentro dele?

Quando você utiliza um componente abrindo e fechando sua tag (`<Container> ...conteúdo... </Container>`), o React captura tudo o que foi escrito no meio e entrega automaticamente dentro de uma prop reservada chamada **`children`**:

```jsx
// Arquivo: src/components/Container.jsx (Aula 49 — Prop children)
function Container({ children, myValue }) {
  return (
    <div className="moldura-container">
      <h2>Este é o título fixo do componente Container</h2>
      
      {/* Onde {children} for posicionado, o React injetará o conteúdo passado pelo Pai! */}
      <div className="conteudo-dinamico">
        {children}
      </div>

      <footer className="rodape-container">
        <p>O valor da prop adicional myValue é: <strong>{myValue}</strong></p>
      </footer>
    </div>
  );
}

export default Container;

// Como o Pai (App.jsx) utiliza o Container:
// <Container myValue="testing">
//   <p>E este é o conteúdo injetado via prop children!</p>
// </Container>
```

### 7.3 Função em Prop: Comunicação do Filho para o Pai (Aula 50)

Sabemos que os dados descem do Pai para o Filho via props. Mas e quando um botão que está **dentro do componente Filho** precisa acionar uma ação ou alterar um estado que vive **no componente Pai**?

O padrão é simples: em JavaScript, funções são cidadãs de primeira classe. O **Pai cria a função** e passa a **referência dessa função como uma prop** para o Filho. Quando o botão do Filho é clicado, ele executa a função recebida via prop!

```jsx
// Arquivo: src/components/ExecuteFunction.jsx (Aula 50 — Função como Prop)
function ExecuteFunction({ myFunction }) {
  return (
    <div>
      {/* Ao clicar no botão do Filho, ele invoca a função que foi declarada lá no Pai! */}
      <button onClick={myFunction}>
        Clique aqui para executar a função do componente Pai!
      </button>
    </div>
  );
}

export default ExecuteFunction;

// Lá no App.jsx (Componente Pai):
// function showMessage() {
//   console.log("Evento do componente pai executado pelo clique no filho!");
// }
// <ExecuteFunction myFunction={showMessage} />
```

### 7.4 Elevação de Estado — *State Lift* (Compartilhando Estado Entre Irmãos — Aula 51)

Imagine que você tem dois componentes irmãos lado a lado:
1. **`<Message />`**: Responsável apenas por **exibir** a mensagem atual na tela.
2. **`<ChangeMessageState />`**: Responsável pelos botões que **alteram** qual é a mensagem ativa.

Se o `useState` ficasse preso dentro de `<ChangeMessageState />`, o irmão `<Message />` nunca teria acesso a ele, pois **componentes irmãos não conseguem passar props diretamente de um para o outro**!

**A Solução Arquitetural — *State Lift* (Elevar o Estado):**
Sempre que dois componentes irmãos precisam compartilhar ou sincronizar o mesmo dado, **elevamos o `useState` para o componente Pai (ancestral comum mais próximo)**!
1. O **Pai (`App.jsx`)** guarda o estado: `const [message, setMessage] = useState('')`.
2. O Pai passa o **valor de leitura (`msg={message}`)** para o irmão consumidor (`<Message />`).
3. O Pai passa a **função alteradora (`handleMessage={handleMessage}`)** para o irmão modificador (`<ChangeMessageState />`).

```jsx
// =========================================================================
// 1. Irmão Consumidor: src/components/Message.jsx (Aula 51)
// =========================================================================
function Message({ msg }) {
  return (
    <div className="visor-mensagem">
      <p>A mensagem atual é: <strong>{msg || '(Nenhuma mensagem selecionada)'}</strong></p>
    </div>
  );
}

export default Message;


// =========================================================================
// 2. Irmão Modificador: src/components/ChangeMessageState.jsx (Aula 51)
// =========================================================================
function ChangeMessageState({ handleMessage }) {
  const messages = ['Oi', 'Olá', 'Oi, tudo bem?'];

  return (
    <div className="botoes-mensagem">
      {/* Usamos arrow function () => handleMessage(...) porque estamos passando argumento! */}
      <button onClick={() => handleMessage(messages[0])}>1 - Enviar "Oi"</button>
      <button onClick={() => handleMessage(messages[1])}>2 - Enviar "Olá"</button>
      <button onClick={() => handleMessage(messages[2])}>3 - Enviar "Oi, tudo bem?"</button>
    </div>
  );
}

export default ChangeMessageState;


// =========================================================================
// 3. Componente Pai Orquestrador: src/App.jsx (Coordenando o State Lift)
// =========================================================================
import { useState } from 'react';
import Message from './components/Message';
import ChangeMessageState from './components/ChangeMessageState';

function ExemploStateLift() {
  // O estado foi "elevado" (lifted up) para o Pai comum dos dois irmãos!
  const [message, setMessage] = useState('');

  const handleMessage = (msg) => {
    setMessage(msg);
  };

  return (
    <section>
      <h2>Elevação de Estado (State Lift — Aula 51)</h2>
      {/* Irmão 1 recebe o dado para exibir */}
      <Message msg={message} />
      {/* Irmão 2 recebe a função para alterar o estado no Pai */}
      <ChangeMessageState handleMessage={handleMessage} />
    </section>
  );
}

export default ExemploStateLift;
```

### 7.5 Tabela Resumo: Padrões de Composição e Comunicação no React

| Padrão Arquitetural | Problema que Resolve | Como Implementar |
| :--- | :--- | :--- |
| **React Fragment (`<>...</>`)** | Retornar múltiplos elementos irmãos sem poluir o HTML com `<div>` extras | Envolver o retorno com `<> ... </>` (ou `<Fragment key={id}>` em listas) |
| **Prop `children`** | Criar componentes de moldura/layout genéricos (`Card`, `Modal`, `Container`) | Receber `{ children }` nas props e renderizar `{children}` no miolo da moldura |
| **Função como Prop** | Permitir que um evento no **Filho** dispare uma ação no **Pai** (Filho $\rightarrow$ Pai) | O Pai passa `minhaFuncao` via prop; o Filho aciona no `onClick={minhaFuncao}` |
| **State Lift (Elevação de Estado)** | Sincronizar o mesmo estado entre **dois ou mais componentes irmãos** | Mover o `useState` para o **Pai comum**; passar o valor para um irmão e o setter para o outro |

---

<span class="anchor-h2" id="react3-lab"></span>
## 8. Prática Guiada & Desafios (Tarefas 3 e 4: Criação de App e Desafio `UserDetails` CNH) (`#react3-lab`)

Para consolidar todos os conhecimentos da **Seção 3 (Aulas 34 a 54)**, vamos revisar a estruturação da aplicação prática (**Tarefa 3**) e resolver passo a passo o desafio integrador da seção (**Tarefa 4 — Validação de Habilitação CNH com `UserDetails`**).

### 8.1 Tarefa 3 — Criação do Novo App e Estruturação de Recursos (Aula 34)

Ao iniciar o projeto prático da Seção 3 com Vite:
```bash
# 1. Criação do projeto da Seção 3 com Vite
npm create vite@latest avancar-em-react -- --template react
cd avancar-em-react
npm install

# 2. Estrutura de arquivos de estudo montada ao longo da seção:
# public/
# └── img1.jpg                      # Imagem estática acessada via src="/img1.jpg"
# src/
# ├── assets/
# │   └── city.jpg                  # Imagem modular importada via import City from './assets/city.jpg'
# ├── components/
# │   ├── ManageData.jsx            # Comparativo let comum vs. useState
# │   ├── ListRender.jsx            # Renderização com .map(), key e Previous State
# │   ├── ConditionalRender.jsx     # Operador && e Operador Ternário (? :)
# │   ├── ShowUserName.jsx          # Introdução às Props
# │   ├── CarDetails.jsx            # Destructuring e reaproveitamento de componentes
# │   ├── Fragment.jsx              # Uso de <> ... </>
# │   ├── Container.jsx             # Composição com a prop children
# │   ├── ExecuteFunction.jsx       # Passagem de função do Pai para o Filho
# │   ├── Message.jsx               # State Lift (Consumidor)
# │   ├── ChangeMessageState.jsx    # State Lift (Modificador)
# │   └── UserDetails.jsx           # Desafio Final da Tarefa 4 (CNH)
# └── App.jsx
```

---

### 8.2 Tarefa 4 — Desafio sobre Componentes, Listas e Renderização Condicional (Aulas 52 e 53)

#### Enunciado Oficial do Desafio (Tarefa 4):
1. Crie um **array de objetos** composto por **pessoas**, contendo as propriedades **`id`**, **`name`** (nome), **`age`** (idade) e **`job`** (profissão), com pelo menos **3 pessoas** (incluindo maiores e menores de 18 anos).
2. Crie um componente chamado **`UserDetails`**, onde cada pessoa será exibida.
3. No `App.jsx`, faça um loop (`.map()`) no array de pessoas renderizando o componente `<UserDetails />` e passando os dados via **props** (não esqueça da prop `key`!).
4. Dentro de `UserDetails`, utilize *Destructuring* para ler as props e implemente uma **renderização condicional** que exibe se o usuário **pode ou não tirar carteira de habilitação (CNH)** caso tenha **18 anos ou mais (`age >= 18`)**.

#### Solução Completa e Comentada da Tarefa 4 (`UserDetails.jsx` e `App.jsx`)

```jsx
// =========================================================================
// Passo 1: Arquivo src/components/UserDetails.jsx (Aulas 52 e 53)
// =========================================================================
function UserDetails({ name, age, job }) {
  return (
    <div className="user-card">
      <h3>Nome: {name}</h3>
      <p>Idade: {age} anos</p>
      <p>Profissão: {job}</p>

      {/* Renderização Condicional (Operador Ternário): verifica se age >= 18 */}
      {age >= 18 ? (
        <p className="cnh-aprovada">
          ✅ <strong>Pode tirar carteira de habilitação (CNH)!</strong> (Maior de idade)
        </p>
      ) : (
        <p className="cnh-negada">
          ❌ <strong>Menor de idade:</strong> Ainda NÃO pode tirar carteira de habilitação.
        </p>
      )}
    </div>
  );
}

export default UserDetails;
```

```jsx
// =========================================================================
// Passo 2: Arquivo src/App.jsx (Integrando a Lista de Pessoas e o Loop .map)
// =========================================================================
import UserDetails from './components/UserDetails';
import './App.css';

function App() {
  // 1. Array de objetos com pelo menos 3 pessoas (incluindo menor de 18 anos)
  const users = [
    { id: 1, name: 'Matheus', job: 'Programador', age: 31 },
    { id: 2, name: 'Maria', job: 'Advogada', age: 40 },
    { id: 3, name: 'Josias', job: 'Repórter', age: 66 },
    { id: 4, name: 'Miguel', job: 'Estudante', age: 16 },
  ];

  return (
    <div className="App">
      <h1>Desafio Tarefa 4 — Validação de CNH com React</h1>

      {/* 2. Loop .map() renderizando UserDetails com key única baseada em user.id */}
      {users.map((user) => (
        <UserDetails
          key={user.id}
          name={user.name}
          job={user.job}
          age={user.age}
        />
      ))}
    </div>
  );
}

export default App;
```

<div class="callout-dica">
  <p><strong>🎯 Checklist de Autoavaliação do Módulo 3 (Conclusão da Seção — Aula 54):</strong></p>
  <ul>
    <li>Você sabe explicar por que imagens em <code>src/assets/</code> são importadas com <code>import</code> enquanto imagens em <code>public/</code> são acessadas com <code>src="/..."</code>?</li>
    <li>Você compreende por que alterar uma variável <code>let</code> não atualiza a tela e como o par <code>[state, setState] = useState(...)</code> mantém a memória entre renderizações?</li>
    <li>Você sempre coloca <code>key={item.id}</code> no elemento raiz retornado pelo <code>.map()</code> e utiliza <code>setState((prev) =&gt; ...)</code> quando o novo estado depende do anterior?</li>
    <li>Você domina a diferença entre <code>&amp;&amp;</code> e o operador ternário <code>? :</code>, usa <em>Destructuring</em> nas props, evita <code>&lt;div&gt;</code> desnecessárias com Fragments <code>&lt;&gt;...&lt;/&gt;</code> e sabe elevar o estado (<em>State Lift</em>) para o componente Pai quando dois irmãos precisam compartilhar dados?</li>
  </ul>
</div>

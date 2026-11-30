# React Frontend — Módulo 4 (`react-modulo-4`): 4. Estilização no React — CSS Global, Inline, Classes Dinâmicas e CSS Modules (Seção 4 — Aulas 55 a 62)

> **Referência de Formatação para o Antigravity Design:** Este documento segue exatamente o padrão didático de **documentação para estudo** estabelecido em `modules/react-modulo-01.html` e `modules/react-modulo-02.html`, contendo o identificador de módulo `react-modulo-4`, as 6 âncoras oficiais (`#react4-css-global`, `#react4-css-componentes`, `#react4-css-inline`, `#react4-classes-dinamicas`, `#react4-css-modules`, `#react4-lab`), explicações conceituais profundas, tabelas comparativas, blocos de código CSS/JSX comentados e callouts `.callout-alerta` e `.callout-dica`.

---

<span class="anchor" id="react-modulo-4"></span>
# 4. Estilização no React — CSS Global, Inline, Classes Dinâmicas e CSS Modules

---

<span class="anchor-h2" id="react4-css-global"></span>
## 1. CSS Global no React e Escopo da SPA (Aulas 55 e 56)

No desenvolvimento web tradicional (sites multipáginas em HTML clássico), cada página `.html` costumava carregar sua própria folha de estilo `<link rel="stylesheet">`. Quando o usuário navegava de `home.html` para `contato.html`, o navegador descartava o documento inteiro e carregava apenas o CSS da nova página.

Em uma **Single Page Application (SPA)** construída com **React e Vite**, a arquitetura é completamente diferente: **toda a aplicação vive dentro de um único documento HTML (`index.html`)**. Compreender o impacto desse documento único sobre a cascata do CSS é o primeiro passo para dominar a estilização profissional no React.

### 1.1 O Papel do Arquivo `src/index.css` e Como o Vite Processa o CSS Global

Quando inicializamos um projeto React com Vite, o arquivo `src/main.jsx` (motor de arranque da aplicação) traz na sua quarta linha a importação direta da folha de estilos global:

```jsx
// src/main.jsx
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './index.css'; // <-- Importação do CSS Global da aplicação
```

**O que acontece nos bastidores quando você faz `import './index.css'` dentro de um arquivo JavaScript?**
1. **Em Ambiente de Desenvolvimento (`npm run dev`):** O servidor do Vite lê o arquivo `src/index.css`, processa as regras e injeta dinamicamente uma tag `<style type="text/css" data-vite-dev-id=".../src/index.css">` dentro do `<head>` do `index.html` no navegador. Graças ao *Hot Module Replacement (HMR)*, qualquer cor ou espaçamento que você alterar no `index.css` atualiza instantaneamente na tela sem recarregar a página e sem perder o estado (`useState`) dos componentes!
2. **Em Ambiente de Produção (`npm run build`):** O empacotador Rollup do Vite extrai todas as folhas de estilo importadas no projeto, unifica, minifica (removendo espaços e comentários) e gera um arquivo estático otimizado com hash de cache (`dist/assets/index-d4e8f9a1.css`), injetando automaticamente a tag `<link rel="stylesheet">` no `index.html` final.

### 1.2 O Que Deve (e o Que NÃO Deve) Ficar no CSS Global (`index.css`)

Como todas as regras escritas em `src/index.css` afetam **100% dos componentes de todas as telas da aplicação**, devemos seguir uma disciplina arquitetural clara:

- **✅ O que DEVE ficar no `src/index.css` (Regras Universais):**
  1. **CSS Reset / Normalize:** Zeramento de `margin: 0`, `padding: 0` e padronização de `box-sizing: border-box` em todos os elementos (`*`);
  2. **Design Tokens e Variáveis CSS Globais (`:root`):** Paleta de cores oficial da marca, famílias tipográficas, raios de borda e sombras padronizadas;
  3. **Estilização de Elementos Base do Documento:** Regras para `html`, `body` (`font-family`, `background-color`, `color`), comportamento de rolagem (`scroll-behavior: smooth`) e tipografia padrão de títulos (`h1`, `h2`) ou links (`a`).
- **❌ O que NÃO deve ficar no `src/index.css`:**
  - Estilos de componentes específicos (como `.card-produto`, `.botao-checkout` ou `.barra-lateral`), pois concentrar o CSS de dezenas de componentes em um único arquivo global cria um código monolítico difícil de manter e sujeito a colisões de nomes.

### 1.3 Exemplo Prático Comentado: `src/index.css` Profissional (Aula 56)

```css
/* Arquivo: src/index.css (Aula 56 — Configuração de CSS Global no React) */

/* 1. Reset universal: garante que padding e border não aumentem a largura real das caixas */
*,
*::before,
*::after {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

/* 2. Design Tokens globais (Variáveis CSS acessíveis por qualquer componente da árvore) */
:root {
  --bg-body: #f8fafc;
  --text-main: #1e293b;
  --brand-primary: #f59e0b;
  --surface-dark: #0f172a;
}

/* 3. Estilos base da aplicação inteira */
body {
  font-family: Helvetica, Arial, sans-serif;
  background-color: var(--bg-body);
  color: var(--text-main);
  line-height: 1.6;
  padding-bottom: 500px;
}

h1 {
  color: #333333;
  margin-bottom: 16px;
}
```

### 1.4 Tabela Comparativa: `index.css` vs. `App.css` vs. `*.module.css`

| Arquivo de Estilo | Onde é Importado? | Alcance (Escopo) das Regras | Responsabilidade Arquitetural |
| :--- | :--- | :--- | :--- |
| **`src/index.css`** | `src/main.jsx` (Raiz da SPA) | **Global** (toda a aplicação) | Reset CSS (`*`), variáveis `:root`, `body` e tipografia base do sistema |
| **`src/App.css`** | `src/App.jsx` | **Global** (toda a aplicação!) | Layout estrutural do container principal do componente `App` |
| **`Componente.css`** | `src/components/Componente.jsx` | **Global** (vaza para outros componentes se não prefixado!) | Estilização tradicional por classes BEM (`.meu-comp__item`) |
| **`Componente.module.css`** | `src/components/Componente.jsx` | **100% Local e Isolado** (via hash automático) | **Padrão Ouro:** Estilização encapsulada e exclusiva do componente |

---

<span class="anchor-h2" id="react4-css-componentes"></span>
## 2. CSS de Componentes e o Problema do Vazamento de Seletores (Aula 57)

À medida que dividimos nossa interface em múltiplos componentes dentro de `src/components/`, o passo natural é criar um arquivo CSS dedicado para cada componente — por exemplo, criar `MyComponent.css` ao lado de `MyComponent.jsx`. No entanto, é exatamente aqui que ocorre um dos **bugs visuais mais frequentes** para quem está aprendendo React.

### 2.1 O Mito do Isolamento Automático em Arquivos `.css` Comuns

Muitos desenvolvedores acreditam que, ao escrever `import './MyComponent.css'` **apenas** dentro do arquivo `MyComponent.jsx`, o React restringirá aquelas regras CSS somente às tags de `MyComponent`. **Isso não acontece!**

**Por que o CSS de um componente "vaza" para os outros?**
1. Quando o Vite processa `import './MyComponent.css'`, ele **não sabe** de qual componente aquele `import` veio na hora de montar o HTML; ele simplesmente pega o conteúdo de `MyComponent.css` e o adiciona em uma tag `<style>` global no `<head>` do `index.html`.
2. Se dentro de `MyComponent.css` você escrever uma regra genérica de seletor de tag, como:
   ```css
   p {
     color: green;
     background-color: #000;
   }
   ```
   O navegador aplicará texto verde e fundo preto em **TODOS os elementos `<p>` da página inteira** — inclusive nos parágrafos que estão lá no `App.jsx`, no `Header.jsx` ou no `Footer.jsx`!

<div class="callout-alerta">
  <p><strong>⚠️ Armadilha de Produção (Vazamento de Regra CSS):</strong> Em arquivos <code>.css</code> padrão (que não possuem a extensão <code>.module.css</code>), <strong>nunca estilize tags HTML puras</strong> (como <code>p { ... }</code>, <code>h2 { ... }</code>, <code>button { ... }</code>, <code>ul { ... }</code>) nem use nomes de classes genéricos demais (como <code>.titulo</code> ou <code>.container</code>). Qualquer regra escrita ali será injetada no escopo global da SPA e sobrescreverá os estilos de outros componentes!</p>
</div>

### 2.2 Como Evitar o Vazamento em Arquivos `.css` Tradicionais

Quando você utiliza arquivos `.css` convencionais para um componente, a solução é aplicar **classes específicas prefixadas com o nome do componente** (seguindo a filosofia da metodologia **BEM — Block Element Modifier**):
- Em vez de estilizar `p`, crie uma classe descritiva como `.my-comp-paragraph` e aplique-a via `className="my-comp-paragraph"`.

### 2.3 Código Prático Comentado: Demonstrando o Vazamento e a Correção (`MyComponent.css` e `MyComponent.jsx`)

```css
/* Arquivo: src/components/MyComponent.css (Aula 57) */

/* ❌ PERIGOSO: Seletor de tag puro!
   Esta regra NÃO fica presa ao MyComponent; ela vaza e pinta TODOS os <p> do App.jsx! */
p {
  color: green;
  background-color: #000000;
}

/* ✅ SEGURO: Seletor de classe específico e prefixado para o componente.
   Só afeta os elementos que declararem explicitamente className="my-comp-paragraph" */
.my-comp-paragraph {
  color: #000000;
  background-color: gold;
  padding: 12px;
  border-radius: 6px;
  font-weight: bold;
}
```

```jsx
// Arquivo: src/components/MyComponent.jsx (Aula 57)
import './MyComponent.css';

function MyComponent() {
  return (
    <div className="my-component-box">
      <h2>CSS de Componente (Aula 57)</h2>
      <p>Este é o parágrafo do componente (recebeu a regra p global).</p>
      <p className="my-comp-paragraph">
        Este também é do componente, mas estilizado com segurança via className="my-comp-paragraph"!
      </p>
    </div>
  );
}

export default MyComponent;

// Lá no App.jsx:
// Se houver um <p>Este parágrafo é do App.jsx</p> sem classe,
// ele também ficará verde com fundo preto por culpa da regra `p` de MyComponent.css!
```

### 2.4 Tabela Comparativa: Seletores em Arquivos `.css` de Componentes

| Tipo de Seletor em `MyComponent.css` | Exemplo de Código | Risco de Conflito / Vazamento | Recomendação |
| :--- | :--- | :--- | :--- |
| **Seletor de Tag Pura** | `p { color: green; }` | **100% de Vazamento:** Afeta todas as tags `<p>` de toda a SPA | **Proibido** em CSS de componente (usar apenas em `index.css`) |
| **Classe Genérica Curta** | `.title { font-size: 20px; }` | **Alto Risco:** Colide facilmente se outro componente também criar `.title` | **Evitar** em projetos com mais de 2 ou 3 componentes |
| **Classe Prefixada (Padrão BEM)** | `.my-comp__paragraph { ... }` | **Baixo Risco:** O prefixo manual reduz a chance de colisão | **Boa prática** quando não se utiliza CSS Modules |
| **CSS Modules (`.module.css`)** | `.paragraph { ... }` $\rightarrow$ `styles.paragraph` | **Zero Risco (0%):** O Vite adiciona um hash único automaticamente | **Padrão Ouro** (estudaremos na Seção 5 deste módulo!) |

---

<span class="anchor-h2" id="react4-css-inline"></span>
## 3. CSS Inline Estático e CSS Inline Dinâmico (Aulas 58 e 59)

O React permite aplicar estilos diretamente em um elemento JSX através do atributo `style`, dispensando arquivos `.css` externos. No entanto, a sintaxe do `style` no JSX possui diferenças importantes em relação ao atributo `style="..."` do HTML tradicional, além de abrir portas para a **estilização dinâmica baseada no estado (`useState`)**.

### 3.1 CSS Inline Estático: Por Que Usamos Chaves Duplas `style={{ ... }}` e `camelCase`? (Aula 58)

No HTML5 tradicional, o atributo `style` recebe uma string comum separada por ponto-e-vírgula:
```html
<!-- HTML tradicional (NÃO funciona no JSX do React!) -->
<p style="color: blue; padding: 25px; border-top: 2px solid red;">Texto</p>
```

No **JSX do React**, passar uma string para `style="..."` lança um erro imediato de execução (`The 'style' prop expects a mapping from style properties to values, not a string`). No React, o atributo `style` exige um **Objeto JavaScript**:

```jsx
// React JSX (Correto): Objeto JavaScript dentro de uma Template Expression
<p style={{ color: 'blue', padding: '25px', borderTop: '2px solid red' }}>
  Este elemento foi estilizado de forma inline!
</p>
```

**Entendendo as 3 Regras Sintáticas do `style={{ ... }}`:**
1. **Por que são duas chaves `{{ }}`?** Não existe nenhuma sintaxe especial de "chaves duplas" no React! A **chave de fora `{ ... }`** é a *Template Expression* do JSX (que abre a janela para o JavaScript), e a **chave de dentro `{ ... }`** é a declaração de um **objeto literal JavaScript** (`{ propriedade: valor }`).
2. **Propriedades compostas em `camelCase`:** Em objetos JavaScript, o hífen (`-`) não é válido no nome de uma propriedade sem aspas (seria interpretado como subtração). Por isso, toda propriedade CSS separada por hífen muda para **camelCase**:
   - `border-top` $\rightarrow$ **`borderTop`**
   - `background-color` $\rightarrow$ **`backgroundColor`**
   - `font-size` $\rightarrow$ **`fontSize`**
   - `margin-bottom` $\rightarrow$ **`marginBottom`**
3. **Valores como Strings (ou Números para Pixels):** Os valores devem ser escritos como strings entre aspas (`'blue'`, `'2px solid red'`) e separados por **vírgula `,`** (e não ponto-e-vírgula `;`). Se você passar um número puro para medidas (`padding: 25`), o React converte automaticamente para pixels (`"25px"`).

### 3.2 CSS Inline Dinâmico com Operador Ternário (Aula 59)

Onde o CSS Inline realmente mostra sua utilidade no React é quando precisamos alterar propriedades visuais **em tempo real com base em uma variável de estado (`useState`) ou prop**.

Como o atributo `style={ ... }` aceita qualquer expressão JavaScript que retorne um objeto (ou `null`), podemos colocar um **Operador Ternário (`condicao ? objetoVerdadeiro : objetoFalso`)** diretamente dentro dele:

```jsx
// Arquivo: src/components/CssInlineDinamico.jsx (Aulas 58 e 59)
import { useState } from 'react';

function CssInlineDinamico() {
  const [n, setN] = useState(15);
  const [name, setName] = useState('Matheus');

  return (
    <div className="inline-demo">
      {/* AULA 58: CSS Inline Estático (Objeto fixo em camelCase) */}
      <p
        style={{
          color: 'blue',
          padding: '25px',
          borderTop: '2px solid red',
          backgroundColor: '#eff6ff',
        }}
      >
        Este elemento foi estilizado de forma inline estática (Aula 58)!
      </p>

      <hr />

      {/* AULA 59 — Exemplo 1: CSS Inline Dinâmico alternando entre dois objetos de estilo */}
      <h2 style={n < 10 ? { color: 'purple' } : { color: 'pink' }}>
        CSS dinâmico baseado em valor numérico (n = {n})
      </h2>
      <button onClick={() => setN((prev) => (prev < 10 ? 15 : 8))}>
        Alternar valor de n (Atual: {n})
      </button>

      {/* AULA 59 — Exemplo 2: Aplicando estilo quando verdadeiro ou removendo com null quando falso */}
      <h2
        style={
          name === 'Matheus'
            ? { color: 'green', backgroundColor: '#000', padding: '12px' }
            : null
        }
      >
        Teste de estilo condicional por nome: {name}
      </h2>
      <button onClick={() => setName((prev) => (prev === 'Matheus' ? 'Pedro' : 'Matheus'))}>
        Trocar nome entre Matheus e Pedro
      </button>
    </div>
  );
}

export default CssInlineDinamico;
```

<div class="callout-dica">
  <p><strong>💡 Quando usar CSS Inline vs. Quando Evitar?</strong></p>
  <ul>
    <li><strong>Quando EVITAR:</strong> Para estilização geral de layout. O CSS Inline deixa o JSX poluído, possui altíssima especificidade (dificultando sobrescritas) e <strong>não suporta pseudo-classes</strong> (como <code>:hover</code>, <code>:focus</code>), <strong>pseudo-elementos</strong> (<code>::before</code>, <code>::after</code>) nem <strong>Media Queries</strong> de responsividade (<code>@media</code>).</li>
    <li><strong>Quando USAR:</strong> Exclusivamente para <strong>valores dinâmicos calculados continuamente em JavaScript</strong>, como a largura percentual de uma barra de progresso (<code>style={{ width: `${progresso}%` }}</code>), coordenadas X/Y de arraste do mouse ou uma cor hexadecimal vinda diretamente do banco de dados.</li>
  </ul>
</div>

### 3.3 Tabela de Conversão: Propriedades CSS Tradicionais vs. Objeto `style` no React

| Propriedade no arquivo `.css` | Chave no Objeto `style={{ ... }}` do JSX | Exemplo de Valor Válido no JSX |
| :--- | :--- | :--- |
| `background-color` | **`backgroundColor`** | `'#000000'` ou `'gold'` |
| `border-top` | **`borderTop`** | `'2px solid red'` |
| `font-size` | **`fontSize`** | `'1.5rem'` ou `24` *(vira `'24px'`)* |
| `margin-bottom` | **`marginBottom`** | `'16px'` ou `16` |
| `text-align` | **`textAlign`** | `'center'` |
| `border-radius` | **`borderRadius`** | `'8px'` ou `8` |
| `z-index` | **`zIndex`** | `100` *(número sem unidade)* |

---

<span class="anchor-h2" id="react4-classes-dinamicas"></span>
## 4. Classes Dinâmicas no JSX com `className` (Aula 60)

Na seção anterior, vimos que o CSS Inline não suporta `:hover`, `@media` e deixa o JSX verboso se tivermos que alternar 10 propriedades CSS ao mesmo tempo.

A maneira mais limpa, performática e recomendada pela documentação oficial do React para alterar o visual de um elemento de acordo com um estado booleano ou condição é utilizar **Classes Dinâmicas no atributo `className`**.

### 4.1 Como Funciona a Classe Dinâmica com Operador Ternário?

A estratégia divide o trabalho de forma organizada:
1. **No arquivo CSS (`.css`):** Você escreve todas as propriedades visuais completas dentro de classes bem definidas (ex: `.red-title` para o estado de destaque/erro e `.title` para o estado normal).
2. **No JSX do Componente:** Em vez de passar uma string fixa `className="title"`, você abre chaves **`className={ ... }`** e usa um **operador ternário** que escolhe qual nome de classe será entregue ao HTML!

### 4.2 Código Prático Comentado: Alternando Classes CSS em Tempo Real (Aula 60)

```css
/* Arquivo: src/App.css (Aula 60 — Definição das classes de estado visual) */
.red-title {
  background-color: #000000;
  color: #ef4444;
  padding: 15px;
  border: 5px solid #ef4444;
  border-radius: 6px;
}

.title {
  background-color: #000000;
  color: #ffffff;
  padding: 15px;
  border: 5px solid transparent;
  border-radius: 6px;
}
```

```jsx
// Arquivo: src/components/ClassesDinamicas.jsx (Aula 60)
import { useState } from 'react';
import '../App.css';

function ClassesDinamicas() {
  // Estado booleano que controla qual classe CSS estará ativa
  const [redTitle, setRedTitle] = useState(true);

  return (
    <div>
      {/* 1. Operador Ternário direto dentro do className={...} */}
      {/* Se redTitle for true, renderiza class="red-title"; se false, renderiza class="title" */}
      <h2 className={redTitle ? 'red-title' : 'title'}>
        Este título possui classe dinâmica ({redTitle ? '.red-title ativa' : '.title ativa'})!
      </h2>

      {/* 2. Padrão de Produção com Template String (` `):
          Mantém uma classe base fixa ("btn-padrao") e concatena uma classe extra condicional */}
      <button
        className={`btn-padrao ${redTitle ? 'btn-ativo' : 'btn-inativo'}`}
        onClick={() => setRedTitle((prev) => !prev)}
      >
        Alternar Classe do Título
      </button>
    </div>
  );
}

export default ClassesDinamicas;
```

<div class="callout-alerta">
  <p><strong>⚠️ Armadilha Comum ao Concatenar Classes com <code>&amp;&amp;</code> dentro de Template Strings:</strong></p>
  <p>Ao combinar uma classe fixa com uma classe opcional usando crases (<em>Template Literals</em>), cuidado ao usar o operador <code>&amp;&amp;</code>:</p>
  <pre><code>{/* ❌ ERRADO: Quando isAtivo for false, a expressão gera class="card false" no HTML! */}
&lt;div className={`card ${isAtivo &amp;&amp; 'card-destaque'}`}&gt;

{/* ✅ CORRETO: Use sempre o operador ternário retornando string vazia '' no caso falso */}
&lt;div className={`card ${isAtivo ? 'card-destaque' : ''}`}&gt;</code></pre>
</div>

### 4.3 Tabela Comparativa: CSS Inline Dinâmico vs. Classe Dinâmica (`className`)

| Critério | CSS Inline Dinâmico (`style={cond ? {...} : {...}}`) | Classe Dinâmica (`className={cond ? 'a' : 'b'}`) |
| :--- | :--- | :--- |
| **Organização do Código** | Mistura regras visuais longas no meio da lógica JSX | Mantém o JSX limpo e os estilos organizados no arquivo CSS |
| **Suporte a `:hover`, `:focus` e `@media`** | **Não suporta** | **Suporte total** no arquivo CSS |
| **Performance de Re-renderização** | Cria novos objetos de estilo na memória a cada render | Troca apenas uma string leve de nome de classe no DOM |
| **Quando Escolher?** | Valores numéricos variáveis (ex: `width: '73%'`, `top: `${y}px``) | **Todos os estados visuais discretos** (ativo/inativo, erro/sucesso, tema) |

---

<span class="anchor-h2" id="react4-css-modules"></span>
## 5. CSS Modules: Escopo Local Isolado por Hash (Aula 61)

Chegamos à ferramenta mais importante deste módulo e ao **padrão oficial adotado pela indústria** para estilizar componentes React sem sofrer com o vazamento de seletores que vimos na Aula 57: o **CSS Modules**.

### 5.1 O que é o CSS Modules e Como Ele Resolve o Vazamento de CSS?

O **CSS Modules** (suportado nativamente pelo Vite e por todos os bundlers modernos sem precisar instalar pacotes extras) permite que você escreva arquivos CSS normais, mas com **escopo 100% restrito ao componente que o importou**.

**Como funciona a mágica nos bastidores?**
1. **A Convenção de Nome `.module.css`:** Você nomeia o arquivo de estilo com o sufixo obrigatório **`.module.css`** — por exemplo, `Title.module.css` para o componente `Title.jsx`.
2. **A Importação como Objeto JavaScript (`styles`):** Em vez de fazer um import anônimo (`import './Title.css'`), você importa o arquivo como um objeto (convencionalmente chamado de **`styles`**):
   ```jsx
   import styles from './Title.module.css';
   ```
3. **Geração Automática de Hash Único pelo Compilador:**
   - Você escreve no seu arquivo `Title.module.css` um nome de classe simples e curto:
     ```css
     .my_title {
       color: orange;
       background-color: #000;
       padding: 10px;
     }
     ```
   - Durante a compilação, o Vite renomeia essa classe adicionando o nome do componente e um **hash criptográfico único** (ex: `._my_title_1xh8a_1`) e entrega para a variável `styles` um dicionário de mapeamento:
     ```javascript
     // O que existe dentro do objeto `styles`:
     { my_title: "_my_title_1xh8a_1" }
     ```
   - Assim, se você tiver **10 componentes diferentes** no seu projeto e todos os 10 tiverem uma classe chamada `.title` ou `.card` dentro de seus respectivos arquivos `.module.css`, cada um receberá um hash diferente no navegador (`._card_a1b2c_1`, `._card_x9y8z_1`). **É matematicamente impossível uma classe colidir ou vazar para outro componente!**

### 5.2 Por Que Usar `snake_case` (`.my_title`) ou `camelCase` (`.myTitle`) no CSS Modules?

Como acessamos as classes como propriedades do objeto JavaScript `styles` (usando a notação de ponto `styles.nomeDaClasse`), existe um detalhe sintático importante sobre o hífen (`-`):

- Se você criar uma classe com hífen no CSS Module (`.my-title`) e tentar escrever `className={styles.my-title}` no JSX, o JavaScript interpretará o hífen como o **operador matemático de subtração** (`styles.my` **menos** a variável `title`), gerando o erro `ReferenceError: title is not defined`!
- Embora seja possível acessar classes com hífen usando colchetes (`className={styles['my-title']}`), a convenção profissional para CSS Modules é nomear as classes usando **underscore (`snake_case`: `.my_title`)** ou **`camelCase` (`.myTitle`)**, permitindo o acesso direto e elegante `className={styles.my_title}`.

### 5.3 Código Prático Comentado: Implementando CSS Modules (`Title.module.css` e `Title.jsx`)

```css
/* Arquivo: src/components/Title.module.css (Aula 61) */
/* Repare no uso de underscore (my_title) para acesso direto via styles.my_title */
.my_title {
  color: orange;
  background-color: #000000;
  padding: 12px 16px;
  border-radius: 6px;
  border-left: 6px solid orange;
}
```

```jsx
// Arquivo: src/components/Title.jsx (Aula 61)
// Importamos o arquivo .module.css atribuindo ao objeto `styles`
import styles from './Title.module.css';

function Title() {
  return (
    <div>
      {/* No DOM real do navegador, isso virará: <h1 class="_my_title_1xh8a_1">...</h1> */}
      <h1 className={styles.my_title}>
        Meu título blindado com CSS Modules!
      </h1>
    </div>
  );
}

export default Title;
```

<div class="callout-alerta">
  <p><strong>⚠️ Atenção: Seletores de Tag Pura dentro de um <code>.module.css</code> Ainda Vazam!</strong></p>
  <p>O CSS Modules aplica o hash único de isolamento <strong>apenas em seletores de classe (<code>.minha_classe</code>) e IDs</strong>. Se dentro de um arquivo <code>Title.module.css</code> você escrever uma regra de tag solta como <code>h1 { color: orange; }</code> sem classe, o compilador não tem como atrelar um hash de classe à tag <code>h1</code> e a regra continuará sendo global! Portanto, dentro de um arquivo <code>.module.css</code>, <strong>utilize sempre seletores baseados em classes (<code>.my_title</code>)</strong>.</p>
</div>

### 5.4 Tabela Comparativa Geral: As 5 Formas de Estilizar no React

| Método de Estilização | Sintaxe de Import / Uso | Escopo do Estilo | Suporta `:hover` e `@media`? | Veredito e Caso de Uso |
| :--- | :--- | :--- | :--- | :--- |
| **1. CSS Global (`index.css`)** | `import './index.css'` | **Global** (toda a SPA) | ✅ Sim | Obrigatório para Reset, variáveis `:root` e estilos de `body` |
| **2. CSS de Componente (`.css`)** | `import './Comp.css'` | **Global** (vaza se não prefixar) | ✅ Sim | Exige disciplina manual de nomenclatura (BEM) |
| **3. CSS Inline Estático** | `style={{ color: 'blue' }}` | **Local** (apenas a tag) | ❌ Não | Evitar para layout geral |
| **4. CSS Inline Dinâmico** | `style={n < 10 ? {...} : null}` | **Local** (apenas a tag) | ❌ Não | Ideal para medidas/cores calculadas dinamicamente em JS |
| **5. CSS Modules (`.module.css`)** | `import styles from './C.module.css'` | **100% Local Isolado por Hash** | ✅ Sim | **Padrão Ouro para estilizar todos os componentes React** |

---

<span class="anchor-h2" id="react4-lab"></span>
## 6. Prática Guiada & Desafio (Tarefa 5: Vitrine de Carros com CSS Modules) (`#react4-lab`)

Para fechar o **Módulo 4 (Seção 4 — Aula 62)**, vamos construir passo a passo o desafio prático oficial **Tarefa 5 (`challengecss`)**, unindo a configuração de **CSS Global (`index.css`)**, a renderização de listas de componentes (`.map()`) e o isolamento visual com **CSS Modules (`Car.module.css`)**.

### 6.1 Enunciado Oficial da Tarefa 5 (`challengecss`)

1. Crie um novo projeto React chamado **`challengecss`**;
2. No arquivo de **CSS Global (`index.css`)**, zere as margens/paddings padrão, defina uma família de fonte global para todo o projeto (ex: `Helvetica` ou `Verdana`) e estilize o título principal da página;
3. No **`App.jsx`**, crie um array com pelo menos **3 carros** (contendo propriedades como `id`, `name`, `brand`, `km`, `color`) e exiba todos eles na tela utilizando um loop `.map()`;
4. Crie um componente dedicado chamado **`Car.jsx`** para exibir os detalhes de cada veículo;
5. Estilize o componente **`Car.jsx` obrigatoriamente com CSS Modules (`Car.module.css`)**, criando cards elegantes e isolados para cada carro da vitrine.

### 6.2 Resolução Completa e Comentada da Tarefa 5

#### Passo 1: Comandos de Criação do Projeto
```bash
npm create vite@latest challengecss -- --template react
cd challengecss
npm install
```

#### Passo 2: O CSS Global (`src/index.css`)
```css
/* Arquivo: challengecss/src/index.css (Regras Globais e Layout da Vitrine) */
* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

body {
  font-family: Helvetica, Arial, sans-serif;
  background-color: #f1f5f9;
  color: #1e293b;
  padding: 40px 20px;
}

.titulo_principal_vitrine {
  text-align: center;
  color: #0f172a;
  font-size: 2rem;
  margin-bottom: 32px;
  border-bottom: 3px solid #f59e0b;
  display: inline-block;
  padding-bottom: 8px;
}

.header_centralizado {
  text-align: center;
}

.car_container {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 24px;
  max-width: 1100px;
  margin: 0 auto;
}
```

#### Passo 3: O CSS Module do Componente (`src/components/Car.module.css`)
```css
/* Arquivo: challengecss/src/components/Car.module.css (Escopo Local com Hash) */
.card {
  background-color: #ffffff;
  border: 2px solid #f59e0b;
  border-radius: 12px;
  padding: 24px 32px;
  width: 280px;
  text-align: left;
  box-shadow: 0 4px 12px rgba(15, 23, 42, 0.08);
  transition: transform 0.2s ease, box-shadow 0.2s ease;
}

.card:hover {
  transform: translateY(-4px);
  box-shadow: 0 10px 20px rgba(245, 158, 11, 0.2);
}

.car_name {
  color: #b45309;
  font-size: 1.4rem;
  margin-bottom: 12px;
  padding-bottom: 8px;
  border-bottom: 1px solid #fde68a;
}

.car_list {
  list-style: none;
  line-height: 1.9;
  color: #475569;
  font-size: 0.95rem;
}

.badge_novo {
  display: inline-block;
  margin-top: 12px;
  padding: 4px 12px;
  background-color: #dcfce7;
  color: #166534;
  font-weight: bold;
  font-size: 0.8rem;
  border-radius: 999px;
}

.badge_seminovo {
  display: inline-block;
  margin-top: 12px;
  padding: 4px 12px;
  background-color: #e2e8f0;
  color: #334155;
  font-weight: bold;
  font-size: 0.8rem;
  border-radius: 999px;
}
```

#### Passo 4: O Componente `Car.jsx` Consumindo o CSS Module
```jsx
// Arquivo: challengecss/src/components/Car.jsx
import styles from './Car.module.css';

function Car({ car }) {
  const isZeroKm = car.km === 0;

  return (
    <article className={styles.card}>
      <h2 className={styles.car_name}>{car.name}</h2>
      <ul className={styles.car_list}>
        <li>
          <strong>Marca:</strong> {car.brand}
        </li>
        <li>
          <strong>Quilometragem:</strong> {car.km} km
        </li>
        <li>
          <strong>Cor:</strong> {car.color}
        </li>
      </ul>

      {/* Combinando Classe Dinâmica com CSS Modules! */}
      <span className={isZeroKm ? styles.badge_novo : styles.badge_seminovo}>
        {isZeroKm ? '✨ 0 KM (Novo)' : '🚗 Seminovo'}
      </span>
    </article>
  );
}

export default Car;
```

#### Passo 5: O Componente Raiz `App.jsx`
```jsx
// Arquivo: challengecss/src/App.jsx
import Car from './components/Car';
import './index.css';

function App() {
  const myCars = [
    { id: 1, name: 'Fusca', brand: 'VW', km: 10000, color: 'Branca' },
    { id: 2, name: 'Polo', brand: 'VW', km: 32000, color: 'Cinza' },
    { id: 3, name: 'Onix', brand: 'Chevrolet', km: 0, color: 'Preto' },
  ];

  return (
    <main>
      <header className="header_centralizado">
        <h1 className="titulo_principal_vitrine">Showroom de Carros — Tarefa 5</h1>
      </header>

      <section className="car_container">
        {myCars.map((car) => (
          <Car key={car.id} car={car} />
        ))}
      </section>
    </main>
  );
}

export default App;
```

<div class="callout-dica">
  <p><strong>🎯 Checklist de Autoavaliação do Módulo 4 (Conclusão da Seção — Aula 62):</strong></p>
  <ul>
    <li>Você entende por que uma regra <code>p { color: green; }</code> colocada em <code>MyComponent.css</code> vaza para o <code>App.jsx</code> inteiro?</li>
    <li>Você sabe por que o atributo <code>style</code> no JSX exige chaves duplas <code>style={{ backgroundColor: 'black' }}</code> e propriedades em <strong>camelCase</strong>?</li>
    <li>Você domina a aplicação de classes dinâmicas com operador ternário no <code>className={condicao ? 'classe-a' : 'classe-b'}</code>?</li>
    <li>Você sabe criar e importar um <strong>CSS Module (<code>*.module.css</code>)</strong> usando <code>import styles from './Arquivo.module.css'</code> e nomeando classes com underscore (<code>styles.my_title</code>) para ter escopo 100% isolado por hash?</li>
  </ul>
</div>

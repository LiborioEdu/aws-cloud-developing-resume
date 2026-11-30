# Dossiê de Documentação Oficial para Estudo — React Frontend: Módulo 4 (Seção 4 — React e CSS, Aulas 55 a 62)

> **Escopo do Documento:** Pesquisa completa de documentação oficial (`react.dev`, `vite.dev` e especificação `css-modules`), anatomia de escopo CSS em Single-Page Applications (SPAs), padrões de código de produção, comparativos arquiteturais, armadilhas (*pitfalls*) e gabarito comentado da **Tarefa 5 (`challengecss`)** para a **Seção 4: React e CSS (Aulas 55 a 62)** da nota `"Curso react"`.
> **Continuidade:** Dá sequência direta ao Módulo 3 (`pesquisa_react_modulo_03.md` — Avançando em React).

---

## 1. Mapa de Referências da Documentação Oficial (`vite.dev`, `react.dev` & CSS Modules)

| Tópico do Módulo 4 (Aulas 55–62) | Página Oficial na Documentação | URL Oficial |
| :--- | :--- | :--- |
| **Aulas 56–57:** CSS Global (`index.css`) e CSS de Componente | Vite Guide — CSS Handling & Bundling (`import './style.css'`) | `https://vite.dev/guide/features.html#css` |
| **Aulas 58–59:** CSS Inline (`style={{ ... }}`) e Inline Dinâmico | React Docs — Common Components (`<div style={...}>` camelCase object) | `https://react.dev/reference/react-dom/components/common#applying-css-styles` |
| **Aula 60:** Classes Dinâmicas (`className` com ternário/template) | React Docs — Specifying CSS classes with `className` | `https://react.dev/learn/javascript-in-jsx-with-curly-braces` |
| **Aula 61:** CSS Modules (`*.module.css` e escopo com hash) | Vite Guide — CSS Modules & Official CSS Modules Specification | `https://vite.dev/guide/features.html#css-modules` e `https://github.com/css-modules/css-modules` |

---

## 2. CSS Global (`index.css`) e o Problema do Escopo Global em SPAs (Aulas 55 e 56)

### 2.1 Fundamento Técnico: Como o CSS Global Funciona no React + Vite
Em uma aplicação React (SPA), todas as telas e componentes convivem dentro de **um único documento HTML (`index.html`)**.
Quando o `main.jsx` (ou `index.js`) executa:
```jsx
import './index.css';
```
- Em **modo de desenvolvimento (`npm run dev`)**, o Vite injeta o conteúdo de `index.css` dentro de uma tag `<style type="text/css" data-vite-dev-id=".../src/index.css">` no `<head>` do navegador com suporte a *Hot Module Replacement (HMR)*.
- Em **modo de produção (`npm run build`)**, o Vite extrai, minifica e agrupa o CSS em um arquivo estático `dist/assets/index-[hash].css` referenciado por `<link rel="stylesheet">`.

### 2.2 O Que Deve (e o Que NÃO Deve) Ficar no `index.css`
- **Deve ficar no CSS Global (`index.css`):**
  1. **CSS Reset / Normalize:** Zeramento de margens/paddings padrão do navegador e `box-sizing: border-box`;
  2. **Design Tokens / Variáveis CSS Globais (`:root`):** Paleta de cores, fontes, sombras e espaçamentos;
  3. **Estilos Base de Tipografia e Layout Raiz:** `body`, `html`, fonte padrão (`font-family`), cor de fundo da página.
- **NÃO deve ficar no CSS Global:**
  - Regras específicas de um único widget ou card (ex.: `.card`, `.title`, `.btn`), pois poluem o namespace global e criam colisões imprevisíveis conforme a aplicação cresce.

```css
/* src/index.css (Aula 56 — Padrão de Produção para CSS Global) */
*,
*::before,
*::after {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

:root {
  --bg-page: #f8fafc;
  --text-primary: #0f172a;
  --brand-gold: #f59e0b;
}

body {
  font-family: Helvetica, Arial, sans-serif;
  background-color: var(--bg-page);
  color: var(--text-primary);
  padding-bottom: 500px;
}

h1 {
  color: #333;
  margin-bottom: 16px;
}
```

---

## 3. CSS de Componentes (`MyComponent.css`) e o Vazamento de Regra (Aula 57)

### 3.1 Fundamento Técnico: Por Que `import './MyComponent.css'` NÃO é Isolado por Padrão?
Muitos desenvolvedores iniciantes acreditam que criar um arquivo `MyComponent.css` e importá-lo **apenas** dentro de `MyComponent.jsx` restringe aquelas regras CSS àquele componente. **Isso é um mito!**
- Quando o Vite lê `import './MyComponent.css'`, ele injeta aquelas regras na **mesma árvore CSS global do documento (`<head>`)**.
- Se `MyComponent.css` declarar um seletor de tag genérico:
  ```css
  /* src/components/MyComponent.css */
  p {
    color: green;
    background-color: #000;
  }
  ```
  **TODOS os `<p>` da aplicação inteira** (incluindo os parágrafos do `App.jsx`, do `Footer.jsx` e do `Header.jsx`) ficarão verdes com fundo preto!

### 3.2 Como Evitar o Vazamento em Arquivos `.css` Tradicionais (Aula 57)
Quando ainda não estamos usando *CSS Modules*, a convenção obrigatória é **qualificar o seletor com uma classe prefixada pelo nome do componente** (similar à metodologia **BEM — Block Element Modifier**):

```css
/* src/components/MyComponent.css (Aula 57) */

/* PERIGOSO: Seletor de tag puro vaza para todos os <p> do App.jsx! */
p {
  color: green;
  background-color: #000;
}

/* SEGURO: Classe específica prefixada com o nome do componente */
.my-comp-paragraph {
  color: gold;
  background-color: #333;
  padding: 12px;
  border-radius: 6px;
}
```

```jsx
// src/components/MyComponent.jsx (Aula 57)
import './MyComponent.css';

export function MyComponent() {
  return (
    <div>
      <h1>CSS de Componente</h1>
      <p>Este é o parágrafo do componente (afetado pela regra p global)</p>
      <p className="my-comp-paragraph">
        Este também é do componente, mas protegido com a classe específica .my-comp-paragraph!
      </p>
    </div>
  );
}
```

---

## 4. CSS Inline Estático (`style={{ ... }}`) e CSS Inline Dinâmico (Aulas 58 e 59)

### 4.1 Fundamento Técnico: Objeto JavaScript em `camelCase` (Aula 58)
Diferente do HTML puro (onde `style="color: blue; border-top: 2px solid red;"` recebe uma **string**), no JSX do React o atributo `style` recebe um **Objeto JavaScript**:
- **Por que chaves duplas `style={{ ... }}`?**
  - A chave externa `{ ... }` diz ao JSX: *"vou avaliar uma expressão JavaScript"*;
  - A chave interna `{ ... }` é o **objeto literal JavaScript** com os pares `propriedade: valor`.
- **Por que `camelCase` (`borderTop`, `backgroundColor`, `fontSize`)?**
  - As chaves do objeto mapeiam diretamente para as propriedades da API DOM `HTMLElement.style` do JavaScript (`element.style.borderTop = "2px solid red"`), onde hífens não são identificadores válidos sem aspas.
- **Unidades Numéricas (`px` implícito):**
  - Se você passar um número puro (`padding: 25`), o React adiciona `"px"` automaticamente (`"25px"`) para propriedades dimensionais, ou você pode passar a string explícita (`padding: "25px"`).

```jsx
// Aula 58: Exemplo de CSS Inline Estático
<p
  style={{
    color: 'blue',
    padding: '25px',
    borderTop: '2px solid red',
    backgroundColor: '#f0f9ff',
  }}
>
  Este elemento foi estilizado de forma inline com objeto JS em camelCase!
</p>
```

### 4.2 CSS Inline Dinâmico com Operador Ternário (Aula 59)
Como `style` recebe qualquer expressão JavaScript que retorne um objeto, podemos usar um **operador ternário (`condicao ? objetoA : objetoB`)** ou retornar `null` para desativar o estilo inline com base no `state` ou nas `props`:

```jsx
// src/components/InlineDynamicDemo.jsx (Aula 59)
import { useState } from 'react';

export function InlineDynamicDemo() {
  const [n, setN] = useState(15);
  const [name, setName] = useState('Matheus');

  return (
    <div>
      {/* Condicional 1: Muda a cor se n < 10 vs n >= 10 */}
      <h2 style={n < 10 ? { color: 'purple' } : { color: 'pink' }}>
        CSS dinâmico baseado em número (n = {n})
      </h2>
      <button onClick={() => setN((prev) => (prev < 10 ? 15 : 5))}>
        Alternar valor de n ({n < 10 ? 'ir para 15' : 'ir para 5'})
      </button>

      {/* Condicional 2: Aplica estilo apenas se name === 'Matheus', caso contrário passa null */}
      <h2
        style={
          name === 'Matheus'
            ? { color: 'green', backgroundColor: '#000', padding: '10px' }
            : null
        }
      >
        Teste nome: {name}
      </h2>
      <button onClick={() => setName((prev) => (prev === 'Matheus' ? 'Pedro' : 'Matheus'))}>
        Alternar nome
      </button>
    </div>
  );
}
```

### 4.3 Trade-offs: Quando Usar e Quando Evitar CSS Inline em Produção
- **Por que EVITAR CSS Inline para estilização geral:**
  1. **Não suporta recursos avançados do CSS:** Impossível usar `:hover`, `:focus`, `:active`, `::before`, `::after` ou `@media (max-width: 768px)` dentro de `style={{ ... }}`.
  2. **Especificidade máxima (`1,0,0,0`):** Estilos inline sobrescrevem qualquer classe CSS externa (a menos que o CSS externo use `!important`, o que é uma má prática).
  3. **Verbosidade e falta de cache:** Polui o JSX e repete estilos no HTML renderizado (inclusive no payload do SSR).
- **Quando o CSS Inline Dinâmico É a Escolha Certa em Produção:**
  - Quando o valor é **contínuo ou calculado dinamicamente em tempo de execução**, como largura de barra de progresso (`style={{ width: `${percent}%` }}`), cor hexadecimal cadastrada pelo lojista no banco (`style={{ backgroundColor: sku.hexColor }}`) ou coordenadas de animação (`transform`).

---

## 5. Classes Dinâmicas no JSX (`className` Condicional — Aula 60)

### 5.1 Fundamento Técnico
Para alternar estados visuais discretos (ex.: título vermelho de alerta vs. título padrão, botão ativo vs. desabilitado, modo claro vs. escuro), a melhor prática da documentação oficial (`react.dev`) é manter as regras de estilo no arquivo CSS e **alternar o atributo `className` dinamicamente no JSX**:

```css
/* src/App.css (Aula 60) */
.red-title {
  background-color: #000;
  color: red;
  padding: 15px;
  border: 5px solid red;
}

.title {
  background-color: #000;
  color: white;
  padding: 15px;
}
```

```jsx
// src/components/DynamicClassDemo.jsx (Aula 60)
import { useState } from 'react';

export function DynamicClassDemo() {
  const [redTitle, setRedTitle] = useState(true);

  return (
    <div>
      {/* Aula 60: Operador ternário direto dentro de className={...} */}
      <h2 className={redTitle ? 'red-title' : 'title'}>
        Este título vai ter classe dinâmica ({redTitle ? '.red-title' : '.title'})
      </h2>

      {/* Padrão complementar de Produção: Template Literal combinando classe fixa + classe condicional */}
      <p className={`base-badge ${redTitle ? 'badge-danger' : 'badge-neutral'}`}>
        Status visual composto
      </p>

      <button onClick={() => setRedTitle((prev) => !prev)}>
        Alternar classe do título
      </button>
    </div>
  );
}
```

### 5.2 Armadilha Comum com Classes Dinâmicas
- **Usar `&&` dentro de Template Literal sem fallback vazio:**
  ```jsx
  // ERRADO: Quando isActive é false, gera className="btn false" (uma classe literal chamada "false"!)
  <button className={`btn ${isActive && 'btn-active'}`}>Salvar</button>

  // CORRETO: Sempre usar operador ternário com string vazia '' no ramo falso
  <button className={`btn ${isActive ? 'btn-active' : ''}`}>Salvar</button>
  ```

---

## 6. CSS Modules (`*.module.css`) — Escopo Local Automatizado (Aula 61)

### 6.1 Fundamento Técnico: Como o Vite / Bundler Isola o CSS Automaticamente
O **CSS Modules** é a solução padrão nativa do ecossistema React + Vite para resolver definitivamente o vazamento de CSS sem precisar instalar bibliotecas extras de *CSS-in-JS*:
1. **Convenção de Nome do Arquivo:** O arquivo deve terminar obrigatoriamente com a extensão **`.module.css`** (ex.: `Title.module.css`).
2. **Importação como Objeto JavaScript (`styles`):**
   ```jsx
   import styles from './Title.module.css';
   ```
3. **Transformação com Hash Único no Build:**
   - Você escreve no `Title.module.css`:
     ```css
     .my_title {
       color: orange;
       background: #000;
       padding: 10px;
     }
     ```
   - O compilador do Vite transforma a classe no CSS final para um identificador único baseado no arquivo + classe + hash:
     ```css
     ._my_title_1xh8a_1 {
       color: orange;
       background: #000;
       padding: 10px;
     }
     ```
   - E exporta o objeto `styles` para o JavaScript:
     ```javascript
     styles === { my_title: "_my_title_1xh8a_1" }
     ```
   - Se outro componente `Footer.module.css` também tiver uma classe `.my_title`, ela será compilada para `._my_title_9k2p4_1`. **Zero risco de colisão em toda a aplicação!**

### 6.2 Por Que Usar `snake_case` (`my_title`) ou `camelCase` (`myTitle`) no CSS Modules?
Em JavaScript, o caractere hífen (`-`) é o **operador matemático de subtração**:
- Se você criar `.my-title` no CSS Module e tentar escrever `className={styles.my-title}` no JSX, o JavaScript tentará calcular `styles.my` **menos** a variável `title`, lançando `ReferenceError: title is not defined`!
- Para usar hífen, você seria obrigado a usar notação de colchetes: `className={styles['my-title']}`.
- Usando **`snake_case` (`.my_title`)** ou **`camelCase` (`.myTitle`)**, acessamos diretamente com notação de ponto limpa: `className={styles.my_title}`.

### 6.3 Exemplo Completo da Aula 61 (`Title.module.css` e `Title.jsx`)

```css
/* src/components/Title.module.css (Aula 61) */
.my_title {
  color: orange;
  background-color: #000;
  padding: 10px;
  border-radius: 4px;
}
```

```jsx
// src/components/Title.jsx (Aula 61)
import styles from './Title.module.css';

export function Title() {
  return (
    <div>
      <h1 className={styles.my_title}>Meu título estilizado com CSS Modules!</h1>
    </div>
  );
}
```

---

## 7. Comparativo Geral das 5 Estratégias de CSS do Módulo 4

| Estratégia | Arquivo / Sintaxe | Escopo | Suporta `:hover` e `@media`? | Caso de Uso Recomendado |
| :--- | :--- | :--- | :--- | :--- |
| **1. CSS Global** | `import './index.css'` | **Global** (toda a SPA) | Sim | Reset CSS, variáveis `:root`, `body` e tipografia base |
| **2. CSS de Componente** | `import './MyComponent.css'` | **Global** (vaza se não prefixar!) | Sim | Projetos legados usando convenção BEM (`.my-comp__title`) |
| **3. CSS Inline Estático** | `style={{ color: 'blue' }}` | **Elemento único** | **Não** | Evitar para layout geral (alta especificidade e sem pseudo-classes) |
| **4. CSS Inline Dinâmico** | `style={n < 10 ? {...} : {...}}` | **Elemento único** | **Não** | Coordenadas dinâmicas, barras de progresso (`width: %`) ou cores vindas de API |
| **5. CSS Modules (Padrão Ouro)** | `import styles from './X.module.css'` | **Local por componente (Hash)** | **Sim** | **Padrão principal para estilizar todos os componentes React** |

---

## 8. Tarefa 5: Desafio sobre React com CSS (`challengecss` — Aula 62)

### 8.1 Requisitos Oficiais da Tarefa 5
1. Criar um novo projeto chamado **`challengecss`**;
2. No `index.css`, zerar a margem/padding ou definir uma fonte global para todo o projeto (ex.: `font-family: Helvetica` ou `Verdana`);
3. No `App.jsx`, exibir um **título principal estilizado** e renderizar uma **lista de pelo menos 3 carros** (usando `.map()`) com propriedades como `id`, `name` (ou `brand`), `km`, `color`;
4. Criar um componente para exibir os detalhes de cada carro (**`Car.jsx`** ou **`CarDetails.jsx`**);
5. Estilizar o componente do carro **obrigatoriamente com CSS Modules** (`Car.module.css`), criando um card visualmente organizado (borda, espaçamento, destaque no nome do carro).

### 8.2 Gabarito Completo de Produção da Tarefa 5 (`index.css`, `Car.module.css`, `Car.jsx` e `App.jsx`)

```css
/* challengecss/src/index.css */
* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

body {
  font-family: Helvetica, Arial, sans-serif;
  background-color: #f4f4f9;
  color: #222;
  padding: 32px 16px;
}

.main_app_title {
  text-align: center;
  color: #1e293b;
  font-size: 2rem;
  margin-bottom: 24px;
  text-transform: uppercase;
  letter-spacing: 1px;
}

.car_grid_container {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 20px;
  max-width: 1000px;
  margin: 0 auto;
}
```

```css
/* challengecss/src/components/Car.module.css */
.card {
  background-color: #ffffff;
  border: 2px solid #f59e0b;
  border-radius: 10px;
  padding: 20px 28px;
  min-width: 260px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08);
  transition: transform 0.2s ease;
}

.card:hover {
  transform: translateY(-4px);
}

.car_title {
  color: #b45309;
  font-size: 1.35rem;
  margin-bottom: 12px;
  border-bottom: 1px solid #fde68a;
  padding-bottom: 6px;
}

.details_list {
  list-style: none;
  line-height: 1.8;
  color: #475569;
}

.badge_zero_km {
  display: inline-block;
  margin-top: 10px;
  padding: 4px 10px;
  background-color: #dcfce7;
  color: #166534;
  font-weight: bold;
  font-size: 0.8rem;
  border-radius: 999px;
}
```

```jsx
// challengecss/src/components/Car.jsx
import styles from './Car.module.css';

export function Car({ name, brand, km, color }) {
  const isZeroKm = Number(km) === 0;

  return (
    <article className={styles.card}>
      <h2 className={styles.car_title}>
        {brand} {name}
      </h2>
      <ul className={styles.details_list}>
        <li>
          <strong>Quilometragem:</strong> {km} km
        </li>
        <li>
          <strong>Cor:</strong> {color}
        </li>
      </ul>
      {isZeroKm && <span className={styles.badge_zero_km}>✨ 0 KM — Novo</span>}
    </article>
  );
}
```

```jsx
// challengecss/src/App.jsx
import './index.css';
import { Car } from './components/Car';

const myCars = [
  { id: 1, brand: 'Ferrari', name: 'F8 Tributo', km: 0, color: 'Vermelha' },
  { id: 2, brand: 'KIA', name: 'Sportage', km: 32000, color: 'Branca' },
  { id: 3, brand: 'Porsche', name: '911 Carrera', km: 0, color: 'Azul' },
  { id: 4, brand: 'Renault', name: 'Duster', km: 54200, color: 'Prata' },
];

export default function App() {
  return (
    <main>
      <h1 className="main_app_title">Showroom de Carros — Tarefa 5 (React & CSS Modules)</h1>
      <div className="car_grid_container">
        {myCars.map((car) => (
          <Car
            key={car.id}
            brand={car.brand}
            name={car.name}
            km={car.km}
            color={car.color}
          />
        ))}
      </div>
    </main>
  );
}
```

---

## 9. Resumo de Armadilhas (Checklist de Revisão para o Módulo 4)

| # | Armadilha Comum (Bug) | Por Que Acontece | Correção Recomendada |
| :--- | :--- | :--- | :--- |
| **1** | Estilizar tag pura `p { color: green; }` em `MyComponent.css` | Arquivos `.css` comuns não têm escopo local; o bundler injeta a regra globalmente no `<head>` | Usar **CSS Modules** (`MyComponent.module.css`) ou classe prefixada `.my-comp-p` |
| **2** | Escrever `style="color: red"` como string no JSX | O React espera um objeto JavaScript no atributo `style`, e não uma string HTML | Usar objeto em chaves duplas: `style={{ color: 'red' }}` |
| **3** | Escrever `style={{ background-color: 'black' }}` | Hífen em chave de objeto JS sem aspas é erro de sintaxe | Usar **camelCase**: `style={{ backgroundColor: 'black' }}` |
| **4** | Escrever `className={styles.my-title}` no CSS Modules | O JS interpreta `styles.my - title` como subtração matemática | Nomear a classe com underscore `.my_title` ou camelCase `.myTitle`: `styles.my_title` |
| **5** | Nomear o arquivo `Title.css` e fazer `import styles from './Title.css'` | Sem o sufixo `.module.css`, o Vite não gera o mapa de hashes e `styles` fica vazio/`undefined` | Renomear obrigatoriamente para `Title.module.css` |

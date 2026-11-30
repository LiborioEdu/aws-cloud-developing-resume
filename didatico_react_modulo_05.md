# React Frontend — Módulo 5 (`react-modulo-5`): 5. Formulários com React — Controlled Inputs, Validação e Reset (Seção 5 — Aulas 63 a 73)

> **Referência de Formatação para o Antigravity Design:** Este documento segue exatamente o padrão didático de **documentação para estudo** estabelecido em `modules/react-modulo-01.html` e `modules/react-modulo-02.html`, contendo o identificador de módulo `react-modulo-5`, as 6 âncoras oficiais (`#react5-criando-forms`, `#react5-state-input`, `#react5-envio-form`, `#react5-controlled-reset`, `#react5-textarea-select`, `#react5-lab`), explicações conceituais profundas, tabelas comparativas, blocos de código CSS/JSX comentados e callouts `.callout-alerta` e `.callout-dica`.

---

<span class="anchor" id="react-modulo-5"></span>
# 5. Formulários com React — Controlled Inputs, Validação e Reset

---

<span class="anchor-h2" id="react5-criando-forms"></span>
## 1. Criando Formulários no React e Semântica de Labels (Aulas 63 a 65)

Os **formulários** são a principal ponte de entrada de dados entre o usuário e a aplicação: telas de login, cadastro de clientes, busca de produtos, filtros de preço, cálculo de frete por CEP e finalização de compra (checkout) dependem inteiramente de formulários bem construídos.

No HTML tradicional, os elementos de formulário (`<input>`, `<textarea>`, `<select>`) mantêm seu próprio estado interno escondido dentro do DOM do navegador. No **React**, assumimos o controle declarativo desses campos vinculando-os ao **Estado (`useState`)** para podermos validar dados a cada tecla digitada, preencher campos automaticamente na edição de registros e limpar o formulário instantaneamente após o envio.

### 1.1 Por Que Toda Tag `<input>` Precisa de uma `<label>`? (Acessibilidade e UX)

Em desenvolvimento profissional, nunca deixamos um `<input>` solto na tela apenas com um `placeholder`. Associar cada campo a uma tag **`<label>`** é obrigatório por dois motivos técnicos:
1. **Acessibilidade Web (WCAG e Leitores de Tela):** Softwares leitores de tela (usados por pessoas com deficiência visual) precisam ler o texto da `<label>` associada para anunciar ao usuário o que deve ser digitado naquele campo quando ele navega com a tecla `Tab`.
2. **Usabilidade e Área de Toque Expandida (UX):** Quando uma `<label>` está vinculada ao `<input>`, clicar (ou tocar no celular) sobre o texto *"E-mail:"* **posiciona o cursor automaticamente dentro da caixa de digitação**, facilitando o preenchimento em telas móveis.

### 1.2 As Duas Formas de Vincular `<label>` e `<input>` no JSX (Aulas 64 e 65)

No React, você pode estabelecer o vínculo entre o rótulo e o campo usando dois padrões:

1. **Padrão 1 — `<label htmlFor="...">` separado do `<input id="...">` (Aula 64):**
   - No HTML5 puro, usa-se `<label for="name">`. Porém, como vimos no Módulo 2, `for` é uma palavra reservada do JavaScript para laços de repetição. Por isso, no JSX utilizamos o atributo **`htmlFor`** apontando para o mesmo valor do atributo **`id`** do `<input>`:
     ```jsx
     <div>
       <label htmlFor="name">Nome:</label>
       <input type="text" id="name" name="name" placeholder="Digite o seu nome" />
     </div>
     ```
2. **Padrão 2 — `<label>` Envolvendo o `<input>` (*Label Wrapping* — Aula 65, Recomendado):**
   - A especificação oficial do HTML5 e a documentação do React recomendam uma abordagem ainda mais limpa: **colocar o `<input>` e um `<span>` (com o texto do rótulo) diretamente dentro da tag `<label> ... </label>`**:
     ```jsx
     <label>
       <span>E-mail:</span>
       <input type="email" name="email" placeholder="Digite o seu e-mail" />
     </label>
     ```
   - **Por que o Padrão 2 é o favorito no React?** Porque o navegador já sabe que o `<input>` filho pertence àquela `<label>` pai, **dispensando completamente o uso de `htmlFor` e de `id`**! Isso evita o bug clássico de ter IDs duplicados na página quando você reutiliza o mesmo componente de formulário duas vezes na mesma tela.

### 1.3 Código Prático Comentado: Estrutura Inicial do Formulário (`MyForm.jsx` e `MyForm.css`)

```css
/* Arquivo: src/components/MyForm.css (Aula 63) */
form {
  width: 500px;
  margin: 0 auto;
  text-align: left;
}

input,
textarea,
select {
  display: block;
  margin-top: 10px;
}
```

```jsx
// Arquivo: src/components/MyForm.jsx (Aulas 63, 64 e 65)
import './MyForm.css';

function MyForm() {
  return (
    <div>
      {/* Aula 63: Criação da estrutura base do formulário */}
      <form>
        {/* Aula 64: Padrão 1 — Vínculo explícito via htmlFor + id */}
        <div>
          <label htmlFor="name">Nome:</label>
          <input
            type="text"
            id="name"
            name="name"
            placeholder="Digite o seu nome"
          />
        </div>

        {/* Aula 65: Padrão 2 (Recomendado) — Label envolvendo span + input sem precisar de id */}
        <label>
          <span>E-mail:</span>
          <input
            type="email"
            name="email"
            placeholder="Digite o seu e-mail"
          />
        </label>

        <input type="submit" value="Enviar" />
      </form>
    </div>
  );
}

export default MyForm;
```

### 1.4 Tabela Comparativa: `<label htmlFor>` vs. `<label>` Envolvendo o `<input>`

| Critério | Padrão 1: `<label htmlFor="x">` + `<input id="x">` (Aula 64) | Padrão 2: `<label><span>...</span><input /></label>` (Aula 65) |
| :--- | :--- | :--- |
| **Necessidade de atributo `id`** | **Obrigatório** (`htmlFor` e `id` precisam ser idênticos) | **Desnecessário** (vínculo automático por hierarquia DOM) |
| **Risco ao Reutilizar o Componente** | **Alto:** Gera IDs duplicados no HTML se o form aparecer 2x na tela | **Zero:** Não depende de IDs globais na árvore DOM |
| **Facilidade de Layout CSS** | Exige uma `<div>` extra para agrupar o par label + input | A própria tag `<label>` já serve como container de bloco/flex do campo |
| **Acessibilidade e Clique no Rótulo** | 100% Funcional | 100% Funcional (Mais enxuto e recomendado) |

---

<span class="anchor-h2" id="react5-state-input"></span>
## 2. Gerenciamento de Dados de Input e State Inline (Aulas 66 e 67)

Ter as tags `<input>` desenhadas na tela não basta; precisamos capturar o que o usuário está digitando e armazenar esse valor dentro da memória reativa do componente utilizando o Hook **`useState`**.

### 2.1 Como o React Captura Cada Tecla Digitada: `onChange` e `e.target.value`

Para sincronizar um campo de texto com um estado do React, combinamos três peças:
1. **Um estado dedicado (`useState('')`):** Ex: `const [name, setName] = useState('')` e `const [email, setEmail] = useState('')`.
2. **O evento `onChange` no `<input>`:** Diferente do HTML puro (onde `onchange` só dispara quando o usuário tira o foco do campo), no React o evento sintético **`onChange`** é disparado **instantaneamente a cada tecla pressionada, apagada ou colada**.
3. **A propriedade `e.target.value`:** O React entrega automaticamente para a função do `onChange` o objeto do evento sintético **`e`**. Dentro dele, **`e.target`** representa a tag `<input>` que sofreu a digitação, e **`e.target.value`** contém o texto completo que está escrito dentro do campo naquele exato milissegundo!

### 2.2 Handler Dedicado (Aula 66) vs. Alteração de State Inline (Aula 67)

Existem duas formas de conectar o evento `onChange` à função atualizadora do `useState`:

1. **Abordagem 1 — Função Handler Separada (Aula 66):**
   - Você cria uma função antes do `return` (como `const handleName = (e) => { setName(e.target.value); }`) e passa sua referência no JSX: `onChange={handleName}`.
   - **Quando usar:** Quando você precisa fazer **mais de uma ação** ao digitar — por exemplo, formatar uma máscara de CPF/CEP, converter o texto para maiúsculas, disparar uma validação em tempo real ou limpar uma mensagem de erro.
2. **Abordagem 2 — Alteração de State Inline com Arrow Function (Aula 67):**
   - Quando você quer apenas pegar o texto digitado e salvá-lo direto no state sem nenhuma regra extra no meio do caminho, você escreve uma Arrow Function de uma linha diretamente dentro do atributo `onChange`:
     ```jsx
     onChange={(e) => setEmail(e.target.value)}
     ```
   - **Quando usar:** Na grande maioria dos campos simples de formulário! Evita criar 10 funções `handleX` repetitivas no topo do componente quando elas fariam apenas uma linha `setX(e.target.value)`.

### 2.3 Código Prático Comentado: Capturando `name` e `email` no State (Aulas 66 e 67)

```jsx
// Arquivo: src/components/MyForm.jsx (Evolução nas Aulas 66 e 67)
import { useState } from 'react';
import './MyForm.css';

function MyForm() {
  // 1. Estados que guardarão em tempo real o que o usuário digitar nos inputs
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');

  // AULA 66: Função Handler Dedicada (ideal quando há lógica adicional antes do setName)
  const handleName = (e) => {
    setName(e.target.value);
  };

  // Podemos inspecionar no console que o state atualiza a cada letra digitada:
  // console.log('Nome atual:', name, '| E-mail atual:', email);

  return (
    <div>
      <form>
        {/* AULA 66: Conectando o input à função dedicada handleName */}
        <div>
          <label htmlFor="name">Nome:</label>
          <input
            type="text"
            id="name"
            name="name"
            placeholder="Digite o seu nome"
            onChange={handleName}
          />
        </div>

        {/* AULA 67: Conectando o input via State Inline com Arrow Function (e) => setEmail(e.target.value) */}
        <label>
          <span>E-mail:</span>
          <input
            type="email"
            name="email"
            placeholder="Digite o seu e-mail"
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>

        <input type="submit" value="Enviar" />
      </form>
    </div>
  );
}

export default MyForm;
```

### 2.4 Tabela Comparativa: Função Handler Dedicada vs. State Inline no `onChange`

| Característica | Função Handler Dedicada (`onChange={handleName}` — Aula 66) | Alteração de State Inline (`onChange={(e) => setEmail(e.target.value)}` — Aula 67) |
| :--- | :--- | :--- |
| **Volume de Código** | Mais verboso (exige declarar uma função por input antes do `return`) | Extremamente enxuto e direto no próprio JSX |
| **Flexibilidade para Regras Extras** | **Alta:** Permite validar, aplicar máscaras ou logar antes de atualizar o state | **Baixa:** Deve conter apenas a chamada `setState(e.target.value)` |
| **Leitura de `e.target.value`** | O objeto `e` chega automaticamente como 1º parâmetro de `handleName(e)` | O objeto `e` é capturado nos parênteses da Arrow Function `(e) => ...` |
| **Recomendação Prática** | Campos com máscara (CPF, CEP, Moeda) ou validação instantânea | Campos diretos de texto, e-mail, textarea e select simples |

---

<span class="anchor-h2" id="react5-envio-form"></span>
## 3. Envio de Formulário (`onSubmit`) e `e.preventDefault()` (Aula 68)

Com os dados de `name` e `email` devidamente atualizados no `useState` a cada tecla digitada, o próximo passo é interceptar o momento em que o usuário clica no botão **"Enviar"** (ou pressiona a tecla **`Enter`** no teclado) para validar os dados e enviá-los para o servidor (API).

### 3.1 Por Que o Evento `onSubmit` Fica na Tag `<form>` (e NÃO um `onClick` no Botão Submit)?

Um erro comum de iniciantes é ignorar a tag `<form>` e colocar `onClick={handleSubmit}` diretamente no botão `<button>Enviar</button>`. **Por que o padrão profissional exige `<form onSubmit={handleSubmit}>`?**
1. **Suporte Nativo à Tecla `Enter`:** Quando o evento `onSubmit` está na tag `<form>` e o botão é do tipo `submit` (`<input type="submit" value="Enviar" />` ou `<button type="submit">`), o usuário pode digitar o e-mail e simplesmente **apertar `Enter` no teclado** para enviar o formulário — comportamento que se perde quando você usa apenas `onClick` em um botão comum.
2. **Validação Nativa do Navegador:** Atributos HTML5 como `required`, `type="email"` e `minLength` só são verificados automaticamente pelo navegador antes de disparar o evento `onSubmit` da tag `<form>`.

### 3.2 O Papel Indispensável do `e.preventDefault()` em uma SPA React

Se você criar `const handleSubmit = (e) => { console.log(name, email); }` sem mais nada e clicar em **"Enviar"**, verá que o console pisca por uma fração de segundo, **a página inteira do navegador recarrega** e tudo o que você digitou desaparece!

**Por que isso acontece e como o `e.preventDefault()` resolve?**
- O comportamento padrão do HTML desde a década de 1990 ao submeter um `<form>` é fazer uma requisição de navegação tradicional e **recarregar a página inteira (*Full Page Reload*)**.
- Em uma **Single Page Application (SPA)** em React, recarregar a página destrói toda a memória JavaScript do navegador, reiniciando todos os `useState` do zero e interrompendo qualquer chamada assíncrona (`fetch` / `axios`) para sua API!
- Ao chamar **`e.preventDefault()`** na **primeira linha** do `handleSubmit(e)`, você ordena ao navegador: *"Cancele o recarregamento padrão da página! Deixe que o React conduza a validação e o envio dos dados via JavaScript sem sair da tela."*

### 3.3 Código Prático Comentado: Interceptando o Submit com `e.preventDefault()` (Aula 68)

```jsx
// Arquivo: src/components/MyForm.jsx (Aula 68 — Envio de Formulário)
import { useState } from 'react';
import './MyForm.css';

function MyForm() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');

  const handleName = (e) => {
    setName(e.target.value);
  };

  // AULA 68: Função que intercepta o envio do formulário
  const handleSubmit = (e) => {
    // 1. OBRIGATÓRIO: Impede que o navegador recarregue a página!
    e.preventDefault();

    // 2. A partir daqui temos controle total: validar dados e enviar para a API (fetch/axios)
    console.log('Enviando o formulário sem recarregar a SPA...');
    console.log('Nome:', name, '| E-mail:', email);
  };

  return (
    <div>
      {/* O evento onSubmit é atrelado diretamente à tag <form> */}
      <form onSubmit={handleSubmit}>
        <div>
          <label htmlFor="name">Nome:</label>
          <input
            type="text"
            id="name"
            name="name"
            placeholder="Digite o seu nome"
            onChange={handleName}
          />
        </div>

        <label>
          <span>E-mail:</span>
          <input
            type="email"
            name="email"
            placeholder="Digite o seu e-mail"
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>

        {/* Botão de tipo submit aciona automaticamente o onSubmit do <form> no clique ou no Enter */}
        <input type="submit" value="Enviar" />
      </form>
    </div>
  );
}

export default MyForm;
```

<div class="callout-alerta">
  <p><strong>⚠️ Armadilha Clássica em Formulários:</strong> Todo <code>&lt;button&gt;</code> colocado dentro de uma tag <code>&lt;form&gt;</code> que não especifique o atributo <code>type</code> assume por padrão do HTML o comportamento <strong><code>type="submit"</code></strong>! Se você tiver um botão secundário dentro do formulário (como <em>"Limpar Filtros"</em> ou <em>"Mostrar Senha"</em>) e esquecer de declarar <strong><code>&lt;button type="button"&gt;</code></strong>, clicar nele disparará o <code>onSubmit</code> do formulário por engano!</p>
</div>

---

<span class="anchor-h2" id="react5-controlled-reset"></span>
## 4. Controlled Inputs (Two-Way Binding) e Reset de Formulários (Aulas 69 e 70)

Se olharmos com atenção para o nosso formulário até a Aula 68, descobriremos uma falha importante: o fluxo de dados está funcionando apenas em **mão única (do Input do DOM $\rightarrow$ para o `useState`)**. Se o estado `name` já começar com um valor inicial (por exemplo, ao abrir a tela de *"Editar Perfil"* de um usuário que já existe no banco) ou se tentarmos limpar o estado fazendo `setName('')` após o envio, **a caixa de texto do `<input>` na tela não reflete o valor do `useState`**!

Para que o React tenha **100% de domínio** sobre o que aparece escrito dentro da caixa de texto, precisamos transformar nossos campos em **Controlled Inputs (Componentes Controlados)**.

### 4.1 O que são Controlled Inputs e Como Funciona o Ciclo `value` + `onChange`? (Aula 69)

Um **Controlled Input** é um elemento de formulário cujo valor exibido na tela é controlado exclusivamente pelo estado do React, tornando o `useState` a **"Fonte Única da Verdade" (*Single Source of Truth*)**.

Para transformar qualquer `<input>` em um Controlled Input, basta adicionar o atributo **`value={estado}`** apontando para a mesma variável do `useState` que o `onChange` atualiza:

```jsx
<input
  type="text"
  name="name"
  value={name}                              // 1. State -> Input (O React dita o que aparece escrito na caixa)
  onChange={(e) => setName(e.target.value)} // 2. Input -> State (A digitação atualiza o state no React)
/>
```

#### Caso de Uso Real da Aula 69: Formulário de Edição Pré-Preenchido via Props (`user`)
Imagine que o `App.jsx` buscou no banco de dados os dados do usuário logado (`user = { name: "Josias", email: "josias@gmail.com" }`) e passou esse objeto como prop para `<MyForm user={user} />` para que o usuário possa editar seu cadastro:
1. No `useState`, inicializamos com uma verificação condicional:
   ```jsx
   const [name, setName] = useState(user ? user.name : '');
   const [email, setEmail] = useState(user ? user.email : '');
   ```
2. Graças ao atributo **`value={name}`** e **`value={email}`** nos inputs, no exato instante em que a página abre, as caixas de texto já aparecem **automaticamente preenchidas** com `"Josias"` e `"josias@gmail.com"`, prontas para serem editadas!

### 4.2 Limpando Formulários Após o Envio (Reset — Aula 70)

Outra grande vantagem dos **Controlled Inputs** aparece no momento em que o usuário termina de enviar o formulário (`handleSubmit`):
- Como o texto visível dentro de cada `<input>` está amarrado a `value={name}` e `value={email}`, para **esvaziar completamente todas as caixas do formulário na tela**, basta resetar os estados para uma string vazia `''` no final da função `handleSubmit`:
  ```jsx
  // Aula 70: Limpando o formulário instantaneamente após o envio
  setName('');
  setEmail('');
  ```
- O React re-renderiza o componente com `name = ""` e `email = ""`, e os inputs ficam limpos na hora, prontos para um novo cadastro!

### 4.3 Tabela Comparativa: Uncontrolled Input vs. Controlled Input

| Critério Técnico | Uncontrolled Input (Sem `value={state}`) | Controlled Input (`value={state}` + `onChange` — Padrão React) |
| :--- | :--- | :--- |
| **Quem guarda o valor real do campo?** | O próprio nó DOM do navegador | O **Estado (`useState`)** do componente React (*Single Source of Truth*) |
| **Carregar dados para Edição (`user.name`)** | Não preenche se o state mudar depois | **Automático:** Qualquer valor no `useState` aparece imediatamente na caixa |
| **Limpar o campo após o Submit (`setName('')`)** | **Não limpa a tela** (o texto antigo continua escrito no DOM!) | **Limpa a tela instantaneamente** ao fazer `setName('')` |
| **Máscaras e Formatação ao Digitar** | Difícil (exige manipulação manual do DOM) | **Trivial:** `setCpf(aplicarMascara(e.target.value))` reflete na hora no input |

<div class="callout-alerta">
  <p><strong>⚠️ Duas Armadilhas Clássicas com Controlled Inputs no Console do React:</strong></p>
  <ol>
    <li><strong>Erro <code>A component is changing an uncontrolled input to be controlled</code>:</strong> Acontece quando você inicializa o estado vazio sem passar string vazia — ex: <code>useState()</code> (que vale <code>undefined</code>) ou <code>useState(null)</code> — e passa <code>value={name}</code>. Para o React, <code>value={undefined}</code> significa "input não controlado"; quando o usuário digita a 1ª letra e <code>name</code> vira string, o React reclama da mudança! <strong>Regra de Ouro: Sempre inicialize states de texto com string vazia <code>''</code>: <code>useState(user ? user.name : '')</code>.</strong></li>
    <li><strong>Caixa de texto congelada (o usuário digita no teclado e nenhuma letra aparece):</strong> Acontece quando você coloca <code>value={name}</code> no <code>&lt;input&gt;</code>, mas esquece de colocar o <code>onChange</code>! Sem o <code>onChange</code> atualizando o state, o React trava o input no valor atual de <code>name</code>.</li>
  </ol>
</div>

---

<span class="anchor-h2" id="react5-textarea-select"></span>
## 5. Tags `Textarea` e `Select` Controladas no React (Aulas 71 e 72)

No HTML tradicional, os elementos `<input>`, `<textarea>` e `<select>` possuíam sintaxes diferentes entre si para definir seus valores iniciais. O React unificou e simplificou todas as três tags para funcionarem **exatamente sob o mesmo padrão de Controlled Input (`value={state}` + `onChange`)**!

### 5.1 A Tag `<textarea>` no React (Textos Multilinhas — Aula 71)

- **No HTML Clássico:** O texto de uma `<textarea>` era colocado como conteúdo filho no meio da tag de abertura e fechamento: `<textarea>Texto inicial aqui</textarea>`.
- **No React (JSX):** A `<textarea>` funciona exatamente igual a um `<input type="text" />`! Você controla seu conteúdo através dos atributos **`value={bio}`** e **`onChange={(e) => setBio(e.target.value)}`**:

```jsx
// Aula 71: Tag <textarea> controlada por state no React
const [bio, setBio] = useState(user ? user.bio : '');

<label>
  <span>Bio:</span>
  <textarea
    name="bio"
    placeholder="Descrição do usuário"
    onChange={(e) => setBio(e.target.value)}
    value={bio}
  ></textarea>
</label>
```

### 5.2 A Tag `<select>` no React (Listas Suspensas / Dropdowns — Aula 72)

- **No HTML Clássico:** Para deixar uma opção pré-selecionada em um `<select>`, você precisava adicionar o atributo `selected` na tag filha `<option value="admin" selected>Administrador</option>`.
- **No React (JSX):** **Nunca utilizamos o atributo `selected` nas tags `<option>`!** Em vez disso, colocamos o atributo **`value={role}`** e o evento **`onChange={(e) => setRole(e.target.value)}`** diretamente na tag pai **`<select>`**. O React compara automaticamente o valor de `role` com o `value` de cada `<option>` filha e marca a opção correspondente como ativa!

```jsx
// Aula 72: Tag <select> controlada pela prop value={role} na tag pai <select>
const [role, setRole] = useState(user ? user.role : 'user');

<label>
  <span>Função no sistema:</span>
  <select
    name="role"
    onChange={(e) => setRole(e.target.value)}
    value={role}
  >
    <option value="user">Usuário</option>
    <option value="editor">Editor</option>
    <option value="admin">Administrador</option>
  </select>
</label>
```

### 5.3 Tabela Comparativa: Formulários no HTML Clássico vs. Formulários Controlados no React

| Elemento de Formulário | Como Define o Valor no HTML Clássico | Como Define o Valor Controlado no React (JSX) |
| :--- | :--- | :--- |
| **`<input type="text" />`** | `<input value="Texto">` | `<input value={name} onChange={(e) => setName(e.target.value)} />` |
| **`<textarea>`** | `<textarea>Texto</textarea>` *(filho interno)* | `<textarea value={bio} onChange={(e) => setBio(e.target.value)} />` |
| **`<select>`** | `<option value="adm" selected>` *(na filha)* | `<select value={role} onChange={(e) => setRole(e.target.value)}>` *(na tag pai!)* |

---

<span class="anchor-h2" id="react5-lab"></span>
## 6. Prática Guiada & Desafio: Formulário Completo de Cadastro e Edição (Aula 73) (`#react5-lab`)

Para consolidar 100% da **Seção 5 (Aulas 63 a 73)**, vamos reunir toda a evolução construída ao longo do módulo no projeto completo do componente **`MyForm.jsx`**, preparado tanto para **novo cadastro** quanto para **edição pré-preenchida via prop `user`**, com `<input>`, `<textarea>`, `<select>`, interceptação de envio (`e.preventDefault()`) e limpeza automática de todos os campos (*reset*).

### 6.1 Passo 1: Estilização Completa do Formulário (`src/components/MyForm.css`)

```css
/* Arquivo: src/components/MyForm.css (Aulas 63 a 73) */
.form-card {
  width: 500px;
  max-width: 100%;
  margin: 24px auto;
  padding: 28px;
  text-align: left;
  background-color: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  box-shadow: 0 4px 14px rgba(15, 23, 42, 0.06);
}

.form-card label {
  display: block;
  font-weight: 600;
  color: #334155;
  margin-bottom: 6px;
}

.form-card input[type="text"],
.form-card input[type="email"],
.form-card textarea,
.form-card select {
  display: block;
  width: 100%;
  margin-top: 8px;
  margin-bottom: 18px;
  padding: 10px 12px;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
  font-size: 0.95rem;
  font-family: inherit;
  background-color: #f8fafc;
}

.form-card textarea {
  min-height: 96px;
  resize: vertical;
}

.form-card input[type="submit"] {
  display: block;
  width: 100%;
  padding: 12px;
  background-color: #2563eb;
  color: #ffffff;
  font-size: 1rem;
  font-weight: bold;
  border: none;
  border-radius: 6px;
  cursor: pointer;
  transition: background-color 0.2s ease;
}

.form-card input[type="submit"]:hover {
  background-color: #1d4ed8;
}
```

### 6.2 Passo 2: O Componente `MyForm.jsx` Completo e Comentado

```jsx
// Arquivo: src/components/MyForm.jsx (Implementação Completa — Aulas 63 a 73)
import { useState } from 'react';
import './MyForm.css';

function MyForm({ user }) {
  // 1. Controlled Inputs inicializados com os dados da prop `user` (caso seja Edição)
  //    ou com string vazia '' (caso seja um Novo Cadastro) — Aula 69
  const [name, setName] = useState(user ? user.name : '');
  const [email, setEmail] = useState(user ? user.email : '');
  const [bio, setBio] = useState(user ? user.bio : '');
  const [role, setRole] = useState(user ? user.role : 'user');

  // 2. Handler dedicado para o campo Nome — Aula 66
  const handleName = (e) => {
    setName(e.target.value);
  };

  // 3. Handler de envio do formulário — Aulas 68 e 70
  const handleSubmit = (e) => {
    // Impede o reload padrão da página HTML
    e.preventDefault();

    console.log('--- Formulário Submetido com Sucesso! ---');
    console.log('Nome:', name);
    console.log('E-mail:', email);
    console.log('Biografia:', bio);
    console.log('Função no Sistema:', role);

    // 4. Reset do Formulário (Aula 70):
    // Como todos os campos têm value={state}, zerar os states limpa a tela instantaneamente!
    setName('');
    setEmail('');
    setBio('');
    setRole('user');
  };

  return (
    <div>
      {/* Aula 63 e 68: Tag <form> conectada ao onSubmit */}
      <form className="form-card" onSubmit={handleSubmit}>
        {/* Aula 64, 66 e 69: Label com htmlFor + Handler dedicado + Controlled Input */}
        <div>
          <label htmlFor="name">Nome:</label>
          <input
            type="text"
            id="name"
            name="name"
            placeholder="Digite o seu nome"
            onChange={handleName}
            value={name}
          />
        </div>

        {/* Aula 65, 67 e 69: Label envolvendo o input + State Inline + Controlled Input */}
        <label>
          <span>E-mail:</span>
          <input
            type="email"
            name="email"
            placeholder="Digite o seu e-mail"
            onChange={(e) => setEmail(e.target.value)}
            value={email}
          />
        </label>

        {/* Aula 71: Tag <textarea> controlada por value={bio} e onChange */}
        <label>
          <span>Bio:</span>
          <textarea
            name="bio"
            placeholder="Descrição e experiência do usuário"
            onChange={(e) => setBio(e.target.value)}
            value={bio}
          ></textarea>
        </label>

        {/* Aula 72: Tag <select> controlada por value={role} na tag pai <select> */}
        <label>
          <span>Função no sistema:</span>
          <select
            name="role"
            onChange={(e) => setRole(e.target.value)}
            value={role}
          >
            <option value="user">Usuário</option>
            <option value="editor">Editor</option>
            <option value="admin">Administrador</option>
          </select>
        </label>

        <input type="submit" value="Enviar Cadastro" />
      </form>
    </div>
  );
}

export default MyForm;
```

### 6.3 Passo 3: Testando o Preenchimento Automático de Edição no `App.jsx`

```jsx
// Arquivo: src/App.jsx
import MyForm from './components/MyForm';
import './App.css';

function App() {
  return (
    <div className="App">
      <h1>Formulários Controlados em React (Seção 5)</h1>

      {/* Passamos o objeto `user` simulando um registro carregado do banco para edição */}
      <MyForm
        user={{
          name: 'Josias',
          email: 'josias@gmail.com',
          bio: 'Sou um advogado especialista em Direito Digital',
          role: 'admin',
        }}
      />
    </div>
  );
}

export default App;
```

<div class="callout-dica">
  <p><strong>🎯 Checklist de Autoavaliação do Módulo 5 (Conclusão da Seção — Aula 73):</strong></p>
  <ul>
    <li>Você sabe a diferença entre vincular uma label com <code>htmlFor="id"</code> (Aula 64) e envolver o input diretamente dentro de <code>&lt;label&gt;...&lt;/label&gt;</code> (Aula 65)?</li>
    <li>Você sabe quando criar uma função separada <code>handleName(e)</code> (Aula 66) e quando atualizar o state inline <code>onChange={(e) =&gt; setEmail(e.target.value)}</code> (Aula 67)?</li>
    <li>Você nunca esquece de colocar <code>e.preventDefault()</code> na primeira linha do <code>handleSubmit(e)</code> (Aula 68)?</li>
    <li>Você entende por que o atributo <code>value={state}</code> (Controlled Input — Aula 69) é o que permite tanto pré-preencher formulários de edição quanto limpar todas as caixas na tela fazendo <code>setName('')</code> (Aula 70)?</li>
    <li>Você domina o uso de <code>value</code> + <code>onChange</code> nas tags <code>&lt;textarea&gt;</code> (Aula 71) e <code>&lt;select&gt;</code> (Aula 72)?</li>
  </ul>
</div>

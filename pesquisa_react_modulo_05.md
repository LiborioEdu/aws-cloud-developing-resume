# Dossiê de Documentação Oficial para Estudo — React Frontend: Módulo 5 (Seção 5 — Formulários com React, Aulas 63 a 73)

> **Escopo do Documento:** Pesquisa completa de documentação oficial (`react.dev` — `<input>`, `<textarea>`, `<select>`, Controlled vs. Uncontrolled Components e `SyntheticEvent`), padrões de código de produção, comparativos arquiteturais, armadilhas (*pitfalls*) e implementação completa do laboratório guiado (`MyForm.jsx` + `MyForm.css`) para a **Seção 5: Formulários com React (Aulas 63 a 73)** da nota `"Curso react"`.
> **Continuidade:** Dá sequência direta ao Módulo 4 (`pesquisa_react_modulo_04.md` — React e CSS).

---

## 1. Mapa de Referências da Documentação Oficial (`react.dev`)

| Tópico do Módulo 5 (Aulas 63–73) | Página Oficial na Documentação | URL Oficial |
| :--- | :--- | :--- |
| **Aulas 64–69:** `<input>` Controlado, `onChange` e `value` | React Docs — `<input>` Built-in Component (Controlling an input with a state variable) | `https://react.dev/reference/react-dom/components/input` |
| **Aula 68:** Envio de Formulário (`<form onSubmit>` e `e.preventDefault()`) | React Docs — Responding to Events (Preventing default behavior) | `https://react.dev/learn/responding-to-events#preventing-default-behavior` |
| **Aula 71:** Tag `<textarea>` Controlada no React | React Docs — `<textarea>` Built-in Component | `https://react.dev/reference/react-dom/components/textarea` |
| **Aula 72:** Tag `<select>` Controlada no React (`value` no `<select>`) | React Docs — `<select>` Built-in Component | `https://react.dev/reference/react-dom/components/select` |
| **Aulas 69–70:** Single Source of Truth & Reset de Estado | React Docs — Sharing State & Reacting to Input with State | `https://react.dev/learn/reacting-to-input-with-state` |

---

## 2. Criando Formulários em React e os 2 Padrões de `<label>` (Aulas 63 a 65)

### 2.1 Fundamento Técnico: Acessibilidade e Semântica em Formulários JSX
Em qualquer aplicação web profissional, todo campo de formulário (`<input>`, `<textarea>`, `<select>`) **deve** estar associado a uma tag `<label>`. Isso garante duas coisas:
1. **Acessibilidade (Leitores de Tela / WCAG):** Tecnologias assistivas anunciam o rótulo do campo quando o usuário foca no input via teclado (`Tab`).
2. **Área de Clique Expandida (UX):** Clicar sobre o texto da `<label>` foca automaticamente o cursor dentro do `<input>`.

No React (JSX), existem **duas maneiras** de associar `<label>` e `<input>`:

#### Padrão 1 (Aula 64): `<label htmlFor="...">` separado do `<input id="...">`
- Como a palavra `for` é reservada em JavaScript (para loops `for (let i = 0; ...)`), o JSX substitui o atributo HTML `for` por **`htmlFor`**:
  ```jsx
  <div>
    <label htmlFor="name">Nome:</label>
    <input id="name" type="text" name="name" placeholder="Digite o seu nome" />
  </div>
  ```
- **Desvantagem em componentes reutilizados:** Se o mesmo componente de formulário for renderizado duas vezes na mesma página, haverá dois inputs com `id="name"` duplicados no DOM (a menos que você gere IDs dinâmicos com o hook `useId()`).

#### Padrão 2 (Aula 65 — Recomendado): `<label>` envolvendo o `<input>` (Implicit Label Wrapping)
- Quando colocamos a tag `<input>` **dentro** da tag `<label>` (junto com um `<span>` para o texto do rótulo), o navegador associa ambos automaticamente pela hierarquia DOM, **sem precisar de `htmlFor` nem de `id`**:
  ```jsx
  <label>
    <span>E-mail:</span>
    <input type="email" name="email" placeholder="Digite o seu e-mail" />
  </label>
  ```
- **Vantagens:** Código mais limpo, zero risco de colisão de atributos `id` no DOM e estilização facilitada (basta aplicar `display: flex; flex-direction: column;` ou `display: block;` na `<label>`).

---

## 3. Gerenciamento de Dados de Input (`useState` + `onChange`) e State Inline (Aulas 66 e 67)

### 3.1 Fundamento Técnico: O `SyntheticEvent` e o Evento `onChange` do React
- Em HTML/DOM nativo, o evento `onchange` de um input de texto só dispara quando o usuário **sai do campo** (*blur*).
- No React, o evento **`onChange`** comporta-se como o evento `oninput` nativo: ele dispara **a cada tecla digitada** (ou colada), entregando um objeto `SyntheticBaseEvent` (`e`) onde **`e.target.value`** contém a string atualizada do campo naquele exato instante.

### 3.2 Função Handler Dedicada (Aula 66) vs. Alteração de State Inline (Aula 67)
Podemos capturar o valor digitado de duas formas equivalentes:

| Abordagem | Sintaxe no JSX | Quando Utilizar em Produção |
| :--- | :--- | :--- |
| **1. Handler Dedicado (Aula 66)** | `onChange={handleName}` com `const handleName = (e) => setName(e.target.value)` | Quando você precisa executar **lógica adicional** além de salvar no state: aplicar máscara de CEP/CPF, limpar mensagem de erro ao digitar, sanitizar espaços ou disparar validação. |
| **2. State Inline (Aula 67)** | `onChange={(e) => setEmail(e.target.value)}` | Quando a **única responsabilidade** é transferir `e.target.value` diretamente para a função `setState`, mantendo o componente conciso. |

```jsx
// Exemplo comparativo das Aulas 66 e 67
import { useState } from 'react';

export function InputHandlingDemo() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');

  // Aula 66: Função dedicada (permite adicionar logs, sanitização ou máscaras antes do setState)
  const handleName = (e) => {
    setName(e.target.value);
  };

  return (
    <form>
      {/* Aula 64 + 66: htmlFor + Handler dedicado */}
      <div>
        <label htmlFor="name">Nome:</label>
        <input
          id="name"
          type="text"
          name="name"
          placeholder="Digite o seu nome"
          onChange={handleName}
        />
      </div>

      {/* Aula 65 + 67: Label envolvendo input + State Inline */}
      <label>
        <span>E-mail:</span>
        <input
          type="email"
          name="email"
          placeholder="Digite o seu e-mail"
          onChange={(e) => setEmail(e.target.value)}
        />
      </label>
    </form>
  );
}
```

---

## 4. Envio de Formulário (`onSubmit` e `e.preventDefault()`) (Aula 68)

### 4.1 Por Que o Evento Fica no `<form onSubmit={...}>` e Por Que `e.preventDefault()` é Obrigatório?
1. **Fluxo Nativo do HTML vs. SPA React:**
   - O comportamento padrão de um `<form>` criado nos anos 1990 é serializar os inputs na URL (`GET ?name=...`) ou no corpo HTTP e **recarregar a página inteira** (*Full Page Reload*).
   - Em uma Single-Page Application (SPA) React, recarregar a página **reinicia a memória JavaScript do navegador e apaga todos os `useState` da aplicação**.
   - Por isso, a primeira linha de todo `handleSubmit(e)` no React é obrigatoriamente:
     ```jsx
     const handleSubmit = (e) => {
       e.preventDefault(); // Interrompe o reload nativo do navegador!
       console.log('Enviando dados via AJAX/Fetch:', { name, email });
     };
     ```
2. **Por que usar `<form onSubmit={handleSubmit}>` em vez de `<button onClick={handleSubmit}>`?**
   - Quando você usa `<form onSubmit={handleSubmit}>` com um `<input type="submit" value="Enviar" />` (ou `<button type="submit">`), o formulário é submetido automaticamente quando o usuário **pressiona a tecla `Enter`** dentro de qualquer `<input>`, além de acionar validações HTML5 nativas (`required`, `type="email"`, `minLength`).

---

## 5. Controlled Inputs (`value={state}`) e Reset de Formulários (Aulas 69 e 70)

### 5.1 O Que é um Controlled Input (Componente Controlado — Aula 69)?
Até a Aula 68, quando o usuário digitava no `<input onChange={...} />`, o dado ia apenas em uma direção: **DOM → State do React**. O `<input>` ainda guardava seu próprio estado interno no DOM (Uncontrolled Input).
Quando adicionamos a propriedade **`value={name}`** ao `<input>`, fechamos o ciclo (**Two-Way Data Binding Declarativo**):

```
   ┌────────────────────────────────────────────────────────────┐
   │                1. O React renderiza o input                │
   │                  com o valor atual do state:               │
   │                    <input value={name} />                  │
   └─────────────────────────────┬──────────────────────────────┘
                                 │
                                 ▼
   ┌────────────────────────────────────────────────────────────┐
   │        2. O usuário digita uma letra ("E") no input        │
   │           O evento onChange dispara passando "E"           │
   └─────────────────────────────┬──────────────────────────────┘
                                 │
                                 ▼
   ┌────────────────────────────────────────────────────────────┐
   │      3. setName("E") atualiza a memória do useState        │
   │         e agenda um novo render com value="E"              │
   └────────────────────────────────────────────────────────────┘
```

### 5.2 Por Que Controlled Inputs São Indispensáveis em Produção?
1. **Preenchimento Automático em Formulários de Edição (Aula 69):**
   - Imagine a tela *"Editar Meu Perfil"*. O componente `<MyForm user={{ name: "Josias", email: "josias@gmail.com" }} />` recebe os dados atuais do usuário vindos do banco/API via `props`.
   - Ao inicializar `const [name, setName] = useState(user ? user.name : "")` e vincular `value={name}` no `<input>`, o campo já aparece preenchido na tela assim que o componente monta!
2. **Reset Instantâneo de Formulário Após o Envio (Aula 70):**
   - Sem `value={name}`, fazer `setName("")` limpa a variável em memória, mas o texto antigo **continua escrito dentro da caixa do `<input>` na tela**!
   - Com `value={name}` (Controlled Input), basta chamar `setName("")` e `setEmail("")` no final do `handleSubmit` para que todas as caixas de texto na tela fiquem limpas instantaneamente.
3. **Formatação e Máscaras em Tempo Real:**
   - Permite transformar o valor antes de exibi-lo (ex.: `setCpf(formatarMascaraCpf(e.target.value))` ou `setCoupon(e.target.value.toUpperCase())`).

---

## 6. As Tags `<textarea>` e `<select>` no React (Aulas 71 e 72)

### 6.1 Tag `<textarea>` no React (Aula 71)
- **Diferença entre HTML Puro e React:**
  - No HTML clássico, o valor de uma `<textarea>` era definido pelo texto filho entre as tags: `<textarea>Texto inicial</textarea>`.
  - No React, para manter total consistência com os inputs comuns, a `<textarea>` utiliza exatamente a mesma dupla **`value={bio}`** e **`onChange={(e) => setBio(e.target.value)}`** (podendo inclusive ser escrita com fechamento curto ou sem filhos):
    ```jsx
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

### 6.2 Tag `<select>` no React (Aula 72)
- **Diferença entre HTML Puro e React:**
  - No HTML clássico, para deixar uma opção pré-selecionada, colocávamos o atributo booleano `selected` na tag filha `<option value="admin" selected>Administrador</option>`.
  - No React, **NUNCA usamos o atributo `selected` nas tags `<option>`** (o React emite um warning no console se você fizer isso). Em vez disso, passamos **`value={role}`** e **`onChange={(e) => setRole(e.target.value)}`** diretamente na tag pai **`<select>`**:
    ```jsx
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

---

## 7. Laboratório Prático Completo do Módulo 5 (`MyForm.jsx`, `MyForm.css` e `App.jsx` — Aulas 63 a 73)

Este código consolida todas as aulas da Seção 5 (criação, `htmlFor` vs. label wrapping, handler dedicado vs. state inline, `onSubmit` com `e.preventDefault()`, Controlled Inputs com suporte a edição via `user` prop, `<textarea>`, `<select>` e reset completo pós-envio):

```css
/* src/components/MyForm.css (Aulas 63 a 73) */
.my-form {
  width: 500px;
  max-width: 100%;
  margin: 0 auto;
  text-align: left;
  background-color: #ffffff;
  padding: 24px;
  border-radius: 8px;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.08);
}

.my-form input,
.my-form textarea,
.my-form select {
  display: block;
  width: 100%;
  margin-top: 8px;
  margin-bottom: 16px;
  padding: 10px 12px;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
  font-size: 1rem;
  font-family: inherit;
}

.my-form textarea {
  min-height: 90px;
  resize: vertical;
}

.my-form input[type="submit"] {
  background-color: #2563eb;
  color: #ffffff;
  font-weight: bold;
  border: none;
  cursor: pointer;
  transition: background-color 0.2s ease;
}

.my-form input[type="submit"]:hover {
  background-color: #1d4ed8;
}
```

```jsx
// src/components/MyForm.jsx (Implementação Completa das Aulas 63 a 73)
import { useState } from 'react';
import './MyForm.css';

export function MyForm({ user }) {
  // Aula 66 & 69: Gerenciamento de dados + Inicialização controlada para Edição (com fallback '')
  const [name, setName] = useState(user ? user.name : '');
  const [email, setEmail] = useState(user ? user.email : '');
  const [bio, setBio] = useState(user ? user.bio : '');
  const [role, setRole] = useState(user ? user.role : 'user');

  // Aula 66: Handler dedicado para o campo Nome
  const handleName = (e) => {
    setName(e.target.value);
  };

  // Aula 68 & 70: Envio do formulário com preventDefault() + Limpeza (Reset) dos Controlled Inputs
  const handleSubmit = (e) => {
    e.preventDefault();
    console.log('Enviando o formulário...');
    console.log({ name, email, bio, role });

    // Validação → Envio para API...

    // Aula 70: Limpar (resetar) o formulário após o envio
    setName('');
    setEmail('');
    setBio('');
    setRole('user');
  };

  return (
    <div>
      {/* Aula 63 & 68: Criação do form e vínculo do onSubmit */}
      <form className="my-form" onSubmit={handleSubmit}>
        {/* Aula 64 & 69: Label com htmlFor + Controlled Input (value={name}) */}
        <div>
          <label htmlFor="name">Nome:</label>
          <input
            id="name"
            type="text"
            name="name"
            placeholder="Digite o seu nome"
            onChange={handleName}
            value={name}
          />
        </div>

        {/* Aula 65, 67 & 69: Label envolvendo input + State Inline + Controlled Input */}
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

        {/* Aula 71: Tag <textarea> controlada por value e onChange */}
        <label>
          <span>Bio:</span>
          <textarea
            name="bio"
            placeholder="Descrição do usuário"
            onChange={(e) => setBio(e.target.value)}
            value={bio}
          ></textarea>
        </label>

        {/* Aula 72: Tag <select> controlada por value={role} na tag <select> */}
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

        <input type="submit" value="Enviar" />
      </form>
    </div>
  );
}
```

```jsx
// src/App.jsx — Passando a prop `user` para testar o preenchimento automático de Edição (Aula 69)
import { MyForm } from './components/MyForm';

export default function App() {
  return (
    <div className="App">
      <h2>Forms em React</h2>
      <MyForm
        user={{
          name: 'Josias',
          email: 'josias@gmail.com',
          bio: 'Sou um advogado',
          role: 'admin',
        }}
      />
    </div>
  );
}
```

---

## 8. Resumo de Armadilhas (Checklist de Revisão para o Módulo 5)

| # | Armadilha Comum (Bug) | Por Que Acontece | Correção Recomendada |
| :--- | :--- | :--- | :--- |
| **1** | Warning: `A component is changing an uncontrolled input to be controlled` | O state foi inicializado como `useState()` (`undefined`) ou `useState(null)` e depois mudou para string `"texto"` | Inicializar todo state de input textual sempre com string vazia `""`: `useState(user?.name ?? '')` |
| **2** | Input travado/congelado (usuário digita e nenhuma letra aparece) | Foi colocado `value={name}` no `<input>` sem declarar `onChange` (ou passando valor fixo) | Todo Controlled Input com `value={state}` precisa de `onChange={(e) => setState(e.target.value)}` (ou `readOnly` se for apenas leitura) |
| **3** | A página pisca, recarrega e todos os states somem ao clicar em "Enviar" | Faltou chamar `e.preventDefault()` no início da função `handleSubmit(e)` | Iniciar todo handler de `onSubmit` com `e.preventDefault()` |
| **4** | `setName('')` roda no submit, mas o texto continua visível dentro do input | Faltou vincular o atributo `value={name}` na tag `<input />` (o input estava Uncontrolled) | Adicionar `value={name}`, `value={email}`, `value={bio}`, `value={role}` em todos os campos |
| **5** | Usar `<option selected>` dentro do `<select>` | O React controla a seleção exclusivamente pela propriedade `value` na tag pai `<select>` | Remover `selected` da `<option>` e colocar `value={role}` no `<select>` |

# React Frontend — Módulo 6 (`react-modulo-6`): 6. Projeto Secret Word — Máquina de Estados, `useRef` e Efeitos Reativos (Seção 6 — Aulas 74 a 89)

> **Referência de Formatação para o Antigravity Design:** Este documento segue exatamente o padrão didático de **documentação para estudo** estabelecido em `modules/react-modulo-01.html` e `modules/react-modulo-02.html`, contendo o identificador de módulo `react-modulo-6`, as 6 âncoras oficiais (`#react6-arquitetura-stages`, `#react6-sorteio-palavras`, `#react6-componente-game`, `#react6-useref-validacao`, `#react6-vitoria-derrota`, `#react6-lab`), explicações conceituais profundas, tabelas comparativas, blocos de código CSS/JSX comentados e callouts `.callout-alerta` e `.callout-dica`.

---

<span class="anchor" id="react-modulo-6"></span>
# 6. Projeto Secret Word — Máquina de Estados, `useRef` e Efeitos Reativos

---

<span class="anchor-h2" id="react6-arquitetura-stages"></span>
## 1. Arquitetura do Jogo e Máquina de Estágios (Aulas 74 a 79)

O **Projeto Secret Word** (inspirado nos clássicos jogos de adivinhação de palavras como *Roda a Roda* e *Jogo da Forca*) é o primeiro grande marco prático da nossa trilha React Frontend. Ele foi desenhado para integrar em uma única aplicação real todos os fundamentos estudados nos Módulos 1 a 5 — **Componentização, Props, State Lift, Listas com `.map()`, Renderização Condicional, CSS e Controlled Inputs** — além de introduzir três novos Hooks fundamentais do React: **`useRef`**, **`useEffect`** e **`useCallback`**.

### 1.1 Visão Geral da Arquitetura: Elevação de Estado (State Lift) no `App.jsx`

Em um jogo dividido em três telas distintas — **Tela Inicial (`<StartScreen />`)**, **Tela de Partida (`<Game />`)** e **Tela de Fim de Jogo (`<GameOver />`)** — surge a primeira decisão de engenharia: *onde os estados da partida (pontuação, tentativas restantes, palavra sorteada e letras tentadas) devem morar?*

Se guardássemos a pontuação (`score`) dentro do componente `<Game />`, no momento em que o jogador perdesse todas as tentativas e o componente `<Game />` fosse desmontado para dar lugar ao `<GameOver />`, **a pontuação seria destruída junto com o componente!**

Por isso, aplicamos o padrão de **Elevação de Estado (*State Lift*)**:
- O componente raiz **`App.jsx`** atua como o **Orquestrador Central (State Owner)** de todo o jogo;
- Os componentes filhos (`<StartScreen />`, `<Game />` e `<GameOver />`) permanecem enxutos e focados na apresentação e captura de eventos, recebendo os dados e as funções de transição (`startGame`, `verifyLetter`, `retry`) via **Props**!

### 1.2 A Máquina de Estados Finita (`stages`) para Controle de Telas (Aulas 77 a 79)

Quando construímos fluxos multi-etapas dentro de uma mesma página (como um jogo, um quiz interativo ou um checkout em 3 passos) sem mudar a URL do navegador, controlamos qual tela está ativa através de uma **Máquina de Estados Finita (*Finite State Machine*)**:

```jsx
// Os 3 estágios possíveis do ciclo de vida do jogo (Aula 77)
const stages = [
  { id: 1, name: 'start' },
  { id: 2, name: 'game' },
  { id: 3, name: 'end' },
];
```

O estado `const [gameStage, setGameStage] = useState(stages[0].name)` inicia sempre em `'start'`. No retorno JSX do `App.jsx`, utilizamos a **renderização condicional com curto-circuito (`&&`)** para exibir exclusivamente o componente do estágio atual:

- Quando `gameStage === 'start'` $\rightarrow$ Renderiza `<StartScreen startGame={startGame} />`;
- Quando o jogador clica em *"Começar o jogo"*, a função `startGame()` muda o estado para `'game'` $\rightarrow$ `<StartScreen />` sai do DOM e `<Game />` entra;
- Quando as tentativas chegam a `0`, o jogo muda o estado para `'end'` $\rightarrow$ `<Game />` sai do DOM e `<GameOver retry={retry} score={score} />` exibe o placar final!

### 1.3 Estrutura de Arquivos, Dados (`words.js`) e Estilização Base (Aulas 75 e 76)

```text
secret-word/
└── src/
    ├── data/
    │   └── words.js                 # Dicionário de categorias e palavras secretas (Aula 75)
    ├── components/
    │   ├── StartScreen.jsx          # Tela 1: Boas-vindas e botão de início (Aula 76)
    │   ├── StartScreen.css
    │   ├── Game.jsx                 # Tela 2: Quadro da palavra, input de letra e placar (Aulas 81-84)
    │   ├── Game.css
    │   ├── GameOver.jsx             # Tela 3: Placar final e botão de reiniciar (Aula 86)
    │   └── GameOver.css
    ├── App.jsx                      # Máquina de estágios e estados globais da partida (Aulas 77-88)
    ├── App.css
    └── index.css                    # Gradiente azul escuro global e estilo padrão dos botões
```

```javascript
// 1. Arquivo: src/data/words.js (Aula 75 — Base de Categorias e Palavras)
export const wordsList = {
  carro: ['Motor', 'Porta', 'Capô', 'Pneu', 'Antena'],
  fruta: ['Banana', 'Maçã', 'Pêra', 'Mamão', 'Laranja'],
  corpo: ['Braço', 'Perna', 'Cérebro', 'Pescoço', 'Olhos'],
  computador: ['Mouse', 'Teclado', 'Monitor', 'Gabinete'],
  programação: ['Linguagem', 'Framework', 'JavaScript', 'React'],
  alimento: ['Arroz', 'Feijão', 'Carne', 'Leite', 'Ovo'],
};
```

```css
/* 2. Arquivo: src/index.css (Aula 75 — Identidade Visual Global do Secret Word) */
html,
body {
  height: 100%;
}

body {
  font-family: Helvetica, Arial, sans-serif;
  margin: 0;
  padding: 0;
  background: linear-gradient(
    180deg,
    rgba(9, 35, 175, 1) 0%,
    rgba(0, 0, 0, 1) 100%
  );
  color: #ffffff;
}

button {
  background: #1646a0;
  color: #ffffff;
  padding: 0 45px;
  border: 2px solid #ffffff;
  border-radius: 25px;
  height: 50px;
  text-transform: uppercase;
  font-weight: bold;
  font-size: 1.2em;
  cursor: pointer;
  transition: 0.4s;
}

button:hover {
  background-color: #0923af;
}
```

```jsx
// 3. Arquivo: src/components/StartScreen.jsx (Aula 76)
import './StartScreen.css';

function StartScreen({ startGame }) {
  return (
    <div className="start">
      <h1>Secret Word</h1>
      <p>Clique no botão abaixo para começar a jogar</p>
      {/* Aciona a função startGame recebida via prop do App.jsx */}
      <button onClick={startGame}>Começar o jogo</button>
    </div>
  );
}

export default StartScreen;
```

### 1.4 Tabela da Máquina de Estágios do Projeto Secret Word

| Estágio (`gameStage`) | Componente Renderizado | Ação que Dispara a Saída deste Estágio | Próximo Estágio de Destino |
| :--- | :--- | :--- | :--- |
| **`'start'`** (`stages[0].name`) | `<StartScreen />` | Clique no botão *"Começar o jogo"* $\rightarrow$ executa `startGame()` | **`'game'`** |
| **`'game'`** (`stages[1].name`) | `<Game />` | **Vitória:** Acertar todas as letras $\rightarrow$ soma `+100 pts` e sorteia nova palavra<br>**Derrota:** `guesses <= 0` detectado pelo `useEffect` | Permanece em **`'game'`** (nova rodada) ou vai para **`'end'`** (se `guesses <= 0`) |
| **`'end'`** (`stages[2].name`) | `<GameOver />` | Clique no botão *"Resetar jogo"* $\rightarrow$ executa `retry()` (zera `score` e restaura `guesses = 3`) | **`'start'`** |

---

<span class="anchor-h2" id="react6-sorteio-palavras"></span>
## 2. Sorteio Aleatório de Categoria/Palavra e Normalização (Aula 80)

Quando o jogador clica em *"Começar o jogo"*, o `App.jsx` precisa realizar duas operações algorítmicas antes de abrir a tela `<Game />`:
1. **Sortear aleatoriamente uma categoria** do objeto `wordsList` e, dentro dela, **sortear uma palavra**;
2. **Fatiar e normalizar a palavra sorteada** em um array de letras minúsculas individuais (`['r', 'e', 'a', 'c', 't']`).

### 2.1 Como Sortear Chaves de um Objeto JavaScript (`Object.keys` + `Math.random`)

Diferente de um array comum, um objeto JavaScript (`{ carro: [...], fruta: [...] }`) não possui índice numérico `words[0]` nem propriedade `.length`. Por isso, o algoritmo de sorteio da função `pickWordAndCategory()` segue **3 passos**:

1. **Passo 1 — Extrair as chaves como um Array (`Object.keys`):**
   - `const categories = Object.keys(words);`
   - Isso transforma as chaves do objeto no array `['carro', 'fruta', 'corpo', 'computador', 'programação', 'alimento']`.
2. **Passo 2 — Sortear o índice da Categoria (`Math.floor` + `Math.random`):**
   - `Math.random()` retorna um número decimal pseudoaleatório entre `0` (inclusivo) e `1` (exclusivo) — ex: `0.4281...`.
   - Multiplicamos pelo tamanho do array (`categories.length`, que é `6`), obtendo um decimal entre `0` e `5.999...`.
   - Aplicamos `Math.floor(...)` para arredondar para baixo, garantindo um índice inteiro exato entre **`0` e `5`**:
     ```javascript
     const category = categories[Math.floor(Math.random() * categories.length)];
     ```
3. **Passo 3 — Sortear a Palavra dentro do Array da Categoria:**
   - Agora que temos a chave `category` (ex: `'programação'`), acessamos o array `words[category]` e aplicamos a mesma fórmula de índice aleatório:
     ```javascript
     const word = words[category][Math.floor(Math.random() * words[category].length)];
     ```

### 2.2 Decomposição (`.split('')`) e Normalização Case-Insensitive (`.toLowerCase()`)

Por que não podemos guardar a palavra `"React"` como uma string pura ou apenas fazer `"React".split('')`?
- No dicionário `wordsList`, todas as palavras começam com **letra maiúscula** (`"Banana"`, `"React"`, `"JavaScript"`).
- Se fizermos apenas `"React".split('')`, teremos o array `['R', 'e', 'a', 'c', 't']`.
- Como em JavaScript a comparação de strings diferencia maiúsculas de minúsculas (`'r' === 'R'` é **`false`**!), quando o jogador digitasse `'r'` minúsculo no teclado, o jogo diria que a letra não existe na palavra!
- **A Solução de Normalização:** Logo após fatiar a palavra com `word.split('')`, encadeamos `.map((l) => l.toLowerCase())` para converter **100% das letras para minúsculas**:

```jsx
// Aula 80: Sorteio, decomposição e normalização dentro do App.jsx
const pickWordAndCategory = () => {
  // 1. Extrai todas as categorias (chaves do objeto words)
  const categories = Object.keys(words);

  // 2. Sorteia uma categoria aleatória
  const category =
    categories[Math.floor(Math.random() * Object.keys(categories).length)];

  // 3. Sorteia uma palavra aleatória dentro da categoria sorteada
  const word =
    words[category][Math.floor(Math.random() * words[category].length)];

  return { word, category };
};

const startGame = () => {
  // Sorteia a palavra e a categoria da rodada
  const { word, category } = pickWordAndCategory();

  // Transforma a string "Banana" no array ['B', 'a', 'n', 'a', 'n', 'a']
  let wordLetters = word.split('');

  // Normaliza todas as letras para minúsculas: ['b', 'a', 'n', 'a', 'n', 'a']
  wordLetters = wordLetters.map((l) => l.toLowerCase());

  // Popula os states da rodada e muda o estágio para 'game'
  setPickedWord(word);
  setPickedCategory(category);
  setLetters(wordLetters);
  setGameStage(stages[1].name);
};
```

### 2.3 Tabela Passo a Passo: Transformação de Dados no Início da Partida

| Etapa do Pipeline | Método Executado | Exemplo de Saída em Memória | Por Que é Necessário? |
| :--- | :--- | :--- | :--- |
| **1. Extração de Categorias** | `Object.keys(words)` | `['carro', 'fruta', ..., 'programação']` | Permite indexar as chaves do objeto numericamente |
| **2. Sorteio de Palavra** | `words[category][Math.floor(...)]` | `"JavaScript"` | Seleciona o desafio aleatório da rodada |
| **3. Fatiamento em Caracteres** | `word.split('')` | `['J', 'a', 'v', 'a', 'S', 'c', 'r', 'i', 'p', 't']` | Permite iterar letra por letra com `.map()` para desenhar os quadrados |
| **4. Normalização Minúscula** | `.map((l) => l.toLowerCase())` | `['j', 'a', 'v', 'a', 's', 'c', 'r', 'i', 'p', 't']` | Garante comparação *case-insensitive* quando o jogador digitar `'j'` ou `'s'` |

---

<span class="anchor-h2" id="react6-componente-game"></span>
## 3. Estruturação do Componente `Game`, CSS e Consumo de States (Aulas 81 a 83)

Com a palavra sorteada e fatiada no array `letters`, construímos a tela principal da partida (`src/components/Game.jsx` e `Game.css`). Nela, precisamos resolver um desafio visual importante: **como desenhar os quadrados brancos da palavra secreta revelando apenas as letras que o jogador já acertou, mantendo as demais em segredo?**

### 3.1 Os Estados da Partida Passados como Props para `<Game />` (Aula 82)

No `App.jsx`, declaramos quatro novos estados que controlam a evolução da rodada e os repassamos ao `<Game />`:
- **`guessedLetters` (`useState([])`)**: Array contendo as letras certas que o jogador já descobriu (ex: `['a', 'n']`).
- **`wrongLetters` (`useState([])`)**: Array contendo as letras erradas já tentadas pelo jogador (ex: `['x', 'z']`).
- **`guesses` (`useState(3)`)**: Quantidade de vidas/tentativas restantes (começa em `3`).
- **`score` (`useState(0)`)**: Pontuação acumulada pelo jogador ao longo das palavras acertadas.

### 3.2 Lógica de Revelação Condicional no Quadro de Letras (Aula 83)

Dentro da `<div className="wordContainer">`, fazemos um `.map((letter, i) => ...)` percorrendo o array `letters` da palavra sorteada (ex: `['b', 'a', 'n', 'a', 'n', 'a']`). Para cada posição `i`, aplicamos um **operador ternário** com o método `Array.prototype.includes()`:

```jsx
{letters.map((letter, i) =>
  guessedLetters.includes(letter) ? (
    <span key={i} className="letter">
      {letter}
    </span>
  ) : (
    <span key={i} className="blankSquare"></span>
  )
)}
```

<div class="callout-dica">
  <p><strong>🔒 Segurança Arquitetural Contra Trapaça no DOM (Inspect Element):</strong></p>
  <p>Observe como o ramo falso do ternário renderiza um <code>&lt;span className="blankSquare"&gt;&lt;/span&gt;</code> <strong>totalmente vazio</strong>! Se você colocasse a letra dentro do span e apenas tentasse escondê-la com CSS (usando <code>color: white</code> ou <code>opacity: 0</code>), qualquer jogador poderia passar o mouse selecionando os quadrados ou abrir o <em>Inspecionar Elemento (F12)</em> do navegador para ler a palavra secreta inteira! Com a renderização condicional do React, a letra oculta <strong>só passa a existir no HTML depois que o jogador a acerta</strong>.</p>
</div>

### 3.3 Código Prático Comentado: `Game.css` e Estrutura Visual de `Game.jsx` (Aulas 81 a 83)

```css
/* Arquivo: src/components/Game.css (Aulas 81 e 82) */
.game h1 {
  font-size: 2.5em;
}

.points span {
  font-weight: bold;
}

.tip span {
  color: #ecfa00;
}

/* Moldura amarela estilo painel de programa de auditório */
.wordContainer {
  margin: 1.5em auto;
  padding: 1.5em;
  border: 20px solid #ecfa00;
  display: inline-flex;
  justify-content: center;
  flex-wrap: wrap;
}

/* Quadrados das letras (tanto a letra revelada quanto o quadrado em branco têm 100x100px) */
.letter,
.blankSquare {
  font-size: 70px;
  line-height: 1.5;
  border: 3px solid #000000;
  height: 100px;
  width: 100px;
  text-transform: uppercase;
  background-color: #ffffff;
  color: #000000;
  font-weight: bold;
}

.letterContainer p {
  margin-bottom: 1.2em;
}

.letterContainer form {
  display: flex;
  align-items: center;
  justify-content: center;
}

.letterContainer input {
  height: 50px;
  width: 50px;
  font-size: 2em;
  text-align: center;
  margin-right: 1em;
  text-transform: uppercase;
}
```

---

<span class="anchor-h2" id="react6-useref-validacao"></span>
## 4. Inserção de Letra, Foco Imperativo com `useRef` e Validação (Aulas 84 e 85)

Na parte inferior da tela `<Game />`, temos o pequeno formulário onde o jogador digita **1 letra por vez** (`maxLength="1"`) e clica em *"Jogar!"*. Aqui resolvemos dois desafios de engenharia: **manter o cursor focado automaticamente dentro do input após cada tentativa** usando o Hook **`useRef`**, e **processar o acerto ou erro sem permitir penalidades duplicadas**.

### 4.1 O Hook `useRef` e o Foco Automático no DOM (`letterInputRef.current.focus()` — Aula 84)

Imagine a frustração do jogador se, a cada letra digitada e enviada com `Enter`, o campo perdesse o foco e ele fosse obrigado a pegar o mouse e clicar de novo dentro do quadradinho de input para digitar a próxima letra!

Como o React é declarativo (não usamos `document.getElementById('input').focus()`), como damos uma ordem imperativa direta a um elemento HTML real (como `.focus()`, `.scrollIntoView()` ou `.play()` em um vídeo)? Através do Hook **`useRef`**!

#### Como o `useRef` funciona em 3 passos simples:
1. **Importação e Criação da Referência:**
   ```jsx
   import { useState, useRef } from 'react';
   const letterInputRef = useRef(null);
   ```
   O `useRef(null)` cria um objeto persistente `{ current: null }` que permanece o mesmo durante toda a vida do componente.
2. **Conexão com a Tag JSX (`ref={letterInputRef}`):**
   ```jsx
   <input ref={letterInputRef} type="text" maxLength="1" ... />
   ```
   Assim que o React monta esse `<input>` na tela, ele guarda automaticamente a referência do elemento DOM real (`HTMLInputElement`) dentro de **`letterInputRef.current`**!
3. **Acionamento do Foco após o Submit:**
   No final da função `handleSubmit`, após limparmos o campo com `setLetter('')`, executamos:
   ```jsx
   letterInputRef.current.focus();
   ```
   O cursor pisca instantaneamente de volta dentro do `<input>`, permitindo que o jogador digite a próxima letra e pressione `Enter` sem tirar as mãos do teclado!

### 4.2 Processando o Palpite com Segurança e Imutabilidade (`verifyLetter` — Aula 85)

Quando o formulário de `<Game />` chama `verifyLetter(letter)`, a função lá no `App.jsx` executa **3 etapas críticas**:

1. **Normalização para Minúscula:** `const normalizedLetter = letter.toLowerCase();` (caso o jogador esteja com `Caps Lock` ativado).
2. **Trava de Idempotência (Ignorar Letras Já Tentadas):**
   - E se o jogador esquecer que já tentou a letra `'e'` e digitá-la uma segunda vez? Ele **não pode perder outra vida** nem ter a letra `'e'` adicionada duas vezes na lista de letras utilizadas!
   - Por isso, colocamos uma cláusula de guarda (*Early Return*) no topo da função:
     ```jsx
     if (
       guessedLetters.includes(normalizedLetter) ||
       wrongLetters.includes(normalizedLetter)
     ) {
       return; // Ignora silenciosamente sem descontar tentativa!
     }
     ```
3. **Atualização Imutável com Previous State:**
   - **Se acertou (`letters.includes(normalizedLetter)`):** Adicionamos a letra ao array `guessedLetters` criando um novo array com o operador *Spread* (`...`):
     ```jsx
     setGuessedLetters((actualGuessedLetters) => [
       ...actualGuessedLetters,
       normalizedLetter,
     ]);
     ```
   - **Se errou:** Adicionamos a letra ao array `wrongLetters` e descontamos `1` tentativa de `guesses` usando *Previous State*:
     ```jsx
     setWrongLetters((actualWrongLetters) => [
       ...actualWrongLetters,
       normalizedLetter,
     ]);
     setGuesses((actualGuesses) => actualGuesses - 1);
     ```

### 4.3 Código Prático Completo do Componente `Game.jsx` (Aulas 81 a 85)

```jsx
// Arquivo: src/components/Game.jsx (Completo — Aulas 81 a 84)
import { useState, useRef } from 'react';
import './Game.css';

function Game({
  verifyLetter,
  pickedCategory,
  letters,
  guessedLetters,
  wrongLetters,
  guesses,
  score,
}) {
  // State controlado para o input de 1 única letra
  const [letter, setLetter] = useState('');

  // AULA 84: Criando a referência para o elemento DOM do input
  const letterInputRef = useRef(null);

  const handleSubmit = (e) => {
    e.preventDefault();

    // Envia a letra digitada para a função verifyLetter do App.jsx
    verifyLetter(letter);

    // Limpa o Controlled Input após o palpite
    setLetter('');

    // AULA 84: Foca o cursor de volta no input automaticamente usando a Ref!
    letterInputRef.current.focus();
  };

  return (
    <div className="game">
      <p className="points">
        <span>Pontuação: {score}</span>
      </p>

      <h1>Adivinhe a palavra:</h1>
      <h3 className="tip">
        Dica sobre a palavra: <span>{pickedCategory}</span>
      </h3>
      <p>Você ainda tem {guesses} tentativa(s).</p>

      {/* Quadro de letras da palavra secreta (Aula 83) */}
      <div className="wordContainer">
        {letters.map((l, i) =>
          guessedLetters.includes(l) ? (
            <span key={i} className="letter">
              {l}
            </span>
          ) : (
            <span key={i} className="blankSquare"></span>
          )
        )}
      </div>

      {/* Formulário de inserção de letra com Controlled Input + useRef (Aula 84) */}
      <div className="letterContainer">
        <p>Tente adivinhar uma letra da palavra:</p>
        <form onSubmit={handleSubmit}>
          <input
            type="text"
            name="letter"
            maxLength="1"
            required
            onChange={(e) => setLetter(e.target.value)}
            value={letter}
            ref={letterInputRef}
          />
          <button type="submit">Jogar!</button>
        </form>
      </div>

      {/* Histórico de letras erradas já tentadas na rodada (Aula 83) */}
      <div className="wrongLettersContainer">
        <p>Letras já utilizadas:</p>
        {wrongLetters.map((l, i) => (
          <span key={i}>{l}, </span>
        ))}
      </div>
    </div>
  );
}

export default Game;
```

### 4.4 Tabela Comparativa: `useState` vs. `useRef`

| Critério Técnico | `useState(valorInicial)` | `useRef(valorInicial)` |
| :--- | :--- | :--- |
| **Formato de Retorno** | Array `[valor, setValor]` | Objeto mutável `{ current: valorInicial }` |
| **Persiste entre Re-renderizações?** | ✅ Sim | ✅ Sim |
| **Dispara Re-render ao Mudar?** | **✅ Sim** (sempre que `setValor` é chamado) | **❌ Não** (alterar `ref.current` é 100% silencioso) |
| **Acesso a Elementos do DOM Real** | Não é sua finalidade | **✅ Sim** (através do atributo `ref={minhaRef}` na tag JSX) |
| **Caso de Uso no Secret Word** | Guardar a letra digitada (`letter`), placar (`score`) e vidas (`guesses`) | Manter o cursor focado no `<input>` após cada jogada (`letterInputRef.current.focus()`) |

---

<span class="anchor-h2" id="react6-vitoria-derrota"></span>
## 5. Condições Reativas de Fim de Jogo e Vitória com `useEffect` e `Set` (Aulas 86 a 89)

Agora que os estados `guessedLetters` e `guesses` estão sendo atualizados a cada jogada, como o jogo detecta automaticamente o exato instante em que:
1. **O jogador perdeu todas as tentativas (`guesses <= 0`)** e deve ir para a tela de *Game Over*; ou
2. **O jogador descobriu todas as letras da palavra** e deve ganhar `+100 pontos` e avançar para uma nova palavra?

Para monitorar estados e disparar uma reação automática sempre que um dado específico mudar, utilizamos o Hook **`useEffect`**.

### 5.1 O Hook `useEffect` e a Condição de Derrota (Aula 86)

O Hook **`useEffect(funcaoDeEfeito, [dependencias])`** recebe dois argumentos:
1. Uma **função callback** que contém a lógica que você deseja executar;
2. Um **array de dependências (`[guesses]`)**: o React vigia as variáveis dentro desse array e **re-executa a função automaticamente toda vez que `guesses` sofrer alteração**!

Quando o jogador erra pela 3ª vez e `guesses` cai para `0`, o `useEffect` abaixo entra em ação imediatamente:

```jsx
// Aula 86: Função auxiliar para limpar os arrays de letras entre rodadas/partidas
const clearLetterStates = () => {
  setGuessedLetters([]);
  setWrongLetters([]);
};

// Aula 86: useEffect vigiando o estado `guesses` para detectar Fim de Jogo (Derrota)
useEffect(() => {
  if (guesses <= 0) {
    // 1. Reseta os arrays de letras certas e erradas da partida encerrada
    clearLetterStates();

    // 2. Transita a máquina de estágios para a tela de Game Over ('end')
    setGameStage(stages[2].name);
  }
}, [guesses]);
```

### 5.2 A Condição de Vitória e o Desafio das Letras Repetidas com `new Set()` (Aula 87)

À primeira vista, poderíamos pensar que o jogador vence quando o tamanho do array de letras acertadas (`guessedLetters.length`) fica igual ao tamanho do array de letras da palavra (`letters.length`). **Mas pense na palavra `"OVO"` ou `"BANANA"`!**
- Na palavra **`"BANANA"`**, o array `letters` possui **6 posições**: `['b', 'a', 'n', 'a', 'n', 'a']`.
- Porém, quando o jogador acerta a letra `'a'`, ela é adicionada **apenas uma vez** ao array `guessedLetters`.
- Quando ele acertar `'b'`, `'a'` e `'n'`, toda a palavra `"BANANA"` estará revelada na tela, mas `guessedLetters` será `['b', 'a', 'n']` (tamanho **`3`**), enquanto `letters.length` é **`6`**. Se comparássemos `3 === 6`, **o jogador jamais venceria em palavras com letras repetidas!**

#### A Solução Elegante com `new Set()` do JavaScript ES6:
Em JavaScript moderno, a estrutura **`new Set(array)`** cria uma coleção matemática que **elimina automaticamente todos os elementos duplicados**!
- Fazendo `const uniqueLetters = [...new Set(letters)]`:
  - O array `['b', 'a', 'n', 'a', 'n', 'a']` (6 letras) é reduzido instantaneamente para **`['b', 'a', 'n']` (3 letras únicas)**!
- Agora sim: quando `guessedLetters.length === uniqueLetters.length` (e `uniqueLetters.length > 0`), temos certeza absoluta de que o jogador descobriu 100% da palavra!

```jsx
// Aula 87: useEffect vigiando `guessedLetters` para detectar Vitória da Rodada
useEffect(() => {
  // Extrai apenas as letras únicas da palavra secreta (ex: ['b','a','n','a','n','a'] -> ['b','a','n'])
  const uniqueLetters = [...new Set(letters)];

  // Condição de Vitória:
  // CRÍTICO: Verificamos `uniqueLetters.length > 0` para impedir que 0 === 0 dispare vitória na tela inicial!
  if (uniqueLetters.length > 0 && guessedLetters.length === uniqueLetters.length) {
    // 1. Adiciona +100 pontos ao placar usando Previous State
    setScore((actualScore) => (actualScore += 100));

    // 2. Inicia imediatamente uma nova rodada sorteando outra palavra!
    startGame();
  }
}, [guessedLetters, letters, startGame]);
```

<div class="callout-alerta">
  <p><strong>⚠️ Armadilha Clássica da Aula 87 (Vitória Disparando Sozinha ao Abrir o Site):</strong></p>
  <p>Quando a aplicação abre pela primeira vez na tela inicial (<code>gameStage === 'start'</code>), nenhuma palavra foi sorteada ainda. Portanto, <code>letters</code> é um array vazio <code>[]</code> (tamanho <code>0</code>) e <code>guessedLetters</code> também é <code>[]</code> (tamanho <code>0</code>). Se no <code>if</code> do <code>useEffect</code> você escrever apenas <code>if (guessedLetters.length === uniqueLetters.length)</code> sem exigir <strong><code>uniqueLetters.length &gt; 0</code></strong>, a comparação <code>0 === 0</code> dará <code>true</code> no carregamento da página, dando 100 pontos de graça e pulando a tela inicial sozinha!</p>
</div>

### 5.3 Estabilizando `startGame` com `useCallback` (Aula 88)

Repare que no array de dependências do `useEffect` de vitória incluímos `[guessedLetters, letters, startGame]`.
- Se `startGame` for declarada como uma função comum dentro de `App`, toda vez que `App` re-renderizar (por exemplo, quando o usuário errar uma letra), uma **nova instância da função `startGame`** será recriada na memória, fazendo o `useEffect` rodar à toa.
- Ao envolver `pickWordAndCategory` e `startGame` com o Hook **`useCallback(fn, [dependencias])`**, o React **memoriza a referência da função** entre as renderizações, satisfazendo o linter do React e otimizando o ciclo de efeitos!

---

<span class="anchor-h2" id="react6-lab"></span>
## 6. Prática Guiada & Desafio de Extensão: Secret Word Pro (High Score e Sistema de Dicas) (`#react6-lab`)

Para consolidar todo o estudo da **Seção 6 (Aulas 74 a 89)**, apresentamos abaixo o código completo integrado do **`App.jsx`** e **`GameOver.jsx`**, seguido de um **Desafio de Extensão Profissional (*Secret Word Pro*)** que adiciona persistência de Recorde (*High Score*) no `localStorage`, validação por Regex contra números/símbolos e um botão de *"Comprar Dica (-25 pts)"*.

### 6.1 O Componente `GameOver.jsx` e o Coordenador Completo `App.jsx` (Aulas 86 a 89)

```jsx
// 1. Arquivo: src/components/GameOver.jsx (Aula 86)
import './GameOver.css';

function GameOver({ retry, score }) {
  return (
    <div className="gameover">
      <h1>Fim de Jogo!</h1>
      <h2>
        A sua pontuação final foi: <span>{score}</span>
      </h2>
      <button onClick={retry}>Resetar jogo</button>
    </div>
  );
}

export default GameOver;
```

```jsx
// 2. Arquivo: src/App.jsx (Coordenador Completo do Projeto Secret Word — Aulas 74 a 89)
import { useState, useEffect, useCallback } from 'react';
import './App.css';

import { wordsList } from './data/words';
import StartScreen from './components/StartScreen';
import Game from './components/Game';
import GameOver from './components/GameOver';

const stages = [
  { id: 1, name: 'start' },
  { id: 2, name: 'game' },
  { id: 3, name: 'end' },
];

const guessesQty = 3;

function App() {
  const [gameStage, setGameStage] = useState(stages[0].name);
  const [words] = useState(wordsList);

  const [pickedWord, setPickedWord] = useState('');
  const [pickedCategory, setPickedCategory] = useState('');
  const [letters, setLetters] = useState([]);

  const [guessedLetters, setGuessedLetters] = useState([]);
  const [wrongLetters, setWrongLetters] = useState([]);
  const [guesses, setGuesses] = useState(guessesQty);
  const [score, setScore] = useState(0);

  // Aula 80 e 88: Sorteia palavra e categoria (estabilizada com useCallback)
  const pickWordAndCategory = useCallback(() => {
    const categories = Object.keys(words);
    const category =
      categories[Math.floor(Math.random() * Object.keys(categories).length)];
    const word =
      words[category][Math.floor(Math.random() * words[category].length)];

    return { word, category };
  }, [words]);

  const clearLetterStates = () => {
    setGuessedLetters([]);
    setWrongLetters([]);
  };

  // Aula 79, 80 e 88: Inicia o jogo ou avança para a próxima palavra após vitória
  const startGame = useCallback(() => {
    // Limpa as letras tentadas da rodada anterior
    clearLetterStates();

    const { word, category } = pickWordAndCategory();

    // Fatura a palavra em letras e normaliza para minúsculas
    let wordLetters = word.split('');
    wordLetters = wordLetters.map((l) => l.toLowerCase());

    setPickedWord(word);
    setPickedCategory(category);
    setLetters(wordLetters);
    setGameStage(stages[1].name);
  }, [pickWordAndCategory]);

  // Aula 85: Processa o palpite de letra vindo do componente <Game />
  const verifyLetter = (letter) => {
    const normalizedLetter = letter.toLowerCase();

    // Verifica se a letra já foi utilizada (evita perder vida duplicada)
    if (
      guessedLetters.includes(normalizedLetter) ||
      wrongLetters.includes(normalizedLetter)
    ) {
      return;
    }

    // Inclui a letra nas acertadas ou nas erradas (reduzindo as chances)
    if (letters.includes(normalizedLetter)) {
      setGuessedLetters((actualGuessedLetters) => [
        ...actualGuessedLetters,
        normalizedLetter,
      ]);
    } else {
      setWrongLetters((actualWrongLetters) => [
        ...actualWrongLetters,
        normalizedLetter,
      ]);

      setGuesses((actualGuesses) => actualGuesses - 1);
    }
  };

  // Aula 86: Monitora o esgotamento das tentativas (Condição de Derrota)
  useEffect(() => {
    if (guesses <= 0) {
      clearLetterStates();
      setGameStage(stages[2].name);
    }
  }, [guesses]);

  // Aula 87: Monitora a descoberta de todas as letras únicas (Condição de Vitória)
  useEffect(() => {
    const uniqueLetters = [...new Set(letters)];

    if (uniqueLetters.length > 0 && guessedLetters.length === uniqueLetters.length) {
      setScore((actualScore) => (actualScore += 100));
      startGame();
    }
  }, [guessedLetters, letters, startGame]);

  // Aula 86: Reinicia a partida após o Game Over
  const retry = () => {
    setScore(0);
    setGuesses(guessesQty);
    setGameStage(stages[0].name);
  };

  return (
    <div className="App">
      {gameStage === 'start' && <StartScreen startGame={startGame} />}
      {gameStage === 'game' && (
        <Game
          verifyLetter={verifyLetter}
          pickedWord={pickedWord}
          pickedCategory={pickedCategory}
          letters={letters}
          guessedLetters={guessedLetters}
          wrongLetters={wrongLetters}
          guesses={guesses}
          score={score}
        />
      )}
      {gameStage === 'end' && <GameOver retry={retry} score={score} />}
    </div>
  );
}

export default App;
```

---

### 6.2 Desafio de Extensão para Estudo: Secret Word Pro (Recorde em `localStorage` + Compra de Dica)

Quer levar o seu projeto **Secret Word** um nível além para o seu portfólio? Implemente estas três melhorias de produção:
1. **Recorde Persistente (`highScore` no `localStorage`):** Mesmo que o usuário feche o navegador, a maior pontuação que ele já alcançou continua salva usando `localStorage.getItem` no *Lazy Initializer* do `useState` e atualizada via `useEffect`.
2. **Bloqueio de Números e Símbolos via Regex:** Impede que um esbarrão no teclado numérico (`1`, `9`, `@`) conte como letra errada e tire uma vida do jogador.
3. **Sistema de "Comprar Letra de Dica (-25 pontos)":** Um botão que sorteia uma letra que ainda falta na palavra e a revela automaticamente no quadro em troca de `25 pontos`.

```jsx
// Trecho de Extensão: Lógica do Secret Word Pro para adicionar ao seu App.jsx
const LETTER_ONLY_REGEX = /^[a-záàâãéèêíïóôõöúçñ]$/i;

// 1. Estado de Recorde (High Score) lendo do localStorage na montagem inicial:
const [highScore, setHighScore] = useState(() => {
  const savedRecord = localStorage.getItem('@secretword:highscore');
  return savedRecord ? Number(savedRecord) : 0;
});

// 2. Efeito que atualiza o Recorde automaticamente sempre que score > highScore:
useEffect(() => {
  if (score > highScore) {
    setHighScore(score);
    localStorage.setItem('@secretword:highscore', String(score));
  }
}, [score, highScore]);

// 3. Função para comprar 1 letra de dica por 25 pontos:
const revealHintLetter = () => {
  if (score < 25) return; // Exige pelo menos 25 pontos acumulados

  // Filtra apenas as letras únicas da palavra que o jogador AINDA NÃO acertou
  const remainingLetters = [...new Set(letters)].filter(
    (l) => !guessedLetters.includes(l)
  );
  if (remainingLetters.length === 0) return;

  const randomHint =
    remainingLetters[Math.floor(Math.random() * remainingLetters.length)];

  setScore((prevScore) => prevScore - 25);
  setGuessedLetters((prevGuessed) => [...prevGuessed, randomHint]);
};
```

<div class="callout-dica">
  <p><strong>🎯 Checklist Final de Domínio dos Módulos 1 a 6 da Trilha React Frontend:</strong></p>
  <ul>
    <li><strong>Módulos 1 e 2:</strong> Setup com Vite, Virtual DOM, Componentes Funcionais, JSX, Template Expressions e Synthetic Events.</li>
    <li><strong>Módulo 3:</strong> Imagens (<code>public/</code> vs. <code>src/assets/</code>), <code>useState</code>, Listas (<code>.map</code> + <code>key</code>), Previous State, Condicionais (<code>&amp;&amp;</code> e Ternário), Props, Fragments, <code>children</code> e <em>State Lift</em>.</li>
    <li><strong>Módulo 4:</strong> CSS Global, Vazamento de Seletores, CSS Inline Estático/Dinâmico, Classes Dinâmicas e <strong>CSS Modules (<code>*.module.css</code>)</strong>.</li>
    <li><strong>Módulo 5:</strong> Formulários Acessíveis, <code>onChange</code>, <code>onSubmit</code> com <code>e.preventDefault()</code>, <strong>Controlled Inputs (<code>value={state}</code>)</strong>, Reset, <code>&lt;textarea&gt;</code> e <code>&lt;select&gt;</code>.</li>
    <li><strong>Módulo 6 (Projeto Secret Word):</strong> Máquina de Estágios, Sorteio e Normalização de Strings, Foco Imperativo no DOM com <strong><code>useRef</code></strong>, Monitoramento Reativo de Vitória/Derrota com <strong><code>useEffect</code></strong> + <strong><code>new Set()</code></strong> e Memoização com <strong><code>useCallback</code></strong>!</li>
  </ul>
</div>

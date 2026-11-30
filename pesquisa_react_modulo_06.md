# Dossiê de Documentação Oficial para Estudo — React Frontend: Módulo 6 (Seção 6 — Projeto Secret Word, Aulas 74 a 89)

> **Escopo do Documento:** Pesquisa completa de documentação oficial (`react.dev` — `useRef`, `useEffect`, `useCallback`, Lifting State Up e JavaScript `Set`), arquitetura de máquina de estados para jogos/fluxos multi-etapas sem roteador externo, código completo de produção de todos os arquivos do **Projeto Secret Word**, armadilhas (*pitfalls*) e desafios de extensão para a **Seção 6: Projeto Secret Word (Aulas 74 a 89)** da nota `"Curso react"`.
> **Continuidade:** Dá sequência direta ao Módulo 5 (`pesquisa_react_modulo_05.md` — Formulários com React), consolidando na prática todos os conceitos dos Módulos 1 a 5 e introduzindo `useRef`, `useEffect` e `useCallback`.

---

## 1. Mapa de Referências da Documentação Oficial (`react.dev` & MDN)

| Tópico do Módulo 6 (Aulas 74–89) | Página Oficial na Documentação | URL Oficial |
| :--- | :--- | :--- |
| **Aulas 75–79:** Arquitetura Multi-Tela e State Lift no `App.jsx` | React Docs — Thinking in React & Sharing State Between Components | `https://react.dev/learn/thinking-in-react` e `https://react.dev/learn/sharing-state-between-components` |
| **Aula 80:** Sorteio com `Object.keys`, `Math.random` e `.split('')` | MDN JavaScript — `Object.keys()`, `Math.random()`, `String.prototype.split()` | `https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Object/keys` |
| **Aula 84:** Manipulação Imperativa de Foco DOM com `useRef` | React Docs — Manipulating the DOM with Refs & `useRef` Reference | `https://react.dev/learn/manipulating-the-dom-with-refs` e `https://react.dev/reference/react/useRef` |
| **Aulas 86–87:** Monitoramento Reativo de Derrota/Vitória com `useEffect` | React Docs — Synchronizing with Effects & `useEffect` Reference | `https://react.dev/learn/synchronizing-with-effects` e `https://react.dev/reference/react/useEffect` |
| **Aula 87:** Extração de Letras Únicas com `new Set(letters)` | MDN JavaScript — `Set` Object (Unique Values Collection) | `https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Set` |
| **Aula 88:** Estabilização de Funções em Dependências com `useCallback` | React Docs — `useCallback` Reference | `https://react.dev/reference/react/useCallback` |

---

## 2. Arquitetura do Jogo Secret Word e Máquina de Estágios (Aulas 74 a 79)

### 2.1 Visão Geral Arquitetural e Fluxo de Dados (State Lift no `App.jsx`)
O projeto **Secret Word** (inspirado no clássico *Roda a Roda / Jogo da Forca*) é o primeiro projeto completo que une:
- **Componentização e CSS Escopado** (Módulos 2, 3 e 4);
- **Controlled Inputs e Submissão de Formulário** (Módulo 5);
- **Elevação de Estado (State Lift) e Máquina de Estados Finita (FSM)** no `App.jsx`;
- **Três novos Hooks essenciais:** `useRef` (foco de DOM), `useEffect` (observação reativa de condições de vitória e derrota) e `useCallback` (memoização de funções passadas como dependência de `useEffect`).

```
                       ┌───────────────────────────────────────────────┐
                       │             App.jsx (State Owner)             │
                       │  • gameStage: 'start' | 'game' | 'end'        │
                       │  • pickedWord, pickedCategory, letters[]      │
                       │  • guessedLetters[], wrongLetters[]           │
                       │  • guesses (3), score (0)                     │
                       └───────┬───────────────┬───────────────┬───────┘
                               │               │               │
            gameStage==='start'│               │gameStage      │gameStage==='end'
                               │               │==='game'      │
                               ▼               ▼               ▼
                       ┌───────────────┐ ┌───────────┐ ┌───────────────┐
                       │ <StartScreen/>│ │  <Game /> │ │  <GameOver /> │
                       │  startGame()  │ │verifyLetter│ │    retry()    │
                       └───────────────┘ └───────────┘ └───────────────┘
```

### 2.2 A Máquina de Estágios (`stages`) sem React Router (Aulas 77 a 79)
Quando ainda não utilizamos uma biblioteca de roteamento por URL (`react-router-dom`), controlamos qual tela é exibida através de uma **Máquina de Estados Finita** declarada no `App.jsx`:

```jsx
const stages = [
  { id: 1, name: 'start' },
  { id: 2, name: 'game' },
  { id: 3, name: 'end' },
];
```
O estado `const [gameStage, setGameStage] = useState(stages[0].name)` guarda o estágio ativo (`"start"`), e o JSX do `App.jsx` utiliza **renderização condicional (`&&`)** para montar apenas a tela correspondente:
- `{gameStage === 'start' && <StartScreen startGame={startGame} />}`
- `{gameStage === 'game' && <Game verifyLetter={verifyLetter} ... />}`
- `{gameStage === 'end' && <GameOver retry={retry} score={score} />}`

### 2.3 Banco de Dados de Palavras (`src/data/words.js` — Aula 75)

```javascript
// src/data/words.js
export const wordsList = {
  carro: ['Motor', 'Porta', 'Capô', 'Pneu', 'Antena'],
  fruta: ['Banana', 'Maçã', 'Pêra', 'Mamão', 'Laranja'],
  corpo: ['Braço', 'Perna', 'Cérebro', 'Pescoço', 'Olhos'],
  computador: ['Mouse', 'Teclado', 'Monitor', 'Gabinete'],
  programação: ['Linguagem', 'Framework', 'JavaScript', 'React'],
  alimento: ['Arroz', 'Feijão', 'Carne', 'Leite', 'Ovo'],
};
```

---

## 3. Sorteio Aleatório de Categoria e Palavra + Normalização (Aula 80)

### 3.1 Algoritmo de Sorteio em 2 Níveis (`pickWordAndCategory`)
Como `wordsList` é um objeto cujas chaves são as **categorias** (`carro`, `fruta`, `corpo`...) e cujos valores são **arrays de palavras**, o sorteio acontece em três passos matemáticos:
1. **Extrair as chaves do objeto como array:** `const categories = Object.keys(words);` → `['carro', 'fruta', 'corpo', ...]`
2. **Sortear uma categoria aleatória:**
   - `Math.random()` gera um decimal no intervalo $[0, 1)$.
   - Multiplicamos por `categories.length` e aplicamos `Math.floor(...)` para obter um índice inteiro válido entre `0` e `categories.length - 1`:
     ```javascript
     const category = categories[Math.floor(Math.random() * Object.keys(categories).length)];
     ```
3. **Sortear uma palavra dentro da categoria escolhida:**
   ```javascript
   const word = words[category][Math.floor(Math.random() * words[category].length)];
   ```

### 3.2 Decomposição e Normalização da Palavra (`startGame`)
Se a palavra sorteada for `"React"`, a primeira letra é maiúscula (`"R"`) e as demais são minúsculas. Se o jogador digitar `"r"`, `"r" === "R"` daria `false`!
Por isso, ao iniciar a rodada em `startGame()`, fazemos duas transformações encadeadas:
1. **`word.split('')`:** Quebra a string `"React"` no array de caracteres `['R', 'e', 'a', 'c', 't']`.
2. **`.map((l) => l.toLowerCase())`:** Normaliza todas as letras para minúsculas `['r', 'e', 'a', 'c', 't']`.

```javascript
// Aula 80: Decomposição e normalização em startGame()
const { word, category } = pickWordAndCategory();

let wordLetters = word.split('');
wordLetters = wordLetters.map((l) => l.toLowerCase());

setPickedWord(word);
setPickedCategory(category);
setLetters(wordLetters);
setGameStage(stages[1].name); // Transita para 'game'
```

---

## 4. Estruturação do `<Game />`, Quadro Visual de Letras e `useRef` (Aulas 81 a 85)

### 4.1 Como Funciona a Revelação Condicional das Letras no Quadro (Aula 83)
No componente `<Game />`, percorremos o array `letters` (que contém todas as letras da palavra secreta na ordem exata, ex.: `['b', 'a', 'n', 'a', 'n', 'a']`) com `.map((letter, i) => ...)`:
- Para cada posição `i`, verificamos **`guessedLetters.includes(letter)`**:
  - Se retornar **`true`** (o jogador já acertou a letra `'a'`), renderizamos `<span key={i} className="letter">{letter}</span>` — revelando todas as posições onde `'a'` aparece simultaneamente!
  - Se retornar **`false`**, renderizamos `<span key={i} className="blankSquare"></span>` — mantendo o quadrado branco vazio sem revelar a letra no HTML!

> **Nota de Segurança/Arquitetura:** Perceba que no ramo `false` o texto `{letter}` **nem sequer é colocado no DOM** (não é escondido com CSS `opacity: 0` ou `color: transparent`, o que permitiria ao jogador trapacear selecionando o texto com o mouse ou inspecionando o elemento!).

### 4.2 O Hook `useRef` para Foco Automático do Input (Aula 84)
Quando o jogador digita uma letra e aperta `Enter` ou clica em *"Jogar!"*, o input é limpo (`setLetter('')`). Se o jogador tivesse que clicar novamente com o mouse dentro da caixinha a cada letra tentada, a experiência de jogo (UX) seria péssima.
Para focar o cursor de volta no `<input>` de forma imperativa após cada submissão, utilizamos o Hook **`useRef`**:
1. Criamos a referência: `const letterInputRef = useRef(null);`
2. Vinculamos ao elemento JSX: `<input ref={letterInputRef} ... />` (o React preenche `letterInputRef.current` com o nó real `HTMLInputElement` do DOM após a montagem).
3. No final do `handleSubmit`, chamamos:
   ```javascript
   letterInputRef.current.focus();
   ```
- **Por que `useRef` e não `document.querySelector('input')`?**
  - `useRef` aponta diretamente para a instância exata daquele componente React sem correr risco de selecionar outro `<input>` da página, e **alterar/ler `ref.current` não dispara re-renderizações desnecessárias**.

### 4.3 Processamento Imutável do Palpite (`verifyLetter` — Aula 85)
Quando o componente `<Game />` chama `verifyLetter(letter)`, o `App.jsx` executa 3 regras de negócio:
1. **Normalização:** `const normalizedLetter = letter.toLowerCase();`
2. **Guarda de Idempotência (Prevenção de Penalidade Dupla):**
   - Se o jogador digitar uma letra que ele **já acertou** ou **já errou** anteriormente, o jogo ignora o palpite sem tirar tentativa nem duplicar a letra na lista de erradas:
     ```javascript
     if (
       guessedLetters.includes(normalizedLetter) ||
       wrongLetters.includes(normalizedLetter)
     ) {
       return;
     }
     ```
3. **Atualização Funcional Imutável (`Previous State`):**
   - Se `letters.includes(normalizedLetter)` for `true`, adiciona ao array `guessedLetters` usando spread (`[...actualGuessedLetters, normalizedLetter]`);
   - Se for `false`, adiciona ao array `wrongLetters` e reduz `guesses` em 1 (`setGuesses((actualGuesses) => actualGuesses - 1)`).

---

## 5. Monitoramento Reativo de Derrota e Vitória com `useEffect` e `new Set()` (Aulas 86 a 89)

### 5.1 O Hook `useEffect`: Reagindo a Mudanças de Estado
Como as atualizações de estado (`setGuesses`, `setGuessedLetters`) no React são **assíncronas (snapshots)**, não devemos verificar se o jogo acabou na linha logo abaixo de `setGuesses(prev => prev - 1)` dentro de `verifyLetter`.
Em vez disso, usamos o Hook **`useEffect(callback, [dependencias])`**, que executa seu efeito colateral **automaticamente toda vez que uma variável listada no array de dependências muda de valor**:

#### 1. `useEffect` de Condição de Derrota (Monitora `[guesses]` — Aula 86)
```javascript
const clearLetterStates = () => {
  setGuessedLetters([]);
  setWrongLetters([]);
};

useEffect(() => {
  if (guesses <= 0) {
    // Limpa as letras da partida encerrada e navega para a tela de Game Over
    clearLetterStates();
    setGameStage(stages[2].name);
  }
}, [guesses]);
```

#### 2. `useEffect` de Condição de Vitória com `new Set(letters)` (Monitora `[guessedLetters, letters, startGame]` — Aula 87)
- **Por que não comparar `guessedLetters.length === letters.length`?**
  - Na palavra `"banana"` (ou `"ovo"`), o array `letters` tem **6 posições** (`['b', 'a', 'n', 'a', 'n', 'a']`), mas existem apenas **3 letras únicas** (`'b'`, `'a'`, `'n'`).
  - Como `guessedLetters` armazena cada letra acertada apenas 1 vez, `guessedLetters.length` chegará no máximo a `3`, e jamais seria igual a `6`!
- **A Solução com `Set` do JavaScript Moderno (ES6):**
  - A estrutura de dados `new Set(array)` remove automaticamente todos os elementos duplicados de um array.
  - Fazendo `const uniqueLetters = [...new Set(letters)]`, transformamos `['b', 'a', 'n', 'a', 'n', 'a']` em `['b', 'a', 'n']` (`uniqueLetters.length === 3`).
  - Assim que `guessedLetters.length === uniqueLetters.length` (e `uniqueLetters.length > 0`), o jogador descobriu a palavra inteira! Somamos `+100` pontos no placar e chamamos `startGame()` para sortear uma nova palavra imediatamente:

```javascript
useEffect(() => {
  const uniqueLetters = [...new Set(letters)];

  // Condição de vitória (garantindo que uniqueLetters.length > 0 para não disparar antes do jogo começar!)
  if (uniqueLetters.length > 0 && guessedLetters.length === uniqueLetters.length) {
    // Soma +100 pontos usando Previous State
    setScore((actualScore) => (actualScore += 100));

    // Inicia nova rodada com nova palavra secreta
    startGame();
  }
}, [guessedLetters, letters, startGame]);
```

### 5.2 Por Que Envolver `startGame` e `pickWordAndCategory` em `useCallback`? (Aula 88)
No `useEffect` de vitória acima, `startGame` é usada dentro do efeito, portanto o linter oficial do React (`eslint-plugin-react-hooks`) exige que `startGame` esteja no array de dependências `[guessedLetters, letters, startGame]`.
- Se `startGame` fosse uma função normal declarada dentro de `App()`, a cada re-render do `App` ela ganharia um **novo endereço de memória**, fazendo o `useEffect` rodar novamente sem necessidade.
- Ao envolver `pickWordAndCategory` e `startGame` com **`useCallback(fn, [deps])`**, o React mantém a **mesma referência de função** entre renderizações.

---

## 6. Código Completo de Produção do Projeto Secret Word (Aulas 74 a 89)

### 6.1 `src/components/StartScreen.jsx` e `StartScreen.css` (Aula 76)

```css
/* src/components/StartScreen.css */
.start h1 {
  font-size: 3.5em;
  margin-bottom: 0.4em;
}

.start p {
  margin-bottom: 2em;
  color: #ecfa00;
  font-size: 1.2em;
}
```

```jsx
// src/components/StartScreen.jsx
import './StartScreen.css';

export function StartScreen({ startGame }) {
  return (
    <div className="start">
      <h1>Secret Word</h1>
      <p>Clique no botão abaixo para começar a jogar</p>
      <button onClick={startGame}>Começar o jogo</button>
    </div>
  );
}
```

### 6.2 `src/components/Game.jsx` e `Game.css` (Aulas 81 a 84)

```css
/* src/components/Game.css */
.game h1 {
  font-size: 2.5em;
}

.points span {
  font-weight: bold;
}

.tip span {
  color: #ecfa00;
}

.wordContainer {
  margin: 1.5em;
  padding: 1.5em;
  border: 20px solid #ecfa00;
  display: flex;
  justify-content: center;
  flex-wrap: wrap;
}

.letter,
.blankSquare {
  font-size: 70px;
  line-height: 1.5;
  border: 3px solid #000;
  height: 100px;
  width: 100px;
  text-transform: uppercase;
  background-color: #fff;
  color: #000;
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

```jsx
// src/components/Game.jsx
import { useState, useRef } from 'react';
import './Game.css';

export function Game({
  verifyLetter,
  pickedCategory,
  letters,
  guessedLetters,
  wrongLetters,
  guesses,
  score,
}) {
  const [letter, setLetter] = useState('');
  const letterInputRef = useRef(null);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!letter.trim()) return;

    verifyLetter(letter);
    setLetter('');

    // Aula 84: Devolve o foco para o input imediatamente após tentar uma letra
    letterInputRef.current?.focus();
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

      {/* Aula 82 & 83: Quadro da Palavra Secreta */}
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

      {/* Aula 84: Formulário de Palpite com Controlled Input + useRef */}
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

      {/* Aula 83: Histórico de Letras Erradas Já Utilizadas */}
      <div className="wrongLettersContainer">
        <p>Letras já utilizadas:</p>
        {wrongLetters.map((l, i) => (
          <span key={i}>{l}, </span>
        ))}
      </div>
    </div>
  );
}
```

### 6.3 `src/components/GameOver.jsx` e `GameOver.css` (Aula 86)

```css
/* src/components/GameOver.css */
.gameover h2 span {
  color: #ecfa00;
  font-size: 1.5em;
}
```

```jsx
// src/components/GameOver.jsx
import './GameOver.css';

export function GameOver({ retry, score }) {
  return (
    <div className="gameover">
      <h1>Fim de Jogo!</h1>
      <h2>
        A sua pontuação foi: <span>{score}</span>
      </h2>
      <button onClick={retry}>Resetar jogo</button>
    </div>
  );
}
```

### 6.4 Coordenador Principal `src/App.jsx` (Aulas 77 a 88)

```jsx
// src/App.jsx
import { useState, useEffect, useCallback } from 'react';
import './App.css';

import { wordsList } from './data/words';
import { StartScreen } from './components/StartScreen';
import { Game } from './components/Game';
import { GameOver } from './components/GameOver';

const stages = [
  { id: 1, name: 'start' },
  { id: 2, name: 'game' },
  { id: 3, name: 'end' },
];

const INITIAL_GUESSES_QTY = 3;

export default function App() {
  const [gameStage, setGameStage] = useState(stages[0].name);
  const [words] = useState(wordsList);

  const [pickedWord, setPickedWord] = useState('');
  const [pickedCategory, setPickedCategory] = useState('');
  const [letters, setLetters] = useState([]);

  const [guessedLetters, setGuessedLetters] = useState([]);
  const [wrongLetters, setWrongLetters] = useState([]);
  const [guesses, setGuesses] = useState(INITIAL_GUESSES_QTY);
  const [score, setScore] = useState(0);

  // Aula 80 & 88: Sorteia palavra e categoria (memoizado com useCallback)
  const pickWordAndCategory = useCallback(() => {
    const categories = Object.keys(words);
    const category = categories[Math.floor(Math.random() * categories.length)];
    const word = words[category][Math.floor(Math.random() * words[category].length)];
    return { word, category };
  }, [words]);

  const clearLetterStates = () => {
    setGuessedLetters([]);
    setWrongLetters([]);
  };

  // Aula 79, 80 & 88: Inicia o jogo ou uma nova rodada após vitória
  const startGame = useCallback(() => {
    clearLetterStates();
    const { word, category } = pickWordAndCategory();

    const wordLetters = word.split('').map((l) => l.toLowerCase());

    setPickedWord(word);
    setPickedCategory(category);
    setLetters(wordLetters);
    setGameStage(stages[1].name);
  }, [pickWordAndCategory]);

  // Aula 85: Processa o palpite de uma letra
  const verifyLetter = (letter) => {
    const normalizedLetter = letter.toLowerCase();

    // Guarda: ignora se a letra já foi acertada ou errada antes
    if (
      guessedLetters.includes(normalizedLetter) ||
      wrongLetters.includes(normalizedLetter)
    ) {
      return;
    }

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

  // Aula 86: Monitora condição de derrota (tentativas zeradas)
  useEffect(() => {
    if (guesses <= 0) {
      clearLetterStates();
      setGameStage(stages[2].name);
    }
  }, [guesses]);

  // Aula 87: Monitora condição de vitória (todas as letras únicas descobertas)
  useEffect(() => {
    const uniqueLetters = [...new Set(letters)];

    if (uniqueLetters.length > 0 && guessedLetters.length === uniqueLetters.length) {
      setScore((actualScore) => actualScore + 100);
      startGame();
    }
  }, [guessedLetters, letters, startGame]);

  // Aula 86: Reinicia o jogo do zero a partir da tela de GameOver
  const retry = () => {
    setScore(0);
    setGuesses(INITIAL_GUESSES_QTY);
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
```

---

## 7. Resumo de Armadilhas (Checklist de Revisão para o Módulo 6)

| # | Armadilha Comum (Bug) | Por Que Acontece | Correção Recomendada |
| :--- | :--- | :--- | :--- |
| **1** | Vitória dispara sozinha logo ao abrir o site (`score` começa em `100` na tela inicial!) | No mount inicial, `letters` é `[]` e `guessedLetters` é `[]`. Logo, `0 === 0` dá `true` dentro do `useEffect` de vitória! | Exigir `uniqueLetters.length > 0 && guessedLetters.length === uniqueLetters.length` |
| **2** | Palavras com letras repetidas (`"Banana"`, `"Ovo"`) nunca dão vitória | Comparou `guessedLetters.length === letters.length` (`3 === 6`) em vez de contar apenas as letras únicas | Usar `const uniqueLetters = [...new Set(letters)]` para remover duplicatas |
| **3** | Primeira letra da palavra (`"R"` de `"React"`) nunca é reconhecida ao digitar `"r"` | `word.split('')` manteve a primeira letra maiúscula `'R'`, enquanto o input converteu para `'r'` | Normalizar ambos os lados: `word.split('').map(l => l.toLowerCase())` e `letter.toLowerCase()` |
| **4** | Letras da palavra anterior continuam preenchidas ao avançar para a próxima palavra | `startGame()` sorteou nova palavra mas esqueceu de limpar `guessedLetters` e `wrongLetters` | Chamar `clearLetterStates()` no início de `startGame()` |
| **5** | Jogador perde 2 tentativas ao digitar a mesma letra errada duas vezes | Faltou checar se a letra já estava em `guessedLetters` ou `wrongLetters` antes de decrementar `guesses` | Adicionar guarda `if (guessedLetters.includes(l) \|\| wrongLetters.includes(l)) return;` |


---

## 8. Prática Guiada & Desafio de Extensão do Secret Word (High Score em `localStorage`, Validação Regex e Botão de Dica Extra)

Para consolidar o estudo da Seção 6 além do jogo base, este desafio prático adiciona **3 recursos reais de produção**:
1. **Validação Estrita de Caracteres (Bloqueio de Números e Símbolos):** Impede que o usuário desperdice tentativas digitando números (`1`, `2`) ou caracteres especiais (`@`, `#`, espaço) via expressão regular `/^[a-záàâãéèêíïóôõöúçñ]$/i`.
2. **Recorde Persistente (`highScore` no `localStorage`):** Utiliza um `useEffect` que sincroniza a maior pontuação já atingida pelo jogador com o `localStorage` do navegador.
3. **Botão de "Revelar Letra (Dica Extra -25 pts)":** Permite ao jogador gastar `25 pontos` para revelar automaticamente uma letra ainda oculta da palavra secreta.

```jsx
// Extensão de Produção para o App.jsx do Secret Word
import { useState, useEffect } from 'react';

const VALID_LETTER_REGEX = /^[a-záàâãéèêíïóôõöúçñ]$/i;
const HIGH_SCORE_STORAGE_KEY = 'secret_word_high_score_v1';

export function useSecretWordExtensions({
  score,
  setScore,
  letters,
  guessedLetters,
  setGuessedLetters,
}) {
  // 1. High Score inicializado via Lazy Initializer do useState lendo o localStorage
  const [highScore, setHighScore] = useState(() => {
    const saved = localStorage.getItem(HIGH_SCORE_STORAGE_KEY);
    return saved ? Number(saved) : 0;
  });

  // 2. Atualiza o recorde sempre que o score da partida atual superar o highScore
  useEffect(() => {
    if (score > highScore) {
      setHighScore(score);
      localStorage.setItem(HIGH_SCORE_STORAGE_KEY, String(score));
    }
  }, [score, highScore]);

  // 3. Validador de letra antes de processar o palpite
  const isValidSingleLetter = (rawInput) => {
    const trimmed = String(rawInput || '').trim();
    return trimmed.length === 1 && VALID_LETTER_REGEX.test(trimmed);
  };

  // 4. Dica Extra: Revela 1 letra ainda não descoberta em troca de 25 pontos
  const buyExtraHintLetter = () => {
    if (score < 25) return false;

    const missingLetters = [...new Set(letters)].filter(
      (l) => !guessedLetters.includes(l)
    );
    if (missingLetters.length === 0) return false;

    const randomMissing =
      missingLetters[Math.floor(Math.random() * missingLetters.length)];

    setScore((prev) => prev - 25);
    setGuessedLetters((prev) => [...prev, randomMissing]);
    return true;
  };

  return {
    highScore,
    isValidSingleLetter,
    buyExtraHintLetter,
  };
}
```

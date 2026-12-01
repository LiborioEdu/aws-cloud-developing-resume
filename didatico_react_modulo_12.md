# React Frontend — Módulo 12 (`react-modulo-12`): 12. Projeto ReactGram (MERN + Redux Toolkit) & Deploy em Produção (Seções 12, 13 e 14 — Aulas 187 a 316)

> **Referência de Formatação para o Antigravity Design:** Este documento segue exatamente o padrão didático de **documentação para estudo** estabelecido em `modules/react-modulo-01.html`, `modules/react-modulo-02.html` e nos módulos 3 a 11, contendo o identificador de módulo `react-modulo-12`, as 6 âncoras oficiais (`#react12-arquitetura-mern`, `#react12-redux-toolkit`, `#react12-services-slices`, `#react12-context-vs-rtk`, `#react12-build-deploy`, `#react12-lab`), diagramas arquiteturais, tabelas comparativas (incluindo **Context API vs. Redux Toolkit** e **GitHub Pages vs. Vercel**), blocos de código JSX/JS/JSON comentados e callouts `.callout-alerta` e `.callout-dica`.

---

<span class="anchor" id="react-modulo-12"></span>
# 12. ReactGram (Redux Toolkit) & Deploy em Produção

---

<span class="anchor-h2" id="react12-arquitetura-mern"></span>
## 1. Arquitetura Full-Stack ReactGram: Express, MongoDB, JWT, Multer e `FormData` (Seção 12 — Aulas 187 a 249)

Chegamos ao grand finale da trilha **React Frontend**! Enquanto no Módulo 10 (MiniBlog) consumimos um BaaS gerenciado (Firebase), no **ReactGram** — uma rede social de fotos inspirada no Instagram — construímos e integramos uma arquitetura **Full-Stack MERN** completa (**M**ongoDB, **E**xpress, **R**eact, **N**ode.js) com autenticação própria via **JWT**, upload binário de imagens com **Multer + `FormData`**, gerenciamento de estado global escalável com **Redux Toolkit (RTK)** e publicação profissional em nuvem (**GitHub Pages** e **Vercel**).

### 1.1 Diagrama de Arquitetura Full-Stack (MERN Stack)

Observe como cada camada tem uma fronteira clara de responsabilidade, comunicando-se via API REST sobre HTTP (JSON para metadados e `multipart/form-data` para imagens):

```text
┌──────────────────────────────────────────────────────────┐
│               FRONT-END SPA (React + Vite)               │
│  Components ──► dispatch(Thunk) ──► Slices (RTK/Immer)   │
│                                           │              │
│                                    Services Layer        │
│                                  (requestConfig.js)      │
└──────────────────────────┬───────────────────────────────┘
                           │ HTTP: JSON ou FormData
                           │ Header: Authorization: Bearer <JWT>
                           ▼
┌──────────────────────────────────────────────────────────┐
│            BACK-END API REST (Node.js + Express)         │
│  ┌────────────────────────────────────────────────────┐  │
│  │ Middlewares de Borda:                              │  │
│  │ • cors({ credentials: true, origin: FRONTEND_URL })│  │
│  │ • express-validator (handleValidation)             │  │
│  │ • authGuard (jwt.verify → anexa req.user)          │  │
│  │ • imageUpload (Multer diskStorage → req.file)      │  │
│  └────────────────────────┬───────────────────────────┘  │
│                           ▼                              │
│     Controllers (UserController / PhotoController)       │
│           │                                  │           │
│           ▼                                  ▼           │
│  [ MongoDB Atlas / Mongoose ]    [ Static /uploads/* ]   │
│  • users (password hash bcrypt)  • /uploads/users/       │
│  • photos (likes[], comments[])  • /uploads/photos/      │
└──────────────────────────────────────────────────────────┘
```

### 1.2 Os 3 Pilares da Integração Front-End ↔ Back-End no ReactGram

#### 1. CORS (*Cross-Origin Resource Sharing*) e Servindo Arquivos Estáticos
Em desenvolvimento, o React roda em `http://localhost:5173` (Vite) e o Express em `http://localhost:5000`. Em produção, o front-end fica em `https://meu-reactgram.vercel.app` e a API em outro domínio. Por segurança, o navegador bloqueia requisições entre origens distintas (*Same-Origin Policy*) até que o Back-end libere explicitamente a origem do Front-end e exponha a pasta `/uploads`:

```javascript
// backend/app.js — Configuração essencial de CORS e diretório público de uploads
const express = require('express');
const path = require('path');
const cors = require('cors');

const app = express();

// Habilita leitura de JSON e payloads form-urlencoded
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

// Libera requisições vindas exclusivamente da origem confiável do Front-end
app.use(
  cors({
    credentials: true,
    origin: process.env.FRONTEND_URL || 'http://localhost:5173',
  })
);

// Expõe as imagens salvas pelo Multer para que <img src={`${uploads}/photos/${photo.image}`} /> funcione
app.use('/uploads', express.static(path.join(__dirname, '/uploads')));
```

#### 2. Autenticação Stateless com JWT (`Authorization: Bearer <token>`)
1. No **Registro**, a API nunca salva a senha em texto puro: gera um *salt* + hash com **`bcryptjs`** e persiste no MongoDB.
2. No **Login** (ou após o registro), a API assina um **JSON Web Token** (`jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: '7d' })`) e devolve `{ _id, token }` ao React.
3. O Front-end armazena `{ _id, token }` no `localStorage` + na Store do Redux e envia o cabeçalho `Authorization: Bearer <token>` em toda rota protegida.
4. No Back-end, o middleware **`authGuard`** extrai o token, executa `jwt.verify(token, jwtSecret)` e injeta o usuário autenticado em `req.user` (sempre removendo o campo de senha via **`.select('-password')`**!).

#### 3. Upload de Imagens: `Multer` (Back-end) + `FormData` (Front-end)
JSON puro é ótimo para texto, números e arrays, mas **não transporta arquivos binários** de maneira eficiente. Para publicar fotos ou atualizar o avatar de perfil, usamos o padrão **`multipart/form-data`**:

- **No Back-end (`middlewares/imageUpload.js`):** o `multer` configura o destino (`/uploads/users` ou `/uploads/photos`), gera nomes únicos (`Date.now() + path.extname(file.originalname)`) e bloqueia arquivos maliciosos validando a extensão (`/\.(png|jpg|jpeg|webp)$/i`).
- **No Front-end (React):** construímos um objeto nativo **`new FormData()`** e anexamos tanto os campos de texto quanto o objeto `File` vindo de `e.target.files[0]`:

```jsx
// Montando o payload FormData no componente de publicação (Publish / Profile)
const handleSubmit = (e) => {
  e.preventDefault();

  const photoData = { title, image }; // `image` é o File capturado em e.target.files[0]
  const formData = new FormData();

  // Anexa dinamicamente cada chave ('title' e 'image') ao FormData multipart
  Object.keys(photoData).forEach((key) => {
    formData.append(key, photoData[key]);
  });

  // Despacha o thunk do Redux Toolkit passando o FormData pronto
  dispatch(publishPhoto(formData));
};
```

<div class="callout-alerta">
  <p><strong>⚠️ REGRA CRÍTICA DO <code>fetch()</code> COM <code>FormData</code> — NUNCA Defina <code>Content-Type</code> Manualmente!</strong><br>
  Um dos bugs mais clássicos ao integrar React + Multer é escrever <code>headers: { 'Content-Type': 'multipart/form-data' }</code> no <code>fetch()</code>. <strong>NUNCA FAÇA ISSO!</strong> Quando o <code>body</code> é uma instância de <code>FormData</code>, o navegador gera automaticamente o cabeçalho completo com o delimitador criptográfico obrigatório: <code>Content-Type: multipart/form-data; boundary=----WebKitFormBoundary7MA4...</code>. Se você definir o header manualmente sem o <code>boundary</code>, o Multer não consegue separar os pedaços do arquivo e <code>req.file</code> chega <code>undefined</code> no Express!</p>
</div>

---

<span class="anchor-h2" id="react12-redux-toolkit"></span>
## 2. Redux Toolkit na Prática: `configureStore`, `createSlice`, Immer e `createAsyncThunk` (Seção 13 — Aulas 250 a 270)

No ReactGram, dezenas de telas precisam compartilhar e manter em sincronia os mesmos dados: a `Navbar` precisa saber se o usuário está logado, a página `Profile` precisa mostrar a foto recém-publicada no topo instantaneamente, a `Home` precisa refletir um *like* dado dentro da página `/photos/:id` e a página `Search` precisa exibir resultados filtrados.

Para gerenciar esse estado global com previsibilidade, utilizamos o **Redux Toolkit (`@reduxjs/toolkit` + `react-redux`)** — o padrão oficial e único recomendado pela equipe do Redux (substituindo completamente o Redux clássico verboso).

```bash
# Instalação oficial do Redux Toolkit + bindings para React
npm install @reduxjs/toolkit react-redux
```

### 2.1 Os 4 Blocos Fundamentais do Redux Toolkit (RTK)

| API do RTK | Papel Arquitetural | Benefício Prático Frente ao Redux Clássico |
| :--- | :--- | :--- |
| **`configureStore()`** | Cria a Store global combinando todos os *reducers* de domínio (`auth`, `user`, `photo`) | Já embute o **Redux Thunk**, conecta o **Redux DevTools** automaticamente e ativa checagens de mutabilidade/serialização em dev |
| **`createSlice()`** | Agrupa em um único arquivo o `initialState`, os `reducers` síncronos e os `extraReducers` assíncronos de uma fatia de estado | Gera automaticamente *action types* (`'auth/reset'`) e *action creators* (`reset()`), eliminando arquivos gigantes de constantes |
| **Immer (embutido)** | Motor de imutabilidade transparente dentro do `createSlice` | Permite escrever `state.photos.unshift(novaFoto)` ou `state.loading = true` enquanto o Immer produz uma **cópia 100% imutável** nos bastidores |
| **`createAsyncThunk()`** | Encapsula chamadas HTTP assíncronas (`fetch`/Services) com máquina de estados padronizada | Dispara automaticamente 3 ações de ciclo de vida: **`pending`** (carregando), **`fulfilled`** (sucesso) e **`rejected`** (erro controlado via `rejectWithValue`) |

### 2.2 Configurando a Store Global (`src/store.js`) e o `<Provider>` (`src/main.jsx`)

```javascript
// frontend/src/store.js
import { configureStore } from '@reduxjs/toolkit';
import authReducer from './slices/authSlice';
import userReducer from './slices/userSlice';
import photoReducer from './slices/photoSlice';

export const store = configureStore({
  reducer: {
    // Cada chave abaixo vira uma fatia acessível via useSelector((state) => state.<chave>)
    auth: authReducer,
    user: userReducer,
    photo: photoReducer,
  },
});
```

```jsx
// frontend/src/main.jsx
import React from 'react';
import ReactDOM from 'react-dom/client';
import { Provider } from 'react-redux';
import { store } from './store';
import App from './App';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {/* O <Provider> injeta a store do Redux Toolkit para toda a árvore de componentes */}
    <Provider store={store}>
      <App />
    </Provider>
  </React.StrictMode>
);
```

### 2.3 Ciclo de Vida de um `createAsyncThunk` + `extraReducers` (Builder Callback)

Sempre que um componente executa `dispatch(publishPhoto(formData))`, o Redux Toolkit percorre automaticamente este fluxo determinístico:

```text
  dispatch(publishPhoto(formData))
               │
               ▼
     1. photo/publish/pending      ──► builder.addCase(publishPhoto.pending): loading = true; error = null
               │
        [Executa Service HTTP]
               │
         ┌─────┴─────┐
    (Sucesso)     (Erro da API: return thunkAPI.rejectWithValue(msg))
         │           │
         ▼           ▼
 2a. fulfilled   2b. rejected
  loading=false   loading=false
  photos.unshift  error=action.payload
  message="OK!"
```

<div class="callout-alerta">
  <p><strong>⚠️ 3 Armadilhas Comuns no Redux Toolkit (RTK v2+ e Immer):</strong></p>
  <ul>
    <li><strong>1. Notação de objeto no <code>extraReducers</code> foi REMOVIDA no RTK 2.0+:</strong> Use <strong>sempre</strong> a sintaxe de callback <code>extraReducers: (builder) =&gt; { builder.addCase(...) }</code>.</li>
    <li><strong>2. Nunca misture mutação direta com <code>return</code> no mesmo reducer do Immer:</strong> Dentro de um reducer do <code>createSlice</code>, você pode mutar propriedades (<code>state.loading = false</code>) <strong>OU</strong> retornar um novo objeto inteiro (<code>return { ...initialState }</code>) — fazer os dois na mesma função causa um erro imediato do Immer!</li>
    <li><strong>3. Esquecer <code>thunkAPI.rejectWithValue(erro)</code>:</strong> Se sua API Express retornar status HTTP 422 com <code>{ errors: ['Senha inválida'] }</code> e seu thunk apenas fizer <code>return data</code> em vez de <code>return thunkAPI.rejectWithValue(data.errors[0])</code>, o RTK considerará a Promise resolvida e disparará <strong><code>fulfilled</code> em vez de <code>rejected</code></strong>!</li>
  </ul>
</div>

---

<span class="anchor-h2" id="react12-services-slices"></span>
## 3. Padrão Services + Slices: `requestConfig`, Auth, User e Photo Slices (Seção 13 — Aulas 271 a 305)

Uma das maiores lições arquiteturais do **ReactGram** é a separação limpa entre **Services** (que conhecem URLs HTTP, headers e `fetch`) e **Slices** (que conhecem apenas o estado da aplicação no Redux). Se amanhã você trocar `fetch` por `axios`, mexe apenas na pasta `src/services/` sem encostar nos componentes nem nos reducers!

### 3.1 O Helper Centralizado `requestConfig` (`src/utils/config.js`)

Em vez de repetir blocos `headers` e `JSON.stringify` em 15 endpoints diferentes, criamos uma função fábrica `requestConfig(method, data, token, image)` que trata automaticamente os **3 tipos de requisição** da aplicação (JSON, `FormData` com imagem e `GET`/`DELETE` sem body) + injeção do JWT:

```javascript
// frontend/src/utils/config.js
export const api = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
export const uploads = import.meta.env.VITE_UPLOADS_URL || 'http://localhost:5000/uploads';

/**
 * Gera o objeto `init` do fetch() de forma segura e reutilizável:
 * 1. `image = true` → envia `FormData` puro SEM definir Content-Type (browser gera o boundary!)
 * 2. `DELETE` ou `data === null` → requisição sem body
 * 3. Demais casos (POST/PUT JSON) → serializa JSON e adiciona Content-Type: application/json
 * 4. `token` presente → injeta automaticamente Authorization: Bearer <token>
 */
export function requestConfig(method, data, token = null, image = null) {
  let config;

  if (image) {
    config = {
      method,
      body: data, // Instância de FormData
      headers: {},
    };
  } else if (method === 'DELETE' || data === null) {
    config = {
      method,
      headers: {},
    };
  } else {
    config = {
      method,
      body: JSON.stringify(data),
      headers: {
        'Content-Type': 'application/json',
      },
    };
  }

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
}
```

### 3.2 `authService.js` + `authSlice.js`: Autenticação Persistente com `localStorage`

```javascript
// frontend/src/services/authService.js
import { api, requestConfig } from '../utils/config';

const register = async (data) => {
  const config = requestConfig('POST', data);
  try {
    const res = await fetch(`${api}/users/register`, config);
    const json = await res.json();

    // Só persiste no localStorage se o back-end devolveu um usuário válido com _id e token
    if (json._id) {
      localStorage.setItem('user', JSON.stringify(json));
    }
    return json;
  } catch (error) {
    return { errors: ['Erro de conexão com o servidor. Tente novamente.'] };
  }
};

const login = async (data) => {
  const config = requestConfig('POST', data);
  try {
    const res = await fetch(`${api}/users/login`, config);
    const json = await res.json();

    if (json._id) {
      localStorage.setItem('user', JSON.stringify(json));
    }
    return json;
  } catch (error) {
    return { errors: ['Erro de conexão com o servidor. Tente novamente.'] };
  }
};

const logout = () => {
  localStorage.removeItem('user');
};

export const authService = { register, login, logout };
```

```javascript
// frontend/src/slices/authSlice.js
import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { authService } from '../services/authService';

// Reidrata a sessão do usuário caso ele recarregue a página (F5)
const savedUser = JSON.parse(localStorage.getItem('user') || 'null');

const initialState = {
  user: savedUser,
  error: null,
  success: false,
  loading: false,
};

export const register = createAsyncThunk('auth/register', async (user, thunkAPI) => {
  const data = await authService.register(user);
  if (data.errors) {
    return thunkAPI.rejectWithValue(data.errors[0]);
  }
  return data;
});

export const login = createAsyncThunk('auth/login', async (user, thunkAPI) => {
  const data = await authService.login(user);
  if (data.errors) {
    return thunkAPI.rejectWithValue(data.errors[0]);
  }
  return data;
});

export const logout = createAsyncThunk('auth/logout', async () => {
  authService.logout();
});

export const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    // Limpa flags temporárias ao entrar/sair das páginas de Login e Cadastro
    reset: (state) => {
      state.loading = false;
      state.error = null;
      state.success = false;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(register.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(register.fulfilled, (state, action) => {
        state.loading = false;
        state.success = true;
        state.error = null;
        state.user = action.payload;
      })
      .addCase(register.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
        state.user = null;
      })
      .addCase(login.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(login.fulfilled, (state, action) => {
        state.loading = false;
        state.success = true;
        state.error = null;
        state.user = action.payload;
      })
      .addCase(login.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
        state.user = null;
      })
      .addCase(logout.fulfilled, (state) => {
        state.loading = false;
        state.success = true;
        state.error = null;
        state.user = null;
      });
  },
});

export const { reset } = authSlice.actions;
export default authSlice.reducer;
```

### 3.3 `userSlice.js` e `photoSlice.js`: Lendo o JWT via `thunkAPI.getState()`

Um recurso poderosíssimo do `createAsyncThunk` é **`thunkAPI.getState()`**: dentro de qualquer thunk do `userSlice` ou do `photoSlice`, você consegue ler o token JWT diretamente do `authSlice` (`thunkAPI.getState().auth.user.token`) — sem jamais precisar trafegar o token manualmente como prop pelos seus componentes React!

```javascript
// frontend/src/slices/photoSlice.js — Publish (FormData), Like, Comment, Delete e Search
import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { photoService } from '../services/photoService';

const initialState = {
  photos: [],
  photo: {},
  error: null,
  success: false,
  loading: false,
  message: null,
};

export const publishPhoto = createAsyncThunk('photo/publish', async (formData, thunkAPI) => {
  const token = thunkAPI.getState().auth.user.token;
  const data = await photoService.publishPhoto(formData, token);
  if (data.errors) return thunkAPI.rejectWithValue(data.errors[0]);
  return data;
});

export const likePhoto = createAsyncThunk('photo/like', async (photoId, thunkAPI) => {
  const token = thunkAPI.getState().auth.user.token;
  const data = await photoService.like(photoId, token);
  if (data.errors) return thunkAPI.rejectWithValue(data.errors[0]);
  return data;
});

export const commentPhoto = createAsyncThunk('photo/comment', async (commentData, thunkAPI) => {
  const token = thunkAPI.getState().auth.user.token;
  const data = await photoService.comment({ comment: commentData.comment }, commentData.id, token);
  if (data.errors) return thunkAPI.rejectWithValue(data.errors[0]);
  return data;
});

export const deletePhoto = createAsyncThunk('photo/delete', async (photoId, thunkAPI) => {
  const token = thunkAPI.getState().auth.user.token;
  const data = await photoService.deletePhoto(photoId, token);
  if (data.errors) return thunkAPI.rejectWithValue(data.errors[0]);
  return data;
});

export const searchPhotos = createAsyncThunk('photo/search', async (query, thunkAPI) => {
  const token = thunkAPI.getState().auth.user.token;
  return await photoService.searchPhotos(query, token);
});

export const photoSlice = createSlice({
  name: 'photo',
  initialState,
  reducers: {
    resetMessage: (state) => {
      state.message = null;
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(publishPhoto.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(publishPhoto.fulfilled, (state, action) => {
        state.loading = false;
        state.success = true;
        state.photo = action.payload;
        // Immer converte .unshift() em uma atualização 100% imutável colocando a foto no topo do feed!
        state.photos.unshift(action.payload);
        state.message = 'Foto publicada com sucesso!';
      })
      .addCase(publishPhoto.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(likePhoto.fulfilled, (state, action) => {
        state.loading = false;
        state.success = true;
        // Atualiza tanto o detalhe da foto individual quanto o card correspondente no feed!
        if (state.photo.likes) {
          state.photo.likes.push(action.payload.userId);
        }
        state.photos.forEach((photo) => {
          if (photo._id === action.payload.photoId) {
            photo.likes.push(action.payload.userId);
          }
        });
        state.message = action.payload.message;
      })
      .addCase(commentPhoto.fulfilled, (state, action) => {
        state.loading = false;
        state.success = true;
        state.photo.comments.push(action.payload.comment);
        state.message = action.payload.message;
      })
      .addCase(deletePhoto.fulfilled, (state, action) => {
        state.loading = false;
        state.success = true;
        state.photos = state.photos.filter((photo) => photo._id !== action.payload.id);
        state.message = action.payload.message;
      })
      .addCase(searchPhotos.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(searchPhotos.fulfilled, (state, action) => {
        state.loading = false;
        state.success = true;
        state.photos = action.payload;
      });
  },
});

export const { resetMessage } = photoSlice.actions;
export default photoSlice.reducer;
```

<div class="callout-dica">
  <p><strong>💡 Padrão de Limpeza de Mensagens (Custom Hook <code>useResetComponentMessage</code>):</strong> Como o estado do Redux é global, se você publicar uma foto e navegar rapidamente para outra página, a mensagem <code>"Foto publicada com sucesso!"</code> continuará na store. Por isso, no ReactGram encapsulamos a limpeza em um Custom Hook simples: <code>export const useResetComponentMessage = (dispatch) =&gt; () =&gt; setTimeout(() =&gt; dispatch(resetMessage()), 2500);</code> — além de chamar <code>dispatch(reset())</code> no <code>useEffect</code> ao montar páginas de Login e Registro!</p>
</div>

---

<span class="anchor-h2" id="react12-context-vs-rtk"></span>
## 4. Context API vs. Redux Toolkit: Critérios de Decisão Arquitetural

Uma das perguntas mais frequentes em entrevistas de Front-end Pleno/Sênior é: *"Se o React já tem Context API + `useReducer` nativamente, por que projetos grandes ainda adotam Redux Toolkit?"*

A resposta curta é que **Context API é um mecanismo de Injeção de Dependências**, enquanto o **Redux Toolkit é um Gerenciador de Estado Global + Motor de Fluxos Assíncronos**. Eles não são inimigos — cada um brilha em um tamanho e perfil de problema diferente!

### 4.1 Tabela Comparativa: Context API (+ `useReducer`) vs. Redux Toolkit (RTK)

| Critério Arquitetural | Context API (+ `useReducer`) | Redux Toolkit (`@reduxjs/toolkit`) |
| :--- | :--- | :--- |
| **Propósito Principal** | Compartilhar dados de **baixa frequência de mudança** na árvore sem *Prop Drilling* | Gerenciar estado global complexo com **múltiplas entidades interdependentes** e atualizações frequentes |
| **Granularidade de Re-render** | Quando `value` muda, **TODOS** os componentes que chamam `useContext` re-renderizam | **`useSelector` granular:** um componente só re-renderiza se a fatia exata selecionada mudar (`===`) |
| **Fluxos Assíncronos (HTTP)** | Exige escrever Custom Hooks manuais (`useFetch`, `useInsertDocument`) | Nativo via **`createAsyncThunk`** (`pending` / `fulfilled` / `rejected` + `rejectWithValue`) ou **RTK Query** |
| **Imutabilidade** | Manual com spreads aninhados (`{ ...state, items: [...] }`) | Automática via **Immer** dentro de `createSlice` |
| **Rastreabilidade & Debug** | Apenas inspeção estática na aba *Components* do React DevTools | **Redux DevTools** completo: log cronológico de todas as *actions*, *state diff* e **Time-Travel Debugging** |
| **Tamanho no Bundle** | **0 KB** (nativo do próprio React) | ~12–15 KB gzipped (`@reduxjs/toolkit` + `react-redux`) |
| **Exemplos Ideais na Nossa Trilha** | Tema (`dark`/`light`), idioma (`i18n`), sessão de usuário em apps enxutos (**MiniBlog — Módulo 10**) | Redes sociais, dashboards complexos, e-commerces com carrinho + filtros + notificações + feed (**ReactGram — Módulo 12**) |

### 4.2 Guia Rápido de Decisão (Fluxograma Mental)

- **O estado pertence a apenas 1 componente ou a 1 pai e 1 filho direto?** → Use **`useState`** (ou **`useReducer`** se houver várias regras de transição).
- **O dado é global, mas muda raramente** (tema visual, idioma, sessão do usuário logado)? → **Context API** é mais simples e adiciona zero dependências.
- **O estado global muda com frequência, possui várias fatias interdependentes (`auth` + `user` + `photos` + `notifications`) ou exige histórico de auditoria no Redux DevTools?** → **Redux Toolkit** é a escolha profissional certa!

<div class="callout-dica">
  <p><strong>💡 Seletores Granulares no <code>useSelector</code>:</strong> Para aproveitar ao máximo a performance do Redux Toolkit, prefira selecionar exatamente o pedaço que o componente precisa — por exemplo, <code>const loading = useSelector((state) =&gt; state.photo.loading);</code> — em vez de desestruturar a store inteira de uma vez. Assim, quando um comentário for adicionado em <code>state.photo.photo</code>, componentes que observam apenas <code>state.auth.user</code> permanecem 100% intocados!</p>
</div>

---

<span class="anchor-h2" id="react12-build-deploy"></span>
## 5. Build de Produção com Vite e Deploy no GitHub Pages e Vercel (Seção 14 — Aulas 306 a 316)

Código que roda apenas em `http://localhost:5173` ainda não resolve problemas reais. Na Seção 14 fechamos o ciclo profissional completo: **compilar um bundle otimizado de produção** com o Vite e **publicar a SPA na nuvem** sem quebrar rotas do React Router!

### 5.1 Build de Produção com Vite (`npm run build`, `dist/` e Variáveis `VITE_*`)

Quando você executa **`npm run build`**, o Vite aciona o empacotador **Rollup** para executar 4 transformações críticas na pasta **`dist/`**:
1. **Transpilação & Bundling:** Converte JSX/ESM moderno em pacotes otimizados para navegadores;
2. **Tree-Shaking:** Elimina funções e módulos importados que nunca foram efetivamente usados;
3. **Minificação + Content Hash:** Comprime JS/CSS e renomeia os arquivos (ex.: `dist/assets/index-8f3a1c2d.js`) para habilitar **cache agressivo em CDN** sem risco de o usuário carregar versão antiga após um novo deploy;
4. **Injeção Estática de Variáveis `VITE_*`:** Todas as referências a `import.meta.env.VITE_API_URL` são **substituídas em tempo de build** pelos valores configurados no `.env.production` ou no painel da plataforma (Vercel/GitHub Secrets).

```bash
# 1. Gera a pasta otimizada dist/ pronta para produção
npm run build

# 2. Sobe um servidor local servindo a pasta dist/ para testar ANTES do deploy!
npm run preview
```

### 5.2 Deploy no GitHub Pages (`vite.config.js`, GitHub Actions / `gh-pages` e Rotas SPA)

Quando você publica um repositório no **GitHub Pages de Projeto**, a URL final **não** fica na raiz `/`, mas em um subcaminho: `https://<seu-usuario>.github.io/<nome-do-repositorio>/`. Por isso, há **3 passos indispensáveis**:

#### Passo 1 — Configurar `base` no `vite.config.js`
```javascript
// vite.config.js — Obrigatório para GitHub Pages de projeto!
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Substitua pelo nome EXATO do seu repositório no GitHub (com barras no início e fim!)
  base: '/reactgram-frontend/',
});
```

#### Passo 2 — Publicar (Via GitHub Actions Oficial ou pacote `gh-pages`)
A documentação oficial do Vite recomenda o **GitHub Actions** (CI/CD automático a cada `git push` na branch `main` — habilite *Settings → Pages → Source: GitHub Actions*):

```yaml
# .github/workflows/deploy.yml — Deploy automático Vite → GitHub Pages
name: Deploy SPA no GitHub Pages

on:
  push:
    branches: ['main']

permissions:
  contents: read
  pages: write
  id-token: write

jobs:
  build-and-deploy:
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: 'npm'
      - run: npm ci
      - run: npm run build
      - uses: actions/upload-pages-artifact@v3
        with:
          path: './dist'
      - id: deployment
        uses: actions/deploy-pages@v4
```

*(Alternativa rápida via CLI local com `npm install -D gh-pages`: adicione `"predeploy": "npm run build"` e `"deploy": "gh-pages -d dist"` em `package.json` e rode `npm run deploy`.)*

#### Passo 3 — Lidando com Sub-rotas SPA no GitHub Pages
Como o GitHub Pages é um servidor de arquivos estáticos puro que **não suporta rewrites server-side**, apertar `F5` em `/reactgram-frontend/photos/123` gera um **404 Not Found**. As duas saídas oficiais no GitHub Pages são:
- Usar **`<HashRouter>`** do `react-router-dom` (URLs ficam `/#/photos/123`, funcionando 100% sem configuração de servidor); **ou**
- Copiar `dist/index.html` para `dist/404.html` no passo de build (fallback SPA simples).

### 5.3 Deploy Profissional na Vercel (`vercel.json` com Rewrites para `<BrowserRouter>`)

Para aplicações React modernas com **`<BrowserRouter>`** (URLs limpas `/photos/123`, `/search?q=praia`), a **Vercel** oferece experiência de classe mundial:
- Conecta direto ao repositório GitHub com deploy automático a cada `git push`;
- Gera **Preview URLs isoladas** para cada Pull Request;
- Gerencia **Environment Variables** (`VITE_API_URL`, `VITE_UPLOADS_URL`) por ambiente (*Production*, *Preview*, *Development*) via painel web com HTTPS automático;
- Suporta nativamente **Rewrites na CDN Edge** via arquivo **`vercel.json`** na raiz do projeto:

```json
{
  "rewrites": [
    {
      "source": "/(.*)",
      "destination": "/index.html"
    }
  ]
}
```

**Por que o `vercel.json` acima resolve o erro 404 do F5?**
Quando o usuário acessa diretamente `https://meu-reactgram.vercel.app/photos/64f9a1` ou recarrega a aba, o arquivo físico `/photos/64f9a1` não existe na pasta `dist/`. A regra `rewrites` instrui a CDN da Vercel a entregar `/index.html` mantendo a URL intacta na barra de endereços; o React carrega, o `<BrowserRouter>` lê `/photos/64f9a1` e renderiza imediatamente a página `<Photo />`!

### 5.4 Tabela Comparativa: GitHub Pages vs. Vercel para SPAs React

| Critério | GitHub Pages | Vercel |
| :--- | :--- | :--- |
| **Tipo de Hospedagem** | Estático puro atrelado a repositórios GitHub | Edge CDN moderna com suporte nativo a SPAs, Rewrites e Serverless Functions |
| **Configuração de Caminho (`base`)** | Exige `base: '/nome-do-repo/'` no `vite.config.js` (para páginas de projeto) | Roda direto na raiz `/` (sem alterar `base`) |
| **Suporte a `<BrowserRouter>` (F5 em sub-rotas)** | **Limitado** — exige `<HashRouter>` ou fallback com `404.html` | **Nativo e limpo** — basta 1 arquivo `vercel.json` com `rewrites` |
| **Variáveis de Ambiente (`VITE_*`)** | Via *GitHub Actions Secrets/Variables* no workflow YAML | Painel visual dedicado por ambiente (*Prod / Preview / Dev*) |
| **Preview de Pull Requests** | Não nativo | **Automático** (cada PR ganha sua própria URL HTTPS de teste!) |
| **Custo (Projetos Pessoais/Portfólio)** | Gratuito (repositórios públicos) | Plano Hobby gratuito e generoso |
| **Quando Escolher** | Documentações estáticas, landing pages simples e demos abertas no GitHub | **Padrão ouro** para aplicações React SPA com rotas dinâmicas, portfólios e apps conectados a APIs |

<div class="callout-alerta">
  <p><strong>⚠️ Checklist Anti-Tela Branca no Deploy (Os 3 Erros Mais Comuns):</strong></p>
  <ol>
    <li><strong>Tela branca com 404 nos arquivos <code>/assets/index-*.js</code> no GitHub Pages:</strong> Você esqueceu de definir <code>base: '/nome-exato-do-repo/'</code> no <code>vite.config.js</code>!</li>
    <li><strong>404 ao apertar F5 em <code>/photos/123</code> na Vercel:</strong> Você esqueceu de criar o <code>vercel.json</code> com <code>rewrites</code> na raiz do projeto (junto ao <code>package.json</code>)!</li>
    <li><strong>API continua chamando <code>http://localhost:5000</code> em produção:</strong> Você esqueceu de cadastrar <code>VITE_API_URL</code> nas <em>Environment Variables</em> da Vercel/GitHub Actions e disparar um novo build (lembre-se: variáveis <code>VITE_*</code> são injetadas no momento do <code>npm run build</code>!).</li>
  </ol>
</div>

---

<span class="anchor-h2" id="react12-lab"></span>
## 6. Laboratório Prático Guiado: Mini-Feed RTK + Upload `FormData` & Deploy SPA

Para encerrar a trilha **React Frontend** com chave de ouro, vamos construir e publicar um **Mini-Feed com Redux Toolkit + Upload via `FormData` + Roteamento SPA** pronto para deploy real na **Vercel** (ou **GitHub Pages**).

### 6.1 Roteiro Passo a Passo do Laboratório

1. **Scaffold do Projeto:**
   ```bash
   npm create vite@latest reactgram-mini-lab -- --template react
   cd reactgram-mini-lab
   npm install @reduxjs/toolkit react-redux react-router-dom
   ```
2. **Arquitetura de Pastas:**
   ```text
   reactgram-mini-lab/
   ├── vercel.json                # Rewrites SPA para <BrowserRouter> na Vercel
   ├── .env.example               # Modelo de variáveis VITE_API_URL
   └── src/
       ├── store.js               # configureStore({ reducer: { feed } })
       ├── utils/config.js        # requestConfig (JSON vs FormData + Bearer JWT)
       ├── slices/feedSlice.js    # createSlice + createAsyncThunk + rejectWithValue + Immer
       └── App.jsx                # Rotas (/ e /posts/:id), formulário FormData e feed reativo
   ```

### 6.2 Slice Completo do Mini-Feed (`src/slices/feedSlice.js`)

```javascript
// src/slices/feedSlice.js — Fluxo completo RTK (GET, POST com FormData, Like otimizado e Erro controlado)
import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { api, requestConfig } from '../utils/config';

const initialState = {
  posts: [],
  loading: false,
  error: null,
  message: null,
};

// 1. Thunk GET — Carrega posts iniciais (fallback para JSONPlaceholder se API local não estiver no ar)
export const fetchFeed = createAsyncThunk('feed/fetch', async (_, thunkAPI) => {
  try {
    const res = await fetch(`${api}/posts?_limit=6`, requestConfig('GET', null));
    if (!res.ok) return thunkAPI.rejectWithValue('Não foi possível carregar o feed.');
    const data = await res.json();
    return data.map((p) => ({
      id: p.id,
      title: p.title,
      imagePreview: `https://picsum.photos/seed/reactgram-${p.id}/600/360`,
      likes: Math.floor(Math.random() * 25),
      likedByMe: false,
    }));
  } catch {
    return thunkAPI.rejectWithValue('Falha de rede ao conectar na API.');
  }
});

// 2. Thunk POST com FormData — Demonstra envio multipart real via requestConfig(..., image = true)
export const publishMiniPost = createAsyncThunk(
  'feed/publish',
  async ({ title, file }, thunkAPI) => {
    if (!title.trim()) {
      return thunkAPI.rejectWithValue('O título da publicação é obrigatório.');
    }

    const formData = new FormData();
    formData.append('title', title.trim());
    if (file) formData.append('image', file);

    // ⚠️ Inspecione na aba Network do DevTools: o navegador gera `multipart/form-data; boundary=...`!
    const config = requestConfig('POST', formData, null, true);

    try {
      await fetch(`${api}/posts`, config);
      // Retorna objeto serializável para o Immer adicionar no topo do feed
      return {
        id: Date.now(),
        title: title.trim(),
        imagePreview: file
          ? URL.createObjectURL(file)
          : `https://picsum.photos/seed/${Date.now()}/600/360`,
        likes: 0,
        likedByMe: false,
      };
    } catch {
      return thunkAPI.rejectWithValue('Erro ao enviar a publicação multipart.');
    }
  }
);

const feedSlice = createSlice({
  name: 'feed',
  initialState,
  reducers: {
    // Ação síncrona usando Immer para alternar like instantaneamente
    toggleLike: (state, action) => {
      const post = state.posts.find((p) => p.id === action.payload);
      if (post) {
        post.likedByMe = !post.likedByMe;
        post.likes += post.likedByMe ? 1 : -1;
      }
    },
    clearFeedback: (state) => {
      state.message = null;
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchFeed.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchFeed.fulfilled, (state, action) => {
        state.loading = false;
        state.posts = action.payload;
      })
      .addCase(fetchFeed.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(publishMiniPost.pending, (state) => {
        state.loading = true;
        state.error = null;
        state.message = null;
      })
      .addCase(publishMiniPost.fulfilled, (state, action) => {
        state.loading = false;
        state.posts.unshift(action.payload); // Immer mantém imutabilidade!
        state.message = 'Publicação criada com sucesso!';
      })
      .addCase(publishMiniPost.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      });
  },
});

export const { toggleLike, clearFeedback } = feedSlice.actions;
export default feedSlice.reducer;
```

### 6.3 Checklist de Verificação do Deploy em Produção

1. **Configure `.env.local`:** defina `VITE_API_URL=https://jsonplaceholder.typicode.com` (ou a URL real da sua API Express do ReactGram).
2. **Valide o Header Multipart no DevTools:** abra *F12 → Network*, publique uma foto selecionando um `.png`/`.jpg` e confirme que a requisição `POST` foi enviada com `Content-Type: multipart/form-data; boundary=----...`.
3. **Teste o Build Localmente:** execute `npm run build` seguido de `npm run preview` e verifique se não há erros no console.
4. **Adicione `vercel.json`** com o bloco `rewrites` na raiz, suba o repositório no GitHub e importe na **Vercel** (configurando `VITE_API_URL` nas *Environment Variables*).
5. **Teste de Ouro do SPA em Produção:** navegue até a rota dinâmica `/posts/1` no domínio `.vercel.app` e pressione **`F5` (Recarregar)** — a página deve carregar normalmente com status HTTP **200**, sem nenhum erro 404!

<div class="callout-dica">
  <p><strong>🏆 Checklist Final de Domínio — Módulo 12 &amp; Conclusão da Trilha React Frontend:</strong></p>
  <ul>
    <li>Entendo o fluxo completo <strong>MERN</strong> (CORS, JWT <code>Bearer</code> + <code>authGuard</code>, Multer + <code>FormData</code>) e sei por que <strong>nunca</strong> devo definir <code>Content-Type: multipart/form-data</code> manualmente no <code>fetch()</code>?</li>
    <li>Sei estruturar uma aplicação escalável com <strong>Redux Toolkit</strong> (<code>configureStore</code>, <code>createSlice</code> com Immer, <code>createAsyncThunk</code> com <code>rejectWithValue</code>, <code>extraReducers</code> via <code>builder.addCase</code> e <code>thunkAPI.getState()</code>)?</li>
    <li>Consigo justificar tecnicamente quando escolher <strong>Context API</strong> versus <strong>Redux Toolkit</strong> em um projeto real?</li>
    <li>Sei gerar builds otimizados com Vite (<code>npm run build</code> / <code>npm run preview</code>), configurar variáveis <code>VITE_*</code> e publicar SPAs sem erro 404 tanto no <strong>GitHub Pages</strong> (<code>base</code> + Actions / <code>HashRouter</code>) quanto na <strong>Vercel</strong> (<code>vercel.json</code> <code>rewrites</code>)?</li>
  </ul>
</div>

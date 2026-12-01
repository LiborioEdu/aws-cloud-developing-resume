# Dossiê de Documentação Oficial para Estudo — React Frontend: Módulo 12 (Seções 12, 13 e 14 — ReactGram Full-Stack MERN + Redux Toolkit & Deploy em Produção, Aulas 187 a 316)

> **Escopo do Documento:** Pesquisa completa de documentação oficial (`redux-toolkit.js.org`, `vite.dev`, `vercel.com/docs`, `docs.github.com`, `expressjs.com` e `mongoosejs.com`), cobrindo toda a arquitetura Full-Stack do **ReactGram** (Back-end Express/MongoDB/Mongoose + JWT + Multer/CORS e Front-end React + **Redux Toolkit** com padrão `Services + Slices`), além do guia completo de **Build de Produção com Vite** e **Deploy no GitHub Pages e na Vercel**, tabela comparativa **Context API vs. Redux Toolkit**, armadilhas clássicas e laboratório prático para as **Seções 12, 13 e 14 (Aulas 187 a 316)** da nota `"Curso react"`.
> **Continuidade:** Dá sequência direta ao Módulo 11 (`pesquisa_react_modulo_11.md` — Hooks do React), encerrando a trilha com arquitetura Full-Stack de produção e publicação na nuvem.

---

## 1. Mapa de Referências da Documentação Oficial

| Tópico do Módulo 12 (Aulas 187–316) | Página Oficial na Documentação | URL Oficial |
| :--- | :--- | :--- |
| **Redux Toolkit Core (`configureStore`, `createSlice`, Immer)** | Redux Toolkit Docs — Usage Guide & `createSlice` API | `https://redux-toolkit.js.org/api/createSlice` e `https://redux-toolkit.js.org/api/configureStore` |
| **RTK Assíncrono (`createAsyncThunk`, `rejectWithValue`, `extraReducers`)** | Redux Toolkit Docs — `createAsyncThunk` & `builder.addCase` | `https://redux-toolkit.js.org/api/createAsyncThunk` |
| **Upload Multipart (`Multer` + `FormData`) & CORS** | Express Multer Docs & MDN `FormData` | `https://github.com/expressjs/multer` e `https://developer.mozilla.org/en-US/docs/Web/API/FormData` |
| **Build de Produção & Deploy Estático (GitHub Pages)** | Vite Guide — Building for Production & Deploying a Static Site | `https://vite.dev/guide/static-deploy.html` |
| **Deploy GitHub Pages com Actions** | GitHub Docs — Publishing with a custom GitHub Actions workflow | `https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site` |
| **Deploy SPA na Vercel (`vercel.json` Rewrites)** | Vercel Docs — Project Configuration (`rewrites`) | `https://vercel.com/docs/projects/project-configuration#rewrites` |

---

## 2. Arquitetura Full-Stack MERN do ReactGram (Seção 12 — Back-end Express, MongoDB/Mongoose, JWT, Multer e CORS)

### 2.1 Visão Geral da Arquitetura (MERN Stack)
O **ReactGram** (clone arquitetural do Instagram) conecta um Front-end SPA em **React + Redux Toolkit** a uma API REST construída em **Node.js + Express + MongoDB (Mongoose)**:

```
  [ React + Redux Toolkit ] ──(HTTP JSON / FormData + Authorization: Bearer <JWT>)──► [ Express API (:5000) ]
                                                                                              │
                                         ┌────────────────────────────────────────────────────┼───────────────────┐
                                         ▼                                                    ▼                   ▼
                             [ Middlewares de Borda ]                              [ Controllers ]      [ Static /uploads ]
                             • cors({ credentials, origin })                       • UserController     • Multer diskStorage
                             • express-validator (handleValidation)                • PhotoController      (/uploads/users,
                             • authGuard (jwt.verify -> req.user)                                          /uploads/photos)
                                                                                          │
                                                                                          ▼
                                                                             [ MongoDB Atlas / Mongoose ]
                                                                             • Collection `users`
                                                                             • Collection `photos` (likes[], comments[])
```

### 2.2 Autenticação JWT (Bearer Token), CORS e Upload Multipart (`Multer` + `FormData`)
1. **CORS (`cors` middleware no Express):**
   - Como o Front-end roda em `http://localhost:5173` (Vite) ou `https://meu-app.vercel.app` e a API em outro domínio/porta (`http://localhost:5000`), o navegador aplica a *Same-Origin Policy*. O back-end deve liberar explicitamente a origem:
     ```javascript
     // backend/app.js
     app.use(cors({ credentials: true, origin: process.env.FRONTEND_URL || 'http://localhost:5173' }));
     app.use('/uploads', express.static(path.join(__dirname, '/uploads')));
     ```
2. **JWT (`Authorization: Bearer <token>` + `authGuard`):**
   - No login/registro, a API gera a senha com hash (`bcryptjs`) e assina um token JWT (`jwt.sign({ id }, jwtSecret, { expiresIn: '7d' })`).
   - O Front-end armazena `{ _id, token }` no `localStorage` e envia o header `Authorization: Bearer ${token}` nas rotas protegidas. O middleware `authGuard` valida via `jwt.verify(token, jwtSecret)` e anexa `req.user` (sem a senha: `.select('-password')`) à requisição.
3. **Upload de Imagens com `Multer` (Back-end) e `FormData` (Front-end):**
   - JSON puro **não transporta arquivos binários** de forma eficiente. Usamos o formato **`multipart/form-data`**:
   - No Back-end (`middlewares/imageUpload.js`), o **`multer`** valida a extensão (`/\.(png|jpg|jpeg|webp)$/i`) e salva o arquivo com nome único (`Date.now() + path.extname(file.originalname)`) em `/uploads/users` ou `/uploads/photos`.
   - No Front-end, montamos um objeto nativo **`new FormData()`** com `formData.append('image', imageFile)` e `formData.append('title', title)`.
   - **REGRA CRÍTICA DO `fetch()` COM `FormData`:** **NUNCA defina manualmente o header `'Content-Type': 'multipart/form-data'` no `fetch()`!** Quando você passa uma instância de `FormData` no `body`, o navegador gera automaticamente o header completo com o separador criptográfico obrigatório: `Content-Type: multipart/form-data; boundary=----WebKitFormBoundary...`. Se você sobrescrever esse header manualmente sem o `boundary`, o `Multer` no Express não consegue fazer o parse do arquivo e `req.file` chega `undefined`!

---

## 3. Redux Toolkit (RTK): `configureStore`, `createSlice`, Immer e `createAsyncThunk` (Seção 13)

### 3.1 Por Que o Redux Toolkit Substituiu o Redux Clássico?
O Redux clássico exigia dezenas de arquivos de *boilerplate* (action types, action creators, switch/case gigantes, `combineReducers`, `applyMiddleware(thunk)` e spreads manuais profundos).
O **Redux Toolkit (`@reduxjs/toolkit`)** é o padrão oficial único recomendado pela equipe do Redux:
1. **`configureStore({ reducer: { auth, user, photo } })`:** Cria a store já configurada com Redux Thunk middleware, integração automática com o **Redux DevTools** e checagens de imutabilidade/serialização em desenvolvimento.
2. **`createSlice({ name, initialState, reducers, extraReducers })`:** Gera automaticamente as *action types*, *action creators* e o *reducer*. Internamente utiliza a biblioteca **Immer**, permitindo escrever código que *parece* mutável (`state.loading = true; state.photos.unshift(action.payload);`), mas que o Immer traduz de forma segura para **atualizações 100% imutáveis**!
3. **`createAsyncThunk(typePrefix, payloadCreator)`:** Orquestra requisições assíncronas gerando automaticamente **3 actions de ciclo de vida**:
   - `photo/publish/pending` → ativa `state.loading = true`;
   - `photo/publish/fulfilled` → salva `action.payload`, zera erros e define mensagem de sucesso;
   - `photo/publish/rejected` → recebe o erro controlado via **`thunkAPI.rejectWithValue(err)`**.
4. **`extraReducers: (builder) => { builder.addCase(...) }`:** Obrigatório no RTK v2+ (a antiga notação de objeto `{ [thunk.pending]: ... }` foi removida no RTK 2.0!). Permite ao slice reagir às 3 fases (`pending`, `fulfilled`, `rejected`) de cada `createAsyncThunk`.

### 3.2 Configuração da Store e `<Provider>` (`src/store.js` e `src/main.jsx`)

```javascript
// frontend/src/store.js
import { configureStore } from '@reduxjs/toolkit';
import authReducer from './slices/authSlice';
import userReducer from './slices/userSlice';
import photoReducer from './slices/photoSlice';

export const store = configureStore({
  reducer: {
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

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Provider store={store}>
      <App />
    </Provider>
  </React.StrictMode>
);
```

---

## 4. Padrão Services + Slices do ReactGram (`requestConfig`, `auth`, `user`, `photo`)

### 4.1 Helper `requestConfig` (JSON vs. `FormData` + Token JWT — `src/utils/config.js`)
Para evitar repetir headers e lógica de `JSON.stringify` vs. `FormData` em dezenas de funções de serviço, o ReactGram centraliza a montagem de opções do `fetch()` em `requestConfig`:

```javascript
// frontend/src/utils/config.js
export const api = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
export const uploads = import.meta.env.VITE_UPLOADS_URL || 'http://localhost:5000/uploads';

/**
 * Monta o objeto de configuração do fetch() suportando:
 * 1. Requisições multipart com imagem (FormData — SEM definir Content-Type manualmente!)
 * 2. Requisições DELETE ou sem body (GET)
 * 3. Requisições JSON padrão (POST/PUT com Content-Type: application/json)
 * 4. Injeção automática de Authorization: Bearer <token> quando autenticado
 */
export function requestConfig(method, data, token = null, image = null) {
  let config;

  if (image) {
    config = {
      method,
      body: data, // Instância de FormData; o browser define Content-Type + boundary!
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

### 4.2 Exemplo Completo de Service + Slice: `authService.js` e `authSlice.js`

```javascript
// frontend/src/services/authService.js
import { api, requestConfig } from '../utils/config';

const register = async (data) => {
  const config = requestConfig('POST', data);
  try {
    const res = await fetch(`${api}/users/register`, config);
    const json = await res.json();
    if (json._id) {
      localStorage.setItem('user', JSON.stringify(json));
    }
    return json;
  } catch (error) {
    return { errors: ['Erro de conexão com o servidor.'] };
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
    return { errors: ['Erro de conexão com o servidor.'] };
  }
};

const logout = () => {
  localStorage.removeItem('user');
};

export const authService = { register, login, logout };
```

```javascript
// frontend/src/slices/authSlice.js
import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { authService } from '../services/authService';

const savedUser = JSON.parse(localStorage.getItem('user') || 'null');

const initialState = {
  user: savedUser,
  error: null,
  success: false,
  loading: false,
};

export const register = createAsyncThunk('auth/register', async (user, thunkAPI) => {
  const data = await authService.register(user);
  // Se a API devolveu array `errors` (express-validator), rejeita com payload estruturado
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
      .addCase(logout.fulfilled, (state) => {
        state.loading = false;
        state.success = true;
        state.error = null;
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
      });
  },
});

export const { reset } = authSlice.actions;
export default authSlice.reducer;
```

### 4.3 `photoSlice.js` (Feed, Publish Multipart, Like, Comment, Delete e Search usando `thunkAPI.getState()`)
Nos slices protegidos (`userSlice` e `photoSlice`), o thunk lê o token JWT diretamente do estado do `authSlice` via **`thunkAPI.getState().auth.user.token`**, sem precisar passar o token manualmente pelos componentes!

```javascript
// frontend/src/slices/photoSlice.js (Trecho de Produção — Publish, Like, Comment, Delete, Search)
import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { photoService } from '../services/photoService';

const initialState = {
  photos: [],
  photo: {},
  error: null,
  success: false,
  loading: false,
  message: null,
};

export const publishPhoto = createAsyncThunk('photo/publish', async (photoFormData, thunkAPI) => {
  const token = thunkAPI.getState().auth.user.token;
  const data = await photoService.publishPhoto(photoFormData, token);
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
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(publishPhoto.fulfilled, (state, action) => {
        state.loading = false;
        state.success = true;
        state.photo = action.payload;
        // Immer converte .unshift() em uma cópia imutável com o novo post no topo do feed!
        state.photos.unshift(action.payload);
        state.message = 'Foto publicada com sucesso!';
      })
      .addCase(likePhoto.fulfilled, (state, action) => {
        state.loading = false;
        state.success = true;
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
      });
  },
});

export const { resetMessage } = photoSlice.actions;
export default photoSlice.reducer;
```

---

## 5. Build de Produção com Vite e Deploy: GitHub Pages vs. Vercel (Seção 14)

### 5.1 Build de Produção com Vite (`npm run build`, `dist/` e `VITE_*`)
- Ao executar **`npm run build`**, o Vite utiliza o **Rollup** para compilar o código JSX/TypeScript, aplicar *tree-shaking*, minificar JS/CSS e gerar a pasta estática **`dist/`** pronta para qualquer CDN (com hashes de cache em `dist/assets/index-[hash].js`).
- Para testar o build de produção localmente antes do deploy: **`npm run preview`**.
- **Variáveis de Ambiente em Produção:** Todas as variáveis acessíveis no código React precisam começar com `VITE_` (`import.meta.env.VITE_API_URL`) e são **substituídas estaticamente em tempo de build** (não em runtime no browser).

### 5.2 Deploy no GitHub Pages (`vite.config.js` `base`, GitHub Actions / `gh-pages` e Rotas SPA)
No GitHub Pages de projeto (`https://<usuario>.github.io/<nome-do-repo>/`), a aplicação **não roda na raiz `/`**, mas em um subcaminho `/<nome-do-repo>/`:

1. **Configurar `base` no `vite.config.js` (Obrigatório!):**
   ```javascript
   // vite.config.js
   import { defineConfig } from 'vite';
   import react from '@vitejs/plugin-react';

   export default defineConfig({
     plugins: [react()],
     base: '/nome-do-repositorio/', // Sem isso, todos os assets JS/CSS dão 404!
   });
   ```
2. **Duas formas de publicar:**
   - **Via pacote `gh-pages`:** `"predeploy": "npm run build"`, `"deploy": "gh-pages -d dist"` → envia a pasta `dist/` para a branch `gh-pages`.
   - **Via GitHub Actions Oficial (Recomendado pela `vite.dev`):** Workflow `.github/workflows/deploy.yml` usando `actions/upload-pages-artifact` (apontando para `./dist`) + `actions/deploy-pages`.
3. **O Problema do 404 ao Recarregar Sub-rotas no GitHub Pages:**
   - O GitHub Pages é um servidor de arquivos estáticos puro que **não suporta regras de rewrite server-side** (como NGINX `try_files`). Se o usuário acessar `/nome-do-repositorio/profile/123` e apertar `F5`, o GitHub retorna **404 Not Found**.
   - **Soluções no GitHub Pages:**
     - Usar **`<HashRouter>`** do `react-router-dom` (URLs ficam `/#/profile/123`, funcionando 100% em hosts estáticos puros); **ou**
     - Copiar `dist/index.html` para `dist/404.html` (ou script de redirect SPA para `404.html`) como fallback.

### 5.3 Deploy na Vercel (`vercel.json` Rewrites para React Router SPA)
A **Vercel** integra-se diretamente ao repositório Git (deploy automático a cada `git push`, Preview URLs por Pull Request, HTTPS automático e painel de *Environment Variables* para `VITE_API_URL`).

**Configuração Crítica para SPAs com `<BrowserRouter>` na Vercel (`vercel.json` na raiz do projeto):**
Sem um arquivo `vercel.json`, recarregar (`F5`) qualquer rota cliente como `/photos/64a9...` ou `/search?q=praia` retorna `404: NOT_FOUND` na CDN da Vercel. A solução oficial da documentação da Vercel é declarar uma regra de **Rewrite** enviando qualquer rota não-estática para `/index.html`:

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

---

## 6. Tabela Comparativa: Context API vs. Redux Toolkit (RTK)

| Critério | Context API (+ `useReducer`) | Redux Toolkit (`@reduxjs/toolkit`) |
| :--- | :--- | :--- |
| **Propósito Principal** | Injeção de dependências e compartilhamento de dados globais de baixa frequência | Gerenciamento completo de estado global complexo, fluxos assíncronos e cache de entidades |
| **Granularidade de Re-render** | Re-renderiza **todos** os consumidores do Contexto quando `value` muda | **`useSelector` granular:** re-renderiza o componente **apenas** quando a fatia selecionada muda (`===`) |
| **Fluxos Assíncronos (HTTP)** | Exige escrever Custom Hooks manuais (`useFetch`, `useInsertDocument`) | Nativo via **`createAsyncThunk`** (`pending` / `fulfilled` / `rejected` + `rejectWithValue`) |
| **Imutabilidade** | Manual via spreads (`{ ...state, items: [...] }`) | Automática via **Immer** dentro do `createSlice` |
| **Depuração (Time-Travel)** | Apenas inspeção básica na aba Components do React DevTools | **Redux DevTools** completo com histórico de actions, diff de estado e *time-travel debugging* |
| **Quando Escolher** | Tema (`dark`/`light`), idioma (`i18n`), usuário logado em apps pequenos/médios (ex.: MiniBlog) | Apps médios/grandes com múltiplas entidades interdependentes e estado sincronizado entre telas (ex.: ReactGram, E-commerce) |

---

## 7. Armadilhas Clássicas e Ideias para Laboratório Prático

### 7.1 Armadilhas Clássicas de Produção (Checklist de Revisão)
1. **Definir `'Content-Type': 'multipart/form-data'` manualmente no `fetch` com `FormData`:** Remove o `boundary` automático gerado pelo browser e faz o `Multer` no Express receber `req.file === undefined`.
2. **Esquecer `thunkAPI.rejectWithValue(err)` no `createAsyncThunk`:** Se o thunk retornar `{ errors: [...] }` normalmente em vez de chamar `rejectWithValue(...)`, o RTK dispara **`fulfilled` em vez de `rejected`**!
3. **Misturar mutação direta com `return` dentro do `createSlice` (Immer):** No Immer, você pode mutar `state.loading = false` **OU** retornar um novo objeto `return { ...initialState }`, **nunca os dois na mesma função reducer** (o Immer lança erro!).
4. **Esquecer `base: '/repo/'` no `vite.config.js` (GitHub Pages) ou `vercel.json` `rewrites` (Vercel):** Causa tela branca com `404` nos assets no GitHub Pages e `404` ao apertar `F5` em rotas dinâmicas (`/photos/:id`) na Vercel.
5. **Esquecer de disparar `dispatch(reset())` ou `resetMessage()`:** Mensagens de erro/sucesso de um formulário anterior continuam visíveis na tela quando o usuário navega para outra rota e volta.

### 7.2 Ideia de Laboratório Prático Final (Módulo 12)
- **Mini-Feed com RTK + Deploy Real:**
  1. Configurar uma store RTK com `authSlice` e `postsSlice` (`createAsyncThunk` + `rejectWithValue` + `extraReducers` com `builder.addCase`) consumindo uma API REST ou mock (`json-server` / Express);
  2. Implementar upload de capa com `FormData` usando o helper `requestConfig` (validando no Network do DevTools o header `multipart/form-data; boundary=...`);
  3. Gerar build de produção (`npm run build` + `npm run preview`), adicionar `vercel.json` com `rewrites` e publicar o projeto na Vercel (ou no GitHub Pages com `base` no `vite.config.js`), testando o reload (`F5`) diretamente em uma rota dinâmica `/posts/1` sem erro 404.

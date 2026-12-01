# Dossiê de Documentação Oficial para Estudo — React Frontend: Módulo 10 (Seção 10 — Projeto MiniBlog com React + Firebase Auth & Firestore, Aulas 125 a 166)

> **Escopo do Documento:** Pesquisa completa de documentação oficial (`firebase.google.com` Web SDK v9+ Modular, `react.dev` e `reactrouter.com`), arquitetura completa do projeto **MiniBlog**, configuração modular do Firebase com `.env`, autenticação completa (`useAuthentication` + `AuthContext` + Rotas Protegidas), CRUD em tempo real no Cloud Firestore (`useInsertDocument`, `useFetchDocuments`, `useFetchDocument`, `useUpdateDocument`, `useDeleteDocument`), índices compostos, Security Rules básicas e checklist de armadilhas para a **Seção 10 (Aulas 125 a 166)** da nota `"Curso react"`.
> **Continuidade:** Dá sequência direta ao Módulo 9 (`pesquisa_react_modulo_09.md` — Context API & `useReducer`), consolidando React Router + Context API + Custom Hooks + Back-end as a Service (Firebase).

---

## 1. Mapa de Referências da Documentação Oficial (`firebase.google.com`, `react.dev`, `reactrouter.com`)

| Tópico do Módulo 10 (Aulas 125–166) | Página Oficial na Documentação | URL Oficial |
| :--- | :--- | :--- |
| **Setup SDK Modular v9+ & `.env`** | Firebase Docs — Add Firebase to your JavaScript project (`initializeApp`) + Vite Env Variables | `https://firebase.google.com/docs/web/setup` e `https://vite.dev/guide/env-and-mode.html` |
| **Firebase Authentication** | Firebase Docs — Password Authentication (`createUserWithEmailAndPassword`, `signInWithEmailAndPassword`, `signOut`, `onAuthStateChanged`, `updateProfile`) | `https://firebase.google.com/docs/auth/web/password-auth` e `https://firebase.google.com/docs/auth/web/manage-users` |
| **Firestore — Escrita (`addDoc`, `updateDoc`, `deleteDoc`)** | Firebase Docs — Add, Update and Delete data in Cloud Firestore | `https://firebase.google.com/docs/firestore/manage-data/add-data` e `https://firebase.google.com/docs/firestore/manage-data/delete-data` |
| **Firestore — Leitura e Queries (`onSnapshot`, `where`, `array-contains`)** | Firebase Docs — Get Realtime Updates (`onSnapshot`) & Simple/Compound Queries | `https://firebase.google.com/docs/firestore/query-data/listen` e `https://firebase.google.com/docs/firestore/query-data/queries` |
| **Firestore — Índices Compostos e Regras de Segurança** | Firebase Docs — Manage Indexes & Security Rules | `https://firebase.google.com/docs/firestore/query-data/indexing` e `https://firebase.google.com/docs/firestore/security/get-started` |
| **Rotas Protegidas no React Router v6+** | React Router Docs — `<Navigate />` & Conditional Routes | `https://reactrouter.com/en/main/components/navigate` |

---

## 2. Arquitetura do MiniBlog, Firebase Web SDK v9+ Modular e `.env` (Aulas 125 a 134)

### 2.1 Visão Geral Arquitetural do Projeto MiniBlog
O **MiniBlog** é uma aplicação Full-Stack Serverless (React + Firebase) estruturada em camadas desacopladas:
- **`src/firebase/config.js`:** Inicialização única do SDK modular v9+ (`initializeApp`, `getAuth`, `getFirestore`) lendo variáveis de ambiente;
- **`src/context/AuthContext.jsx`:** Distribui o objeto `user` autenticado para toda a árvore de páginas e rotas protegidas;
- **`src/hooks/` (Camada de Serviços/Dados):**
  - `useAuthentication.js` — Registro, Login, Logout e tradução de erros do Firebase Auth;
  - `useInsertDocument.js` — `POST` (`addDoc`) com máquina de estados via `useReducer`;
  - `useFetchDocuments.js` — `GET` em tempo real (`onSnapshot`) com suporte a `search` (`array-contains`) e `uid` (Dashboard);
  - `useFetchDocument.js` — `GET` individual por ID (`getDoc`);
  - `useUpdateDocument.js` — `PATCH/PUT` (`updateDoc`) com `useReducer`;
  - `useDeleteDocument.js` — `DELETE` (`deleteDoc`) com `useReducer`;
  - `useQuery.js` — Wrapper memoizado (`useMemo`) sobre `URLSearchParams(useLocation().search)` para ler `?q=...`;
- **`src/pages/`:** `Home`, `About`, `Search`, `Post` (públicas), `Login`, `Register` (somente anônimos), `CreatePost`, `EditPost`, `Dashboard` (rotas protegidas).

### 2.2 Firebase Web SDK v9+ Modular e Proteção de Credenciais com `.env`
No **Firebase Web SDK v9+** (arquitetura *tree-shakeable* baseada em funções independentes, substituindo a sintaxe legada `firebase.firestore().collection(...)` da v8), importamos apenas as funções que realmente usamos.

**Boas Práticas com Variáveis de Ambiente no Vite (`.env.local`):**
- Nunca fazer commit de chaves diretamente no código-fonte se o repositório for compartilhado;
- No Vite, variáveis expostas ao código cliente **precisam começar com o prefixo `VITE_`** (no Create React App antigo era `REACT_APP_`) e são lidas via `import.meta.env.VITE_*`;
- **Nota Oficial da Documentação Firebase:** Diferente de chaves privadas de servidores back-end, a `apiKey` do Firebase Web é um identificador de projeto público (ela aparece no bundle JS do navegador). **A segurança real dos dados nunca depende de esconder a `apiKey`, e sim de configurar corretamente as Firestore Security Rules e domínios autorizados no Firebase Auth!**

```bash
# .env.local (incluído no .gitignore)
VITE_FIREBASE_API_KEY=AIzaSyExemplo...
VITE_FIREBASE_AUTH_DOMAIN=miniblog-lab.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=miniblog-lab
VITE_FIREBASE_STORAGE_BUCKET=miniblog-lab.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=1234567890
VITE_FIREBASE_APP_ID=1:1234567890:web:abcdef123456
```

```javascript
// src/firebase/config.js (Firebase Web SDK v9+ Modular)
import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

const app = initializeApp(firebaseConfig);

// Instâncias modulares exportadas como singletons para todos os hooks
export const auth = getAuth(app);
export const db = getFirestore(app);
```

---

## 3. Firebase Authentication, `useAuthentication`, `AuthContext` e Rotas Protegidas (Aulas 135 a 146)

### 3.1 API Oficial do Firebase Auth v9+ Modular
- **`createUserWithEmailAndPassword(auth, email, password)`:** Cria a conta no Firebase Auth e já autentica a sessão automaticamente, retornando `{ user }`.
- **`updateProfile(user, { displayName })`:** Como o método de cadastro nativo aceita apenas e-mail e senha, chamamos `updateProfile` logo em seguida para gravar o nome de exibição do autor no perfil do usuário.
- **`signInWithEmailAndPassword(auth, email, password)`:** Autentica um usuário existente com e-mail e senha.
- **`signOut(auth)`:** Encerra a sessão local (limpando o token JWT armazenado no IndexedDB do navegador).
- **`onAuthStateChanged(auth, callback)`:** Observador em tempo real que dispara sempre que o usuário faz login, logout ou quando a página recarrega e o Firebase restaura a sessão persistida no navegador. **Retorna uma função `unsubscribe()`** que deve ser executada no cleanup do `useEffect`.

### 3.2 Custom Hook `useAuthentication` com Cleanup Anti-Memory Leak e Tradução de Códigos de Erro

> **Atenção ao Firebase Auth atual (`auth/invalid-credential`):** Em versões recentes do Firebase com *Email Enumeration Protection* ativado por padrão, tanto usuário inexistente quanto senha errada retornam o código unificado **`auth/invalid-credential`** (além dos clássicos `auth/user-not-found` e `auth/wrong-password`). Tratar ambos garante compatibilidade total!

```javascript
// src/hooks/useAuthentication.js (Aulas 136 a 144)
import { useState, useEffect, useRef } from 'react';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
  signOut,
} from 'firebase/auth';
import { auth } from '../firebase/config';

const AUTH_ERROR_MESSAGES = {
  'auth/weak-password': 'A senha precisa conter pelo menos 6 caracteres.',
  'auth/email-already-in-use': 'Este e-mail já está cadastrado.',
  'auth/invalid-email': 'E-mail inválido. Verifique o formato digitado.',
  'auth/user-not-found': 'Usuário não encontrado.',
  'auth/wrong-password': 'Senha incorreta.',
  'auth/invalid-credential': 'E-mail ou senha incorretos.',
  'auth/too-many-requests': 'Muitas tentativas seguidas. Aguarde alguns minutos.',
};

function mapFirebaseAuthError(error) {
  if (error?.code && AUTH_ERROR_MESSAGES[error.code]) {
    return AUTH_ERROR_MESSAGES[error.code];
  }
  const msg = String(error?.message || '');
  if (msg.includes('Password')) return AUTH_ERROR_MESSAGES['auth/weak-password'];
  if (msg.includes('email-already')) return AUTH_ERROR_MESSAGES['auth/email-already-in-use'];
  if (msg.includes('user-not-found')) return AUTH_ERROR_MESSAGES['auth/user-not-found'];
  if (msg.includes('wrong-password')) return AUTH_ERROR_MESSAGES['auth/wrong-password'];
  return 'Ocorreu um erro inesperado. Tente novamente mais tarde.';
}

export function useAuthentication() {
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  // Cleanup / prevenção de atualização de estado após desmontagem do componente (anti-memory leak)
  // Usar useRef (em vez de useState) evita problemas de closure desatualizada durante chamadas async!
  const isCancelledRef = useRef(false);

  useEffect(() => {
    isCancelledRef.current = false;
    return () => {
      isCancelledRef.current = true;
    };
  }, []);

  // 1. Registro (Register)
  const createUser = async (data) => {
    if (isCancelledRef.current) return null;
    setLoading(true);
    setError(null);

    try {
      const { user } = await createUserWithEmailAndPassword(auth, data.email, data.password);
      await updateProfile(user, { displayName: data.displayName });

      if (!isCancelledRef.current) setLoading(false);
      return user;
    } catch (err) {
      if (!isCancelledRef.current) {
        setError(mapFirebaseAuthError(err));
        setLoading(false);
      }
      return null;
    }
  };

  // 2. Login (Sign In)
  const login = async (data) => {
    if (isCancelledRef.current) return null;
    setLoading(true);
    setError(null);

    try {
      const { user } = await signInWithEmailAndPassword(auth, data.email, data.password);
      if (!isCancelledRef.current) setLoading(false);
      return user;
    } catch (err) {
      if (!isCancelledRef.current) {
        setError(mapFirebaseAuthError(err));
        setLoading(false);
      }
      return null;
    }
  };

  // 3. Logout (Sign Out)
  const logout = () => {
    if (isCancelledRef.current) return;
    return signOut(auth);
  };

  return { auth, createUser, login, logout, error, loading };
}
```

### 3.3 `AuthContext` + Observação em Tempo Real (`onAuthStateChanged`) e Rotas Protegidas (Aulas 140 a 146)
Um padrão fundamental no MiniBlog é a distinção de **3 estados de autenticação** para o `user` no `App.jsx`:
- **`undefined` (Estado Inicial):** O Firebase ainda está verificando o IndexedDB/rede para saber se há uma sessão ativa → exibimos `<p>Carregando...</p>` antes de renderizar as rotas (impedindo o *"flash"* de redirecionamento indevido para `/login` ao dar F5 na página!).
- **`null`:** Verificação concluída — o visitante **não está autenticado** (acessa `/login` e `/register`, bloqueado em `/dashboard`, `/posts/create`, `/posts/edit/:id`).
- **`Objeto User`:** Verificação concluída — usuário **autenticado** (acessa `/dashboard`, `/posts/create`, `/posts/edit/:id`; se tentar ir para `/login` ou `/register`, é redirecionado para `/`).

```jsx
// src/context/AuthContext.jsx
import { createContext, useContext } from 'react';

const AuthContext = createContext(null);

export function AuthProvider({ children, value }) {
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuthValue() {
  const ctx = useContext(AuthContext);
  if (ctx === null) {
    throw new Error('useAuthValue() deve ser usado dentro de <AuthProvider>');
  }
  return ctx;
}
```

```jsx
// src/App.jsx (Observador onAuthStateChanged + Rotas Protegidas com <Navigate />)
import { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from './firebase/config';
import { AuthProvider } from './context/AuthContext';

// Pages
import { Home } from './pages/Home';
import { About } from './pages/About';
import { Search } from './pages/Search';
import { Post } from './pages/Post';
import { Login } from './pages/Login';
import { Register } from './pages/Register';
import { CreatePost } from './pages/CreatePost';
import { EditPost } from './pages/EditPost';
import { Dashboard } from './pages/Dashboard';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';

export default function App() {
  // undefined = ainda carregando sessão do Firebase; null = deslogado; object = logado
  const [user, setUser] = useState(undefined);
  const loadingUser = user === undefined;

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
    });
    return () => unsubscribe(); // Cleanup obrigatório do listener
  }, []);

  if (loadingUser) {
    return <p>Carregando sessão...</p>;
  }

  return (
    <AuthProvider value={{ user }}>
      <BrowserRouter>
        <Navbar />
        <main className="container">
          <Routes>
            {/* Rotas Públicas */}
            <Route path="/" element={<Home />} />
            <Route path="/about" element={<About />} />
            <Route path="/search" element={<Search />} />
            <Route path="/posts/:id" element={<Post />} />

            {/* Rotas Somente para Visitantes (se logado, redireciona para Home) */}
            <Route path="/login" element={!user ? <Login /> : <Navigate to="/" replace />} />
            <Route path="/register" element={!user ? <Register /> : <Navigate to="/" replace />} />

            {/* Rotas Protegidas (se deslogado, redireciona para Login) */}
            <Route
              path="/posts/create"
              element={user ? <CreatePost /> : <Navigate to="/login" replace />}
            />
            <Route
              path="/posts/edit/:id"
              element={user ? <EditPost /> : <Navigate to="/login" replace />}
            />
            <Route
              path="/dashboard"
              element={user ? <Dashboard /> : <Navigate to="/login" replace />}
            />
          </Routes>
        </main>
        <Footer />
      </BrowserRouter>
    </AuthProvider>
  );
}
```

---

## 4. Cloud Firestore CRUD Completo: Inserção, Leitura em Tempo Real, Individual, Edição e Exclusão (Aulas 147 a 166)

### 4.1 Inserção de Documentos (`addDoc`, `collection`, `Timestamp.now()`) + `useReducer` (`useInsertDocument` — Aulas 148–150)
No MiniBlog, o estado de escrita (`loading`, `error`) é gerenciado via **`useReducer`** (`LOADING`, `INSERTED_DOC`, `ERROR`), combinando o padrão aprendido no Módulo 9 com o Firestore:

```javascript
// src/hooks/useInsertDocument.js
import { useEffect, useReducer, useRef } from 'react';
import { collection, addDoc, Timestamp } from 'firebase/firestore';
import { db } from '../firebase/config';

const initialState = { loading: false, error: null };

function insertReducer(state, action) {
  switch (action.type) {
    case 'LOADING':
      return { loading: true, error: null };
    case 'INSERTED_DOC':
      return { loading: false, error: null };
    case 'ERROR':
      return { loading: false, error: action.payload };
    default:
      return state;
  }
}

export function useInsertDocument(docCollection) {
  const [response, dispatch] = useReducer(insertReducer, initialState);
  const cancelledRef = useRef(false);

  const safeDispatch = (action) => {
    if (!cancelledRef.current) dispatch(action);
  };

  useEffect(() => {
    cancelledRef.current = false;
    return () => {
      cancelledRef.current = true;
    };
  }, []);

  const insertDocument = async (document) => {
    safeDispatch({ type: 'LOADING' });
    try {
      const newDocument = { ...document, createdAt: Timestamp.now() };
      const insertedDocument = await addDoc(collection(db, docCollection), newDocument);
      safeDispatch({ type: 'INSERTED_DOC', payload: insertedDocument });
      return insertedDocument;
    } catch (error) {
      safeDispatch({ type: 'ERROR', payload: error.message });
      return null;
    }
  };

  return { insertDocument, response };
}
```

**Validação e Normalização de Tags no `CreatePost.jsx` (Aula 150):**
- Antes de inserir no Firestore, valida-se a URL da imagem (`try { new URL(image); } catch { ... }`) e converte-se a string `"React, Firebase, FrontEnd"` em um array normalizado de tags minúsculas sem espaços extras:
  ```javascript
  const tagsArray = tags
    .split(',')
    .map((tag) => tag.trim().toLowerCase())
    .filter(Boolean);
  ```
- Isso permite que a busca no Firestore funcione perfeitamente com o operador **`where('tagsArray', 'array-contains', search.toLowerCase())`**!

### 4.2 Leitura em Tempo Real (`query`, `orderBy`, `where`, `array-contains`, `onSnapshot` + `unsubscribe`) em `useFetchDocuments` (Aulas 151 a 158)
O mesmo Hook **`useFetchDocuments(docCollection, search = null, uid = null)`** atende **3 telas distintas** do MiniBlog apenas mudando os parâmetros opcionais:
1. **Home (`useFetchDocuments('posts')`):** Todos os posts ordenados do mais recente para o mais antigo (`orderBy('createdAt', 'desc')`).
2. **Search (`useFetchDocuments('posts', search)`):** Filtra posts cujo array `tagsArray` contém exatamente a tag buscada (`where('tagsArray', 'array-contains', search)` + `orderBy('createdAt', 'desc')`).
3. **Dashboard (`useFetchDocuments('posts', null, user.uid)`):** Filtra apenas os posts criados pelo autor logado (`where('uid', '==', uid)` + `orderBy('createdAt', 'desc')`).

```javascript
// src/hooks/useFetchDocuments.js (Aulas 151 a 158)
import { useState, useEffect } from 'react';
import { collection, query, orderBy, onSnapshot, where } from 'firebase/firestore';
import { db } from '../firebase/config';

export function useFetchDocuments(docCollection, search = null, uid = null) {
  const [documents, setDocuments] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let isCancelled = false;
    setLoading(true);
    setError(null);

    const collectionRef = collection(db, docCollection);
    let q;

    try {
      if (search) {
        // Busca por tag (exige índice composto: tagsArray ASC + createdAt DESC)
        q = query(
          collectionRef,
          where('tagsArray', 'array-contains', search.toLowerCase()),
          orderBy('createdAt', 'desc')
        );
      } else if (uid) {
        // Dashboard do usuário (exige índice composto: uid ASC + createdAt DESC)
        q = query(
          collectionRef,
          where('uid', '==', uid),
          orderBy('createdAt', 'desc')
        );
      } else {
        // Feed geral da Home
        q = query(collectionRef, orderBy('createdAt', 'desc'));
      }

      // onSnapshot abre um listener WebSocket/long-polling em tempo real com o Firestore
      const unsubscribe = onSnapshot(
        q,
        (querySnapshot) => {
          if (isCancelled) return;
          setDocuments(
            querySnapshot.docs.map((docSnap) => ({
              id: docSnap.id,
              ...docSnap.data(),
            }))
          );
          setLoading(false);
        },
        (snapshotError) => {
          if (isCancelled) return;
          console.error('[Firestore onSnapshot error]', snapshotError);
          setError(snapshotError.message);
          setLoading(false);
        }
      );

      // CRÍTICO: Cancela o listener em tempo real ao desmontar ou trocar de busca/usuário!
      return () => {
        isCancelled = true;
        unsubscribe();
      };
    } catch (err) {
      if (!isCancelled) {
        setError(err.message);
        setLoading(false);
      }
      return undefined;
    }
  }, [docCollection, search, uid]);

  return { documents, loading, error };
}
```

### 4.3 Leitura Individual (`doc`, `getDoc`) em `useFetchDocument` (Aula 156)
Para a página de detalhes (`/posts/:id`) e para preencher o formulário de edição (`/posts/edit/:id`), fazemos uma leitura pontual por ID com **`doc(db, docCollection, id)`** + **`getDoc(docRef)`**:

```javascript
// src/hooks/useFetchDocument.js (Aula 156)
import { useState, useEffect } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../firebase/config';

export function useFetchDocument(docCollection, id) {
  const [document, setDocument] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!id) return undefined;
    let isCancelled = false;

    async function loadDocument() {
      setLoading(true);
      setError(null);
      try {
        const docRef = doc(db, docCollection, id);
        const docSnap = await getDoc(docRef);
        if (isCancelled) return;

        if (!docSnap.exists()) {
          setError('Documento não encontrado.');
          setDocument(null);
        } else {
          setDocument({ id: docSnap.id, ...docSnap.data() });
        }
      } catch (err) {
        if (!isCancelled) setError(err.message);
      } finally {
        if (!isCancelled) setLoading(false);
      }
    }

    loadDocument();
    return () => {
      isCancelled = true;
    };
  }, [docCollection, id]);

  return { document, loading, error };
}
```

### 4.4 Atualização (`updateDoc` em `useUpdateDocument`) e Exclusão (`deleteDoc` em `useDeleteDocument`) (Aulas 160 a 165)

```javascript
// src/hooks/useUpdateDocument.js (Aulas 163–165)
import { useEffect, useReducer, useRef } from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import { db } from '../firebase/config';

const initialState = { loading: false, error: null };

function updateReducer(state, action) {
  switch (action.type) {
    case 'LOADING':
      return { loading: true, error: null };
    case 'UPDATED_DOC':
      return { loading: false, error: null };
    case 'ERROR':
      return { loading: false, error: action.payload };
    default:
      return state;
  }
}

export function useUpdateDocument(docCollection) {
  const [response, dispatch] = useReducer(updateReducer, initialState);
  const cancelledRef = useRef(false);

  useEffect(() => {
    cancelledRef.current = false;
    return () => {
      cancelledRef.current = true;
    };
  }, []);

  const updateDocument = async (uid, data) => {
    if (!cancelledRef.current) dispatch({ type: 'LOADING' });
    try {
      const docRef = doc(db, docCollection, uid);
      await updateDoc(docRef, data);
      if (!cancelledRef.current) dispatch({ type: 'UPDATED_DOC' });
      return true;
    } catch (error) {
      if (!cancelledRef.current) dispatch({ type: 'ERROR', payload: error.message });
      return false;
    }
  };

  return { updateDocument, response };
}
```

```javascript
// src/hooks/useDeleteDocument.js (Aula 161)
import { useEffect, useReducer, useRef } from 'react';
import { doc, deleteDoc } from 'firebase/firestore';
import { db } from '../firebase/config';

const initialState = { loading: false, error: null };

function deleteReducer(state, action) {
  switch (action.type) {
    case 'LOADING':
      return { loading: true, error: null };
    case 'DELETED_DOC':
      return { loading: false, error: null };
    case 'ERROR':
      return { loading: false, error: action.payload };
    default:
      return state;
  }
}

export function useDeleteDocument(docCollection) {
  const [response, dispatch] = useReducer(deleteReducer, initialState);
  const cancelledRef = useRef(false);

  useEffect(() => {
    cancelledRef.current = false;
    return () => {
      cancelledRef.current = true;
    };
  }, []);

  const deleteDocument = async (id) => {
    if (!cancelledRef.current) dispatch({ type: 'LOADING' });
    try {
      await deleteDoc(doc(db, docCollection, id));
      if (!cancelledRef.current) dispatch({ type: 'DELETED_DOC' });
      return true;
    } catch (error) {
      if (!cancelledRef.current) dispatch({ type: 'ERROR', payload: error.message });
      return false;
    }
  };

  return { deleteDocument, response };
}
```

---

## 5. Índices Compostos e Regras de Segurança do Firestore (Produção)

### 5.1 Por Que o Firestore Exige Índices Compostos no Search e no Dashboard?
O Cloud Firestore cria índices automáticos apenas para consultas de **um único campo** (ex.: `orderBy('createdAt', 'desc')` na Home).
Assim que você combina um filtro **`where(...)`** em um campo com um **`orderBy(...)`** em outro campo — exatamente o que acontece nas duas queries do MiniBlog:
1. **Busca por Tag:** `where('tagsArray', 'array-contains', search)` + `orderBy('createdAt', 'desc')`
2. **Dashboard do Usuário:** `where('uid', '==', uid)` + `orderBy('createdAt', 'desc')`

O Firestore rejeita a consulta no primeiro acesso com o erro `FirebaseError: The query requires an index`, imprimindo no console do navegador um **link direto clicável** que abre o Firebase Console já preenchido para criar o **Composite Index** (`posts`: `tagsArray (Arrays)` + `createdAt (Descending)` e `posts`: `uid (Ascending)` + `createdAt (Descending)`).

### 5.2 Firestore Security Rules Recomendadas para o MiniBlog
Nunca deixar `allow read, write: if true;` (Modo de Teste) após o desenvolvimento! A regra correta permite leitura pública do blog, mas restringe escrita a usuários autenticados e garante que **somente o autor (`resource.data.uid == request.auth.uid`)** possa editar ou excluir seu próprio post:

```javascript
// firestore.rules (Segurança Real de Produção no MiniBlog)
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /posts/{postId} {
      // Qualquer visitante pode ler os posts da Home, Busca e Detalhes
      allow read: if true;

      // Apenas usuários autenticados podem criar posts, vinculando obrigatoriamente ao próprio uid
      allow create: if request.auth != null
                    && request.resource.data.uid == request.auth.uid;

      // Apenas o autor original do post pode editar ou deletar
      allow update, delete: if request.auth != null
                            && resource.data.uid == request.auth.uid;
    }
  }
}
```

---

## 6. Resumo de Armadilhas (Checklist de Revisão para o Módulo 10)

| # | Armadilha Comum (Bug) | Por Que Acontece | Correção Recomendada |
| :--- | :--- | :--- | :--- |
| **1** | Erro silencioso ou lista vazia no Search/Dashboard com `onSnapshot` | Faltou passar o **3º argumento de callback de erro** no `onSnapshot(q, onNext, onError)` ou faltou criar o **Índice Composto** no Firebase Console | Sempre passar o callback `onError` no `onSnapshot` e clicar no link do console para gerar os 2 índices compostos (`tagsArray + createdAt` e `uid + createdAt`) |
| **2** | Vazamento de conexões e leituras cobradas no Firestore (*Billing/Memory Leak*) | Não chamar a função `unsubscribe()` retornada pelo `onSnapshot` e pelo `onAuthStateChanged` no `return () => unsubscribe()` do `useEffect` | Retornar `() => unsubscribe()` no cleanup de todo `useEffect` com listeners do Firebase |
| **3** | `EditPost` abre com inputs vazios e só preenche depois (ou trava como uncontrolled) | `useFetchDocument` é assíncrono; na 1ª renderização `post` é `null` | Inicializar inputs com `''` e usar `useEffect(() => { if (post) { setTitle(post.title); ... } }, [post])` |
| **4** | `cancelled` usando `useState(false)` dentro do hook `useAuthentication` quebra com React 18 StrictMode | No StrictMode em dev, o React monta → desmonta (cleanup roda e seta `cancelled = true`) → remonta o componente, deixando o state `cancelled` travado em `true`! | Usar `useRef(false)` resetando `cancelledRef.current = false` no início do `useEffect` e setando `true` no cleanup |
| **5** | Dá F5 no `/dashboard` logado e é expulso momentaneamente para `/login` | Inicializar `const [user, setUser] = useState(null)` em vez de `undefined` faz a rota achar que o usuário está deslogado antes do `onAuthStateChanged` responder | Inicializar `useState(undefined)` e aguardar `if (user === undefined) return <p>Carregando...</p>` antes de renderizar `<Routes>` |

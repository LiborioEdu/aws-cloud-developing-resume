# React Frontend — Módulo 10 (`react-modulo-10`): 10. Projeto MiniBlog — Firebase Auth, Cloud Firestore e Arquitetura Full-Stack Serverless (Seção 10 — Aulas 125 a 166)

> **Referência de Formatação para o Antigravity Design:** Este documento segue exatamente o padrão didático de **documentação para estudo** estabelecido em `modules/react-modulo-01.html`, `modules/react-modulo-02.html` e nos módulos 3 a 9, contendo o identificador de módulo `react-modulo-10`, as 6 âncoras oficiais (`#react10-arquitetura-firebase`, `#react10-auth-context`, `#react10-firestore-insert`, `#react10-firestore-read-search`, `#react10-dashboard-crud`, `#react10-lab`), explicações arquiteturais claras, tabelas comparativas, blocos de código JSX comentados e callouts `.callout-alerta` e `.callout-dica`.

---

<span class="anchor" id="react-modulo-10"></span>
# 10. Projeto MiniBlog — Firebase Auth e Cloud Firestore

---

<span class="anchor-h2" id="react10-arquitetura-firebase"></span>
## 1. Arquitetura do MiniBlog, Setup do Firebase v9+ Modular e `.env` (Aulas 125 a 134)

O **Projeto MiniBlog** é a grande síntese prática de tudo o que construímos até aqui: unimos **React 18**, **CSS Modules**, **Formulários Controlados**, **React Router v6+**, **Context API**, **`useReducer`** e **Custom Hooks** a um **Back-end as a Service (BaaS)** real de produção — o **Google Firebase (Firebase Authentication + Cloud Firestore)** — criando uma plataforma completa de blog onde usuários podem se cadastrar, autenticar, publicar posts com imagens e tags, buscar por assunto em tempo real e gerenciar suas próprias publicações em um Dashboard protegido!

### 1.1 Arquitetura em Camadas do MiniBlog

Para que uma aplicação de 40+ aulas continue limpa, legível e fácil de dar manutenção, o MiniBlog separa rigidamente as responsabilidades em **4 camadas**:

```text
miniblog/
├── .env.local                          # Credenciais do Firebase (FORA do Git via .gitignore)
└── src/
    ├── firebase/
    │   └── config.js                   # Instâncias singleton modulares: `auth` e `db`
    ├── context/
    │   └── AuthContext.jsx             # Distribui o usuário autenticado (`user`) para toda a SPA
    ├── hooks/                          # Camada de Serviços & Estado Assíncrono (Custom Hooks)
    │   ├── useAuthentication.js        # Cadastro, Login, Logout + tradução de erros Firebase Auth
    │   ├── useInsertDocument.js        # POST (addDoc) com máquina de estados via useReducer
    │   ├── useFetchDocuments.js        # GET em tempo real (onSnapshot) para Home, Search e Dashboard
    │   ├── useFetchDocument.js         # GET individual por ID (getDoc) para Post e EditPost
    │   ├── useUpdateDocument.js        # PUT/PATCH (updateDoc) com useReducer
    │   ├── useDeleteDocument.js        # DELETE (deleteDoc) com useReducer
    │   └── useQuery.js                 # Wrapper memoizado (useMemo) para ler Query Strings (?q=...)
    ├── components/
    │   ├── Navbar.jsx / Navbar.module.css
    │   ├── Footer.jsx / Footer.module.css
    │   └── PostDetail.jsx / PostDetail.module.css
    └── pages/
        ├── Home/                       # Feed público ordenado do mais recente para o mais antigo
        ├── About/                      # Página institucional
        ├── Search/                     # Resultados filtrados por tag (array-contains)
        ├── Post/                       # Visualização individual completa (/posts/:id)
        ├── Login/ & Register/          # Rotas exclusivas para visitantes deslogados
        ├── CreatePost/                 # Rota protegida de criação de post
        ├── EditPost/                   # Rota protegida de edição pré-preenchida (/posts/edit/:id)
        └── Dashboard/                  # Rota protegida listando apenas os posts do autor logado
```

### 1.2 Firebase Web SDK v9+ Modular vs. Legado v8 e Variáveis de Ambiente (`.env.local`)

A partir da **versão 9+**, o Firebase adotou uma **arquitetura 100% Modular (*Tree-Shakeable*)**. Em vez de importar um objeto gigantesco `firebase` e chamar métodos encadeados (`firebase.firestore().collection('posts').add(...)`), importamos apenas as funções independentes que realmente utilizamos (`collection`, `addDoc`, `getFirestore`), permitindo que o Vite elimine até **80% de código morto** no bundle de produção!

```bash
# 1. Instalação das dependências do MiniBlog
npm install firebase react-router-dom
```

```bash
# 2. Arquivo: .env.local (na raiz do projeto — adicione obrigatoriamente ao .gitignore!)
# No Vite, variáveis acessíveis no navegador DEVEM começar com o prefixo VITE_
VITE_FIREBASE_API_KEY=AIzaSySuaChaveAqui...
VITE_FIREBASE_AUTH_DOMAIN=miniblog-lab.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=miniblog-lab
VITE_FIREBASE_STORAGE_BUCKET=miniblog-lab.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=1234567890
VITE_FIREBASE_APP_ID=1:1234567890:web:abcdef123456
```

```javascript
// 3. Arquivo: src/firebase/config.js (Setup Modular v9+ lendo import.meta.env)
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

// Inicializa o App Firebase uma única vez
const app = initializeApp(firebaseConfig);

// Exporta as instâncias modulares para serem reutilizadas por todos os Custom Hooks
export const auth = getAuth(app);
export const db = getFirestore(app);
```

### 1.3 Tabela Comparativa: Firebase SDK Legado (v8) vs. Firebase SDK Modular (v9+)

| Operação | Sintaxe Legada (Firebase v8 — Evitar) | Sintaxe Moderna Modular (Firebase v9+ — Padrão Oficial) |
| :--- | :--- | :--- |
| **Instanciar Auth/DB** | `firebase.auth()` / `firebase.firestore()` | `getAuth(app)` / `getFirestore(app)` |
| **Inserir Documento** | `db.collection('posts').add(data)` | `addDoc(collection(db, 'posts'), data)` |
| **Ler por ID** | `db.collection('posts').doc(id).get()` | `getDoc(doc(db, 'posts', id))` |
| **Atualizar / Excluir** | `db.collection('posts').doc(id).delete()` | `updateDoc(doc(db, 'posts', id), data)` / `deleteDoc(doc(db, 'posts', id))` |
| **Tamanho no Bundle** | Alto (carrega o módulo inteiro) | **Enxuto** (*Tree-Shaking* automático pelo Vite/Rollup) |

<div class="callout-dica">
  <p><strong>💡 Mito vs. Verdade sobre a <code>VITE_FIREBASE_API_KEY</code>:</strong> Usar <code>.env.local</code> é excelente para separar ambientes (desenvolvimento, homologação e produção) e manter o código limpo. Contudo, lembre-se: qualquer variável <code>VITE_*</code> é embutida no bundle JavaScript enviado ao navegador! No Firebase, a <code>apiKey</code> é apenas um <strong>identificador público do projeto</strong> — o que realmente protege seus dados contra ataques são as <strong>Firestore Security Rules</strong> (Seção 5 deste módulo) e a lista de <em>Domínios Autorizados</em> no Console do Firebase Auth!</p>
</div>

---

<span class="anchor-h2" id="react10-auth-context"></span>
## 2. Firebase Auth, Custom Hook `useAuthentication`, `AuthContext` e Rotas Protegidas (Aulas 135 a 146)

No MiniBlog, toda a autenticação de usuários (Registro, Login, Logout e persistência de sessão ao recarregar a página) é controlada pelo **Firebase Authentication** e distribuída para a aplicação inteira através do **`AuthContext`**.

### 2.1 O Custom Hook `useAuthentication.js` (Registro, Login, Logout e Anti-Memory Leak)

Para não misturar chamadas do Firebase Auth diretamente dentro das páginas `Register.jsx` e `Login.jsx`, encapsulamos todas as operações no Custom Hook `src/hooks/useAuthentication.js`:

1. **`createUserWithEmailAndPassword(auth, email, password)` + `updateProfile(user, { displayName })`:** O método nativo de cadastro do Firebase cria a conta apenas com e-mail e senha; por isso, logo em seguida invocamos `updateProfile` para salvar o nome de exibição (`displayName`) do autor no perfil.
2. **`signInWithEmailAndPassword(auth, email, password)`** e **`signOut(auth)`**: Realizam login e encerram a sessão (apagando o token JWT salvo no IndexedDB do navegador).
3. **Mapeamento de Códigos de Erro (Incluindo `auth/invalid-credential`):** Em projetos Firebase modernos com *Email Enumeration Protection* ativado por padrão, tanto "usuário não encontrado" quanto "senha errada" retornam o código unificado **`auth/invalid-credential`**. Mapear tanto `error.code` quanto `error.message` garante mensagens amigáveis em português em todas as versões!

```javascript
// Arquivo: src/hooks/useAuthentication.js (Aulas 136 a 144)
import { useState, useEffect, useRef } from 'react';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
  signOut,
} from 'firebase/auth';
import { auth } from '../firebase/config';

const AUTH_ERROR_MAP = {
  'auth/weak-password': 'A senha precisa conter pelo menos 6 caracteres.',
  'auth/email-already-in-use': 'Este e-mail já está cadastrado.',
  'auth/invalid-email': 'Formato de e-mail inválido.',
  'auth/user-not-found': 'Usuário não encontrado.',
  'auth/wrong-password': 'Senha incorreta.',
  'auth/invalid-credential': 'E-mail ou senha incorretos.',
  'auth/too-many-requests': 'Muitas tentativas seguidas. Aguarde alguns minutos.',
};

function translateAuthError(error) {
  if (error?.code && AUTH_ERROR_MAP[error.code]) {
    return AUTH_ERROR_MAP[error.code];
  }
  const msg = String(error?.message || '');
  if (msg.includes('Password')) return AUTH_ERROR_MAP['auth/weak-password'];
  if (msg.includes('email-already')) return AUTH_ERROR_MAP['auth/email-already-in-use'];
  if (msg.includes('user-not-found')) return AUTH_ERROR_MAP['auth/user-not-found'];
  if (msg.includes('wrong-password')) return AUTH_ERROR_MAP['auth/wrong-password'];
  return 'Ocorreu um erro inesperado. Tente novamente mais tarde.';
}

export function useAuthentication() {
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  // Cleanup Anti-Memory Leak compatível com React 18 StrictMode (usando useRef!)
  const isCancelledRef = useRef(false);

  useEffect(() => {
    isCancelledRef.current = false;
    return () => {
      isCancelledRef.current = true;
    };
  }, []);

  // 1. Cadastro de Novo Usuário
  const createUser = async (data) => {
    if (isCancelledRef.current) return null;
    setLoading(true);
    setError(null);

    try {
      const { user } = await createUserWithEmailAndPassword(
        auth,
        data.email,
        data.password
      );
      // Salva o nome de exibição no perfil do usuário recém-criado
      await updateProfile(user, { displayName: data.displayName });

      if (!isCancelledRef.current) setLoading(false);
      return user;
    } catch (err) {
      if (!isCancelledRef.current) {
        setError(translateAuthError(err));
        setLoading(false);
      }
      return null;
    }
  };

  // 2. Login de Usuário Existente
  const login = async (data) => {
    if (isCancelledRef.current) return null;
    setLoading(true);
    setError(null);

    try {
      const { user } = await signInWithEmailAndPassword(
        auth,
        data.email,
        data.password
      );
      if (!isCancelledRef.current) setLoading(false);
      return user;
    } catch (err) {
      if (!isCancelledRef.current) {
        setError(translateAuthError(err));
        setLoading(false);
      }
      return null;
    }
  };

  // 3. Logout (encerra sessão local)
  const logout = () => {
    if (isCancelledRef.current) return;
    return signOut(auth);
  };

  return { auth, createUser, login, logout, error, loading };
}
```

<div class="callout-alerta">
  <p><strong>⚠️ Armadilha Clássica no React 18 StrictMode (<code>cancelled</code> com <code>useState</code> vs. <code>useRef</code>):</strong></p>
  <p>Em projetos mais antigos (React 17), era comum escrever <code>const [cancelled, setCancelled] = useState(false)</code> e no cleanup do <code>useEffect</code> chamar <code>setCancelled(true)</code>. No <strong>React 18 em modo desenvolvimento (<code>&lt;React.StrictMode&gt;</code>)</strong>, o React executa intencionalmente um ciclo duplo <em>Mount $\rightarrow$ Unmount (roda cleanup!) $\rightarrow$ Remount</em>! Com <code>useState</code>, o cleanup seta <code>cancelled = true</code> e <strong>trava o formulário de cadastro/login sem nunca executar</strong>! Usando <strong><code>useRef(false)</code></strong> e resetando <code>isCancelledRef.current = false</code> no início do <code>useEffect</code>, o hook funciona perfeitamente tanto em StrictMode quanto em produção!</p>
</div>

### 2.2 `AuthContext`, Observador `onAuthStateChanged` e os 3 Estados de Sessão (`undefined` vs. `null` vs. `User`)

Para manter a sessão sincronizada em toda a SPA e proteger rotas privadas sem expulsar o usuário logado ao pressionar `F5`, modelamos o estado `user` no `App.jsx` com **3 valores distintos**:

| Valor de `user` | Significado no Ciclo de Vida | Comportamento da Interface (`App.jsx`) |
| :--- | :--- | :--- |
| **`undefined`** *(Inicial)* | O Firebase ainda está consultando o IndexedDB/rede para restaurar a sessão | Exibe `<p>Carregando...</p>` e **aguarda** antes de montar `<Routes>` (zero flash de redirect!) |
| **`null`** | Sessão verificada: visitante **deslogado** | Libera `/login` e `/register`; bloqueia `/dashboard`, `/posts/create` e `/posts/edit/:id` redirecionando para `/login` |
| **`Objeto User`** | Sessão verificada: usuário **autenticado** (`user.uid`, `user.displayName`) | Libera `/dashboard`, `/posts/create` e `/posts/edit/:id`; se acessar `/login` ou `/register`, redireciona para `/` |

```jsx
// 1. Arquivo: src/context/AuthContext.jsx (Aula 141)
import { createContext, useContext } from 'react';

const AuthContext = createContext(null);

export function AuthProvider({ children, value }) {
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuthValue() {
  const context = useContext(AuthContext);
  if (context === null) {
    throw new Error('useAuthValue() deve ser utilizado dentro de um <AuthProvider>!');
  }
  return context;
}
```

```jsx
// 2. Trecho do src/App.jsx: Monitorando sessão com onAuthStateChanged e protegendo rotas (Aulas 141–146)
const [user, setUser] = useState(undefined);
const loadingUser = user === undefined;

useEffect(() => {
  // onAuthStateChanged devolve uma função unsubscribe para cancelar o listener no unmount
  const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
    setUser(firebaseUser);
  });
  return () => unsubscribe();
}, []);

if (loadingUser) {
  return <p>Carregando sessão...</p>;
}

// Dentro de <Routes>:
// • Visitantes anônimos:
//   <Route path="/login" element={!user ? <Login /> : <Navigate to="/" replace />} />
// • Rotas Protegidas:
//   <Route path="/dashboard" element={user ? <Dashboard /> : <Navigate to="/login" replace />} />
//   <Route path="/posts/create" element={user ? <CreatePost /> : <Navigate to="/login" replace />} />
//   <Route path="/posts/edit/:id" element={user ? <EditPost /> : <Navigate to="/login" replace />} />
```

---

<span class="anchor-h2" id="react10-firestore-insert"></span>
## 3. Inserção no Firestore com `addDoc`, `useReducer` e `useInsertDocument` (Aulas 147 a 150)

Com o usuário autenticado, chegamos à criação de posts no **Cloud Firestore** — um banco de dados NoSQL orientado a **Coleções (`posts`)** e **Documentos (cada post individual)** em formato JSON flexível.

### 3.1 Máquina de Estados de Escrita com `useReducer` (`src/hooks/useInsertDocument.js`)

Em vez de espalhar múltiplos `useState` para `loading`, `error` e sucesso em cada operação de banco, o MiniBlog utiliza **`useReducer`** para garantir transições atômicas (`LOADING` $\rightarrow$ `INSERTED_DOC` ou `ERROR`) e grava automaticamente a data de criação oficial via **`Timestamp.now()`**:

```javascript
// Arquivo: src/hooks/useInsertDocument.js (Aulas 148 e 149)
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

  const checkCancelBeforeDispatch = (action) => {
    if (!cancelledRef.current) {
      dispatch(action);
    }
  };

  useEffect(() => {
    cancelledRef.current = false;
    return () => {
      cancelledRef.current = true;
    };
  }, []);

  const insertDocument = async (document) => {
    checkCancelBeforeDispatch({ type: 'LOADING' });

    try {
      // Adiciona o carimbo temporal oficial do Firestore para permitir orderBy('createdAt', 'desc')
      const newDocument = { ...document, createdAt: Timestamp.now() };
      const insertedDocument = await addDoc(collection(db, docCollection), newDocument);

      checkCancelBeforeDispatch({ type: 'INSERTED_DOC', payload: insertedDocument });
      return insertedDocument;
    } catch (error) {
      checkCancelBeforeDispatch({ type: 'ERROR', payload: error.message });
      return null;
    }
  };

  return { insertDocument, response };
}
```

### 3.2 Validação de URL e Normalização de Tags no `CreatePost.jsx` (Aula 150)

Antes de enviar o documento para o Firestore, o formulário de criação (`CreatePost.jsx`) realiza **três validações essenciais**:
1. **Validação da URL da Imagem:** Testa `new URL(image)` dentro de um bloco `try / catch` para rejeitar textos que não sejam URLs válidas;
2. **Normalização da String de Tags em Array (`tagsArray`):** Se o autor digitar `"React, Firebase, FrontEnd "`, transformamos em `['react', 'firebase', 'frontend']` para que a consulta `array-contains` do Firestore encontre o post independentemente de espaços ou letras maiúsculas:
   ```javascript
   const tagsArray = tags
     .split(',')
     .map((tag) => tag.trim().toLowerCase())
     .filter(Boolean);
   ```
3. **Vínculo de Autoria (`uid` e `createdBy`):** Gravamos `uid: user.uid` e `createdBy: user.displayName` no documento do post — é esse `uid` que permite listar apenas os posts do autor no Dashboard e validar a propriedade nas Security Rules!

---

<span class="anchor-h2" id="react10-firestore-read-search"></span>
## 4. Leitura em Tempo Real com `onSnapshot`, Busca por Tags e Post Individual (Aulas 151 a 158)

Um dos grandes diferenciais do Cloud Firestore é o suporte nativo a **assinaturas em tempo real (`onSnapshot`)**: quando um post é criado, editado ou excluído em qualquer aba ou dispositivo, todos os clientes conectados recebem o novo snapshot automaticamente via WebSocket/long-polling sem precisar recarregar a página!

### 4.1 O Hook Universal `useFetchDocuments.js` (Home, Search e Dashboard em 1 Único Hook)

O Custom Hook `useFetchDocuments(docCollection, search = null, uid = null)` resolve **3 consultas diferentes** montando a `query(...)` conforme os argumentos recebidos:

| Caso de Uso | Chamada no Componente | Query Montada no Firestore |
| :--- | :--- | :--- |
| **1. Feed da Home** | `useFetchDocuments('posts')` | `query(ref, orderBy('createdAt', 'desc'))` |
| **2. Página de Busca (`/search?q=react`)** | `useFetchDocuments('posts', search)` | `query(ref, where('tagsArray', 'array-contains', search), orderBy('createdAt', 'desc'))` |
| **3. Dashboard do Autor** | `useFetchDocuments('posts', null, user.uid)` | `query(ref, where('uid', '==', uid), orderBy('createdAt', 'desc'))` |

```javascript
// Arquivo: src/hooks/useFetchDocuments.js (Aulas 151 a 158)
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
        // Busca por tag exata no array (requer índice composto: tagsArray + createdAt)
        q = query(
          collectionRef,
          where('tagsArray', 'array-contains', search.toLowerCase()),
          orderBy('createdAt', 'desc')
        );
      } else if (uid) {
        // Posts do usuário logado (requer índice composto: uid + createdAt)
        q = query(
          collectionRef,
          where('uid', '==', uid),
          orderBy('createdAt', 'desc')
        );
      } else {
        // Feed geral da Home
        q = query(collectionRef, orderBy('createdAt', 'desc'));
      }

      // onSnapshot recebe 3 argumentos: (query, callbackSucesso, callbackErro)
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
          console.error('[Firestore onSnapshot Error]', snapshotError);
          setError(snapshotError.message);
          setLoading(false);
        }
      );

      // OBRIGATÓRIO: Cancela a assinatura em tempo real ao desmontar ou trocar de filtro!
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

<div class="callout-alerta">
  <p><strong>⚠️ Duas Armadilhas Caríssimas com <code>onSnapshot</code> no Firestore:</strong></p>
  <ol>
    <li><strong>Esquecer de chamar <code>unsubscribe()</code> no cleanup do <code>useEffect</code>:</strong> Cada chamada a <code>onSnapshot</code> abre um canal persistente com o servidor do Google. Sem <code>return () =&gt; unsubscribe()</code>, navegar 10 vezes entre a Home e o Dashboard deixa 10 listeners vivos em paralelo consumindo memória RAM e <strong>multiplicando as leituras cobradas na sua cota do Firebase</strong>!</li>
    <li><strong>Esquecer o 3º argumento (<code>snapshotError</code>) no <code>onSnapshot</code>:</strong> Quando falta um <em>Índice Composto</em> ou uma <em>Security Rule</em> bloqueia a consulta, o erro é enviado para o 3º argumento do <code>onSnapshot</code> (e não para o <code>try/catch</code> externo!). Sem esse callback, o estado <code>loading</code> fica travado em <code>true</code> para sempre e você não vê o link de criação do índice no console!</li>
  </ol>
</div>

### 4.2 Leitura de Post Individual (`useFetchDocument.js`) e Hook `useQuery.js` (Aulas 155 e 156)

Para visualizar os detalhes de um post em `/posts/:id` (ou carregar os campos na página de edição `/posts/edit/:id`), usamos **`doc(db, docCollection, id)` + `getDoc(docRef)`** (leitura pontual única, mais barata que um listener contínuo):

```javascript
// 1. Arquivo: src/hooks/useFetchDocument.js (Aula 156)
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
          setError('Post não encontrado.');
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

```javascript
// 2. Arquivo: src/hooks/useQuery.js (Aula 155 — Memoizando URLSearchParams com useMemo)
import { useMemo } from 'react';
import { useLocation } from 'react-router-dom';

export function useQuery() {
  const { search } = useLocation();
  // Só recria o objeto URLSearchParams quando a string `search` da URL realmente mudar
  return useMemo(() => new URLSearchParams(search), [search]);
}
```

---

<span class="anchor-h2" id="react10-dashboard-crud"></span>
## 5. Dashboard do Usuário: `updateDoc`, `deleteDoc`, Índices Compostos e Regras de Segurança (Aulas 159 a 166)

Na reta final do MiniBlog, fechamos o ciclo completo de **CRUD (Create, Read, Update, Delete)** no Dashboard do autor autenticado e preparamos o banco de dados Cloud Firestore para operar com segurança real em produção.

### 5.1 Atualização (`useUpdateDocument.js`) e Exclusão (`useDeleteDocument.js`)

Ambos os hooks replicam a arquitetura limpa de `useReducer` + `useRef` anti-memory leak:

```javascript
// 1. Arquivo: src/hooks/useUpdateDocument.js (Aulas 163 a 165)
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

  const updateDocument = async (id, data) => {
    if (!cancelledRef.current) dispatch({ type: 'LOADING' });
    try {
      const docRef = doc(db, docCollection, id);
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
// 2. Arquivo: src/hooks/useDeleteDocument.js (Aula 161)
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

> **Detalhe Crucial no `EditPost.jsx` (Preenchimento Assíncrono dos Controlled Inputs):** Como `useFetchDocument('posts', id)` demora alguns milissegundos para trazer o `post`, inicialize todos os `useState('')` como string vazia e popule os campos dentro de um `useEffect(() => { if (post) { setTitle(post.title); setImage(post.image); setBody(post.body); setTags(post.tagsArray.join(', ')); } }, [post])`!

### 5.2 Por Que o Firestore Exige Índices Compostos no Search e no Dashboard?

O Cloud Firestore gera índices automáticos apenas para consultas simples de **um único campo** (como `orderBy('createdAt', 'desc')` na Home). No momento em que combinamos **`where(...)`** em um campo + **`orderBy(...)`** em outro campo — caso exato da **Busca** (`tagsArray` + `createdAt`) e do **Dashboard** (`uid` + `createdAt`) — o Firestore rejeita a consulta na primeira execução com `FirebaseError: The query requires an index` e imprime no console do navegador um **link direto clicável** que abre o Firebase Console já configurado para criar os **2 Índices Compostos**:

1. Coleção `posts`: `tagsArray (Arrays)` + `createdAt (Descending)`
2. Coleção `posts`: `uid (Ascending)` + `createdAt (Descending)`

### 5.3 Regras de Segurança de Produção (`firestore.rules`)

**Nunca** mantenha o modo de teste (`allow read, write: if true;`) em produção — qualquer pessoa na internet poderia apagar todo o seu banco com um script de 3 linhas! A regra correta do MiniBlog libera leitura pública, exige login para criar (forçando que o `uid` do documento seja o do próprio usuário) e **restringe edição e exclusão exclusivamente ao autor original do post**:

```javascript
// Arquivo: firestore.rules (Regras de Segurança Reais do MiniBlog)
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /posts/{postId} {
      // Leitura pública para visitantes na Home, Busca e Post Individual
      allow read: if true;

      // Criação exige usuário autenticado e impede falsificar o uid de outro autor
      allow create: if request.auth != null
                    && request.resource.data.uid == request.auth.uid;

      // Edição e exclusão permitidas SOMENTE para o dono original do documento
      allow update, delete: if request.auth != null
                            && resource.data.uid == request.auth.uid;
    }
  }
}
```

---

<span class="anchor-h2" id="react10-lab"></span>
## 6. Laboratório Prático Guiado: MiniBlog Completo e Desafio de Extensão (`#react10-lab`)

Para consolidar 100% da **Seção 10 (Aulas 125 a 166)**, apresentamos abaixo a implementação completa do `Dashboard.jsx` integrando leitura em tempo real por `uid` + exclusão com `useDeleteDocument` + navegação para `/posts/edit/:id`, seguida do **Desafio de Extensão (MiniBlog Pro)**.

### 6.1 Implementação Integrada do `src/pages/Dashboard/Dashboard.jsx` (Aulas 159 a 162)

```jsx
// Arquivo: src/pages/Dashboard/Dashboard.jsx (CRUD Completo do Autor Logado)
import { Link } from 'react-router-dom';
import styles from './Dashboard.module.css';

import { useAuthValue } from '../../context/AuthContext';
import { useFetchDocuments } from '../../hooks/useFetchDocuments';
import { useDeleteDocument } from '../../hooks/useDeleteDocument';

function Dashboard() {
  const { user } = useAuthValue();
  const uid = user.uid;

  // 1. Escuta em tempo real APENAS os posts criados pelo autor logado (requer índice uid + createdAt)
  const { documents: posts, loading, error } = useFetchDocuments('posts', null, uid);

  // 2. Hook de exclusão no Firestore
  const { deleteDocument } = useDeleteDocument('posts');

  const handleDelete = async (postId, postTitle) => {
    const confirmed = window.confirm(`Tem certeza que deseja excluir o post "${postTitle}"?`);
    if (confirmed) {
      await deleteDocument(postId);
      // Como useFetchDocuments usa onSnapshot, o item desaparece da lista em tempo real!
    }
  };

  if (loading) {
    return <p>Carregando seus posts...</p>;
  }

  return (
    <div className={styles.dashboard}>
      <h2>Dashboard</h2>
      <p>Gerencie os seus posts publicados, {user.displayName}</p>

      {error && <p className="error">{error}</p>}

      {posts && posts.length === 0 ? (
        <div className={styles.noposts}>
          <p>Você ainda não publicou nenhum post.</p>
          <Link to="/posts/create" className="btn">
            Criar primeiro post
          </Link>
        </div>
      ) : (
        <>
          <div className={styles.post_header}>
            <span>Título</span>
            <span>Ações</span>
          </div>

          {posts &&
            posts.map((post) => (
              <div key={post.id} className={styles.post_row}>
                <p>{post.title}</p>
                <div className={styles.actions}>
                  <Link to={`/posts/${post.id}`} className="btn btn-outline">
                    Ver
                  </Link>
                  <Link to={`/posts/edit/${post.id}`} className="btn btn-outline">
                    Editar
                  </Link>
                  <button
                    onClick={() => handleDelete(post.id, post.title)}
                    className="btn btn-outline btn-danger"
                  >
                    Excluir
                  </button>
                </div>
              </div>
            ))}
        </>
      )}
    </div>
  );
}

export default Dashboard;
```

### 6.2 Desafio de Extensão — MiniBlog Pro (Para Portfólio)

Depois de concluir o MiniBlog base e validar as 2 queries com índices compostos e as `firestore.rules`, evolua o projeto adicionando **3 recursos reais de produção**:
1. **Sistema de Curtidas Atômicas (`arrayUnion` / `arrayRemove`):** Adicione um campo `likes: []` (array de `uid`s) em cada post e permita que usuários logados curtam/descurtam usando `updateDoc(docRef, { likes: arrayUnion(user.uid) })` (operação atômica do Firestore que evita condições de corrida!).
2. **Paginação por Cursor (`limit(5)` + `startAfter(lastVisibleDoc)`):** Em vez de baixar todos os posts de uma vez na Home, carregue de 5 em 5 com um botão *"Carregar mais posts"* economizando leituras na cota gratuita do Firestore.
3. **Preview Instantâneo de Imagem com Fallback de Erro:** No `CreatePost` e `EditPost`, exiba um preview em tempo real da imagem digitada com handler `onError` avisando se o link da imagem estiver quebrado antes mesmo de salvar!

<div class="callout-dica">
  <p><strong>🎯 Checklist de Autoavaliação do Módulo 10 (Conclusão da Seção — Aula 166):</strong></p>
  <ul>
    <li>Você configurou o Firebase v9+ modular em <code>src/firebase/config.js</code> lendo as chaves de <code>.env.local</code> via <code>import.meta.env.VITE_*</code>?</li>
    <li>Você entende por que <code>user</code> começa como <code>undefined</code> (e não <code>null</code>) no <code>App.jsx</code> e por que <code>useRef</code> substitui <code>useState</code> na flag <code>cancelled</code> em React 18 StrictMode?</li>
    <li>Você garante que todo <code>onAuthStateChanged</code> e <code>onSnapshot</code> retorne <code>() =&gt; unsubscribe()</code> no cleanup do <code>useEffect</code> e trate o 3º argumento de erro no <code>onSnapshot</code>?</li>
    <li>Você criou os 2 <strong>Índices Compostos</strong> no Firebase Console (<code>tagsArray + createdAt</code> e <code>uid + createdAt</code>) e aplicou as <strong>Firestore Security Rules</strong> verificando <code>resource.data.uid == request.auth.uid</code>?</li>
  </ul>
</div>

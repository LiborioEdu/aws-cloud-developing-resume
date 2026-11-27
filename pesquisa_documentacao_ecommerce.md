# Dossiê Técnico de Documentação Oficial e Arquitetura de Produção — E-commerce LAB (Full-Stack)

> **Ecossistema de Referência:** Armazém Paraíba (`osf/workspace` — Storefront Oracle CX Commerce em React 18, Redux-Saga, SSR, JSON-LD, Core Web Vitals e Jest + Back-end `/integracao/*` em Python 3.12, Django 5, DRF, PostgreSQL, Redis, Celery 5, RabbitMQ, Celery Beat, Apache Kafka / Redis Streams, SSE e Django Channels).
> **Estrutura do Monorepo:**
> - `ecommerce-lab/storefront/` (Fases 1 e 2 — Trilhas 1 a 3 — Módulos 1.1 a 3.4)
> - `ecommerce-lab/integracao-api/` (Fases 3 a 5 — Trilhas 4 a 8 — Módulos 4.1 a 8.3)
> - `ecommerce-lab/docker-compose.yml` (PostgreSQL, Redis, RabbitMQ, Workers `critical`/`batch`, Celery Beat, Flower e Broker de Stream)

---

## Sumário de Navegação Rápida

1. [Fase 1 — Front-end Reativo, Estado Global e Arquitetura OSF](#fase-1--front-end-reativo-estado-global-e-arquitetura-osf)
   - [Trilha 1 — React 18, Hooks & Componentização para E-commerce (Módulos 1.1 a 1.4)](#trilha-1--react-18-hooks--componentização-para-e-commerce)
   - [Trilha 2 — Gerenciamento de Estado Global (Redux, Redux-Saga) & Arquitetura OSF (Módulos 2.1 a 2.4)](#trilha-2--gerenciamento-de-estado-global-redux-redux-saga--arquitetura-osf)
2. [Fase 2 — SSR, SEO Técnico, Performance e Testes no Front-end](#fase-2--ssr-seo-técnico-performance-e-testes-no-front-end)
   - [Trilha 3 — SSR, SEO (JSON-LD), Core Web Vitals & Testes com Jest (Módulos 3.1 a 3.4)](#trilha-3--ssr-seo-json-ld-core-web-vitals--testes-com-jest)
3. [Fase 3 — Engenharia Python e Back-end de Integração (`/integracao/*`)](#fase-3--engenharia-python-e-back-end-de-integração-integracao)
   - [Trilha 4 — Python Moderno & Ferramental de Engenharia (Módulos 4.1 a 4.4)](#trilha-4--python-moderno--ferramental-de-engenharia-docker-tipagem-e-testes)
   - [Trilha 5 — Django & Django REST Framework (DRF) em Produção (Módulos 5.1 a 5.4)](#trilha-5--django--django-rest-framework-drf-em-produção)
4. [Fase 4 — Processamento Assíncrono e Rotinas Agendadas](#fase-4--processamento-assíncrono-e-rotinas-agendadas)
   - [Trilha 6 — Processamento Assíncrono com Celery & Message Brokers (Módulos 6.1 a 6.3)](#trilha-6--processamento-assíncrono-com-celery--message-brokers-redis--rabbitmq)
   - [Trilha 7 — Schedule: Tarefas Periódicas e Agendadas com Celery Beat (Módulos 7.1 a 7.3)](#trilha-7--schedule-tarefas-periódicas-e-agendadas-celery-beat)
5. [Fase 5 — Streaming e Tempo Real de Ponta a Ponta](#fase-5--streaming-e-tempo-real-de-ponta-a-ponta)
   - [Trilha 8 — Streaming: Eventos Entre Serviços & Dados em Tempo Real (Módulos 8.1 a 8.3)](#trilha-8--streaming-eventos-entre-serviços--dados-em-tempo-real)
6. [Contratos de Integração e Matriz de ADRs do Ecossistema](#6-contratos-de-integração-e-matriz-de-adrs-do-ecossistema)

---

# Fase 1 — Front-end Reativo, Estado Global e Arquitetura OSF

## Trilha 1 — React 18, Hooks & Componentização para E-commerce

### Referências de Documentação Oficial
- **React 18 Docs (Render & Commit, Preserving and Resetting State):** `https://react.dev/learn/preserving-and-resetting-state`
- **React 18 Hooks Reference (`useState`, `useEffect`, `useRef`, `useMemo`, `useCallback`, `useContext`):** `https://react.dev/reference/react/hooks`
- **You Might Not Need an Effect (Derived State & Data Fetching):** `https://react.dev/learn/you-might-not-need-an-effect`
- **MDN `AbortController` API:** `https://developer.mozilla.org/en-US/docs/Web/API/AbortController`

---

### Módulo 1.1 — Fundamentos do React 18 e Renderização
- **Fundamento Técnico e Reconciliação (Fiber):**
  - O React mantém uma árvore de **Fiber nodes**. Ao atualizar estado ou props, o algoritmo de *diffing* compara elementos pelo tipo (`type`) e pela chave (`key`).
  - No **Oracle CX Commerce (OSF)** (`packages/apps/armazem-store/package.json`), a transição entre rotas que usam o mesmo layout (ex.: sair da PDP do Produto A `/produto/geladeira-a/prod101` para o Produto B `/produto/fogao-b/prod202`) **não desmonta a árvore de widgets da PDP** (documentado no **ADR 015**). O mesmo componente permanece montado e apenas recebe novas `props`.
- **Assinaturas e Padrões de Código de Produção:**
  ```jsx
  // ERRADO: key baseada em índice em vitrine/galeria dinâmica
  // Se o produto trocar e tiver 4 fotos em vez de 5, o slide ativo ou zoom da foto anterior permanece preso no índice 0..3.
  {images.map((img, idx) => <GalleryThumb key={idx} src={img.url} />)}

  // CORRETO: key composta e estável atrelada ao domínio (productId + skuId + assetId)
  {images.map((img) => (
    <GalleryThumb
      key={`${product.id}-${selectedSku.repositoryId}-${img.path}`}
      src={img.url}
      alt={img.altText || product.displayName}
    />
  ))}
  ```
- **Armadilhas de Produção (Pitfalls):**
  1. **Uso de `index` como `key` em carrosséis (Swiper) e seletores de SKU:** Causa preservação indevida de estado interno do DOM (`<input>`, scroll, imagem com erro de `onError`) ao filtrar ou trocar o produto na PDP.
  2. **Mutação direta de arrays de props (ex.: `props.childSKUs.sort(...)`):** Mutar props corrompe o cache da store Redux/OSF e impede detecção de mudança por referência (`Object.is`). Sempre usar cópia rasa (`[...childSKUs].sort(...)`).

---

### Módulo 1.2 — Hooks Essenciais e Armadilhas de Ciclo de Vida
- **Assinaturas Oficiais da API:**
  - `const [state, setState] = useState(initialState | () => initialState)`
  - `useEffect(setup, dependencies?)` — `setup` pode retornar função `cleanup` (nunca pode ser `async function` diretamente).
  - `const ref = useRef(initialValue)` — mutar `ref.current` não agenda re-render.
  - `const cachedValue = useMemo(calculateValue, dependencies)`
  - `const cachedFn = useCallback(fn, dependencies)`
- **Padrão de Produção — Seletor de SKU + Cancelamento de Chamada de Frete (`AbortController`):**
  ```jsx
  import { useState, useEffect, useMemo, useCallback } from 'react';

  export function useShippingQuote(productId, skuId, cep) {
    const [quoteState, setQuoteState] = useState({
      ownerKey: null,
      loading: false,
      options: [],
      error: null,
    });

    useEffect(() => {
      const cleanCep = (cep || '').replace(/\D/g, '');
      if (!productId || !skuId || cleanCep.length !== 8) return;

      const controller = new AbortController();
      const requestKey = `${productId}:${skuId}:${cleanCep}`;

      setQuoteState({ ownerKey: requestKey, loading: true, options: [], error: null });

      fetch('/ccstorex/custom/v1/armazem/integracao/frete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cep: cleanCep, produtos: [{ productId, skuId, quantidade: 1 }] }),
        signal: controller.signal,
      })
        .then((res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return res.json();
        })
        .then((data) => {
          setQuoteState({
            ownerKey: requestKey,
            loading: false,
            options: data.opcoes || [],
            error: null,
          });
        })
        .catch((err) => {
          if (err.name === 'AbortError') return; // Ignora requisição cancelada
          setQuoteState({
            ownerKey: requestKey,
            loading: false,
            options: [],
            error: 'Não foi possível calcular o frete.',
          });
        });

      return () => controller.abort();
    }, [productId, skuId, cep]);

    return quoteState;
  }
  ```
- **Armadilhas de Produção (Pitfalls):**
  1. **Stale Closure em `useEffect` ou `setInterval`:** Omitir variáveis do array de dependências faz o callback enxergar o SKU ou CEP da primeira renderização. Use atualizador funcional `setState(prev => ...)` e mantenha dependências exatas.
  2. **Race Condition de Rede (Out-of-Order Responses):** O usuário consulta CEP no SKU 110V (demora 1200ms) e troca imediatamente para o SKU 220V (responde em 200ms). Sem `AbortController` ou validação de `ownerKey`, a resposta lenta de 110V sobrescreve a resposta rápida de 220V.
  3. **Uso excessivo de `useMemo`/`useCallback`:** Memoizar cálculos triviais ou callbacks passados para elementos nativos (`<button onClick={...}>`) adiciona custo de alocação de closures e comparação de arrays a cada render sem ganho real.

---

### Módulo 1.3 — Estado Derivado e Posse de Estado (Padrão ADR 015)
- **Fundamento Técnico (ADR 015 — State Ownership & Anti-Stale State na PDP):**
  - No OSF, como o widget da PDP não desmonta ao navegar de um produto `A` para um produto `B`, qualquer `useState(props.product.childSKUs[0])` inicializado na montagem **fica congelado no Produto A** quando `props.product` muda para o Produto B.
  - Mesmo se houver um `useEffect` que reseta o estado quando `product.id` muda, o `useEffect` roda **após** o primeiro render do Produto B — ou seja, durante 1 frame (ou até uma promise em voo resolver), o Produto B renderiza ou mistura estado assíncrono (frete, avaliações, galeria) do Produto A.
- **Padrão de Produção — Carimbo de `ownerProductId` e Validação Síncrona no Render:**
  ```jsx
  export function useProductScopedState(currentProductId, initialData = null) {
    const [scoped, setScoped] = useState(() => ({
      ownerProductId: currentProductId,
      data: initialData,
    }));

    // Validação SÍNCRONA durante o render: se o produto mudou, descarta na hora sem esperar useEffect
    const isOwner = scoped.ownerProductId === currentProductId;
    const safeData = isOwner ? scoped.data : initialData;

    const setProductData = useCallback(
      (nextDataOrUpdater) => {
        setScoped((prev) => {
          const baseData = prev.ownerProductId === currentProductId ? prev.data : initialData;
          const resolved =
            typeof nextDataOrUpdater === 'function'
              ? nextDataOrUpdater(baseData)
              : nextDataOrUpdater;
          return { ownerProductId: currentProductId, data: resolved };
        });
      },
      [currentProductId, initialData]
    );

    return [safeData, setProductData, isOwner];
  }
  ```
- **Armadilhas de Produção (Pitfalls):**
  1. **Espelhar props em state (`const [price, setPrice] = useState(props.price)`):** Anti-padrão clássico. Preço ativo, parcelamento e disponibilidade devem ser **estado derivado** calculado durante o render a partir de `product` + `selectedSkuId`.
  2. **Promises órfãs sem carimbo de `productId`:** Mesmo com cleanup no `useEffect`, bibliotecas terceiras ou Actions globais podem entregar payload atrasado. Carimbar `{ productId, payload }` no estado e exigir `state.productId === currentProduct.id` no render elimina 100% do vazamento entre produtos.

---

### Módulo 1.4 — Context API, Custom Hooks e Formulários/Máscaras
- **Organização Real no Repositório OSF (`armazem-store`):**
  - Contexts customizados: `src/plugins/components/contexts/`
  - Custom Hooks de domínio: `src/plugins/hooks/` (`product.js`, `wishlist.js`)
  - Bibliotecas homologadas do ecossistema: `react-input-mask` (CEP `99999-999`, CPF `999.999.999-99`, Telefone), `mailcheck` (sugestão de correção de domínio de e-mail como `gnail.com` -> `gmail.com`), `react-dropzone` (upload de anexos/comprovantes) e `swiper` (carrosséis de vitrine e galeria da PDP).
- **Padrão de Produção — Provider Memoizado + Input de CEP com Máscara:**
  ```jsx
  import React, { createContext, useContext, useState, useMemo } from 'react';
  import InputMask from 'react-input-mask';

  const CepContext = createContext(null);

  export function CepProvider({ initialCep = '', children }) {
    const [cep, setCep] = useState(initialCep);
    // CRÍTICO: Memoizar o value do Provider para não re-renderizar toda a árvore a cada render do pai
    const value = useMemo(() => ({ cep, setCep }), [cep]);
    return <CepContext.Provider value={value}>{children}</CepContext.Provider>;
  }

  export function useUserCep() {
    const ctx = useContext(CepContext);
    if (!ctx) throw new Error('useUserCep deve ser usado dentro de <CepProvider>');
    return ctx;
  }

  export function ShippingCepForm({ onCalculate, loading }) {
    const { cep, setCep } = useUserCep();
    const digits = cep.replace(/\D/g, '');
    const isValid = digits.length === 8;

    const handleSubmit = (e) => {
      e.preventDefault();
      if (isValid && !loading) onCalculate(digits);
    };

    return (
      <form onSubmit={handleSubmit} aria-label="Simulador de Frete">
        <InputMask
          mask="99999-999"
          maskChar={null}
          value={cep}
          onChange={(e) => setCep(e.target.value)}
        >
          {(inputProps) => (
            <input
              {...inputProps}
              type="tel"
              inputMode="numeric"
              placeholder="00000-000"
              aria-invalid={!isValid && digits.length > 0}
            />
          )}
        </InputMask>
        <button type="submit" disabled={!isValid || loading}>
          {loading ? 'Calculando...' : 'Calcular'}
        </button>
      </form>
    );
  }
  ```
- **Armadilhas de Produção (Pitfalls):**
  1. **Objeto literal direto no `value={{ cep, setCep }}` do Context Provider:** Cria nova referência a cada render do componente ancestral e força re-render em todos os consumidores de `useContext`, ignorando `React.memo`.
  2. **Swiper não resetado na troca de SKU/Produto:** O componente `<Swiper>` mantém instância imperativa da classe Swiper. É obrigatório usar `key={productId}` no container ou chamar `swiperRef.current?.slideTo(0)` quando as fotos do SKU mudam.

---

## Trilha 2 — Gerenciamento de Estado Global (Redux, Redux-Saga) & Arquitetura OSF

### Referências de Documentação Oficial
- **Redux Docs — Normalizing State Shape:** `https://redux.js.org/usage/structuring-reducers/normalizing-state-shape`
- **Reselect Docs (`createSelector` Memoization):** `https://reselect.js.org/`
- **Redux-Saga Official Reference (`takeLatest`, `takeEvery`, `call`, `put`, `select`, `all`, `race`, Task Cancellation):** `https://redux-saga.js.org/docs/api/`
- **Oracle CX Commerce — Open Storefront Framework (OSF) Architecture:** Fluxo declarativo `Actions -> Endpoints -> Store -> Selectors -> Subscribers` + `occ.aliases` em `package.json`.

---

### Módulo 2.1 — Arquitetura Redux e Normalização de Estado
- **Fundamento Técnico:**
  - O OSF armazena entidades de e-commerce em tabelas indexadas por ID dentro de `catalogRepository` (`products`, `skus`, `categories`) e `myRepository` (extensões customizadas da loja).
  - Um estado não normalizado (ex.: lista de vitrine contendo objetos de produto aninhados e lista de favoritos duplicando os mesmos objetos) gera inconsistência visual quando o preço ou estoque de um SKU é atualizado.
- **Formato Canônico de Store Normalizada (Padrão OSF):**
  ```javascript
  // Estrutura normalizada de estado no Redux / OSF
  const initialState = {
    catalogRepository: {
      products: {
        prod101: { id: 'prod101', displayName: 'Geladeira Frost Free', childSKUs: ['sku110', 'sku220'] },
      },
      skus: {
        sku110: { repositoryId: 'sku110', voltage: '110V', listPrice: 3299.0, salePrice: 2899.0, inStock: true },
        sku220: { repositoryId: 'sku220', voltage: '220V', listPrice: 3299.0, salePrice: 2799.0, inStock: false },
      },
    },
    wishlistRepository: {
      itemsById: {
        prod101: { productId: 'prod101', skuId: 'sku110', addedAt: '2026-11-27T15:00:00Z' },
      },
      allIds: ['prod101'],
    },
  };
  ```
- **Armadilhas de Produção (Pitfalls):**
  1. **Mutação acidental dentro de Reducer (`state.catalogRepository.products[id] = payload`):** Sem nova referência nos nós pais, o `connect` / `useSelector` vê a mesma referência (`prevState === nextState`) e **não atualiza a tela**.
  2. **Duplicação de entidade completa na lista de favoritos:** Sempre armazene apenas os IDs (`productId`, `skuId`) e faça *join* via Selector com `catalogRepository`.

---

### Módulo 2.2 — Selectors e Memoização
- **Exemplos Reais do Repositório (`src/plugins/selectors/`):**
  - `stores-selector` (lojas disponíveis para retirada / estoque regional)
  - `price-group` (tabela de preço ativa / região)
  - `user-postal-code` (CEP atual persistido na sessão/perfil)
  - `product-reviews-selector` (nota média, contagem e distribuição de estrelas)
- **Assinatura e Padrão com `createSelector` (Reselect / OSF):**
  ```javascript
  import { createSelector } from 'reselect';

  export const getCatalogProducts = (state) => state.catalogRepository?.products || {};
  export const getCatalogSkus = (state) => state.catalogRepository?.skus || {};
  export const getUserPostalCode = (state) => state.myRepository?.shipping?.postalCode || null;

  // Selector parametrizado / fábrica ou via estado de produto corrente
  export const makeGetActiveProductPricing = () =>
    createSelector(
      [
        getCatalogProducts,
        getCatalogSkus,
        (_, productId) => productId,
        (_, __, selectedSkuId) => selectedSkuId,
      ],
      (products, skus, productId, selectedSkuId) => {
        const product = products[productId];
        if (!product) return null;
        const activeSkuId = selectedSkuId || product.childSKUs?.[0];
        const sku = skus[activeSkuId];
        if (!sku) return null;

        const effectivePrice = sku.salePrice ?? sku.listPrice ?? 0;
        return {
          productId,
          skuId: activeSkuId,
          listPrice: sku.listPrice,
          salePrice: sku.salePrice,
          effectivePrice,
          discountPercent:
            sku.listPrice > effectivePrice
              ? Math.round(((sku.listPrice - effectivePrice) / sku.listPrice) * 100)
              : 0,
          inStock: Boolean(sku.inStock),
        };
      }
    );
  ```
- **Armadilhas de Produção (Pitfalls):**
  1. **Retornar novo objeto/array (`filter`, `map`, `{ ... }`) em selector não memoizado:** Toda ação disparada na store (até telemetria de scroll) roda o `useSelector`. Se o selector cria uma nova referência sem `createSelector`, o componente re-renderiza em 100% das actions globais.
  2. **Compartilhar um único `createSelector` com argumentos dinâmicos entre múltiplas instâncias de Card na vitrine:** Um selector com cache de tamanho 1 invalida a si mesmo quando chamado por 20 cards diferentes no mesmo render. Para componentes repetidos em lista, use uma *selector factory* (`useMemo(makeGetActiveProductPricing, [])`).

---

### Módulo 2.3 — Assincronismo com Generators e Redux-Saga
- **Assinaturas dos Effects do `redux-saga/effects`:**
  - `yield takeLatest(pattern, saga, ...args)`: escuta `pattern`; se uma nova action chegar enquanto a task anterior ainda estiver rodando, **cancela automaticamente** a task anterior (disparando bloco `finally { if (yield cancelled()) ... }`).
  - `yield takeEvery(pattern, saga, ...args)`: executa concorrentemente todas as ocorrências (ideal para logs/analytics, perigoso para mutação de estado de UI).
  - `yield call(fn, ...args)`: descrição declarativa da chamada de função/Promise (facilita teste unitário puro sem mockar o módulo).
  - `yield put(action)`: despacha uma action na store Redux.
  - `yield select(selector, ...args)`: lê fatia da store usando um selector.
  - `yield all([...effects])` / `yield race({...effects})`: paralelismo e competição (ex.: chamada HTTP vs. timeout).
- **Padrão de Produção — Saga do Fluxo OTP e Frete com `takeLatest`:**
  ```javascript
  import { call, put, select, takeLatest, cancelled } from 'redux-saga/effects';
  import { getUserPostalCode } from '../selectors/shipping-selectors';

  export function* requestOtpWorker(action) {
    const { identifier, channel } = action.payload;
    try {
      yield put({ type: 'OTP_REQUEST_LOADING', payload: { identifier, channel } });

      // No OSF, pode invocar um endpoint via endpointSaga; em Redux-Saga puro, call(apiFn, payload)
      const response = yield call(apiPostIntegracao, '/integracao/otp/request', {
        identifier,
        channel,
      });

      yield put({
        type: 'OTP_REQUEST_SUCCESS',
        payload: {
          transactionId: response.transaction_id,
          expiresIn: response.expires_in,
          maskedTarget: response.masked_target,
        },
      });
    } catch (error) {
      yield put({
        type: 'OTP_REQUEST_FAILURE',
        payload: {
          code: error.status === 429 ? 'RATE_LIMIT_EXCEEDED' : 'OTP_SEND_ERROR',
          message: error.message || 'Falha ao enviar código de verificação.',
        },
      });
    } finally {
      if (yield cancelled()) {
        // Limpeza caso o usuário tenha clicado em outro canal (ex.: trocou SMS por WhatsApp)
        yield put({ type: 'OTP_REQUEST_CANCELLED' });
      }
    }
  }

  export function* watchOtpAndShippingSagas() {
    yield takeLatest('OTP_REQUEST_TRIGGER', requestOtpWorker);
    yield takeLatest('SHIPPING_QUOTE_TRIGGER', calculateShippingWorker);
  }
  ```
- **Armadilhas de Produção (Pitfalls):**
  1. **Chamar `yield apiFn()` diretamente em vez de `yield call(apiFn, arg)`:** Executa a Promise imediatamente, quebrando a testabilidade declarativa do generator (`gen.next().value` deixa de ser um descritor `CALL`).
  2. **Usar `takeEvery` em busca/frete/OTP:** Permite que duas respostas concorrentes cheguem fora de ordem ou que cliques duplos enviem múltiplos tokens sem cancelar o fluxo visual anterior.

---

### Módulo 2.4 — Fluxo de Plugins do OSF (Actions → Endpoints → Store)
- **Anatomia Real no Ecossistema Armazém Paraíba (`packages/apps/armazem-store`):**
  1. **Endpoints (`src/plugins/endpoints/`):** Cada endpoint exporta `getRequest(payload, state)` (monta URL, método, headers e body) e `getResponse(response)` (lê o payload HTTP e retorna um objeto de mutação ou dispara `put` para atualizar a store). Exemplo real: `get-shipping-options/index.js`.
  2. **Proxy de Integração (`createArmazemApiRequest`):** Encaminha chamadas do Storefront para o BFF/Proxy (`armazem-api/index.js`) usando cabeçalhos de roteamento seguro:
     - `x-armazem-method`: método HTTP real de destino (`GET`, `POST`, `PUT`)
     - `x-armazem-route`: rota interna do serviço (`/integracao/frete`, `/integracao/otp/request`, `/integracao/avaliacoes/...`)
  3. **Subscribers (`src/plugins/subscribers/`):** Observam mudanças na store ou actions concluídas para disparar efeitos colaterais desacoplados da UI (DataLayer / Google Analytics 4, antifraude Braspag / device fingerprint, persistência de código de promotor).
  4. **Aliases (`occ.aliases` no `package.json`):** Permite sobrescrever módulos internos da Oracle (`@oracle-cx-commerce/...`) por implementações customizadas da loja sem alterar `node_modules`.
- **Padrão de Produção — Endpoint OSF com `createArmazemApiRequest`:**
  ```javascript
  // src/plugins/endpoints/request-otp/index.js
  import { createArmazemApiRequest } from '../../../core/api/armazem-api-client';
  import { populateError } from '@oracle-cx-commerce/endpoints/utils';

  export default {
    /**
     * Monta a requisição que passa pelo proxy do OSF rumo ao serviço /integracao/otp/request
     */
    getRequest(payload /* , state */) {
      return createArmazemApiRequest({
        method: 'POST',
        route: '/integracao/otp/request',
        body: {
          cpfOrEmail: payload.identifier,
          channel: payload.channel, // 'whatsapp' | 'sms' | 'email'
        },
      });
    },

    /**
     * Processa o retorno HTTP e retorna o delta de estado que o reducer do OSF mesclará na Store
     */
    async getResponse(response) {
      if (!response.ok) {
        return populateError(response, {
          type: 'otpError',
          status: response.status,
        });
      }
      const json = await response.json();
      return {
        myRepository: {
          authOtp: {
            transactionId: json.transaction_id,
            channel: json.channel,
            expiresIn: json.expires_in,
            status: 'AWAITING_VALIDATION',
          },
        },
      };
    },
  };
  ```
- **Armadilhas de Produção (Pitfalls):**
  1. **Expor segredos ou URLs internas do cluster de microsserviços diretamente no bundle do browser:** O browser nunca deve chamar o IP privado do Django diretamente; toda chamada deve passar pelo proxy de integração (`createArmazemApiRequest` -> `/integracao/*`), que valida origem e injeta credenciais Service-to-Service no lado do servidor.
  2. **Colocar regra de negócio pesada ou mutação de estado crítico dentro de um `Subscriber`:** Subscribers são para efeitos colaterais passivos (analytics, pixels, antifraude). Se um subscriber falhar (ex.: bloqueador de anúncio bloqueou o script do GA/Braspag), ele **nunca** pode interromper o checkout ou o login OTP.

---

# Fase 2 — SSR, SEO Técnico, Performance e Testes no Front-end

## Trilha 3 — SSR, SEO (JSON-LD), Core Web Vitals & Testes com Jest

### Referências de Documentação Oficial
- **React 18 Server DOM APIs (`renderToString`, `renderToPipeableStream`, `hydrateRoot`):** `https://react.dev/reference/react-dom/server` e `https://react.dev/reference/react-dom/client/hydrateRoot`
- **Google Search Central — Product Structured Data (`Product`, `Offer`, `AggregateOffer`, `AggregateRating`, `BreadcrumbList`, `FAQPage`):** `https://developers.google.com/search/docs/appearance/structured-data/product`
- **Schema.org Vocabulary Reference:** `https://schema.org/Product`
- **web.dev — Core Web Vitals (LCP, CLS, INP) & `fetchpriority`:** `https://web.dev/articles/vitals` e `https://web.dev/articles/fetch-priority`
- **Jest Official Documentation:** `https://jestjs.io/docs/getting-started`

---

### Módulo 3.1 — Server-Side Rendering (SSR) e Hidratação no React/Node.js
- **Fundamento Técnico (ADRs 007 e 011 + `src/core/app/specs/`):**
  - No SSR, o servidor Node.js intercepta a requisição da rota (ex.: PDP), executa os fetchers de catálogo/preço/avaliações antes da renderização, gera o HTML com `renderToString` e injeta o estado inicial serializado em `window.__INITIAL_STATE__`.
  - No cliente (Browser), `hydrateRoot(container, <App />)` anexa os event listeners ao DOM existente sem recriar os nós HTML, **desde que a árvore renderizada no primeiro render do cliente seja idêntica à árvore gerada no servidor**.
  - **ADR 007 e ADR 011 (Resolução de Origem e HTTPS atrás de Proxy Reverso / Load Balancer):** Atrás de Cloudflare / NGINX / AWS ALB, a conexão interna até o processo Node.js frequentemente chega em HTTP na porta local, mas o cliente externo está em HTTPS. O servidor SSR deve inspecionar de forma segura `X-Forwarded-Proto` e `X-Forwarded-Host` (validados contra *allowlist* de domínios da loja) para construir URLs canônicas, links de imagens e chamadas internas sempre em `https://`.
- **Padrão de Produção — Serialização Segura Contra XSS e Resolução de Origem no SSR:**
  ```javascript
  // 1. Resolução segura de origem atrás de proxy reverso (ADR 007 / ADR 011)
  const ALLOWED_HOSTS = new Set(['www.armazemparaiba.com.br', 'homolog.armazemparaiba.com.br', 'localhost:3000']);

  export function resolvePublicOrigin(req) {
    const rawHost = (req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000')
      .split(',')[0]
      .trim();
    const safeHost = ALLOWED_HOSTS.has(rawHost) ? rawHost : 'www.armazemparaiba.com.br';

    const forwardedProto = (req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
    const isLocal = safeHost.startsWith('localhost') || safeHost.startsWith('127.0.0.1');
    const protocol = forwardedProto === 'https' || !isLocal ? 'https' : 'http';

    return `${protocol}://${safeHost}`;
  }

  // 2. Serialização segura do estado Redux no HTML do SSR (previne XSS via </script> dentro de títulos/reviews)
  export function serializeStateForHtml(state) {
    return JSON.stringify(state)
      .replace(/</g, '\\u003c')
      .replace(/>/g, '\\u003e')
      .replace(/&/g, '\\u0026')
      .replace(/\u2028/g, '\\u2028')
      .replace(/\u2029/g, '\\u2029');
  }
  ```
- **Armadilhas de Produção (Pitfalls):**
  1. **Hydration Mismatch por acesso direto a `window`, `localStorage`, `Date.now()` ou `Math.random()` durante o render:** Se o servidor renderizar `"Calcule o frete"` e o cliente ler `localStorage.getItem('cep')` síncronamente no primeiro render, o React 18 lança erro de hidratação e descarta o DOM do SSR. Leitura de `localStorage` deve ocorrer após a hidratação (`useEffect`).
  2. **XSS via `JSON.stringify(state)` puro dentro de `<script>`:** Se uma avaliação de cliente contiver `"</script><script>alert(1)</script>"`, o parser HTML fecha a tag `<script>` prematuramente. O escape de `<` para `\u003c` é obrigatório.
  3. **Mixed Content (`http://` em página `https://`):** Confiar em `req.protocol` sem tratar `X-Forwarded-Proto` faz o SSR gerar `<link rel="canonical" href="http://...">` e URLs de imagem bloqueadas pelo navegador.

---

### Módulo 3.2 — SEO Técnico e Dados Estruturados (Schema.org / JSON-LD)
- **Especificação do Repositório (`src/core/common/utils/seo/specs/especificacao.md`):**
  - O SSR da PDP deve emitir um bloco `<script type="application/ld+json">` contendo o grafo Schema.org estruturado (`@context: "https://schema.org"`).
  - **Regras de Domínio para `Product`:**
    1. **SKU Único:** Emite `"offers": { "@type": "Offer", "priceCurrency": "BRL", "price": "2899.00", "availability": "https://schema.org/InStock", "url": canonicalUrl }`.
    2. **Múltiplos SKUs com preços distintos:** Emite `"offers": { "@type": "AggregateOffer", "priceCurrency": "BRL", "lowPrice": "2799.00", "highPrice": "2899.00", "offerCount": 2, "offers": [...] }`.
    3. **Produto sem estoque / sem moeda explícita no state:** Fallback seguro para `"priceCurrency": "BRL"` e `"availability": "https://schema.org/OutOfStock"`.
    4. **Produto com avaliações (`reviewCount > 0`):** Inclui `"aggregateRating": { "@type": "AggregateRating", "ratingValue": ..., "reviewCount": ... }`. Se `reviewCount === 0`, **não emitir** `aggregateRating` (o Google Search Console penaliza `AggregateRating` com contagem zero).
    5. **`BreadcrumbList`:** Construída a partir da hierarquia de categorias (`itemListElement` com `position: 1..N`).
- **Padrão de Produção — Builder Puro de JSON-LD:**
  ```javascript
  export function buildPdpJsonLd(state, origin = 'https://www.armazemparaiba.com.br') {
    const product = state?.product;
    if (!product || !product.id) return null;

    const skus = Array.isArray(product.childSKUs) && product.childSKUs.length > 0
      ? product.childSKUs
      : [product];

    const currency = product.currencyCode || 'BRL';
    const canonicalUrl = `${origin}${product.route || `/produto/${product.id}`}`;

    const validPrices = skus
      .map((s) => Number(s.salePrice ?? s.listPrice ?? 0))
      .filter((p) => Number.isFinite(p) && p > 0);

    const anyInStock = skus.some((s) => Boolean(s.inStock || s.quantity > 0));
    const availabilityUrl = anyInStock
      ? 'https://schema.org/InStock'
      : 'https://schema.org/OutOfStock';

    const uniquePrices = [...new Set(validPrices)];
    let offersNode;

    if (skus.length > 1 && uniquePrices.length > 1) {
      const lowPrice = Math.min(...validPrices).toFixed(2);
      const highPrice = Math.max(...validPrices).toFixed(2);
      offersNode = {
        '@type': 'AggregateOffer',
        priceCurrency: currency,
        lowPrice,
        highPrice,
        offerCount: skus.length,
        availability: availabilityUrl,
        url: canonicalUrl,
      };
    } else {
      const singlePrice = (validPrices[0] ?? 0).toFixed(2);
      offersNode = {
        '@type': 'Offer',
        priceCurrency: currency,
        price: singlePrice,
        availability: availabilityUrl,
        url: canonicalUrl,
      };
    }

    const productNode = {
      '@type': 'Product',
      '@id': `${canonicalUrl}#product`,
      name: product.displayName,
      sku: skus[0]?.repositoryId || product.id,
      image: (product.fullImageURLs || []).map((u) => (u.startsWith('http') ? u : `${origin}${u}`)),
      description: product.description || product.displayName,
      brand: {
        '@type': 'Brand',
        name: product.brand || 'Armazém Paraíba',
      },
      offers: offersNode,
    };

    if (product.reviews?.totalCount > 0 && product.reviews?.averageRating > 0) {
      productNode.aggregateRating = {
        '@type': 'AggregateRating',
        ratingValue: Number(product.reviews.averageRating).toFixed(1),
        reviewCount: Number(product.reviews.totalCount),
        bestRating: '5',
        worstRating: '1',
      };
    }

    const breadcrumbItems = (product.categories || []).map((cat, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: cat.displayName,
      item: `${origin}${cat.route}`,
    }));

    return {
      '@context': 'https://schema.org',
      '@graph': [
        productNode,
        ...(breadcrumbItems.length > 0
          ? [{ '@type': 'BreadcrumbList', itemListElement: breadcrumbItems }]
          : []),
      ],
    };
  }
  ```
- **Armadilhas de Produção (Pitfalls):**
  1. **Divergência entre preço visível na página e preço no JSON-LD:** O Google Merchant Center / Googlebot suspende *Rich Snippets* quando o preço renderizado no HTML difere do preço dentro do JSON-LD (ex.: JSON-LD mostrando `listPrice` enquanto o HTML mostra `salePrice` ou preço do SKU errado).
  2. **Emitir `AggregateRating` com `reviewCount: 0`:** Gera erro crítico de schema no Google Search Console (`reviewCount must be a positive integer`).

---

### Módulo 3.3 — Core Web Vitals (LCP, CLS, INP) e Otimização de DOM
- **Decisões Arquiteturais do Repositório (ADRs 001 a 005 e ADR 014):**
  - **LCP (Largest Contentful Paint < 2.5s — ADRs 001 a 005):**
    - A imagem principal (Hero da Home ou 1ª foto da galeria da PDP) **nunca deve ter `loading="lazy"`**.
    - Deve usar `loading="eager"`, `fetchpriority="high"`, `decoding="async"` e `<link rel="preload" as="image" href="..." fetchpriority="high">` no `<head>` do SSR.
  - **DOM Size & Lazy Mount Preservando o SSR (ADR 014):**
    - Seções pesadas abaixo da dobra (como lista completa de avaliações, carrosséis secundários de "Quem viu, viu também" ou tabelas extensas de ficha técnica) inflam o número de nós DOM e degradam o **INP (Interaction to Next Paint < 200ms)** durante a hidratação.
    - Com o padrão de **Lazy Mount com `IntersectionObserver`**, o SSR pode renderizar um container leve com altura reservada (ou manter o conteúdo sem hidratar componentes interativos pesados até que o usuário role a página a ~200px da seção via `rootMargin: '200px 0px'`).
  - **CLS (Cumulative Layout Shift < 0.1):**
    - Toda tag `<img>` deve declarar `width` e `height` explícitos ou container com `aspect-ratio: 1 / 1`.
    - Banners, seletores de frete e listas assíncronas devem reservar altura mínima (`min-height`) com Skeletons de mesmas dimensões finais.
- **Padrão de Produção — Imagem Hero LCP + LazyMount com `IntersectionObserver` (ADR 014):**
  ```jsx
  import React, { useState, useEffect, useRef } from 'react';

  // 1. Imagem principal da PDP otimizada para LCP (ADRs 001-005)
  export function PdpHeroImage({ src, alt, width = 600, height = 600 }) {
    return (
      <img
        src={src}
        alt={alt}
        width={width}
        height={height}
        loading="eager"
        fetchPriority="high"
        decoding="async"
        style={{ aspectRatio: `${width} / ${height}`, width: '100%', height: 'auto' }}
      />
    );
  }

  // 2. LazyMount abaixo da dobra com reserva de espaço contra CLS (ADR 014)
  export function BelowTheFoldSection({ minHeight = 320, rootMargin = '200px 0px', skeleton, children }) {
    const [shouldMount, setShouldMount] = useState(false);
    const containerRef = useRef(null);

    useEffect(() => {
      if (shouldMount) return;
      const el = containerRef.current;
      if (!el || typeof IntersectionObserver === 'undefined') {
        setShouldMount(true);
        return;
      }

      const observer = new IntersectionObserver(
        ([entry]) => {
          if (entry.isIntersecting) {
            setShouldMount(true);
            observer.disconnect();
          }
        },
        { rootMargin }
      );

      observer.observe(el);
      return () => observer.disconnect();
    }, [shouldMount, rootMargin]);

    return (
      <section ref={containerRef} style={{ minHeight: shouldMount ? undefined : minHeight }}>
        {shouldMount ? children : skeleton}
      </section>
    );
  }
  ```
- **Armadilhas de Produção (Pitfalls):**
  1. **Colocar `loading="lazy"` em todas as imagens do carrossel da PDP:** A primeira imagem (`index === 0`) é o elemento LCP da página. `loading="lazy"` atrasa o download até depois do layout, adicionando 500ms–1.5s ao LCP. Regra: `loading={index === 0 ? 'eager' : 'lazy'}` e `fetchPriority={index === 0 ? 'high' : 'auto'}`.
  2. **Usar `fetchpriority="high"` em 10 imagens simultaneamente:** Esvazia a fila de prioridade do browser e anula o benefício para a imagem Hero real.

---

### Módulo 3.4 — Testes Automatizados com Jest e Spec-Driven Development (SDD)
- **Fundamento Técnico (`src/core/common/utils/seo/specs/samples/`):**
  - Em **Spec-Driven Development (SDD)**, o contrato é definido primeiro na especificação (`especificacao.md`) junto com snapshots reais congelados do estado de produção (`samples/single-sku.json`, `samples/multi-sku-variants.json`, `samples/out-of-stock-no-currency.json`, `samples/product-with-reviews.json`).
  - A suíte Jest carrega os arquivos de `samples/` e valida determinismo, tipos, formatação monetária (`"2899.00"`), presença/ausência de `AggregateRating` e integridade da `BreadcrumbList`.
- **Padrão de Produção — Suíte Jest Guiada por `samples/`:**
  ```javascript
  import { buildPdpJsonLd } from '../buildPdpJsonLd';
  import singleSkuSample from './samples/single-sku.json';
  import multiSkuSample from './samples/multi-sku-variants.json';
  import outOfStockSample from './samples/out-of-stock-no-currency.json';
  import withReviewsSample from './samples/product-with-reviews.json';

  describe('SEO Spec-Driven JSON-LD Builder (PDP)', () => {
    const ORIGIN = 'https://www.armazemparaiba.com.br';

    test('Cenário 1: SKU único emite Offer simples com preço formatado e InStock', () => {
      const graph = buildPdpJsonLd(singleSkuSample, ORIGIN);
      const product = graph['@graph'].find((n) => n['@type'] === 'Product');

      expect(product.offers['@type']).toBe('Offer');
      expect(product.offers.priceCurrency).toBe('BRL');
      expect(product.offers.price).toBe('2899.00');
      expect(product.offers.availability).toBe('https://schema.org/InStock');
      expect(product.aggregateRating).toBeUndefined();
    });

    test('Cenário 2: Variantes com preços distintos emitem AggregateOffer com lowPrice e highPrice', () => {
      const graph = buildPdpJsonLd(multiSkuSample, ORIGIN);
      const product = graph['@graph'].find((n) => n['@type'] === 'Product');

      expect(product.offers['@type']).toBe('AggregateOffer');
      expect(product.offers.lowPrice).toBe('2799.00');
      expect(product.offers.highPrice).toBe('2999.00');
      expect(product.offers.offerCount).toBe(2);
    });

    test('Cenário 3: Produto sem estoque e sem moeda assume fallback BRL e OutOfStock', () => {
      const graph = buildPdpJsonLd(outOfStockSample, ORIGIN);
      const product = graph['@graph'].find((n) => n['@type'] === 'Product');

      expect(product.offers.priceCurrency).toBe('BRL');
      expect(product.offers.availability).toBe('https://schema.org/OutOfStock');
    });

    test('Cenário 4: Produto com avaliações emite AggregateRating e BreadcrumbList ordenada', () => {
      const graph = buildPdpJsonLd(withReviewsSample, ORIGIN);
      const product = graph['@graph'].find((n) => n['@type'] === 'Product');
      const breadcrumb = graph['@graph'].find((n) => n['@type'] === 'BreadcrumbList');

      expect(product.aggregateRating).toEqual({
        '@type': 'AggregateRating',
        ratingValue: '4.8',
        reviewCount: 42,
        bestRating: '5',
        worstRating: '1',
      });
      expect(breadcrumb.itemListElement[0].position).toBe(1);
    });
  });
  ```
- **Armadilhas de Produção (Pitfalls):**
  1. **Mocks que não são limpos entre testes (`jest.clearAllMocks()` / `jest.restoreAllMocks()`):** Estado residual de `global.fetch` de um teste de erro contamina o teste seguinte.
  2. **Confiar apenas em `toMatchSnapshot()` cego:** Snapshots gigantes são atualizados com `jest -u` sem revisão humana, deixando regressões de SEO passarem despercebidas. Asserções explícitas nos campos de contrato (`@type`, `lowPrice`, `availability`) são obrigatórias.

---

# Fase 3 — Engenharia Python e Back-end de Integração (`/integracao/*`)

## Trilha 4 — Python Moderno & Ferramental de Engenharia (Docker, Tipagem e Testes)

### Referências de Documentação Oficial
- **Python 3.12 Documentation (`dataclasses`, `typing`, `collections`, `itertools`, `contextlib`, `functools`, `asyncio`):** `https://docs.python.org/3.12/library/`
- **Pydantic v2 Documentation (Validators, `Field`, `ConfigDict`, `TypeAdapter`, `Decimal`):** `https://docs.pydantic.dev/latest/`
- **HTTPX Official Documentation (Timeouts, Connection Pooling, AsyncClient):** `https://www.python-httpx.org/`
- **Pytest Official Documentation (`fixture`, `parametrize`, `monkeypatch`):** `https://docs.pytest.org/`

---

### Módulo 4.1 — Python Profissional e Estruturas de Dados
- **Assinaturas e Primitivas de Domínio:**
  - `@dataclass(frozen=True, slots=True)`: cria objetos de valor (Value Objects) imutáveis, *hashable* e com menor pegada de memória (`__slots__`), ideais para cotações de frete e itens de catálogo em memória.
  - `collections.defaultdict`, `Counter`, `deque(maxlen=N)`, `itertools.islice` (para fatiar iteradores/generators em lotes de tamanho fixo sem carregar tudo na RAM).
  - `@functools.wraps(func)` em decorators para preservar `__name__`, `__doc__`, `__annotations__` e assinatura inspecionada pelo Pydantic/DRF/Pytest.
- **Padrão de Produção — Modelo Imutável + Decorator de Telemetria/Retry:**
  ```python
  from dataclasses import dataclass
  from decimal import Decimal
  from functools import wraps
  import logging
  import time
  from typing import Callable, ParamSpec, TypeVar

  P = ParamSpec("P")
  R = TypeVar("R")
  logger = logging.getLogger(__name__)

  @dataclass(frozen=True, slots=True)
  class ShippingOptionDomain:
      carrier_code: str
      service_name: str
      price: Decimal
      delivery_days: int
      sku_id: str

  def with_telemetry_and_retry(
      max_attempts: int = 3,
      base_backoff_sec: float = 0.2,
      retry_on: tuple[type[Exception], ...] = (TimeoutError, ConnectionError),
  ) -> Callable[[Callable[P, R]], Callable[P, R]]:
      def decorator(func: Callable[P, R]) -> Callable[P, R]:
          @wraps(func)
          def wrapper(*args: P.args, **kwargs: P.kwargs) -> R:
              last_exc: Exception | None = None
              for attempt in range(1, max_attempts + 1):
                  start = time.perf_counter()
                  try:
                      result = func(*args, **kwargs)
                      elapsed_ms = (time.perf_counter() - start) * 1000
                      logger.info(
                          "integration_call_ok fn=%s attempt=%d elapsed_ms=%.2f",
                          func.__name__,
                          attempt,
                          elapsed_ms,
                      )
                      return result
                  except retry_on as exc:
                      last_exc = exc
                      elapsed_ms = (time.perf_counter() - start) * 1000
                      logger.warning(
                          "integration_call_retry fn=%s attempt=%d/%d elapsed_ms=%.2f err=%s",
                          func.__name__,
                          attempt,
                          max_attempts,
                          elapsed_ms,
                          exc,
                      )
                      if attempt < max_attempts:
                          time.sleep(base_backoff_sec * (2 ** (attempt - 1)))
              assert last_exc is not None
              raise last_exc
          return wrapper
      return decorator
  ```
- **Armadilhas de Produção (Pitfalls):**
  1. **Representar valores monetários (preço, frete) com `float`:** `0.1 + 0.2 == 0.30000000000000004` causa divergência de centavos entre ERP, Storefront e gateway de pagamento. Sempre usar `decimal.Decimal` inicializado via string.
  2. **Argumentos padrão mutáveis (`def add_items(items: list = [])`):** A lista é alocada uma única vez na definição da função e vaza dados entre requisições de clientes diferentes na mesma thread/processo.

---

### Módulo 4.2 — Type Hints, Validação de Dados e Consumo HTTP
- **Fundamento Técnico (Sanitização de Payloads Sujos de ERP/Transportadoras):**
  - Sistemas legados de ERP e tabelas de transportadoras frequentemente retornam `"0.00"`, `""` (string vazia), `"null"` ou `None` em campos numéricos/monetários ou prazos.
  - O **Pydantic v2** (`BaseModel`, `field_validator(mode="before")`, `ConfigDict`) garante que dados sujos sejam normalizados ou rejeitados na borda antes de tocar o domínio ou o cache Redis.
- **Padrão de Produção — Schema Pydantic v2 + Cliente `httpx.Client` com Connection Pool e Timeout Explícito:**
  ```python
  from decimal import Decimal, InvalidOperation
  from typing import Any
  import httpx
  from pydantic import BaseModel, ConfigDict, Field, field_validator

  class CarrierQuotePayload(BaseModel):
      model_config = ConfigDict(str_strip_whitespace=True, extra="ignore")

      carrier_code: str = Field(min_length=2)
      service_name: str = Field(default="Padrão")
      freight_value: Decimal = Field(ge=Decimal("0.00"))
      delivery_days: int = Field(ge=1)

      @field_validator("freight_value", mode="before")
      @classmethod
      def sanitize_dirty_monetary(cls, v: Any) -> Decimal:
          if v in (None, "", "null", "None"):
              return Decimal("0.00")
          if isinstance(v, (int, float)):
              return Decimal(str(v)).quantize(Decimal("0.01"))
          if isinstance(v, str):
              cleaned = v.strip().replace("R$", "").replace(",", ".").strip()
              if not cleaned:
                  return Decimal("0.00")
              try:
                  return Decimal(cleaned).quantize(Decimal("0.01"))
              except InvalidOperation as exc:
                  raise ValueError(f"Valor monetário inválido: {v!r}") from exc
          if isinstance(v, Decimal):
              return v.quantize(Decimal("0.01"))
          raise ValueError(f"Tipo monetário não suportado: {type(v)}")

      @field_validator("service_name", mode="before")
      @classmethod
      def default_empty_service_name(cls, v: Any) -> str:
          if v is None or (isinstance(v, str) and not v.strip()):
              return "Entrega Padrão"
          return str(v)

  class ResilientCarrierClient:
      def __init__(self, base_url: str, timeout_sec: float = 2.0) -> None:
          self._client = httpx.Client(
              base_url=base_url,
              timeout=httpx.Timeout(timeout_sec, connect=0.8),
              limits=httpx.Limits(max_connections=50, max_keepalive_connections=20),
          )

      def fetch_quote(self, cep: str, sku_id: str) -> CarrierQuotePayload:
          response = self._client.post("/v1/cotacao", json={"cep": cep, "sku": sku_id})
          if response.status_code in (502, 503, 504):
              raise ConnectionError(f"Upstream transient error HTTP {response.status_code}")
          response.raise_for_status()
          return CarrierQuotePayload.model_validate(response.json())

      def close(self) -> None:
          self._client.close()
  ```
- **Armadilhas de Produção (Pitfalls):**
  1. **Chamar `requests.post(...)` sem `timeout=` ou instanciar um novo `httpx.Client()` a cada requisição:**
     - Sem `timeout`, o `requests` espera indefinidamente, travando todos os workers Gunicorn/Uvicorn quando uma transportadora cai.
     - Sem reutilizar `Session` / `httpx.Client` (Connection Pooling), cada cotação abre um novo handshake TCP + TLS (~150ms desperdiçados por chamada e exaustão de portas efêmeras).

---

### Módulo 4.3 — Concorrência e Assincronismo em Python
- **Comparativo Arquitetural:**
  - `asyncio` (`async`/`await`, Event Loop single-thread): Ideal para **alta concorrência I/O-bound** (ex.: consultar 5 transportadoras em paralelo com timeout global de 1.5s para responder o frete da PDP).
  - `threading` (`ThreadPoolExecutor`): Útil para bibliotecas de I/O síncronas legadas que não suportam `async`. Limitado pelo GIL para código Python puro.
  - `multiprocessing` (`ProcessPoolExecutor`): Necessário apenas para cargas **CPU-bound** (compressão pesada, parsing massivo, criptografia) pois contorna o GIL criando processos independentes.
- **Padrão de Produção — Cotação Paralela em Múltiplas Transportadoras com Timeout Global (`asyncio`):**
  ```python
  import asyncio
  import httpx

  async def fetch_single_carrier(
      client: httpx.AsyncClient,
      carrier_url: str,
      payload: dict,
  ) -> dict | None:
      try:
          resp = await client.post(carrier_url, json=payload, timeout=1.2)
          resp.raise_for_status()
          return resp.json()
      except (httpx.HTTPError, asyncio.TimeoutError):
          return None  # Degradação graciosa: falha de 1 transportadora não derruba a cotação

  async def quote_all_carriers_parallel(
      carrier_urls: list[str],
      cep: str,
      items: list[dict],
      global_timeout_sec: float = 1.5,
  ) -> list[dict]:
      payload = {"cep": cep, "items": items}
      async with httpx.AsyncClient(
          limits=httpx.Limits(max_connections=30, max_keepalive_connections=15)
      ) as client:
          tasks = [
              asyncio.create_task(fetch_single_carrier(client, url, payload))
              for url in carrier_urls
          ]
          done, pending = await asyncio.wait(tasks, timeout=global_timeout_sec)
          for p in pending:
              p.cancel()

          results: list[dict] = []
          for task in done:
              if not task.cancelled() and task.exception() is None:
                  data = task.result()
                  if data is not None:
                      results.append(data)
          return results
  ```
- **Armadilhas de Produção (Pitfalls):**
  1. **Chamar `time.sleep()` ou `requests.get()` síncrono dentro de uma função `async def`:** Bloqueia o Event Loop inteiro, serializando todas as requisições concorrentes daquele processo ASGI.
  2. **Usar `asyncio.gather(..., return_exceptions=False)` sem tratamento por transportadora:** Se 1 de 4 transportadoras der timeout, o `gather` padrão cancela ou descarta o retorno das outras 3 transportadoras que responderam rápido.

---

### Módulo 4.4 — Testes com Pytest e Ambiente com Docker Compose
- **Padrão de Produção — Suíte Pytest Offline (`parametrize` + Mock HTTP) e `Dockerfile` Multi-Stage:**
  ```python
  # tests/test_carrier_schema.py
  from decimal import Decimal
  import pytest
  from pydantic import ValidationError
  from core_integracao.schemas import CarrierQuotePayload

  @pytest.mark.parametrize(
      "raw_value,expected",
      [
          ("0.00", Decimal("0.00")),
          ("", Decimal("0.00")),
          (None, Decimal("0.00")),
          ("R$ 49,90", Decimal("49.90")),
          (15.5, Decimal("15.50")),
      ],
  )
  def test_carrier_quote_sanitizes_dirty_freight_values(raw_value, expected):
      payload = CarrierQuotePayload(
          carrier_code="JADLOG",
          service_name="   ",
          freight_value=raw_value,
          delivery_days=5,
      )
      assert payload.freight_value == expected
      assert payload.service_name == "Entrega Padrão"

  def test_carrier_quote_rejects_negative_delivery_days():
      with pytest.raises(ValidationError):
          CarrierQuotePayload(
              carrier_code="CORREIOS",
              freight_value="20.00",
              delivery_days=0,
          )
  ```
  ```dockerfile
  # integracao-api/Dockerfile (Multi-stage build seguro para produção)
  FROM python:3.12-slim AS builder
  ENV PYTHONDONTWRITEBYTECODE=1 \
      PYTHONUNBUFFERED=1
  WORKDIR /build
  RUN apt-get update && apt-get install -y --no-install-recommends gcc libpq-dev && rm -rf /var/lib/apt/lists/*
  COPY requirements.txt .
  RUN pip wheel --no-cache-dir --no-deps --wheel-dir /build/wheels -r requirements.txt

  FROM python:3.12-slim AS runtime
  ENV PYTHONDONTWRITEBYTECODE=1 \
      PYTHONUNBUFFERED=1
  WORKDIR /app
  RUN apt-get update && apt-get install -y --no-install-recommends libpq5 curl && rm -rf /var/lib/apt/lists/* \
      && groupadd -r appgroup && useradd -r -g appgroup appuser
  COPY --from=builder /build/wheels /wheels
  RUN pip install --no-cache-dir /wheels/* && rm -rf /wheels
  COPY . /app
  USER appuser
  EXPOSE 8000
  CMD ["gunicorn", "config.asgi:application", "-k", "uvicorn.workers.UvicornWorker", "-b", "0.0.0.0:8000", "--workers", "4"]
  ```
- **Armadilhas de Produção (Pitfalls):**
  1. **Testes unitários que abrem socket real para a internet:** Tornam o CI lento e intermitente. Bloqueie rede nos testes ou injete `httpx.MockTransport`.
  2. **Rodar container Python como `root` ou sem `PYTHONUNBUFFERED=1`:** Sem `PYTHONUNBUFFERED=1`, logs de stdout ficam retidos em buffer e não aparecem em tempo real no Docker/Kubernetes quando o worker sofre crash.

---

## Trilha 5 — Django & Django REST Framework (DRF) em Produção

### Referências de Documentação Oficial
- **Django 5.x Transactions & `transaction.on_commit`:** `https://docs.djangoproject.com/en/5.0/topics/db/transactions/#performing-actions-after-commit`
- **Django QuerySet API Reference (`select_related`, `prefetch_related`, `select_for_update`, `iterator`):** `https://docs.djangoproject.com/en/5.0/ref/models/querysets/`
- **Django REST Framework (Serializers, Throttling, Permissions, Pagination):** `https://www.django-rest-framework.org/`
- **django-redis Documentation:** `https://github.com/jazzband/django-redis`

---

### Módulo 5.1 — Arquitetura Django, Settings e Middlewares
- **Fundamento Técnico:**
  - As chamadas vindas do Storefront OSF passam pelo proxy (`armazem-api/index.js`) trazendo cabeçalhos de roteamento (`x-armazem-route`, `x-armazem-method`, `x-correlation-id` e chave de proxy Service-to-Service).
  - Um Middleware Django posicionado no topo da pilha valida a autenticidade do proxy, propaga o `X-Correlation-ID` em `contextvars` (para que todos os logs da requisição e tasks do Celery compartilhem o mesmo ID de rastreamento) e mede a latência total.
- **Padrão de Produção — Middleware de Proxy OSF & Correlation ID:**
  ```python
  import contextvars
  import hmac
  import time
  import uuid
  from django.conf import settings
  from django.http import HttpRequest, HttpResponse, JsonResponse

  correlation_id_ctx: contextvars.ContextVar[str] = contextvars.ContextVar("correlation_id", default="-")

  class ArmazemProxyMiddleware:
      """
      Valida chamadas oriundas do proxy OSF (x-armazem-route / x-armazem-proxy-token)
      e injeta X-Correlation-ID em toda a requisição.
      """
      def __init__(self, get_response):
          self.get_response = get_response

      def __call__(self, request: HttpRequest) -> HttpResponse:
          corr_id = request.headers.get("X-Correlation-ID") or str(uuid.uuid4())
          token_reset = correlation_id_ctx.set(corr_id)
          start = time.perf_counter()

          try:
              if request.path.startswith("/integracao/"):
                  expected_secret = getattr(settings, "ARMAZEM_PROXY_SHARED_SECRET", "")
                  provided_secret = request.headers.get("X-Armazem-Proxy-Token", "")
                  if expected_secret and not hmac.compare_digest(provided_secret, expected_secret):
                      return JsonResponse(
                          {"detail": "Acesso direto não autorizado fora do proxy OSF."},
                          status=403,
                      )

              response = self.get_response(request)
              elapsed_ms = (time.perf_counter() - start) * 1000
              response["X-Correlation-ID"] = corr_id
              response["X-Response-Time-Ms"] = f"{elapsed_ms:.2f}"
              return response
          finally:
              correlation_id_ctx.reset(token_reset)
  ```
- **Armadilhas de Produção (Pitfalls):**
  1. **Comparar tokens de autenticação com `==` em vez de `hmac.compare_digest`:** Abre vulnerabilidade a *Timing Attacks*.
  2. **Armazenar estado da requisição como atributo `self.current_user` na instância do Middleware:** A instância do Middleware é um **singleton** criado no boot do processo WSGI/ASGI. Guardar dados em `self` vaza estado entre requisições concorrentes de usuários diferentes!

---

### Módulo 5.2 — Django ORM Avançado e Performance no PostgreSQL
- **Assinaturas Oficiais da API Django ORM:**
  - `QuerySet.select_related(*fields)`: Faz `SQL INNER/LEFT OUTER JOIN` na mesma query. Usado para relações `ForeignKey` e `OneToOneField` (lado "1").
  - `QuerySet.prefetch_related(*lookups)`: Executa uma query separada (`WHERE id IN (...)`) e faz o *join* em memória no Python. Usado para `ManyToManyField` e `ForeignKey` reversa (lado "N", como `product.skus.all()` ou `product.reviews.all()`). Aceita objetos `Prefetch(lookup, queryset=...)`.
  - `transaction.atomic(using=None, savepoint=True)`: Bloco transacional atômico.
  - `QuerySet.select_for_update(nowait=False, skip_locked=False, of=())`: Adquire lock pessimista de linha (`SELECT ... FOR UPDATE`) no PostgreSQL até o fim do bloco `transaction.atomic()`.
  - `transaction.on_commit(func, using=None, robust=False)`: Registra callback que **só executa após o `COMMIT` físico ter sucesso no PostgreSQL**.
- **Padrão de Produção — Consulta de Avaliações e Catálogo Zero N+1 + `transaction.on_commit`:**
  ```python
  from django.db import models, transaction
  from django.db.models import Avg, Count, F, Prefetch, Q

  def get_product_with_reviews_and_skus(product_id: str):
      """
      Busca Produto + Categoria (JOIN via select_related) + SKUs ativos e Avaliações aprovadas
      (via Prefetch customizado) + métricas agregadas em 3 queries fixas (Zero N+1).
      """
      approved_reviews_qs = (
          ProductReview.objects.filter(is_approved=True)
          .select_related("author_profile")
          .only("id", "product_id", "rating", "comment", "created_at", "author_profile__display_name")
          .order_by("-created_at")
      )

      return (
          Product.objects.select_related("category", "brand")
          .prefetch_related(
              Prefetch("skus", queryset=Sku.objects.filter(is_active=True).order_by("price")),
              Prefetch("reviews", queryset=approved_reviews_qs, to_attr="approved_reviews_list"),
          )
          .annotate(
              avg_rating=Avg("reviews__rating", filter=Q(reviews__is_approved=True)),
              total_reviews=Count("reviews", filter=Q(reviews__is_approved=True)),
              star_5=Count("reviews", filter=Q(reviews__is_approved=True, reviews__rating=5)),
              star_4=Count("reviews", filter=Q(reviews__is_approved=True, reviews__rating=4)),
              star_3=Count("reviews", filter=Q(reviews__is_approved=True, reviews__rating=3)),
              star_2=Count("reviews", filter=Q(reviews__is_approved=True, reviews__rating=2)),
              star_1=Count("reviews", filter=Q(reviews__is_approved=True, reviews__rating=1)),
          )
          .get(external_id=product_id)
      )

  def reserve_sku_stock_and_enqueue_event(sku_id: str, qty: int) -> None:
      with transaction.atomic():
          # Lock pessimista na linha do SKU para impedir overselling em compras concorrentes
          sku = Sku.objects.select_for_update().get(external_id=sku_id)
          if sku.stock_quantity < qty:
              raise ValueError("Estoque insuficiente para o SKU solicitado.")
          sku.stock_quantity = F("stock_quantity") - qty
          sku.save(update_fields=["stock_quantity", "updated_at"])

          # CRÍTICO: Só dispara a task do Celery APÓS o commit da transação no PostgreSQL
          transaction.on_commit(lambda: sync_stock_cache_task.delay(sku_id))
  ```
- **Armadilhas de Produção (Pitfalls):**
  1. **Filtrar sobre relação já carregada em `prefetch_related` (ex.: `[r for r in product.reviews.filter(is_approved=True)]`):** Chamar `.filter()` em um manager já prefetched **ignora o cache em memória** e dispara uma nova query SQL por item (reintroduzindo o N+1). Use `Prefetch(..., queryset=..., to_attr="approved_reviews_list")` e itere sobre `product.approved_reviews_list`.
  2. **Disparar `task.delay(obj.id)` dentro de `transaction.atomic()` sem `transaction.on_commit`:** O worker do Celery no Redis pega a mensagem em < 2ms, antes do Django executar o `COMMIT` no PostgreSQL, resultando em `ObjectDoesNotExist` no worker!
  3. **Migrations com `AddField` tendo `default` não nulo ou `AddIndex` sem `AddIndexConcurrently` em tabelas com milhões de linhas:** Bloqueia leituras/escritas com `ACCESS EXCLUSIVE LOCK`. Use `django.contrib.postgres.indexes` com `AddIndexConcurrently` (`atomic = False` na migration).

---

### Módulo 5.3 — Django REST Framework (DRF)
- **Assinaturas e Componentes do DRF:**
  - `serializers.Serializer` / `serializers.ModelSerializer`: validação por campo `validate_<field>(self, value)` e validação cruzada `validate(self, attrs)`.
  - `throttling.SimpleRateThrottle` / `ScopedRateThrottle`: controle de taxa por IP (`get_ident(request)`) ou usuário.
- **Padrão de Produção — Endpoint de OTP com Rate Limiting (3 tentativas/minuto):**
  ```python
  from rest_framework import serializers, status, throttling, views
  from rest_framework.response import Response

  class OtpRateThrottle(throttling.SimpleRateThrottle):
      scope = "otp_request"
      rate = "3/min"

      def get_cache_key(self, request, view):
          identifier = (request.data.get("identifier") or "").strip().lower()
          ident = self.get_ident(request)
          return self.cache_format % {
              "scope": self.scope,
              "ident": f"{ident}:{identifier}",
          }

  class OtpRequestSerializer(serializers.Serializer):
      identifier = serializers.CharField(max_length=120)
      channel = serializers.ChoiceField(choices=["whatsapp", "sms", "email"])

      def validate_identifier(self, value: str) -> str:
          cleaned = value.strip()
          if "@" not in cleaned:
              digits = "".join(ch for ch in cleaned if ch.isdigit())
              if len(digits) not in (11,):
                  raise serializers.ValidationError("Informe um CPF de 11 dígitos ou e-mail válido.")
              return digits
          return cleaned.lower()

  class OtpRequestAPIView(views.APIView):
      throttle_classes = [OtpRateThrottle]

      def post(self, request):
          serializer = OtpRequestSerializer(data=request.data)
          serializer.is_valid(raise_exception=True)
          data = serializer.validated_data
          tx = create_and_enqueue_otp(
              identifier=data["identifier"],
              channel=data["channel"],
          )
          return Response(
              {
                  "transaction_id": tx.id,
                  "channel": tx.channel,
                  "expires_in": 300,
              },
              status=status.HTTP_202_ACCEPTED,
          )
  ```
- **Armadilhas de Produção (Pitfalls):**
  1. **Executar queries dentro de `SerializerMethodField` em listagens paginadas:** Se o serializer fizer `obj.reviews.count()` dentro de `get_reviews_count(self, obj)`, uma página de 20 produtos fará 20 queries extras (`SELECT COUNT(*)`). Sempre calcule com `.annotate()` no QuerySet da View e declare `IntegerField(read_only=True)` no Serializer.
  2. **Rate limiting apenas por IP atrás de proxy reverso mal configurado:** Se `NUM_PROXIES` no DRF não estiver ajustado, `get_ident(request)` pode ler o IP interno do Load Balancer e bloquear todos os clientes da loja simultaneamente.

---

### Módulo 5.4 — Cache com Redis e Testes de API no Django
- **Fundamento Técnico (ADR 016 — Cache de Avaliações e Frete no Redis):**
  - **Cache de Frete:** Chave determinística `shipping:v1:{cep}:{sku_id}:{qty}` com **TTL de 10 minutos (600s)**.
  - **Cache de Avaliações da PDP (ADR 016):** Chave `reviews:summary:v1:{product_id}` e `reviews:page:v1:{product_id}:p{page}` populadas via estratégia **Cache-Aside** (ou aquecidas proativamente pelo callback do Celery `chord` após importação em lote) e invalidadas seletivamente quando uma nova avaliação é aprovada.
- **Padrão de Produção — Cache-Aside + Teste com `django_assert_num_queries` (`pytest-django`):**
  ```python
  from django.core.cache import cache

  FREIGHT_CACHE_TTL_SEC = 600  # 10 minutos

  def get_or_compute_shipping_quote(cep: str, sku_id: str, qty: int = 1) -> dict:
      clean_cep = "".join(ch for ch in cep if ch.isdigit())
      cache_key = f"shipping:v1:{clean_cep}:{sku_id}:{qty}"

      cached = cache.get(cache_key)
      if cached is not None:
          return {**cached, "cache_hit": True}

      computed = compute_shipping_from_rules(clean_cep, sku_id, qty)
      cache.set(cache_key, computed, timeout=FREIGHT_CACHE_TTL_SEC)
      return {**computed, "cache_hit": False}

  def invalidate_product_reviews_cache(product_id: str) -> None:
      # Com django-redis, delete_pattern usa SCAN seguro sem bloquear o Redis como KEYS *
      cache.delete_pattern(f"reviews:*:v1:{product_id}*")
  ```
  ```python
  # tests/test_reviews_api.py
  import pytest
  from rest_framework.test import APIClient

  @pytest.mark.django_db
  def test_product_reviews_endpoint_has_zero_n_plus_1(django_assert_num_queries, product_with_20_reviews):
      client = APIClient()
      url = f"/integracao/avaliacoes/{product_with_20_reviews.external_id}"

      # Garante por contrato que buscar o produto + 20 avaliações paginadas executa no máximo 3 queries SQL
      with django_assert_num_queries(3):
          response = client.get(url)

      assert response.status_code == 200
      body = response.json()
      assert body["total_reviews"] == 20
      assert len(body["results"]) == 10
  ```
- **Armadilhas de Produção (Pitfalls):**
  1. **Cache Stampede (Thundering Herd) em produto de campanha de TV/Black Friday:** Quando a chave de um produto muito acessado expira, 500 requisições simultâneas dão *cache miss* e batem no PostgreSQL ao mesmo tempo. Mitigação: aquecimento proativo via Celery (`cache.set` antes de expirar) ou lock curto de recomputação.
  2. **Usar `KEYS *` no Redis de produção para invalidar cache:** `KEYS` é $O(N)$ e trava a thread única do Redis por centenas de milissegundos. Use versionamento de chave ou `cache.delete_pattern()` do `django-redis` (que usa `SCAN` iterativo).

---

# Fase 4 — Processamento Assíncrono e Rotinas Agendadas

## Trilha 6 — Processamento Assíncrono com Celery & Message Brokers (Redis / RabbitMQ)

### Referências de Documentação Oficial
- **Celery 5.4+ User Guide — Tasks (Retries, `acks_late`, `autoretry_for`):** `https://docs.celeryq.dev/en/stable/userguide/tasks.html`
- **Celery Canvas — Designing Workflows (`chain`, `group`, `chord`):** `https://docs.celeryq.dev/en/stable/userguide/canvas.html`
- **Celery Routing & Queues:** `https://docs.celeryq.dev/en/stable/userguide/routing.html`
- **Flower Monitoring Documentation:** `https://flower.readthedocs.io/en/latest/`

---

### Módulo 6.1 — Arquitetura de Filas e Message Brokers
- **Comparativo Prático Redis vs. RabbitMQ como Broker do Celery:**
  | Critério | Redis Broker (`redis://`) | RabbitMQ Broker (`amqp://`) |
  | :--- | :--- | :--- |
  | **Mecanismo de Entrega** | Listas (`BRPOPLPUSH`) + canal `unacked` baseado em `visibility_timeout` | Protocolo AMQP 0-9-1 nativo com `basic.ack` / `basic.nack` por conexão |
  | **Roteamento** | Emulado via prefixos de chaves no Kombu | Exchanges nativas (`direct`, `topic`, `fanout`) e Dead-Letter Exchanges (DLX) |
  | **Risco Principal (Pitfall)** | Se uma task demorar mais que `visibility_timeout` (padrão 3600s), o Redis reentrega a mesma task para outro worker mesmo com o primeiro ainda rodando! | Requer ajuste de `heartbeat` e `prefetch_count` (`worker_prefetch_multiplier`) |
- **Configuração de Produção (`celery.py` / `settings.py`):**
  ```python
  CELERY_TASK_SERIALIZER = "json"
  CELERY_RESULT_SERIALIZER = "json"
  CELERY_ACCEPT_CONTENT = ["json"]
  CELERY_TASK_TRACK_STARTED = True
  CELERY_TASK_TIME_LIMIT = 300         # Hard kill em 5 min
  CELERY_TASK_SOFT_TIME_LIMIT = 240    # Lança SoftTimeLimitExceeded em 4 min
  CELERY_WORKER_PREFETCH_MULTIPLIER = 1  # Impede que 1 worker segure tasks longas enquanto outros estão ociosos
  CELERY_BROKER_TRANSPORT_OPTIONS = {
      "visibility_timeout": 7200,      # Sempre maior que CELERY_TASK_TIME_LIMIT quando usar Redis
  }
  ```

---

### Módulo 6.2 — Design de Tasks Resilientes em Produção
- **Assinatura Oficial de `@shared_task` Resiliente:**
  ```python
  @shared_task(
      bind=True,
      queue="critical",
      acks_late=True,
      reject_on_worker_lost=True,
      autoretry_for=( httpx.TimeoutException, httpx.NetworkError ),
      retry_backoff=True,
      retry_backoff_max=60,
      retry_jitter=True,
      max_retries=3,
  )
  ```
- **Padrão de Produção — Task de Envio de OTP Idempotente com Fallback Multicanal (WhatsApp → SMS → E-mail):**
  ```python
  import httpx
  from celery import shared_task
  from django.db import transaction
  from integracao.models import OtpTransaction

  FALLBACK_ORDER = {
      "whatsapp": "sms",
      "sms": "email",
      "email": None,
  }

  @shared_task(
      bind=True,
      name="integracao.send_otp_notification",
      queue="critical",
      acks_late=True,
      reject_on_worker_lost=True,
      max_retries=3,
  )
  def send_otp_notification_task(self, transaction_id: str) -> dict:
      """
      Recebe APENAS o ID primitivo (str/UUID) — nunca objetos ORM serializados.
      Garante idempotência verificando status antes de disparar no provedor externo.
      """
      with transaction.atomic():
          tx = OtpTransaction.objects.select_for_update().get(id=transaction_id)
          # Idempotência: se a task for reentregue pelo broker (at-least-once), não envia duas vezes
          if tx.status in ("SENT", "VALIDATED", "EXPIRED"):
              return {"status": "SKIPPED_ALREADY_PROCESSED", "tx_id": transaction_id}

          current_channel = tx.active_channel

      try:
          provider_client.deliver_otp(
              channel=current_channel,
              destination=tx.destination,
              code=tx.code_plain_from_redis(),
              idempotency_key=f"otp:{tx.id}:{current_channel}",
          )
          OtpTransaction.objects.filter(id=transaction_id).update(status="SENT")
          return {"status": "SENT", "channel": current_channel}

      except (httpx.TimeoutException, httpx.HTTPStatusError) as exc:
          is_5xx = isinstance(exc, httpx.HTTPStatusError) and exc.response.status_code >= 500
          is_timeout = isinstance(exc, httpx.TimeoutException)
          if not (is_5xx or is_timeout):
              raise

          # Se atingiu limite de tentativas no canal primário, aciona fallback automático
          if self.request.retries >= 1 and FALLBACK_ORDER.get(current_channel):
              next_channel = FALLBACK_ORDER[current_channel]
              OtpTransaction.objects.filter(id=transaction_id).update(active_channel=next_channel)

          countdown = (2 ** self.request.retries)
          raise self.retry(exc=exc, countdown=countdown)
  ```
- **Armadilhas de Produção (Pitfalls):**
  1. **Passar instância de Model Django (`send_otp.delay(user_obj)`) para a fila:** Além de violar `CELERY_TASK_SERIALIZER = "json"`, o objeto serializado fica obsoleto (*stale*) entre o momento do enfileiramento e a execução. Passe apenas `transaction_id: str` e releia do banco.
  2. **Ativar `acks_late=True` em uma task NÃO idempotente:** Com `acks_late=True`, se o container do worker sofrer restart no meio da execução, o broker reentrega a task. Sem chave de idempotência ou lock de estado (`if tx.status == "SENT": return`), o cliente receberá 2 cobranças ou 2 códigos diferentes.

---

### Módulo 6.3 — Roteamento de Filas, Workflows (Canvas) e Observabilidade
- **Primitivas do Celery Canvas:**
  - `chain(t1.s(), t2.s())` (ou `t1.s() | t2.s()`): Executa em sequência, passando o retorno de `t1` como primeiro argumento de `t2`.
  - `group(t.s(item) for item in items)`: Executa todas as tasks em paralelo nos workers disponíveis.
  - `chord(header_group, body_callback.s())`: Executa todas as tasks do `header_group` em paralelo e, **somente quando 100% delas terminam**, dispara `body_callback` passando a lista de resultados (requer `CELERY_RESULT_BACKEND` ativo, ex.: Redis).
- **Separação de Filas (`critical` vs. `batch`):**
  - `critical`: Dedicada a fluxos onde o cliente humano está esperando na tela (OTP de login/checkout, confirmação de pagamento). Workers iniciados com `-Q critical -c 4`.
  - `batch`: Dedicada a cargas pesadas em background (importação de avaliações Trustvox/Play Store, sincronização de catálogo, relatórios). Workers iniciados com `-Q batch -c 2 --prefetch-multiplier=1`.
- **Padrão de Produção — Pipeline `chord` para Importar Avaliações em Paralelo e Aquecer Cache do SSR (ADR 016):**
  ```python
  from celery import chord, group, shared_task
  from django.core.cache import cache

  @shared_task(queue="batch", acks_late=True)
  def import_product_reviews_chunk_task(product_id: str) -> dict:
      """
      Busca avaliações externas do produto, faz upsert idempotente no PostgreSQL
      e retorna o resumo atualizado para o callback do chord.
      """
      raw_reviews = trustvox_client.fetch_reviews(product_id)
      upserted_count = upsert_reviews_idempotent(product_id, raw_reviews)
      summary = compute_product_review_summary(product_id)
      return {"product_id": product_id, "upserted": upserted_count, "summary": summary}

  @shared_task(queue="batch")
  def warm_pdp_reviews_cache_callback(results: list[dict]) -> dict:
      """
      Callback final do chord: recebe a lista de resultados de todos os produtos processados
      em paralelo e aquece o Redis em pipeline para o SSR da PDP (ADR 016).
      """
      cache_mapping = {
          f"reviews:summary:v1:{item['product_id']}": item["summary"]
          for item in results
          if item and "product_id" in item
      }
      cache.set_many(cache_mapping, timeout=3600)
      return {"warmed_products": len(cache_mapping)}

  def trigger_catalog_reviews_sync(product_ids: list[str]):
      header = group(import_product_reviews_chunk_task.s(pid) for pid in product_ids)
      callback = warm_pdp_reviews_cache_callback.s()
      return chord(header)(callback)
  ```
- **Armadilhas de Produção (Pitfalls):**
  1. **Misturar OTP e importação de 50.000 produtos na mesma fila padrão (`celery`):** A importação enfileira 50.000 mensagens na frente do OTP. O código de login do cliente leva 20 minutos para chegar e já chega expirado!
  2. **Usar `chord` com `ignore_result=True` nas tasks do header:** O `chord` depende do Result Backend no Redis para incrementar o contador de conclusão das subtasks do `group`. Se `ignore_result=True` estiver ativo nas tasks do header, o callback final **jamais será disparado**.

---

## Trilha 7 — Schedule: Tarefas Periódicas e Agendadas (Celery Beat)

### Referências de Documentação Oficial
- **Celery Periodic Tasks (Beat, `crontab`, `expires`, Timezones):** `https://docs.celeryq.dev/en/stable/userguide/periodic-tasks.html`
- **django-celery-beat Documentation (`DatabaseScheduler`):** `https://django-celery-beat.readthedocs.io/en/latest/`
- **Redis Distributed Locks (`redis-py` / `django-redis` `cache.lock`):** `https://redis.io/docs/latest/develop/use/patterns/distributed-locks/`

---

### Módulo 7.1 — Fundamentos de Agendamento Distribuído
- **Arquitetura do Celery Beat:**
  - O processo **Celery Beat** (`celery -A config beat`) **não executa nenhuma task**. Ele é apenas um relógio (Scheduler) que, no instante configurado, publica uma mensagem na fila do Broker (Redis/RabbitMQ). Quem consome e executa são os **Celery Workers**.
  - **Regra de Ouro:** O Celery Beat deve rodar como **singleton** (apenas `replicas: 1` no Docker Compose / Kubernetes). Se 2 instâncias do Beat rodarem simultaneamente sem lock de líder, toda tarefa agendada será publicada em duplicidade na fila.

---

### Módulo 7.2 — Crontabs, Intervalos e `django-celery-beat`
- **Configuração de Timezone e Agendamento (`settings.py`):**
  ```python
  TIME_ZONE = "America/Sao_Paulo"
  USE_TZ = True

  CELERY_TIMEZONE = "America/Sao_Paulo"
  CELERY_ENABLE_UTC = True
  CELERY_BEAT_SCHEDULER = "django_celery_beat.schedulers:DatabaseScheduler"

  from celery.schedules import crontab

  CELERY_BEAT_SCHEDULE = {
      "sync-app-reviews-and-popular-terms-every-10m": {
          "task": "integracao.tasks.sync_reviews_and_search_terms_job",
          "schedule": crontab(minute="*/10"),
          "options": {"queue": "batch", "expires": 300},
      },
      "daily-cleanup-coupons-otp-and-transparency-03am": {
          "task": "integracao.tasks.daily_maintenance_03am_job",
          "schedule": crontab(hour=3, minute=0),
          "options": {"queue": "batch", "expires": 3600},
      },
  }
  ```
- **Gestão Dinâmica no Banco (`django-celery-beat`):**
  - Tabelas `PeriodicTask`, `CrontabSchedule`, `IntervalSchedule` permitem que a equipe de operações pause um job de sincronização durante uma janela de manutenção do ERP ou mude a frequência de 10 min para 30 min pelo **Django Admin** sem precisar fazer rebuild ou redeploy dos containers.

---

### Módulo 7.3 — Locks Distribuídos, Janelas de Execução e Limpeza
- **Fundamento Técnico (Prevenção de *Overlapping Tasks* + `expires`):**
  - Se um job agendado a cada **5 minutos** sofrer lentidão na API externa e demorar **8 minutos**, no minuto 5 o Celery Beat publicará uma nova execução enquanto a primeira ainda está rodando. Sem **Distributed Lock no Redis**, as duas instâncias concorrem pelas mesmas linhas do PostgreSQL, causando deadlocks e duplicação.
  - Se os workers da fila `batch` ficarem indisponíveis por 1 hora, o Beat terá enfileirado 12 mensagens acumuladas. Com `expires=300` (5 minutos), quando os workers voltarem, as 11 mensagens velhas são descartadas automaticamente e apenas a janela atual roda.
- **Padrão de Produção — Decorator / Context Manager de Lock Distribuído Não-Bloqueante no Redis (`cache.lock`):**
  ```python
  from contextlib import contextmanager
  import logging
  from celery import shared_task
  from django.core.cache import cache

  logger = logging.getLogger(__name__)

  @contextmanager
  def redis_singleton_task_lock(lock_name: str, timeout_sec: int):
      """
      Usa o lock nativo do django-redis / redis-py (SET NX PX + Lua script de release seguro por token).
      Se já houver execução em andamento, retorna acquired=False imediatamente (blocking=False).
      """
      lock = cache.lock(f"lock:periodic:{lock_name}", timeout=timeout_sec)
      acquired = lock.acquire(blocking=False)
      try:
          yield acquired
      finally:
          if acquired:
              try:
                  lock.release()
              except Exception:
                  logger.warning("Lock %s já havia expirado antes do release.", lock_name)

  @shared_task(
      bind=True,
      name="integracao.tasks.sync_reviews_and_search_terms_job",
      queue="batch",
      expires=300,
  )
  def sync_reviews_and_search_terms_job(self) -> dict:
      with redis_singleton_task_lock("sync_reviews_and_search_terms", timeout_sec=540) as acquired:
          if not acquired:
              logger.info("Job sync_reviews_and_search_terms ignorado: execução anterior ainda ativa.")
              return {"status": "SKIPPED_LOCKED"}

          terms = sync_popular_search_terms_to_redis()
          reviews = sync_store_reviews_snapshot()
          return {"status": "COMPLETED", "terms_count": len(terms), "reviews_synced": reviews}
  ```
- **Armadilhas de Produção (Pitfalls):**
  1. **Implementar lock manual com `cache.set(key, 1)` e `cache.delete(key)` no `finally`:** Se o Worker A travar por 10 minutos, o TTL de 9 minutos expira e o Worker B adquire o lock. Um segundo depois, o Worker A termina e executa `cache.delete(key)`, **apagando o lock que agora pertence ao Worker B**! O `cache.lock()` do `redis-py` evita isso gravando um token UUID único e liberando via script Lua atômico (`if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1])`).
  2. **Esquecer `expires=` em tarefas de alta frequência (a cada 1 ou 5 min):** Cria tempestade de backlog (*queue flood*) após qualquer manutenção dos workers.

---

# Fase 5 — Streaming e Tempo Real de Ponta a Ponta

## Trilha 8 — Streaming: Eventos Entre Serviços & Dados em Tempo Real

### Referências de Documentação Oficial
- **Confluent Kafka Python Client (`Producer`, `Consumer`, `consume(num_messages, timeout)`):** `https://docs.confluent.io/platform/current/clients/confluent-kafka-python/html/index.html`
- **Redis Streams Documentation (`XADD`, `XREADGROUP`, `XACK`):** `https://redis.io/docs/latest/develop/data-types/streams/`
- **Django `StreamingHttpResponse` & `QuerySet.iterator(chunk_size)`:** `https://docs.djangoproject.com/en/5.0/ref/request-response/#streaminghttpresponse-objects`
- **MDN Server-Sent Events (`EventSource`, `text/event-stream`):** `https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events`
- **Django Channels & `channels_redis` Documentation:** `https://channels.readthedocs.io/en/latest/`

---

### Módulo 8.1 — Event Streaming com Apache Kafka / Redis Streams
- **Fundamento Técnico (Fila Tradicional vs. Log de Eventos):**
  - Em uma **Fila Tradicional (RabbitMQ/Celery)**, a mensagem é roteada para um worker e **removida** após o `ACK`.
  - Em um **Log de Eventos (Apache Kafka ou Redis Streams)**, eventos como `estoque.atualizado` e `preco.atualizado` são **imutáveis e anexados a um log ordenado (append-only)**. Múltiplos **Consumer Groups** independentes (ex.: `cg-integracao-cache-django`, `cg-motor-busca`, `cg-analytics-bi`) leem o mesmo evento cada um no seu próprio *offset* e velocidade.
  - **Garantia de Ordem por Chave de Partição:** Ao publicar eventos de estoque/preço usando `key = sku_id` (ou eventos de pedido usando `key = order_id`), o hash da chave garante que todas as mutações do mesmo `sku_id` caiam sempre na **mesma Partition**, preservando a ordem cronológica estrita (`estoque=10` -> `estoque=0`).
- **Padrão de Produção — Consumer em Micro-Lotes (Micro-Batching) com Commit Manual e Invalidação Seletiva no Redis:**
  ```python
  import json
  import logging
  from django.core.cache import cache
  from django.db import transaction
  from integracao.models import Sku

  logger = logging.getLogger(__name__)

  def process_inventory_price_microbatch(raw_events: list[dict]) -> int:
      """
      Processa um micro-lote de eventos `estoque.atualizado` e `preco.atualizado`,
      deduplica pelo estado mais recente de cada SKU no lote, atualiza o PostgreSQL em bulk
      e invalida seletivamente apenas as chaves de cache afetadas no Redis.
      """
      if not raw_events:
          return 0

      latest_by_sku: dict[str, dict] = {}
      for evt in raw_events:
          sku_id = evt.get("sku_id")
          if sku_id:
              latest_by_sku[sku_id] = evt

      sku_ids = list(latest_by_sku.keys())
      with transaction.atomic():
          existing_skus = {
              s.external_id: s
              for s in Sku.objects.select_for_update().filter(external_id__in=sku_ids)
          }
          to_update: list[Sku] = []
          for sku_id, evt in latest_by_sku.items():
              sku_obj = existing_skus.get(sku_id)
              if not sku_obj:
                  continue
              if "price" in evt and evt["price"] is not None:
                  sku_obj.price = evt["price"]
              if "stock_quantity" in evt and evt["stock_quantity"] is not None:
                  sku_obj.stock_quantity = evt["stock_quantity"]
              to_update.append(sku_obj)

          if to_update:
              Sku.objects.bulk_update(to_update, fields=["price", "stock_quantity"])

      # Invalidação seletiva no Redis (apenas dos SKUs alterados no micro-lote)
      keys_to_delete = [f"catalog:sku:v1:{sid}" for sid in sku_ids]
      cache.delete_many(keys_to_delete)
      return len(to_update)
  ```
  ```python
  # Exemplo com Redis Streams Consumer Group (XREADGROUP + XACK apenas após persistir o micro-lote)
  def consume_redis_stream_batch(redis_conn, stream_key: str, group: str, consumer: str, count: int = 100):
      entries = redis_conn.xreadgroup(
          groupname=group,
          consumername=consumer,
          streams={stream_key: ">"},
          count=count,
          block=1000,
      )
      if not entries:
          return 0

      msg_ids = []
      events = []
      for _stream, messages in entries:
          for msg_id, fields in messages:
              msg_ids.append(msg_id)
              payload_raw = fields.get(b"payload") or fields.get("payload")
              if isinstance(payload_raw, bytes):
                  payload_raw = payload_raw.decode("utf-8")
              events.append(json.loads(payload_raw))

      process_inventory_price_microbatch(events)
      # ACK manual somente após commit no PostgreSQL e invalidação do cache
      redis_conn.xack(stream_key, group, *msg_ids)
      return len(msg_ids)
  ```
- **Armadilhas de Produção (Pitfalls):**
  1. **Publicar eventos de estoque/preço no Kafka sem `key=sku_id`:** O particionador *round-robin* espalha dois eventos do mesmo SKU em partições diferentes; o Consumer B pode processar o evento antigo *depois* que o Consumer A já gravou o evento novo (regressão de preço/estoque).
  2. **Deixar `enable.auto.commit=True` no Kafka (ou dar `XACK` antes de gravar no banco):** Se o processo Python sofrer crash durante o `bulk_update`, o offset já foi comitado e o lote inteiro de atualizações de estoque é perdido silenciosamente.

---

### Módulo 8.2 — Streaming HTTP no Django (`StreamingHttpResponse` e Server-Sent Events - SSE)
- **Fundamento Técnico:**
  1. **Exportação de Grandes Volumes (100.000 produtos CSV/NDJSON) com Memória RAM Constante $O(1)$:**
     - Um `HttpResponse` comum monta toda a string de 100.000 linhas em memória (~300MB–800MB por requisição) e faz `list(QuerySet)` (carregando 100.000 instâncias ORM na RAM), derrubando o container com **OOMKilled (Exit Code 137)**.
     - Combinando um **Generator Python (`yield`)** + `QuerySet.iterator(chunk_size=2000)` + `StreamingHttpResponse`, o PostgreSQL entrega cursores de 2.000 linhas por vez e o Django envia os chunks HTTP imediatamente ao cliente mantendo o uso de RAM estável (< 25MB).
  2. **Server-Sent Events (SSE — `text/event-stream`):**
     - Conexão HTTP unidirecional persistente ideal para notificar o Storefront React sobre transições de status de pedido ou confirmação de pagamento PIX (`AWAITING_PIX` → `PAYMENT_APPROVED` → `IN_SEPARATION`) com reconexão automática nativa via `new EventSource(url)`.
- **Padrão de Produção — Exportação de 100k Produtos + Endpoint SSE no Django + Consumo no React:**
  ```python
  import csv
  import json
  import asyncio
  from django.http import StreamingHttpResponse
  from integracao.models import Product

  class EchoBuffer:
      """Pseudo-buffer que retorna apenas a linha recém-escrita pelo csv.writer para o yield."""
      def write(self, value: str) -> str:
          return value

  def export_catalog_csv_streaming_view(request):
      queryset = (
          Product.objects.select_related("category")
          .only("external_id", "name", "price", "stock_quantity", "category__name")
          .order_by("id")
      )

      def row_generator():
          pseudo_buffer = EchoBuffer()
          writer = csv.writer(pseudo_buffer)
          yield writer.writerow(["sku_id", "name", "category", "price", "stock"])

          # chunk_size=2000 busca em lotes no cursor sem fazer cache de 100k objetos no QuerySet
          for prod in queryset.iterator(chunk_size=2000):
              yield writer.writerow([
                  prod.external_id,
                  prod.name,
                  prod.category.name if prod.category_id else "",
                  f"{prod.price:.2f}",
                  prod.stock_quantity,
              ])

      response = StreamingHttpResponse(row_generator(), content_type="text/csv; charset=utf-8")
      response["Content-Disposition"] = 'attachment; filename="catalogo-100k.csv"'
      response["X-Accel-Buffering"] = "no"  # Desativa buffer do NGINX para enviar chunks na hora
      return response
  ```
  ```python
  # Endpoint SSE Assíncrono (ASGI) para Status de Pedido / PIX em Tempo Real
  async def order_status_sse_view(request, order_id: str):
      async def event_stream():
          # Formato oficial W3C SSE: "event: <nome>\ndata: <json>\n\n"
          last_status = None
          for _ in range(120):  # Janela de acompanhamento
              current_status = await aget_order_status_from_redis(order_id)
              if current_status and current_status != last_status:
                  last_status = current_status
                  payload = json.dumps({"orderId": order_id, "status": current_status})
                  yield f"event: order_status\ndata: {payload}\n\n"
                  if current_status in ("DELIVERED", "CANCELLED"):
                      break
              else:
                  # Heartbeat comment a cada 15s para impedir que Load Balancer feche a conexão ociosa
                  yield ": heartbeat\n\n"
              await asyncio.sleep(2.0)

      response = StreamingHttpResponse(event_stream(), content_type="text/event-stream")
      response["Cache-Control"] = "no-cache"
      response["X-Accel-Buffering"] = "no"
      return response
  ```
- **Armadilhas de Produção (Pitfalls):**
  1. **Usar `.prefetch_related()` junto com `.iterator(chunk_size=2000)` sem cuidado ou esquecer `chunk_size`:** Em versões antigas, `iterator()` ignorava `prefetch_related`; no Django 5+, `iterator(chunk_size=2000)` funciona com `prefetch_related` fatiando de 2000 em 2000, mas para exportação linear de 100k linhas, prefira `select_related` ou `.values_list(...).iterator(chunk_size=2000)` que evita até o custo de instanciar 100.000 objetos `Model` em Python!
  2. **Esquecer o header `X-Accel-Buffering: no` atrás do NGINX:** O NGINX retém os eventos SSE em buffer até completar 4KB/8KB, fazendo o front-end React receber todas as transições do PIX atrasadas de uma só vez.
  3. **Servir SSE longo em servidor WSGI síncrono com poucos workers:** Cada cliente conectado no SSE ocupa 1 worker WSGI inteiro. Endpoints SSE com `async def` devem rodar sob servidor **ASGI (Uvicorn/Gunicorn UvicornWorker)**.

---

### Módulo 8.3 — Tempo Real Bidirecional com ASGI e Django Channels (WebSockets)
- **Arquitetura ASGI + Django Channels + `channels_redis`:**
  - `config/asgi.py` usa `ProtocolTypeRouter({"http": django_asgi_app, "websocket": AuthMiddlewareStack(URLRouter(...))})`.
  - O **Channel Layer (`channels_redis.core.RedisChannelLayer`)** permite que um processo externo ao servidor WebSocket (como um **Celery Worker** ou um **Kafka Consumer**) envie uma mensagem em broadcast para todos os navegadores inscritos no grupo de um pedido (`order_<id>`) ou de um produto (`stock_sku_<id>`) via `async_to_sync(channel_layer.group_send)(group_name, event)`.
- **Padrão de Produção — `AsyncJsonWebsocketConsumer` + Broadcast Disparado pelo Celery/Consumer:**
  ```python
  # integracao/consumers.py
  from channels.generic.websocket import AsyncJsonWebsocketConsumer

  class OrderAndStockRealtimeConsumer(AsyncJsonWebsocketConsumer):
      async def connect(self):
          self.order_id = self.scope["url_route"]["kwargs"].get("order_id")
          self.group_name = f"order_{self.order_id}"

          await self.channel_layer.group_add(self.group_name, self.channel_name)
          await self.accept()

      async def disconnect(self, close_code):
          await self.channel_layer.group_discard(self.group_name, self.channel_name)

      # Handler acionado quando o Celery ou Kafka Consumer chama group_send com "type": "order.updated"
      async def order_updated(self, event: dict):
          await self.send_json({
              "type": "ORDER_STATUS_TRANSITION",
              "orderId": event["order_id"],
              "status": event["status"],
              "updatedAt": event["updated_at"],
          })
  ```
  ```python
  # Disparo a partir de uma Task do Celery ou Consumer Kafka (código síncrono)
  from asgiref.sync import async_to_sync
  from channels.layers import get_channel_layer

  def broadcast_order_status_transition(order_id: str, new_status: str, updated_at: str) -> None:
      channel_layer = get_channel_layer()
      async_to_sync(channel_layer.group_send)(
          f"order_{order_id}",
          {
              "type": "order.updated",  # Mapeia automaticamente para o método `order_updated` no Consumer
              "order_id": order_id,
              "status": new_status,
              "updated_at": updated_at,
          },
      )
  ```
- **Armadilhas de Produção (Pitfalls):**
  1. **Executar query do Django ORM síncrono diretamente dentro de `AsyncJsonWebsocketConsumer`:** Lança `SynchronousOnlyOperation` ou bloqueia o Event Loop ASGI de todos os sockets conectados. Use `await database_sync_to_async(fn)(...)` ou métodos nativos assíncronos do ORM Django 5 (`aget`, `afilter`).
  2. **Usar `InMemoryChannelLayer` em produção:** O `InMemoryChannelLayer` só enxerga o próprio processo Python; quando um Celery Worker em outro container chama `group_send`, o servidor ASGI nunca recebe o evento. Em produção e no `docker-compose.yml`, é obrigatório usar `channels_redis.core.RedisChannelLayer`.

---

# 6. Contratos de Integração e Matriz de ADRs do Ecossistema

## 6.1 Matriz de ADRs (Architectural Decision Records) Verificados no Plano
| ADR | Escopo | Problema Real de E-commerce | Regra Arquitetural de Produção |
| :--- | :--- | :--- | :--- |
| **ADRs 001 a 005** | Trilha 3 (Módulo 3.3 — LCP) | Atraso na renderização da foto principal (Hero) da PDP e da Home | `loading="eager"`, `fetchpriority="high"`, `<link rel="preload" as="image">` no SSR e proibição de `loading="lazy"` na primeira imagem visível acima da dobra. |
| **ADR 007 & ADR 011** | Trilha 3 (Módulo 3.1 — SSR Proxy) | Mixed Content e URLs `http://` incorretas geradas pelo servidor Node SSR atrás de Load Balancer/Proxy | Resolução segura da origem pública validando `X-Forwarded-Proto` e `X-Forwarded-Host` contra lista de hosts permitidos. |
| **ADR 014** | Trilha 3 (Módulo 3.3 — Lazy Mount) | Excesso de nós DOM na hidratação inicial degradando TBT e INP na PDP | Uso de `IntersectionObserver` com `rootMargin` para montar seções abaixo da dobra sob demanda, reservando `min-height`/Skeleton para não causar CLS. |
| **ADR 015** | Trilha 1 (Módulos 1.1 a 1.3 — Posse de Estado) | Widgets da PDP no OSF não desmontam ao navegar do Produto A para o Produto B, vazando frete/avaliações/fotos | Proibido espelhar props em `useState` sem chave de posse. Todo estado assíncrono carimba `ownerProductId` e valida `state.ownerProductId === currentProduct.id` síncronamente no render. |
| **ADR 016** | Trilhas 5 e 6 (Módulos 5.4 e 6.3 — Cache Redis) | Latência e carga de banco ao consultar avaliações e resumo de estrelas na renderização SSR da PDP | Cache-Aside no Redis (`django-redis`) com aquecimento em lote no callback do Celery `chord` e invalidação seletiva sem `KEYS *`. |

## 6.2 Mapa dos 8 Projetos Práticos Integrados no Monorepo `ecommerce-lab/`
1. **Projeto Prático 1 (Trilha 1 — `storefront/`):** Mini-PDP em React 18 com troca de SKU (cor/voltagem), máscara de CEP (`99999-999`), cancelamento via `AbortController` e blindagem **ADR 015** contra vazamento de frete entre Produto A e Produto B.
2. **Projeto Prático 2 (Trilha 2 — `storefront/`):** Fluxo completo de Autenticação OTP (`precheckOTP` → `getOTPProfileChannels` → `requestOTP` → `validateOTP`) + Favoritos com store Redux normalizada, Selectors memoizados, `takeLatest` no Redux-Saga e proxy `createArmazemApiRequest`.
3. **Projeto Prático 3 (Trilha 3 — `storefront/`):** Gerador e Validador SSR de JSON-LD (`Product`, `Offer`/`AggregateOffer`, `AggregateRating`, `BreadcrumbList`) testado com Jest sobre os 4 cenários de `samples/`.
4. **Projeto Prático 4 (Trilha 4 — `integracao-api/`):** Cliente integrador Python tipado e containerizado com Pydantic v2 (sanitizando `"0.00"`, strings vazias e nulos), `httpx` com connection pool/timeout, cotação paralela com `asyncio`, decorator de retry com backoff exponencial e 100% de cobertura offline no `pytest`.
5. **Projeto Prático 5 (Trilha 5 — `integracao-api/` + `storefront/`):** API Django + DRF + PostgreSQL + Redis servindo `POST /integracao/frete` (cache Redis 10 min por CEP+SKU), `GET /integracao/avaliacoes/<product_id>` (zero N+1 validado com `django_assert_num_queries`) e `POST /integracao/otp/request` + `validate` (TTL no Redis e Rate Limit de 3 tentativas/min).
6. **Projeto Prático 6 (Trilha 6 — `integracao-api/`):** Pipeline Celery + Redis/RabbitMQ + Flower com fila `critical` (disparo de OTP pós-`transaction.on_commit` com retry 5xx e fallback WhatsApp → SMS → E-mail) e fila `batch` (workflow `chord` importando avaliações em paralelo e aquecendo o cache Redis da PDP no callback).
7. **Projeto Prático 7 (Trilha 7 — `integracao-api/`):** Motor de Rotinas Agendadas com `django-celery-beat` dedicado (`replicas: 1`), Job 1 a cada 10 min (avaliações App Store/Play Store + `popular-search-terms` com `cache.lock` no Redis e `expires=300`) e Job 2 diário às 03:00 (expiração de cupons, limpeza de OTPs/sessões órfãs e snapshot de políticas).
8. **Projeto Prático 8 (Trilha 8 — `integracao-api/` + `storefront/`):** Serviço de Streaming ponta a ponta: Consumer Kafka/Redis Streams em micro-lotes para `estoque.atualizado` e `preco.atualizado` com invalidação seletiva no Redis, endpoint SSE `GET /integracao/pedidos/<id>/stream` para transições de status PIX em tempo real, WebSocket com Django Channels (`channels_redis`) e exportação de 100.000 produtos via `StreamingHttpResponse` + `QuerySet.iterator(chunk_size=2000)` com memória RAM constante.

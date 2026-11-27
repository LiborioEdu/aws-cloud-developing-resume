# Dossiê de Pesquisa Oficial — Módulo 2 (Trilha 2): Gerenciamento de Estado Global (Redux, Redux-Saga) & Arquitetura Oracle OSF

> **Escopo do Documento:** Pesquisa aprofundada de documentação oficial, assinaturas de API, arquitetura real do repositório `osf/workspace` (`packages/apps/armazem-store`), padrões de código de produção e armadilhas (*pitfalls*) para os **Módulos 2.1, 2.2, 2.3, 2.4** e o **Projeto Prático 2 (Fluxo Completo de Autenticação OTP + Favoritos)**.
> **Destinatário:** Antigravity Professor (insumo técnico para aula e construção contínua no monorepo `ecommerce-lab/storefront/`).

---

## 1. Referências de Documentação Oficial Validadas

| Tecnologia / Padrão | Tópico Oficial | URL de Referência |
| :--- | :--- | :--- |
| **Redux Core** | Normalizing State Shape (`byId` / `allIds`, relational entities) | `https://redux.js.org/usage/structuring-reducers/normalizing-state-shape` |
| **Redux Core** | Immutable Update Patterns & Pure Reducers | `https://redux.js.org/usage/structuring-reducers/immutable-update-patterns` |
| **Reselect** | `createSelector`, Input Selectors, Memoization & Parametric Factory Pattern | `https://reselect.js.org/api/createselector/` |
| **MDN JavaScript** | Generators (`function*`, `yield`, `yield*`, `Generator.prototype.return/throw`) | `https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Generator` |
| **Redux-Saga** | Effect Creators API (`takeLatest`, `takeEvery`, `call`, `put`, `select`, `all`, `race`, `cancelled`) | `https://redux-saga.js.org/docs/api/` |
| **Redux-Saga** | Task Cancellation & Non-blocking Effects (`fork`, `cancel`, `finally` block) | `https://redux-saga.js.org/docs/advanced/TaskCancellation` |
| **Oracle CX Commerce (OSF)** | Open Storefront Framework Architecture (`Actions`, `Endpoints`, `Selectors`, `Subscribers`, `occ.aliases`) | Especificação oficial OSF + `packages/apps/armazem-store/package.json` |

---

## 2. Módulo 2.1 — Arquitetura Redux e Normalização de Estado

### 2.1 Fundamento Técnico e Por Que Existe no E-commerce
Em um grande e-commerce como o Armazém Paraíba, o mesmo produto (ex.: *Geladeira Frost Free 400L*, ID `prod101`) e seus SKUs (`sku110`, `sku220`) aparecem simultaneamente em **5 regiões diferentes da tela**:
1. Vitrine principal / Carrossel de ofertas;
2. Página de Produto (PDP);
3. Drawer de Favoritos (Wishlist);
4. Mini-Cart (Carrinho lateral);
5. Barra de Comparação / Produtos vistos recentemente.

Se o estado da store for **aninhado (denormalizado)** — cada widget guardando uma cópia própria do objeto do produto —, quando uma cotação ou atualização em tempo real muda `inStock` de `true` para `false` ou atualiza `salePrice` do `sku110`, a PDP mostra *"Sem Estoque"*, mas o Drawer de Favoritos e a Vitrine continuam exibindo *"Em Estoque"* com preço antigo.

A **Normalização de Estado** trata a Store Redux como um banco de dados relacional em memória:
- Cada tipo de entidade possui sua própria tabela indexada por ID (`catalogRepository.products`, `catalogRepository.skus`, `catalogRepository.categories`);
- Listas de UI (vitrines, favoritos, resultados de busca) armazenam **apenas arrays ou mapas de IDs** (`['prod101', 'prod202']`), nunca objetos duplicados;
- Qualquer atualização de preço ou estoque de um SKU altera um único nó em $O(1)$ (`state.catalogRepository.skus[skuId]`) e propaga instantaneamente para toda a aplicação.

### 2.2 Assinaturas e Contrato de Estado Normalizado (Padrão OSF + `ecommerce-lab/storefront/`)

```javascript
/**
 * Estrutura canônica da Store Redux normalizada (compatível com Oracle OSF)
 */
export const initialNormalizedStoreState = {
  catalogRepository: {
    products: {
      // Indexado por product.id — Referencia SKUs e Categorias apenas por ID!
      prod101: {
        id: 'prod101',
        displayName: 'Geladeira Brastemp Frost Free Duplex 375L',
        brand: 'Brastemp',
        route: '/geladeira-brastemp-375l/p/prod101',
        childSKUs: ['sku101_110v', 'sku101_220v'],
        parentCategories: ['cat_eletro', 'cat_geladeiras'],
        primaryFullImageURL: '/ccstore/v1/images/?source=/file/v1/prod101_front.jpg',
      },
    },
    skus: {
      // Indexado por sku.repositoryId
      sku101_110v: {
        repositoryId: 'sku101_110v',
        productId: 'prod101',
        voltage: '110V',
        color: 'Inox',
        listPrice: 3499.0,
        salePrice: 2999.0,
        inStock: true,
        stockLevel: 14,
      },
      sku101_220v: {
        repositoryId: 'sku101_220v',
        productId: 'prod101',
        voltage: '220V',
        color: 'Inox',
        listPrice: 3499.0,
        salePrice: 2899.0,
        inStock: false,
        stockLevel: 0,
      },
    },
    categories: {
      cat_eletro: { id: 'cat_eletro', displayName: 'Eletrodomésticos', route: '/eletrodomesticos' },
      cat_geladeiras: { id: 'cat_geladeiras', displayName: 'Geladeiras', route: '/eletrodomesticos/geladeiras' },
    },
  },

  // Extensões customizadas da loja (padrão myRepository no OSF)
  myRepository: {
    wishlist: {
      byProductId: {
        prod101: {
          productId: 'prod101',
          preferredSkuId: 'sku101_110v',
          addedAt: 1764268800000,
        },
      },
      allProductIds: ['prod101'],
      syncStatus: 'IDLE', // 'IDLE' | 'SYNCING' | 'ERROR'
    },
    shipping: {
      postalCode: '64000000',
      quotesByKey: {}, // Indexado por `${productId}:${skuId}:${cep}`
    },
    authOtp: {
      step: 'IDLE', // 'IDLE' | 'PRECHECK_OK' | 'CHANNELS_LOADED' | 'OTP_SENT' | 'AUTHENTICATED' | 'ERROR'
      identifier: null,
      availableChannels: [],
      selectedChannel: null,
      transactionId: null,
      expiresIn: 0,
      loading: false,
      error: null,
    },
  },
};
```

### 2.3 Código de Produção — Normalizador de Payload de Catálogo e Reducer Puro

```javascript
// storefront/src/state/normalizers/catalogNormalizer.js

/**
 * Recebe um array bruto de produtos vindo da API/SSR (com childSKUs aninhados)
 * e achata (normaliza) em mapas indexados por ID { productsById, skusById }.
 */
export function normalizeCatalogPayload(rawProducts = []) {
  const productsById = {};
  const skusById = {};

  for (const rawProduct of rawProducts) {
    if (!rawProduct?.id) continue;

    const rawSkus = Array.isArray(rawProduct.childSKUs) ? rawProduct.childSKUs : [];
    const skuIds = [];

    for (const sku of rawSkus) {
      const skuId = typeof sku === 'string' ? sku : sku?.repositoryId;
      if (!skuId) continue;
      skuIds.push(skuId);

      if (typeof sku === 'object') {
        skusById[skuId] = {
          ...sku,
          repositoryId: skuId,
          productId: rawProduct.id,
        };
      }
    }

    productsById[rawProduct.id] = {
      ...rawProduct,
      childSKUs: skuIds, // Substitui objetos aninhados apenas pelas chaves estrangeiras (IDs)
    };
  }

  return { productsById, skusById };
}
```

```javascript
// storefront/src/state/reducers/catalogReducer.js
import { normalizeCatalogPayload } from '../normalizers/catalogNormalizer';

export const CATALOG_UPSERT_ENTITIES = 'CATALOG_UPSERT_ENTITIES';
export const SKU_STOCK_PRICE_UPDATED = 'SKU_STOCK_PRICE_UPDATED';
export const WISHLIST_TOGGLE_PRODUCT = 'WISHLIST_TOGGLE_PRODUCT';

export function catalogRepositoryReducer(
  state = { products: {}, skus: {}, categories: {} },
  action
) {
  switch (action.type) {
    case CATALOG_UPSERT_ENTITIES: {
      const { productsById, skusById } = normalizeCatalogPayload(action.payload?.products || []);
      return {
        ...state,
        products: {
          ...state.products,
          ...productsById,
        },
        skus: {
          ...state.skus,
          ...skusById,
        },
      };
    }

    case SKU_STOCK_PRICE_UPDATED: {
      const { skuId, salePrice, listPrice, inStock, stockLevel } = action.payload;
      const currentSku = state.skus[skuId];
      if (!currentSku) return state;

      return {
        ...state,
        skus: {
          ...state.skus,
          [skuId]: {
            ...currentSku,
            ...(salePrice !== undefined ? { salePrice } : {}),
            ...(listPrice !== undefined ? { listPrice } : {}),
            ...(inStock !== undefined ? { inStock } : {}),
            ...(stockLevel !== undefined ? { stockLevel } : {}),
          },
        },
      };
    }

    default:
      return state;
  }
}

export function wishlistReducer(
  state = { byProductId: {}, allProductIds: [], syncStatus: 'IDLE' },
  action
) {
  switch (action.type) {
    case WISHLIST_TOGGLE_PRODUCT: {
      const { productId, preferredSkuId } = action.payload;
      const exists = Boolean(state.byProductId[productId]);

      if (exists) {
        const nextById = { ...state.byProductId };
        delete nextById[productId];
        return {
          ...state,
          byProductId: nextById,
          allProductIds: state.allProductIds.filter((id) => id !== productId),
        };
      }

      return {
        ...state,
        byProductId: {
          ...state.byProductId,
          [productId]: {
            productId,
            preferredSkuId,
            addedAt: action.payload.timestamp || Date.now(),
          },
        },
        allProductIds: [...state.allProductIds, productId],
      };
    }
    default:
      return state;
  }
}
```

### 2.4 Armadilhas de Produção (Pitfalls) do Módulo 2.1
1. **Mutação Rasa (Shallow Mutation) do Mapa de Entidades:**
   - Fazer `state.skus[skuId].salePrice = 1999; return { ...state };` **não cria uma nova referência para `state.skus` nem para `state.skus[skuId]`**. Qualquer selector que observe `state.catalogRepository.skus` verá `prevSkus === nextSkus` e o componente React **jamais re-renderizará** o novo preço.
2. **Desincronia entre `byProductId` e `allProductIds`:**
   - Ao adicionar um item que já existe sem verificar `Boolean(state.byProductId[productId])`, o array `allProductIds` passa a ter IDs duplicados (`['prod101', 'prod101']`), gerando o erro `Encountered two children with the same key` no React 18 ao renderizar a lista de favoritos.
3. **Impureza em Reducers (`Date.now()`, `Math.random()`, `localStorage.setItem`):**
   - Reducers devem ser 100% puros e determinísticos: `(state, action) => newState`. Timestamps ou UUIDs devem vir no `action.payload` (criados no Action Creator ou na Saga), e persistência em `localStorage`/API deve ficar em Sagas ou Subscribers.

---

## 3. Módulo 2.2 — Selectors e Memoização (Reselect & Padrão OSF)

### 3.1 Fundamento Técnico e Anatomia de `createSelector`
Como a Store é normalizada, os componentes de UI precisam "juntar" (*join*) dados de `products`, `skus`, `price-group`, `stores` e `reviews`.
Se fizermos esse *join* diretamente dentro de `useSelector(state => ...)`:
```javascript
// ANTI-PADRÃO CRÍTICO:
const items = useSelector((state) =>
  state.myRepository.wishlist.allProductIds.map((id) => ({
    ...state.catalogRepository.products[id],
  }))
);
```
Como `.map()` sempre retorna uma **nova instância de Array (`[] !== []`)**, o `useSelector` detecta mudança de referência em **toda action despachada na aplicação** (mesmo se o usuário apenas digitou uma letra no campo de CEP), forçando re-renderização completa da árvore!

O `createSelector` (da biblioteca `reselect`, usada nativamente no OSF) resolve isso em duas camadas:
1. **Input Selectors:** Funções simples e rápidas que apenas extraem fatias diretas da store (`state => state.catalogRepository.products`).
2. **Result Function (Combiner):** Só é re-executada se **pelo menos um** dos valores retornados pelos *Input Selectors* mudou por comparação estrita (`===`). Se nenhuma fatia de entrada mudou, o `createSelector` devolve instantaneamente a **mesma referência de objeto/array** da chamada anterior.

### 3.2 Código de Produção — Os 4 Selectors Reais do Repositório (`src/plugins/selectors/`)

```javascript
// storefront/src/plugins/selectors/index.js
import { createSelector } from 'reselect';

// ============================================================================
// 1. user-postal-code (src/plugins/selectors/user-postal-code.js)
// Lê o CEP ativo priorizando o CEP digitado na sessão e fazendo fallback para o endereço padrão do perfil
// ============================================================================
const getSessionPostalCode = (state) => state.myRepository?.shipping?.postalCode;
const getProfileDefaultPostalCode = (state) =>
  state.profileRepository?.shippingAddresses?.[state.profileRepository?.defaultShippingAddressId]?.postalCode;

export const getUserPostalCode = createSelector(
  [getSessionPostalCode, getProfileDefaultPostalCode],
  (sessionCep, profileCep) => {
    const raw = sessionCep || profileCep || '';
    const digits = String(raw).replace(/\D/g, '');
    return digits.length === 8 ? digits : null;
  }
);

// ============================================================================
// 2. price-group (src/plugins/selectors/price-group.js)
// Calcula o preço ativo, desconto, parcelamento sem juros e estoque do SKU selecionado
// ============================================================================
const getProductsMap = (state) => state.catalogRepository?.products || {};
const getSkusMap = (state) => state.catalogRepository?.skus || {};
const getActivePriceGroup = (state) => state.priceListGroupRepository?.activePriceGroup || { currency: 'BRL', maxInstallments: 10 };

export const makeGetProductActivePricing = () =>
  createSelector(
    [
      getProductsMap,
      getSkusMap,
      getActivePriceGroup,
      (_, productId) => productId,
      (_, __, selectedSkuId) => selectedSkuId,
    ],
    (products, skus, priceGroup, productId, selectedSkuId) => {
      const product = products[productId];
      if (!product) return null;

      const resolvedSkuId = selectedSkuId || product.childSKUs?.[0];
      const sku = skus[resolvedSkuId];
      if (!sku) return null;

      const listPrice = Number(sku.listPrice ?? 0);
      const salePrice = Number(sku.salePrice ?? listPrice);
      const effectivePrice = salePrice > 0 && salePrice < listPrice ? salePrice : listPrice;
      const discountPercent =
        listPrice > effectivePrice
          ? Math.round(((listPrice - effectivePrice) / listPrice) * 100)
          : 0;

      const maxInstallments = priceGroup.maxInstallments || 10;
      const installmentValue = Number((effectivePrice / maxInstallments).toFixed(2));

      return {
        productId,
        skuId: resolvedSkuId,
        currency: priceGroup.currency || 'BRL',
        listPrice,
        salePrice,
        effectivePrice,
        discountPercent,
        installments: {
          count: maxInstallments,
          value: installmentValue,
          interestFree: true,
        },
        inStock: Boolean(sku.inStock && (sku.stockLevel ?? 1) > 0),
        stockLevel: sku.stockLevel ?? 0,
      };
    }
  );

// ============================================================================
// 3. stores-selector (src/plugins/selectors/stores-selector.js)
// Filtra e ordena lojas físicas disponíveis para Retirada em Loja (Pickup in Store) no CEP atual
// ============================================================================
const getRawStoresByCep = (state) => state.myRepository?.stores?.byPostalCode || {};

export const getAvailablePickupStoresForCurrentCep = createSelector(
  [getRawStoresByCep, getUserPostalCode, (_, skuId) => skuId],
  (storesByCep, currentCep, skuId) => {
    if (!currentCep || !storesByCep[currentCep]) return [];
    const stores = storesByCep[currentCep];

    return stores
      .filter((store) => store.isActive && (!skuId || (store.stockBySku?.[skuId] ?? 0) > 0))
      .sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999));
  }
);

// ============================================================================
// 4. product-reviews-selector (src/plugins/selectors/product-reviews-selector.js)
// Deriva nota média, total de avaliações e distribuição percentual de 1 a 5 estrelas sem duplicar estado
// ============================================================================
const getReviewsByProductMap = (state) => state.myRepository?.reviews?.byProductId || {};

export const getProductReviewsSummary = createSelector(
  [getReviewsByProductMap, (_, productId) => productId],
  (reviewsByProduct, productId) => {
    const entry = reviewsByProduct[productId];
    if (!entry || !entry.totalCount) {
      return {
        productId,
        averageRating: 0,
        totalCount: 0,
        distribution: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
        items: [],
      };
    }

    const total = entry.totalCount;
    const dist = entry.starsCount || { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    return {
      productId,
      averageRating: Number(entry.averageRating || 0),
      totalCount: total,
      distribution: {
        5: Math.round(((dist[5] || 0) / total) * 100),
        4: Math.round(((dist[4] || 0) / total) * 100),
        3: Math.round(((dist[3] || 0) / total) * 100),
        2: Math.round(((dist[2] || 0) / total) * 100),
        1: Math.round(((dist[1] || 0) / total) * 100),
      },
      items: entry.items || [],
    };
  }
);
```

### 3.3 Armadilhas de Produção (Pitfalls) do Módulo 2.2
1. **Cache Thrashing em Selectors Parametrizados Usados em Listas (Vitrine de 24 Cards):**
   - Um `createSelector` padrão possui **cache de tamanho 1** (guarda apenas os últimos argumentos).
   - Se 24 componentes `<ProductCard productId={id} />` importarem a **mesma instância global** `getProductActivePricing(state, productId)`, o Card 2 sobrescreve o cache do Card 1, o Card 3 sobrescreve o do Card 2... Resultado: **0% de cache hit** em todos os renders!
   - **Solução de Produção:** Exportar a fábrica `makeGetProductActivePricing()` e instanciar uma vez por componente via `const selectPricing = useMemo(makeGetProductActivePricing, []);`.
2. **Input Selector que cria objeto ou faz `.filter()`:**
   - Nunca faça `createSelector([(state) => Object.values(state.catalogRepository.products)], ...)`. Como `Object.values()` cria um novo array toda vez, a função de resultado do `createSelector` rodará em 100% das chamadas, destruindo a memoização. O *Input Selector* deve apenas retornar a referência bruta `state.catalogRepository.products`, e a transformação deve ocorrer **dentro da Result Function**.

---

## 4. Módulo 2.3 — Assincronismo com Generators e Redux-Saga

### 4.1 Fundamento Técnico: Funções Geradoras (`function*` e `yield`)
Uma função geradora (`function*`) em JavaScript não executa seu corpo imediatamente ao ser invocada; ela retorna um objeto **Generator** que implementa os protocolos *Iterable* e *Iterator*:
- `gen.next(injectedValue)`: Retoma a execução até o próximo `yield expr`. Retorna `{ value: resultadoDeExpr, done: boolean }`. O argumento `injectedValue` passado para `gen.next(x)` substitui o valor de retorno da expressão `yield` onde a função estava pausada!
- `gen.throw(error)`: Injeta uma exceção exatamente no ponto do `yield` pausado, permitindo que a função geradora capture erros assíncronos usando `try / catch` síncrono tradicional.
- `gen.return(value)`: Encerra prematuramente o generator e **salta imediatamente para qualquer bloco `finally { ... }` ativo** — é exatamente assim que o Redux-Saga implementa o **cancelamento cooperativo de tasks**!

### 4.2 Tabela de Referência e Assinaturas dos Effects (`redux-saga/effects`)

| Effect Creator | Assinatura Oficial | Semântica e Caso de Uso no E-commerce |
| :--- | :--- | :--- |
| **`takeLatest`** | `takeLatest(pattern, saga, ...args)` | Escuta uma action; a cada novo disparo, **cancela automaticamente** qualquer execução anterior ainda em andamento e inicia uma nova. **Obrigatório** para cálculo de frete, autocompletar busca, troca de canal OTP e filtros de vitrine. |
| **`takeEvery`** | `takeEvery(pattern, saga, ...args)` | Spawna uma nova task concorrente para cada action recebida sem cancelar as anteriores. Usado para fila de telemetria/analytics ou adicionar múltiplos itens independentes. |
| **`takeLeading`** | `takeLeading(pattern, saga, ...args)` | Ignora novas actions enquanto a primeira execução não terminar. Ideal para botão de "Finalizar Compra / Pagar" contra duplo clique. |
| **`call`** | `call(fn, ...args)` ou `call([context, fn], ...args)` | Retorna um objeto descritor puro `{ '@@redux-saga/IO': true, type: 'CALL', payload: { fn, args } }`. O middleware executa `fn` e aguarda a Promise. Torna a saga 100% testável sem mocks de rede. |
| **`put`** | `put(action)` | Despacha uma action na Store Redux (`{ type: 'PUT', payload: { action } }`). |
| **`select`** | `select(selector, ...args)` | Invoca `selector(getState(), ...args)` para ler dados normalizados ou o CEP atual direto da Store. |
| **`all`** | `all([effect1, effect2])` ou `all({ a: eff1, b: eff2 })` | Executa múltiplos effects em paralelo (análogo a `Promise.all`). |
| **`race`** | `race({ response: call(...), timeout: delay(3000) })` | Executa effects em competição e **cancela automaticamente todos os perdedores** assim que o primeiro vence. |
| **`cancelled`** | `cancelled()` | Usado dentro do bloco `finally {}` da saga (`if (yield cancelled()) { ... }`) para detectar se a task foi abortada por `takeLatest` ou `race`. |

### 4.3 Código de Produção — Orquestração de Frete e Autenticação com Cancelamento Real (`AbortController` + `takeLatest`)

Um detalhe técnico crucial em produção: quando o `takeLatest` cancela uma saga em andamento, ele interrompe o generator JS, mas o `fetch()` nativo do browser continuaria trafegando na rede se não vincularmos o `AbortController` à propriedade especial `CANCEL` do `redux-saga` (ou ao bloco `finally { if (yield cancelled()) controller.abort() }`).

```javascript
// storefront/src/state/sagas/shippingSaga.js
import { call, put, select, takeLatest, cancelled, race, delay } from 'redux-saga/effects';
import { getUserPostalCode } from '../../plugins/selectors';

export const SHIPPING_FETCH_REQUESTED = 'SHIPPING_FETCH_REQUESTED';
export const SHIPPING_FETCH_SUCCEEDED = 'SHIPPING_FETCH_SUCCEEDED';
export const SHIPPING_FETCH_FAILED = 'SHIPPING_FETCH_FAILED';
export const SHIPPING_FETCH_CANCELLED = 'SHIPPING_FETCH_CANCELLED';

/**
 * Executa fetch passando AbortSignal para cancelar o socket HTTP caso a Saga seja cancelada
 */
function fetchShippingFromProxyApi({ cep, productId, skuId, signal }) {
  return fetch('/ccstorex/custom/v1/armazem/integracao/frete', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-armazem-method': 'POST',
      'x-armazem-route': '/integracao/frete',
    },
    body: JSON.stringify({
      cep,
      produtos: [{ productId, skuId, quantidade: 1 }],
    }),
    signal,
  }).then(async (res) => {
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      const error = new Error(errBody.detail || `Erro HTTP ${res.status}`);
      error.status = res.status;
      throw error;
    }
    return res.json();
  });
}

export function* calculateShippingWorker(action) {
  const { productId, skuId, cep: explicitCep } = action.payload;
  const controller = new AbortController();

  try {
    const storedCep = yield select(getUserPostalCode);
    const activeCep = String(explicitCep || storedCep || '').replace(/\D/g, '');

    if (!productId || !skuId || activeCep.length !== 8) {
      return;
    }

    const quoteKey = `${productId}:${skuId}:${activeCep}`;

    // Competição entre a chamada de API e um timeout máximo de 4 segundos
    const { response, timeout } = yield race({
      response: call(fetchShippingFromProxyApi, {
        cep: activeCep,
        productId,
        skuId,
        signal: controller.signal,
      }),
      timeout: delay(4000),
    });

    if (timeout) {
      controller.abort();
      throw new Error('Tempo limite excedido ao consultar transportadoras.');
    }

    yield put({
      type: SHIPPING_FETCH_SUCCEEDED,
      payload: {
        quoteKey,
        productId,
        skuId,
        cep: activeCep,
        options: response.opcoes || [],
      },
    });
  } catch (error) {
    yield put({
      type: SHIPPING_FETCH_FAILED,
      payload: {
        productId,
        skuId,
        message: error.message || 'Falha ao calcular o frete.',
      },
    });
  } finally {
    if (yield cancelled()) {
      // Aborta imediatamente a requisição HTTP subjacente no navegador!
      controller.abort();
      yield put({
        type: SHIPPING_FETCH_CANCELLED,
        payload: { productId, skuId },
      });
    }
  }
}

export function* watchShippingSagas() {
  yield takeLatest(SHIPPING_FETCH_REQUESTED, calculateShippingWorker);
}
```

### 4.4 Armadilhas de Produção (Pitfalls) do Módulo 2.3
1. **Usar `try / catch` achando que `catch` captura o cancelamento da Saga:**
   - Quando o `takeLatest` cancela uma task, o Redux-Saga **não lança erro no `catch`** (ele chama `gen.return()`). A execução vai direto para o bloco `finally`. Se a lógica de limpeza ou reset de loading estiver apenas no `catch`, o estado ficará travado para sempre caso a task seja cancelada. Sempre verifique `if (yield cancelled())` dentro do `finally`.
2. **Despachar a mesma action que o `takeLatest` está escutando dentro do próprio worker:**
   - Se `calculateShippingWorker` escuta `SHIPPING_FETCH_REQUESTED` e dentro dele faz `yield put({ type: SHIPPING_FETCH_REQUESTED })`, cria-se um **loop infinito de auto-cancelamento** que congela a aba do navegador.
3. **Esquecer `yield` antes de `call(...)` ou `put(...)`:**
   - Escrever `put({ type: 'SUCCESS' })` sem `yield` cria apenas o objeto descritor na memória e o descarta silenciosamente — a action nunca é despachada na Store!

---

## 5. Módulo 2.4 — Fluxo de Plugins do OSF (`Actions → Endpoints → Store`)

### 5.1 Arquitetura Real do Oracle CX Commerce (OSF) no Repositório `osf/workspace`
No Storefront Oracle CX Commerce (`packages/apps/armazem-store/package.json`), o gerenciamento de estado e efeitos colaterais é organizado em **4 peças plugáveis** declaradas no `package.json`, além do mecanismo de **Aliases (`occ.aliases`)**:

```json
{
  "name": "@armazem/armazem-store",
  "version": "1.0.0",
  "occ": {
    "aliases": {
      "@oracle-cx-commerce/react-widgets/product/product-shipping/component": "src/plugins/components/custom-product-shipping/component.jsx"
    }
  }
}
```

O ciclo de vida de uma operação no OSF segue o pipeline estrito:
1. **Componente React** dispara `action('requestOtp', payload)` via `useContext(StoreContext)`;
2. **Action Saga (`src/plugins/actions/`)** intercepta a action (com `takeLatest` / `takeEvery`), pode encadear múltiplas chamadas e invoca `yield call(endpointSaga, { action, payload, endpointId: 'requestOtpEndpoint' })`;
3. **Endpoint (`src/plugins/endpoints/`)** executa dois métodos puros de contrato:
   - `getRequest(payload, state)`: Constrói a configuração HTTP usando o helper `createArmazemApiRequest` (que aponta para o proxy do BFF e injeta `x-armazem-method` e `x-armazem-route`);
   - `getResponse(response)`: Processa o `Response` HTTP. Se houver sucesso, retorna um objeto aninhado (ex.: `{ myRepository: { authOtp: { ... } } }`) que o reducer raiz do OSF faz *deep merge* automático na Store!
4. **Subscriber (`src/plugins/subscribers/`)** escuta transições da store ou actions para disparar efeitos colaterais fora do fluxo crítico (Google Tag Manager / GA4 DataLayer, antifraude Braspag, atribuição de código de promotor).

### 5.2 Código de Produção — Camada de Proxy `createArmazemApiRequest` (`x-armazem-method` e `x-armazem-route`)

No ecossistema Armazém Paraíba, o navegador nunca chama o back-end Python/Django diretamente por IP ou CORS aberto. Ele chama a rota local do BFF/OSF (`/ccstorex/custom/v1/armazem/proxy` ou `/integracao/*` em `armazem-api/index.js`) enviando os headers `x-armazem-method` e `x-armazem-route`:

```javascript
// storefront/src/core/api/createArmazemApiRequest.js

/**
 * Padroniza a criação de requisições para o Proxy de Integração do OSF (armazem-api/index.js).
 * O proxy lê `x-armazem-method` e `x-armazem-route`, injeta credenciais Service-to-Service
 * e encaminha para o microsserviço Django (/integracao/*).
 */
export function createArmazemApiRequest({
  method = 'GET',
  route,
  body = undefined,
  query = undefined,
  headers = {},
  signal = undefined,
}) {
  if (!route || !route.startsWith('/integracao/')) {
    throw new Error(
      `[createArmazemApiRequest] Rota inválida "${route}". Todas as rotas de integração devem iniciar com "/integracao/".`
    );
  }

  const upperMethod = method.toUpperCase();
  const queryString = query
    ? `?${new URLSearchParams(
        Object.entries(query).filter(([, v]) => v !== undefined && v !== null)
      ).toString()}`
    : '';

  const targetRoute = `${route}${queryString}`;

  return {
    url: '/ccstorex/custom/v1/armazem/proxy',
    method: 'POST', // O túnel OSF recebe POST e lê o método real no header x-armazem-method
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'x-armazem-method': upperMethod,
      'x-armazem-route': targetRoute,
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal,
  };
}
```

### 5.3 Código de Produção — Anatomia de um Endpoint OSF (`get-shipping-options/index.js`)

```javascript
// storefront/src/plugins/endpoints/get-shipping-options/index.js
import { createArmazemApiRequest } from '../../../core/api/createArmazemApiRequest';

export default {
  /**
   * 1. getRequest(payload, state)
   * Monta o descritor HTTP para consultar o frete no serviço Django (/integracao/frete)
   */
  getRequest(payload, state) {
    const cep = String(payload.cep || state.myRepository?.shipping?.postalCode || '').replace(
      /\D/g,
      ''
    );

    return createArmazemApiRequest({
      method: 'POST',
      route: '/integracao/frete',
      body: {
        cep,
        produtos: payload.produtos || [
          {
            productId: payload.productId,
            skuId: payload.skuId,
            quantidade: payload.quantity || 1,
          },
        ],
      },
    });
  },

  /**
   * 2. getResponse(response)
   * Converte a resposta HTTP em um delta de estado que é mesclado automaticamente na Store do OSF
   */
  async getResponse(response) {
    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      return {
        myRepository: {
          shipping: {
            lastError: data.detail || `Erro ao calcular frete (HTTP ${response.status})`,
            loading: false,
          },
        },
      };
    }

    const quoteKey = `${data.product_id}:${data.sku_id}:${data.cep}`;
    return {
      myRepository: {
        shipping: {
          postalCode: data.cep,
          loading: false,
          lastError: null,
          quotesByKey: {
            [quoteKey]: {
              ownerProductId: data.product_id,
              skuId: data.sku_id,
              cep: data.cep,
              options: data.opcoes || [],
              cacheHit: Boolean(data.cache_hit),
              updatedAt: Date.now(),
            },
          },
        },
      },
    };
  },
};
```

### 5.4 Código de Produção — Subscriber OSF (`src/plugins/subscribers/`) para Analytics, Antifraude Braspag e Código de Promotor

```javascript
// storefront/src/plugins/subscribers/marketing-and-antifraud-subscriber.js

/**
 * Subscriber plugado à store do OSF.
 * Observa transições de autenticação OTP, adição aos favoritos e código de promotor na URL,
 * disparando efeitos colaterais isolados (try/catch blindado para nunca quebrar a UI).
 */
export function createMarketingAndAntifraudSubscriber(store) {
  let previousAuthStep = store.getState()?.myRepository?.authOtp?.step;
  let previousWishlistIds = store.getState()?.myRepository?.wishlist?.allProductIds || [];

  return store.subscribe(() => {
    try {
      const state = store.getState();
      const currentAuthStep = state?.myRepository?.authOtp?.step;
      const currentWishlistIds = state?.myRepository?.wishlist?.allProductIds || [];

      // 1. Disparo de evento de Login OTP concluído + inicialização de fingerprint Braspag
      if (currentAuthStep !== previousAuthStep && currentAuthStep === 'AUTHENTICATED') {
        previousAuthStep = currentAuthStep;
        window.dataLayer = window.dataLayer || [];
        window.dataLayer.push({
          event: 'armazem_otp_login_success',
          channel: state.myRepository.authOtp.selectedChannel,
        });

        // Notifica script antifraude Braspag se carregado na sessão
        if (typeof window.BraspagAntifraud?.bindSession === 'function') {
          window.BraspagAntifraud.bindSession(state.myRepository.authOtp.transactionId);
        }
      } else {
        previousAuthStep = currentAuthStep;
      }

      // 2. Telemetria de alteração na lista de favoritos
      if (currentWishlistIds !== previousWishlistIds) {
        const added = currentWishlistIds.length > previousWishlistIds.length;
        previousWishlistIds = currentWishlistIds;

        window.dataLayer = window.dataLayer || [];
        window.dataLayer.push({
          event: added ? 'add_to_wishlist' : 'remove_from_wishlist',
          wishlistCount: currentWishlistIds.length,
        });
      }
    } catch (subscriberError) {
      // REGRA DE OURO: Falha em script de analytics/terceiros nunca pode derrubar a store
      console.warn('[Subscriber Warning] Falha isolada em telemetria:', subscriberError);
    }
  });
}
```

---

## 6. Projeto Prático 2 — Fluxo Completo de Autenticação OTP (One-Time Password) + Favoritos

### 6.1 Contrato Arquitetural do Fluxo OTP Encadeado
O fluxo de autenticação sem senha do Armazém Paraíba (`request-otp` e `validate-otp`) segue uma máquina de estados em **4 etapas encadeadas**:

```
[1. precheckOTP]
   Verifica se o CPF/E-mail existe ou precisa de pré-cadastro
        │
        ▼
[2. getOTPProfileChannels]
   Retorna os canais habilitados e mascarados do cliente:
   - WhatsApp: "(86) 9****-1234"
   - SMS:      "(86) 9****-1234"
   - E-mail:   "ed***@gmail.com"
        │
        ▼
[3. requestOTP]  (POST /integracao/otp/request via Proxy)
   Dispara o código de 6 dígitos no canal escolhido (com Rate Limit 3/min e TTL 300s)
        │
        ▼
[4. validateOTP] (POST /integracao/otp/validate via Proxy)
   Valida o código de 6 dígitos, autentica a sessão e sincroniza a lista de Favoritos normalizada!
```

### 6.2 Implementação Completa da Saga Encadeada do Projeto Prático 2

```javascript
// storefront/src/plugins/actions/otp-auth-saga.js
import { call, put, select, takeLatest, cancelled } from 'redux-saga/effects';
import { createArmazemApiRequest } from '../../core/api/createArmazemApiRequest';

export const OTP_START_PRECHECK = 'OTP_START_PRECHECK';
export const OTP_REQUEST_CODE = 'OTP_REQUEST_CODE';
export const OTP_VALIDATE_CODE = 'OTP_VALIDATE_CODE';
export const OTP_STATE_UPDATED = 'OTP_STATE_UPDATED';

/**
 * Executor HTTP genérico compatível com o contrato createArmazemApiRequest
 */
async function executeProxyEndpoint(requestConfig) {
  const response = await fetch(requestConfig.url, {
    method: requestConfig.method,
    headers: requestConfig.headers,
    body: requestConfig.body,
    signal: requestConfig.signal,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.detail || `Falha na integração (HTTP ${response.status})`);
    error.status = response.status;
    error.code = data.code;
    throw error;
  }
  return data;
}

/**
 * Etapa 1 + Etapa 2 encadeadas: precheckOTP -> getOTPProfileChannels
 */
export function* precheckAndLoadChannelsSaga(action) {
  const { identifier } = action.payload;
  const controller = new AbortController();

  try {
    yield put({
      type: OTP_STATE_UPDATED,
      payload: { step: 'PRECHECK_LOADING', identifier, loading: true, error: null },
    });

    // 1. Precheck do perfil
    const precheckReq = createArmazemApiRequest({
      method: 'POST',
      route: '/integracao/otp/precheck',
      body: { identifier },
      signal: controller.signal,
    });
    const precheckRes = yield call(executeProxyEndpoint, precheckReq);

    // 2. Busca canais disponíveis (WhatsApp, SMS, E-mail) para o perfil validado
    const channelsReq = createArmazemApiRequest({
      method: 'GET',
      route: '/integracao/otp/channels',
      query: { profileId: precheckRes.profile_id },
      signal: controller.signal,
    });
    const channelsRes = yield call(executeProxyEndpoint, channelsReq);

    yield put({
      type: OTP_STATE_UPDATED,
      payload: {
        step: 'CHANNELS_LOADED',
        profileId: precheckRes.profile_id,
        availableChannels: channelsRes.channels || [], // [{ type: 'whatsapp', masked: '(86) 9****-1234' }, ...]
        loading: false,
        error: null,
      },
    });
  } catch (error) {
    yield put({
      type: OTP_STATE_UPDATED,
      payload: {
        step: 'ERROR',
        loading: false,
        error: error.message || 'Não foi possível localizar os canais de verificação.',
      },
    });
  } finally {
    if (yield cancelled()) {
      controller.abort();
    }
  }
}

/**
 * Etapa 3: requestOTP (disparo do código de 6 dígitos no canal escolhido)
 */
export function* requestOtpCodeSaga(action) {
  const { identifier, channel } = action.payload;
  const controller = new AbortController();

  try {
    yield put({
      type: OTP_STATE_UPDATED,
      payload: { selectedChannel: channel, loading: true, error: null },
    });

    const reqConfig = createArmazemApiRequest({
      method: 'POST',
      route: '/integracao/otp/request',
      body: { identifier, channel },
      signal: controller.signal,
    });

    const res = yield call(executeProxyEndpoint, reqConfig);

    yield put({
      type: OTP_STATE_UPDATED,
      payload: {
        step: 'OTP_SENT',
        transactionId: res.transaction_id,
        expiresIn: res.expires_in || 300,
        loading: false,
        error: null,
      },
    });
  } catch (error) {
    const isRateLimit = error.status === 429;
    yield put({
      type: OTP_STATE_UPDATED,
      payload: {
        step: 'ERROR',
        loading: false,
        error: isRateLimit
          ? 'Limite de 3 tentativas por minuto atingido. Aguarde 60 segundos.'
          : error.message,
      },
    });
  } finally {
    if (yield cancelled()) {
      controller.abort();
    }
  }
}

/**
 * Etapa 4: validateOTP (validação do código + sincronização da Wishlist normalizada)
 */
export function* validateOtpCodeSaga(action) {
  const { transactionId, code } = action.payload;
  const controller = new AbortController();

  try {
    yield put({
      type: OTP_STATE_UPDATED,
      payload: { loading: true, error: null },
    });

    const reqConfig = createArmazemApiRequest({
      method: 'POST',
      route: '/integracao/otp/validate',
      body: { transaction_id: transactionId, code },
      signal: controller.signal,
    });

    const res = yield call(executeProxyEndpoint, reqConfig);

    yield put({
      type: OTP_STATE_UPDATED,
      payload: {
        step: 'AUTHENTICATED',
        authToken: res.access_token,
        loading: false,
        error: null,
      },
    });

    // Sincroniza favoritos salvos localmente com a conta autenticada
    const localWishlistIds = yield select(
      (state) => state.myRepository?.wishlist?.allProductIds || []
    );
    if (localWishlistIds.length > 0) {
      yield put({
        type: 'WISHLIST_SYNC_AFTER_LOGIN',
        payload: { productIds: localWishlistIds },
      });
    }
  } catch (error) {
    yield put({
      type: OTP_STATE_UPDATED,
      payload: {
        loading: false,
        error: error.message || 'Código inválido ou expirado.',
      },
    });
  } finally {
    if (yield cancelled()) {
      controller.abort();
    }
  }
}

export function* watchOtpAuthFlow() {
  // takeLatest garante que se o usuário clicar 2x em "Reenviar código" ou trocar de SMS para WhatsApp,
  // a requisição anterior é imediatamente cancelada (inclusive no socket HTTP via AbortController).
  yield takeLatest(OTP_START_PRECHECK, precheckAndLoadChannelsSaga);
  yield takeLatest(OTP_REQUEST_CODE, requestOtpCodeSaga);
  yield takeLatest(OTP_VALIDATE_CODE, validateOtpCodeSaga);
}
```

---

## 7. Checklist de Revisão de Código (Code Review Gate para o Módulo 2)

1. **Zero Duplicação de Entidades:** A lista de favoritos (`myRepository.wishlist`) guarda apenas `byProductId` e `allProductIds`, fazendo *join* com `catalogRepository.products` e `catalogRepository.skus` via `createSelector`?
2. **Memoização Real nos Selectors:** Os *Input Selectors* apenas extraem ponteiros brutos da store sem criar arrays/objetos intermediários, e seletores parametrizados por `productId` usam *Factory Function* (`makeGetProductActivePricing`)?
3. **Cancelamento Ponta a Ponta nas Sagas:** Todas as sagas de busca/frete/OTP usam `takeLatest` e abortam o `AbortController` dentro do bloco `finally { if (yield cancelled()) controller.abort(); }`?
4. **Roteamento Seguro OSF:** Todas as chamadas para `/integracao/*` passam por `createArmazemApiRequest` injetando `x-armazem-method` e `x-armazem-route` sem expor URLs internas do back-end no bundle cliente?
5. **Blindagem de Subscribers:** Os subscribers em `src/plugins/subscribers/` envolvem chamadas externas (`window.dataLayer`, `BraspagAntifraud`) em blocos `try / catch` para que bloqueadores de anúncios ou falhas de scripts terceiros nunca interrompam o fluxo de login ou checkout?

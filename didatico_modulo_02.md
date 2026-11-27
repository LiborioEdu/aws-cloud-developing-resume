# E-commerce LAB — Módulo 2 (Trilha 2): Gerenciamento de Estado Global (Redux, Redux-Saga) & Arquitetura OSF

> **Referência de Formatação para o Antigravity Design:** Este documento segue a estrutura semântica da página Jihad (`modules/react-modulo-01.html`), contendo as âncoras oficiais (`#ecom2-mod2-1`, `#ecom2-mod2-2`, `#ecom2-mod2-3`, `#ecom2-mod2-4`, `#ecom2-lab`), blocos de callout (`callout-alerta`, `callout-dica`), tabelas comparativas e a metodologia pedagógica de 3 etapas do plano oficial.

<div class="callout-dica">
<p><strong>Dica de Arquitetura OSF:</strong> O Oracle CX Commerce — Open Storefront Framework (OSF) organiza todo o fluxo de dados do Storefront em <strong>4 peças plugáveis</strong> registradas em <code>packages/apps/armazem-store/package.json</code>: <strong>Actions (Sagas)</strong>, <strong>Endpoints</strong>, <strong>Selectors</strong> e <strong>Subscribers</strong>, além do mecanismo de <strong>Aliases (<code>occ.aliases</code>)</strong> para sobrescrever módulos nativos sem tocar em <code>node_modules</code>.</p>
</div>

---

<span class="anchor-h2" id="ecom2-mod2-1"></span>
## 1. Módulo 2.1 — Arquitetura Redux e Normalização de Estado (`#ecom2-mod2-1`)

### Etapa 1 — Conceito Direto ao Ponto & Problema Real de E-commerce

#### Por que Estado Aninhado (Denormalizado) Quebra Vitrines, Favoritos e Carrinho?
Em um grande e-commerce como o Armazém Paraíba, a mesma entidade de produto — por exemplo, a **Geladeira Brastemp Frost Free Duplex 375L (`prod101`)** e suas variantes (`sku101_110v`, `sku101_220v`) — aparece simultaneamente em **cinco regiões distintas da interface**:
1. Vitrine principal / Carrossel de ofertas da Home;
2. Página de Detalhe do Produto (PDP);
3. Drawer lateral de **Lista de Favoritos (Wishlist)**;
4. Mini-Cart (Sacola de compras no cabeçalho);
5. Barra inferior de *"Produtos Vistos Recentemente"*.

Quando uma aplicação armazena o estado de forma **denormalizada (aninhada)** — isto é, cada vitrine e cada item da lista de favoritos guarda sua própria cópia profunda do objeto JSON do produto e de seus SKUs — surge um bug clássico de produção:
- O cliente abre a PDP da Geladeira e uma chamada de tempo real (ou cotação de estoque regional) descobre que o SKU `sku101_220v` acabou de esgotar (`inStock: false`) ou entrou em promoção relâmpago (`salePrice: 2799.00`).
- Se apenas o objeto dentro do estado da PDP for atualizado, o **Drawer de Favoritos** e o **Card da Vitrine** continuarão exibindo *"Em Estoque"* com o preço antigo de `R$ 2.999,00`, induzindo o cliente a tentar comprar um item indisponível.

#### A Store Redux Normalizada como um Banco Relacional em Memória
No **Oracle OSF**, a Store Redux única é modelada exatamente como um banco de dados relacional normalizado em memória RAM:
- **`catalogRepository` (`products`, `skus`, `categories`):** Cada entidade vive em uma única tabela indexada por sua chave primária (`byId`). O objeto `products['prod101']` **não** contém os objetos completos dos SKUs aninhados; ele armazena apenas um array de chaves estrangeiras: `childSKUs: ['sku101_110v', 'sku101_220v']`.
- **`myRepository` (`wishlist`, `shipping`, `authOtp`):** Extensões customizadas da loja. A lista de favoritos (`myRepository.wishlist`) guarda apenas `{ byProductId, allProductIds }`.
- **Atualização Atômica em $O(1)$:** Quando o preço ou estoque de `sku101_220v` muda, o reducer atualiza **um único nó** (`state.catalogRepository.skus['sku101_220v']`). Automaticamente, a PDP, a Vitrine, os Favoritos e o Mini-Cart passam a refletir o novo valor no mesmo ciclo de renderização!

---

### Etapa 2 — Código de Produção, Armadilhas & Tabela Comparativa

#### Exemplo de Produção: Formato Canônico da Store Normalizada OSF, Normalizador e Reducers Puros

```javascript
// ecommerce-lab/storefront/src/state/normalizers/catalogNormalizer.js

/**
 * Transforma um payload bruto aninhado da API/SSR em tabelas normalizadas indexadas por ID.
 * Garante Fonte Única da Verdade (Single Source of Truth) para Produtos e SKUs.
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
      // Substitui objetos pesados de SKU por referências leves de ID (Foreign Keys)
      childSKUs: skuIds,
    };
  }

  return { productsById, skusById };
}
```

```javascript
// ecommerce-lab/storefront/src/state/reducers/storeReducers.js
import { normalizeCatalogPayload } from '../normalizers/catalogNormalizer';

export const CATALOG_UPSERT_ENTITIES = 'CATALOG_UPSERT_ENTITIES';
export const SKU_STOCK_PRICE_UPDATED = 'SKU_STOCK_PRICE_UPDATED';
export const WISHLIST_TOGGLE_PRODUCT = 'WISHLIST_TOGGLE_PRODUCT';
export const WISHLIST_HYDRATE_FROM_SERVER = 'WISHLIST_HYDRATE_FROM_SERVER';

export const initialCatalogState = {
  products: {
    prod101: {
      id: 'prod101',
      displayName: 'Geladeira Brastemp Frost Free Duplex 375L',
      brand: 'Brastemp',
      route: '/produto/geladeira-brastemp-375l/prod101',
      childSKUs: ['sku101_110v', 'sku101_220v'],
      parentCategories: ['cat_eletro', 'cat_geladeiras'],
      primaryFullImageURL: 'https://img.armazem.local/prod101-front.jpg',
    },
  },
  skus: {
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
};

/**
 * Reducer Puro do Repositório de Catálogo (catalogRepository)
 */
export function catalogRepositoryReducer(state = initialCatalogState, action) {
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

      // Atualização imutável cirúrgica: cria nova referência apenas para state, state.skus e state.skus[skuId]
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

/**
 * Reducer Puro da Lista de Favoritos Normalizada (myRepository.wishlist)
 */
export function wishlistReducer(
  state = { byProductId: {}, allProductIds: [], syncStatus: 'IDLE' },
  action
) {
  switch (action.type) {
    case WISHLIST_TOGGLE_PRODUCT: {
      const { productId, preferredSkuId, timestamp } = action.payload;
      const alreadyExists = Boolean(state.byProductId[productId]);

      if (alreadyExists) {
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
            addedAt: timestamp, // Recebido no payload da action para manter o reducer 100% puro!
          },
        },
        allProductIds: [...state.allProductIds, productId],
      };
    }

    case WISHLIST_HYDRATE_FROM_SERVER: {
      const items = action.payload?.items || [];
      const byProductId = {};
      const allProductIds = [];

      for (const item of items) {
        if (!item?.productId || byProductId[item.productId]) continue;
        byProductId[item.productId] = item;
        allProductIds.push(item.productId);
      }

      return {
        ...state,
        byProductId,
        allProductIds,
        syncStatus: 'SYNCED',
      };
    }

    default:
      return state;
  }
}
```

<div class="callout-alerta">
<p><strong>Armadilhas de Produção (Pitfalls) — Módulo 2.1:</strong></p>
<ul>
  <li><strong>Pitfall 1 — Mutação Rasa (Shallow Mutation) dentro do Reducer:</strong> Fazer <code>state.skus[skuId].salePrice = 2599; return { ...state };</code> altera o objeto interno por referência sem criar um novo mapa <code>state.skus</code>. Como o Redux e o <code>reselect</code> verificam igualdade estrita de referência (<code>prevState.skus === nextState.skus</code>), a UI <strong>ignora a mudança</strong> e não atualiza o preço na tela!</li>
  <li><strong>Pitfall 2 — Desincronia entre <code>byProductId</code> e <code>allProductIds</code>:</strong> Inserir um ID em <code>allProductIds</code> via <code>[...state.allProductIds, productId]</code> sem checar se <code>state.byProductId[productId]</code> já existe gera chaves duplicadas no array, disparando warnings de reconciliação (<code>Encountered two children with the same key</code>) e itens duplicados no Drawer de Favoritos.</li>
  <li><strong>Pitfall 3 — Efeitos Colaterais e Impureza dentro do Reducer:</strong> Chamar <code>Date.now()</code>, <code>Math.random()</code> ou <code>localStorage.setItem()</code> dentro do corpo de um reducer viola a pureza determinística do Redux, quebrando testes de snapshot, time-travel debugging e hidratação SSR. Gere timestamps no Action Creator/Saga e persista efeitos em Sagas ou Subscribers.</li>
</ul>
</div>

#### Tabela Comparativa: Estado Aninhado (Denormalizado) vs. Estado Normalizado (Padrão OSF)

| Critério | Estado Aninhado (Denormalizado) | Estado Normalizado (`byId` + `allIds` — Padrão OSF) |
| :--- | :--- | :--- |
| **Estrutura de Dados** | Objetos de produto e SKUs duplicados dentro de vitrines, favoritos e sacola | Tabelas únicas `catalogRepository.products` e `skus`; listas guardam apenas IDs |
| **Custo de Atualização de Preço/Estoque** | $O(N \times M)$ — precisa varrer todas as listas e vitrines para achar o SKU | **$O(1)$** — atualiza `state.catalogRepository.skus[skuId]` em um único ponto |
| **Consistência Visual** | **Frágil:** PDP mostra *"Sem estoque"*, mas Favoritos mostra *"Em estoque"* | **100% Consistente:** Todas as regiões da tela leem o mesmo ponteiro de SKU |
| **Re-renderização no React** | Atualiza o array inteiro da vitrine, re-renderizando todos os 24 cards | Atualiza apenas o SKU afetado; os outros 23 cards permanecem intactos |
| **Tamanho do Payload no SSR (`__INITIAL_STATE__`)** | Inflado (repete descrições e URLs de imagens do mesmo produto várias vezes) | **Compacto:** Cada produto/SKU é serializado uma única vez no HTML do SSR |

---

### Etapa 3 — Entrega Contínua no Monorepo (`ecommerce-lab/storefront/`)

- **Diretório da Entrega:** `ecommerce-lab/storefront/src/state/normalizers/catalogNormalizer.js` e `src/state/reducers/storeReducers.js`.
- **O que construir:**
  1. Migrar o catálogo de produtos (`prod101`, `prod202`) e a lista de favoritos do Módulo 1 para uma Store Redux normalizada com `catalogRepository` (`products`, `skus`, `categories`) e `myRepository` (`wishlist`, `shipping`, `authOtp`).
  2. Garantir que a adição/remoção de favoritos armazene exclusivamente `{ productId, preferredSkuId, addedAt }` indexado por ID.

---

<span class="anchor-h2" id="ecom2-mod2-2"></span>
## 2. Módulo 2.2 — Selectors e Memoização com Reselect (`#ecom2-mod2-2`)

### Etapa 1 — Conceito Direto ao Ponto & Problema Real de E-commerce

#### Por que Derivar Dados Sem Memoização Trava o Storefront?
Com a Store Redux normalizada, os componentes React não leem objetos prontos; eles precisam **cruzar (fazer *join*) e derivar dados** de múltiplas tabelas:
- Cruzar `catalogRepository.products[id]` + `catalogRepository.skus[skuId]` + `priceListGroupRepository` para calcular o preço efetivo, o percentual de desconto e o parcelamento;
- Cruzar `myRepository.shipping.postalCode` + `myRepository.stores` para listar as lojas físicas com estoque para **Retirada Rápida (Pickup in Store)**;
- Cruzar `myRepository.reviews` para calcular a distribuição percentual de estrelas (5 estrelas a 1 estrela).

Se um desenvolvedor escrever uma função seletora comum dentro do `useSelector` que retorna um novo objeto ou chama `.map()` / `.filter()`:
```javascript
// ANTI-PADRÃO DE PERFORMANCE:
const wishlistProducts = useSelector((state) =>
  state.myRepository.wishlist.allProductIds.map((id) => state.catalogRepository.products[id])
);
```
**O que acontece em produção?**
No Redux, **toda vez que qualquer action é despachada na aplicação** (por exemplo, o cliente digitou um dígito no campo de OTP ou o scroll disparou telemetria), todos os `useSelector` montados na tela são executados. Como `.map()` cria uma **nova referência de Array (`[] !== []`)** a cada execução, o `useSelector` conclui que o dado mudou e **força o componente a re-renderizar inutilmente**!

#### Como o `createSelector` (Reselect) Resolve o Problema no Repositório Real (`src/plugins/selectors/`)
A biblioteca **Reselect** (`createSelector`) divide a leitura em duas fases:
1. **Input Selectors:** Funções ultrarrápidas que apenas retornam referências diretas da Store (ex.: `state => state.catalogRepository.skus`).
2. **Result Function (Combiner):** Só é executada se **algum dos valores retornados pelos Input Selectors mudou de referência (`prevInput !== nextInput`)**. Se nenhuma fatia relevante mudou, o `createSelector` não recalcula nada e retorna **exatamente a mesma referência de objeto/array anterior**, bloqueando re-renders desnecessários no React!

No repositório real (`packages/apps/armazem-store/src/plugins/selectors/`), quatro selectors sustentam a PDP e o cabeçalho da loja:
- `user-postal-code`: Resolve o CEP ativo do usuário (priorizando o CEP digitado na sessão e fazendo fallback para o endereço padrão do perfil autenticado);
- `price-group`: Deriva preço de lista, preço promocional, desconto e parcelamento do SKU sob a tabela de preço ativa;
- `stores-selector`: Filtra e ordena por distância as lojas físicas disponíveis para retirada no CEP atual que possuem saldo do SKU;
- `product-reviews-selector`: Deriva nota média, contagem total e barras percentuais de 1 a 5 estrelas sem duplicar dados na store.

---

### Etapa 2 — Código de Produção, Armadilhas & Tabela Comparativa

#### Exemplo de Produção: Os 4 Selectors Reais de `src/plugins/selectors/` + Selector de Favoritos (Join Normalizado)

```javascript
// ecommerce-lab/storefront/src/plugins/selectors/index.js
import { createSelector } from 'reselect';

// ============================================================================
// 1. user-postal-code (src/plugins/selectors/user-postal-code.js)
// ============================================================================
const selectSessionPostalCode = (state) => state.myRepository?.shipping?.postalCode;
const selectProfileDefaultAddressId = (state) => state.profileRepository?.defaultShippingAddressId;
const selectProfileAddressesMap = (state) => state.profileRepository?.shippingAddresses || {};

export const getUserPostalCode = createSelector(
  [selectSessionPostalCode, selectProfileDefaultAddressId, selectProfileAddressesMap],
  (sessionCep, defaultAddrId, addressesMap) => {
    const profileCep = defaultAddrId ? addressesMap[defaultAddrId]?.postalCode : null;
    const rawCep = sessionCep || profileCep || '';
    const digits = String(rawCep).replace(/\D/g, '');
    return digits.length === 8 ? digits : null;
  }
);

// ============================================================================
// 2. price-group (src/plugins/selectors/price-group.js)
// Usa Selector Factory (makeGetProductActivePricing) para suportar múltiplos cards sem destruir o cache!
// ============================================================================
const selectProductsMap = (state) => state.catalogRepository?.products || {};
const selectSkusMap = (state) => state.catalogRepository?.skus || {};
const selectActivePriceGroup = (state) =>
  state.priceListGroupRepository?.activePriceGroup || { currency: 'BRL', maxInstallments: 10 };

export const makeGetProductActivePricing = () =>
  createSelector(
    [
      selectProductsMap,
      selectSkusMap,
      selectActivePriceGroup,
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

      const maxInstallments = Math.min(
        priceGroup.maxInstallments || 10,
        Math.max(1, Math.floor(effectivePrice / 50))
      );
      const installmentValue = Number((effectivePrice / maxInstallments).toFixed(2));

      return {
        productId,
        skuId: resolvedSkuId,
        currency: priceGroup.currency || 'BRL',
        listPrice,
        salePrice,
        effectivePrice,
        pixPrice: Number((effectivePrice * 0.95).toFixed(2)),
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
// ============================================================================
const selectStoresByPostalCodeMap = (state) => state.myRepository?.stores?.byPostalCode || {};

export const getAvailablePickupStores = createSelector(
  [selectStoresByPostalCodeMap, getUserPostalCode, (_, skuId) => skuId],
  (storesByCep, activeCep, skuId) => {
    if (!activeCep || !Array.isArray(storesByCep[activeCep])) return [];

    return storesByCep[activeCep]
      .filter((store) => store.isActive && (!skuId || (store.stockBySku?.[skuId] ?? 0) > 0))
      .sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999));
  }
);

// ============================================================================
// 4. product-reviews-selector (src/plugins/selectors/product-reviews-selector.js)
// ============================================================================
const selectReviewsByProductMap = (state) => state.myRepository?.reviews?.byProductId || {};

export const getProductReviewsSummary = createSelector(
  [selectReviewsByProductMap, (_, productId) => productId],
  (reviewsByProduct, productId) => {
    const entry = reviewsByProduct[productId];
    if (!entry || !entry.totalCount) {
      return {
        productId,
        averageRating: 0,
        totalCount: 0,
        distributionPercent: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
        items: [],
      };
    }

    const total = entry.totalCount;
    const stars = entry.starsCount || {};
    return {
      productId,
      averageRating: Number(entry.averageRating || 0),
      totalCount: total,
      distributionPercent: {
        5: Math.round(((stars[5] || 0) / total) * 100),
        4: Math.round(((stars[4] || 0) / total) * 100),
        3: Math.round(((stars[3] || 0) / total) * 100),
        2: Math.round(((stars[2] || 0) / total) * 100),
        1: Math.round(((stars[1] || 0) / total) * 100),
      },
      items: entry.items || [],
    };
  }
);

// ============================================================================
// 5. wishlist-selector (Join Relacional entre myRepository.wishlist e catalogRepository)
// ============================================================================
const selectWishlistIds = (state) => state.myRepository?.wishlist?.allProductIds || [];
const selectWishlistById = (state) => state.myRepository?.wishlist?.byProductId || {};

export const getPopulatedWishlistItems = createSelector(
  [selectWishlistIds, selectWishlistById, selectProductsMap, selectSkusMap],
  (allIds, wishlistById, productsMap, skusMap) => {
    return allIds
      .map((productId) => {
        const meta = wishlistById[productId];
        const product = productsMap[productId];
        if (!meta || !product) return null;

        const skuId = meta.preferredSkuId || product.childSKUs?.[0];
        const sku = skusMap[skuId] || null;

        return {
          productId,
          displayName: product.displayName,
          primaryFullImageURL: product.primaryFullImageURL,
          skuId,
          skuDisplayName: sku ? `${sku.color || ''} ${sku.voltage || ''}`.trim() : '',
          effectivePrice: sku ? sku.salePrice ?? sku.listPrice : 0,
          inStock: Boolean(sku?.inStock),
          addedAt: meta.addedAt,
        };
      })
      .filter(Boolean);
  }
);
```

<div class="callout-alerta">
<p><strong>Armadilhas de Produção (Pitfalls) — Módulo 2.2:</strong></p>
<ul>
  <li><strong>Pitfall 1 — Cache Thrashing ao compartilhar um único selector parametrizado entre 20 Cards de Vitrine:</strong> Um selector criado com <code>createSelector</code> tem memória de cache de <strong>tamanho 1</strong> (lembra apenas da última tupla de argumentos). Se 20 instâncias de <code>&lt;ProductCard productId={id} /&gt;</code> chamarem a mesma instância global <code>getProductPricing(state, productId)</code> no mesmo render, o Card 2 invalida o cache do Card 1, o Card 3 invalida o do Card 2 e a taxa de acerto do cache cai para <strong>0%</strong>! Em componentes repetidos em lista, crie uma <em>Selector Factory</em> (<code>makeGetProductActivePricing</code>) e instancie uma por componente com <code>useMemo(() =&gt; makeGetProductActivePricing(), [])</code>.</li>
  <li><strong>Pitfall 2 — Transformar dados dentro do Input Selector:</strong> Nunca escreva um Input Selector como <code>(state) =&gt; Object.values(state.catalogRepository.products)</code>. Como <code>Object.values()</code> aloca um novo array a cada chamada, o Reselect achará que o input mudou em 100% das vezes e re-executará a Result Function sempre. Os Input Selectors devem apenas retornar ponteiros diretos da store.</li>
  <li><strong>Pitfall 3 — Retornar fallback literal novo fora da Result Function:</strong> Mesmo no Input Selector, evite criar um novo objeto inline sem necessidade se ele for comparado diretamente; prefira constantes congeladas no escopo do módulo (<code>const EMPTY_MAP = Object.freeze({});</code>).</li>
</ul>
</div>

#### Tabela Comparativa: Leitura Direta no `useSelector` vs. `createSelector` Global vs. Selector Factory

| Padrão de Selector | Tamanho do Cache | Re-render em Actions Não Relacionadas | Comportamento em Lista de 24 Cards (`productId` dinâmico) | Quando Utilizar no Storefront |
| :--- | :--- | :--- | :--- | :--- |
| **`useSelector(s => s.ids.map(...))` sem Reselect** | **0 (Sem Cache)** | **Sim (Sempre):** Cria nova referência em toda action global | Re-renderiza todos os 24 cards a cada clique ou digitação na página | **Nunca** (Proibido para objetos/arrays derivados) |
| **`createSelector` Global Singleton** | **1 (Última chamada)** | **Não:** Preserva referência se as fatias lidas não mudaram | **Cache Thrashing (0% hit):** Cada card invalida o cache do card anterior | Dados únicos da página: `getUserPostalCode`, `getPopulatedWishlistItems`, PDP ativa |
| **Selector Factory (`makeGetProductActivePricing`)** | **1 por Instância de Componente** | **Não:** Cada card mantém seu próprio cache isolado | **100% Cache Hit:** Só recalcula o card cujo SKU realmente mudou de preço/estoque | Componentes renderizados múltiplas vezes com props distintas (Cards de Vitrine/Busca) |

---

### Etapa 3 — Entrega Contínua no Monorepo (`ecommerce-lab/storefront/`)

- **Diretório da Entrega:** `ecommerce-lab/storefront/src/plugins/selectors/` (`user-postal-code.js`, `price-group.js`, `stores-selector.js`, `product-reviews-selector.js` e `wishlist-selector.js`).
- **O que construir:**
  1. Implementar os 4 selectors reais do repositório `armazem-store` e o selector de join da lista de favoritos (`getPopulatedWishlistItems`).
  2. Conectar a Mini-PDP e o Drawer de Favoritos aos selectors memoizados, validando que digitar no formulário de login OTP não dispara re-renderização nos componentes de preço, lojas ou favoritos.

---

<span class="anchor-h2" id="ecom2-mod2-3"></span>
## 3. Módulo 2.3 — Assincronismo com Generators e Redux-Saga (`#ecom2-mod2-3`)

### Etapa 1 — Conceito Direto ao Ponto & Problema Real de E-commerce

#### Por que Generators (`function*` e `yield`) e Redux-Saga em Vez de Thunks Imperativos?
Em fluxos transacionais complexos de e-commerce — como o **Login via OTP Multicanal** (`precheck` $\rightarrow$ `buscar canais` $\rightarrow$ `solicitar código` $\rightarrow$ `validar código` $\rightarrow$ `sincronizar favoritos`) ou a **Cotação de Frete com Timeout e Cancelamento** — funções `async/await` espalhadas em *thunks* ou `useEffect` sofrem de três limitações estruturais:
1. **Falta de Cancelamento Cooperativo Declarativo:** Uma Promise comum não possui semântica nativa de cancelamento encadeado quando uma nova action do mesmo tipo é disparada (ex.: o cliente clicou em *"Enviar OTP por SMS"* e 300ms depois trocou para *"Enviar OTP por WhatsApp"*).
2. **Dificuldade de Competição (`race`) e Paralelismo Controlado (`all`):** Implementar um timeout global de 4 segundos que aborta automaticamente a chamada HTTP perdedora exige código boilerplate propenso a vazamentos de timers.
3. **Baixa Testabilidade Unitária:** Testar uma função `async` obriga a mockar `global.fetch` ou módulos inteiros.

#### Como Funcionam os Generators (`function*`) e os Effects do Redux-Saga
Uma função geradora (`function* minhaSaga()`) **não executa chamadas HTTP por conta própria**. A cada comando `yield call(fn, arg)` ou `yield put(action)`, o generator **pausa sua execução** e devolve para o middleware do Redux-Saga um **objeto JavaScript puro descritivo (Effect)**:
- `yield call(apiFn, payload)` $\rightarrow$ retorna `{ '@@redux-saga/IO': true, type: 'CALL', payload: { fn: apiFn, args: [payload] } }`.
- O middleware do Redux-Saga lê esse descritor, executa a função real, aguarda a Promise resolver e injeta o resultado de volta no generator através de `gen.next(resultado)` (ou injeta o erro via `gen.throw(erro)`, caindo no `catch` da saga!).
- Se o watcher estiver usando **`takeLatest(ACTION, workerSaga)`** e uma segunda `ACTION` chegar enquanto a primeira ainda está pausada no `yield call(...)`, o Redux-Saga invoca **`gen.return()`** no generator anterior! Isso faz a execução saltar **diretamente para o bloco `finally { if (yield cancelled()) { ... } }`** da saga anterior, permitindo abortar o `AbortController` do socket HTTP imediatamente!

---

### Etapa 2 — Código de Produção, Armadilhas & Tabela Comparativa

#### Exemplo de Produção: Saga de Cotação de Frete com `takeLatest`, `race` (Timeout de 4s), `cancelled()` e `AbortController`

```javascript
// ecommerce-lab/storefront/src/state/sagas/shippingSaga.js
import { call, put, select, takeLatest, cancelled, race, delay } from 'redux-saga/effects';
import { getUserPostalCode } from '../../plugins/selectors';
import { createArmazemApiRequest } from '../../core/api/createArmazemApiRequest';

export const SHIPPING_QUOTE_REQUESTED = 'SHIPPING_QUOTE_REQUESTED';
export const SHIPPING_QUOTE_SUCCEEDED = 'SHIPPING_QUOTE_SUCCEEDED';
export const SHIPPING_QUOTE_FAILED = 'SHIPPING_QUOTE_FAILED';
export const SHIPPING_QUOTE_CANCELLED = 'SHIPPING_QUOTE_CANCELLED';

/**
 * Executor HTTP que consome o descritor gerado por createArmazemApiRequest
 */
export async function executeArmazemFetch(reqConfig) {
  const response = await fetch(reqConfig.url, {
    method: reqConfig.method,
    headers: reqConfig.headers,
    body: reqConfig.body,
    signal: reqConfig.signal,
  });

  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(body.detail || `Erro HTTP ${response.status}`);
    err.status = response.status;
    throw err;
  }
  return body;
}

/**
 * Worker Saga de Frete:
 * - Lê o CEP da Store via `select(getUserPostalCode)` caso não venha explícito no payload
 * - Disputa `race` entre a chamada HTTP e um timeout de 4000ms
 * - Cancela o socket de rede via AbortController no bloco `finally` se abortado por `takeLatest`
 */
export function* calculateShippingWorkerSaga(action) {
  const { productId, skuId, cep: explicitCep } = action.payload;
  const controller = new AbortController();

  try {
    const storeCep = yield select(getUserPostalCode);
    const cleanCep = String(explicitCep || storeCep || '').replace(/\D/g, '');

    if (!productId || !skuId || cleanCep.length !== 8) {
      return;
    }

    const quoteKey = `${productId}:${skuId}:${cleanCep}`;
    const requestDescriptor = createArmazemApiRequest({
      method: 'POST',
      route: '/integracao/frete',
      body: {
        cep: cleanCep,
        produtos: [{ productId, skuId, quantidade: 1 }],
      },
      signal: controller.signal,
    });

    // Competição declarativa: Chamada HTTP vs. Timeout de 4 segundos
    const { response, timeout } = yield race({
      response: call(executeArmazemFetch, requestDescriptor),
      timeout: delay(4000),
    });

    if (timeout) {
      controller.abort();
      throw new Error('As transportadoras demoraram muito para responder. Tente novamente.');
    }

    yield put({
      type: SHIPPING_QUOTE_SUCCEEDED,
      payload: {
        quoteKey,
        ownerProductId: productId,
        skuId,
        cep: cleanCep,
        options: response.opcoes || [],
        cacheHit: Boolean(response.cache_hit),
      },
    });
  } catch (error) {
    yield put({
      type: SHIPPING_QUOTE_FAILED,
      payload: {
        productId,
        skuId,
        message: error.message || 'Não foi possível calcular o frete.',
      },
    });
  } finally {
    // Quando takeLatest cancela esta task porque uma nova cotação começou,
    // a execução NÃO passa pelo catch — ela vem direto para o finally!
    if (yield cancelled()) {
      controller.abort();
      yield put({
        type: SHIPPING_QUOTE_CANCELLED,
        payload: { productId, skuId },
      });
    }
  }
}

export function* watchShippingSagas() {
  yield takeLatest(SHIPPING_QUOTE_REQUESTED, calculateShippingWorkerSaga);
}
```

<div class="callout-alerta">
<p><strong>Armadilhas de Produção (Pitfalls) — Módulo 2.3:</strong></p>
<ul>
  <li><strong>Pitfall 1 — Achar que o cancelamento do <code>takeLatest</code> cai no bloco <code>catch (error)</code>:</strong> Quando o Redux-Saga cancela uma task em andamento, ele chama <code>generator.return()</code> na VM JavaScript, o que <strong>pula o bloco <code>catch</code></strong> e executa diretamente o bloco <code>finally</code>! Se você colocar a limpeza ou o <code>controller.abort()</code> apenas no <code>catch</code>, a requisição HTTP antiga continuará rodando em background. Sempre use <code>finally { if (yield cancelled()) { ... } }</code>.</li>
  <li><strong>Pitfall 2 — Invocar a função da API diretamente no <code>yield</code> (<code>yield executeArmazemFetch(req)</code> em vez de <code>yield call(executeArmazemFetch, req)</code>):</strong> Chamar <code>executeArmazemFetch(req)</code> diretamente executa a Promise na hora e entrega uma Promise bruta ao <code>yield</code>. Isso destrói a testabilidade declarativa da saga, pois <code>gen.next().value</code> deixa de ser um objeto descritor <code>CALL</code> comparável com <code>expect(gen.next().value).toEqual(call(...))</code>.</li>
  <li><strong>Pitfall 3 — Usar <code>takeEvery</code> em ações de mutação de estado de tela (Busca, Frete, Solicitação de OTP):</strong> Com <code>takeEvery</code>, se o usuário clicar 3 vezes seguidas em <em>"Enviar código OTP"</em> ou trocar de variante rapidamente, as 3 tasks rodam em paralelo e a resposta mais lenta sobrescreve a mais recente. Para leitura/transação de UI, use <code>takeLatest</code> (ou <code>takeLeading</code> no botão de pagamento final).</li>
</ul>
</div>

#### Tabela Comparativa: Effects de Concorrência e Orquestração do Redux-Saga

| Effect (`redux-saga/effects`) | Comportamento com Requisições Concorrentes | Cancelamento Automático? | Caso de Uso Real no Storefront Armazém Paraíba |
| :--- | :--- | :--- | :--- |
| **`takeLatest(pattern, saga)`** | Cancela a task anterior imediatamente e inicia apenas a mais recente | **Sim** (aciona `finally` + `yield cancelled()` na anterior) | Cálculo de frete na troca de SKU, escolha de canal OTP (WhatsApp/SMS), autocompletar de busca |
| **`takeEvery(pattern, saga)`** | Executa todas as tasks paralelamente sem cancelar nenhuma | **Não** | Disparo de logs independentes de telemetria/analytics (`GA4_EVENT_TRACKED`) |
| **`takeLeading(pattern, saga)`** | Mantém a 1ª task rodando e **ignora** todas as novas até a 1ª terminar | **Não** (descarta cliques extras) | Submissão final de pedido no Checkout para impedir cobrança duplicada por duplo clique |
| **`race({ res: call(...), timeout: delay(4000) })`** | Executa os efeitos em paralelo até o primeiro vencer | **Sim** (cancela todos os efeitos perdedores) | Garantir SLA máximo de espera em chamadas a transportadoras ou gateways externos |
| **`all([call(fn1), call(fn2)])`** | Aguarda todos os efeitos completarem em paralelo (ou falha se um falhar) | **Sim** (se um falhar, cancela os demais pendentes) | Carregar simultaneamente dados de Produto, Avaliações e Lojas no boot da página |

---

### Etapa 3 — Entrega Contínua no Monorepo (`ecommerce-lab/storefront/`)

- **Diretório da Entrega:** `ecommerce-lab/storefront/src/state/sagas/shippingSaga.js`.
- **O que construir:**
  1. Configurar o middleware `createSagaMiddleware()` na Store Redux do `storefront/`.
  2. Migrar a chamada de frete da Mini-PDP para a saga `calculateShippingWorkerSaga` utilizando `takeLatest`, `select(getUserPostalCode)`, `race` com timeout de 4 segundos e cancelamento real via `AbortController` no bloco `finally`.

---

<span class="anchor-h2" id="ecom2-mod2-4"></span>
## 4. Módulo 2.4 — Fluxo de Plugins do OSF: Actions → Endpoints → Store (`#ecom2-mod2-4`)

### Etapa 1 — Conceito Direto ao Ponto & Problema Real de E-commerce

#### Como o Oracle CX Commerce (OSF) Padroniza Integrações e Extensões de Loja
Em uma equipe com dezenas de engenheiros atuando no mesmo Storefront (`packages/apps/armazem-store`), permitir que cada componente React faça chamadas `fetch()` ad-hoc com URLs hardcoded e despache actions arbitrárias gera caos arquitetural e falhas graves de segurança (como expor tokens internos ou URLs privadas de microsserviços no bundle JavaScript do cliente).

Por isso, o **Oracle OSF** impõe uma arquitetura modular orientada a plugins:
1. **Actions (`src/plugins/actions/`):** Sagas registradas que orquestram o fluxo de negócio e acionam Endpoints.
2. **Endpoints (`src/plugins/endpoints/`):** Módulos declarativos (como `get-shipping-options/index.js`, `request-otp/index.js`, `validate-otp/index.js`) que implementam dois métodos padronizados:
   - `getRequest(payload, state)`: Recebe o payload da action e o estado atual da store, e retorna a configuração da requisição HTTP construída pelo cliente de proxy **`createArmazemApiRequest`**.
   - `getResponse(response)`: Recebe o objeto HTTP `Response`, trata erros e retorna o **delta de estado** (ex.: `{ myRepository: { authOtp: { ... } } }`) que o reducer central do OSF mescla automaticamente na Store!
3. **Proxy de Integração (`createArmazemApiRequest` $\rightarrow$ `armazem-api/index.js`):** O navegador nunca conversa diretamente com o cluster Python/Django. Toda chamada para o back-end é encapsulada por `createArmazemApiRequest`, que envia a requisição para o proxy do BFF com dois cabeçalhos obrigatórios:
   - `x-armazem-method`: O verbo HTTP real destinado ao serviço Django (`GET`, `POST`, `PUT`, `DELETE`);
   - `x-armazem-route`: A rota interna do serviço de integração (obrigatoriamente prefixada por `/integracao/*`, como `/integracao/frete`, `/integracao/otp/request`, `/integracao/avaliacoes/prod101`).
   O servidor Node do BFF valida a sessão/origem, anexa o segredo Service-to-Service (`X-Armazem-Proxy-Token`) e o `X-Correlation-ID`, e repassa ao Django (que validará esses cabeçalhos no Middleware que construiremos na Trilha 5!).
4. **Subscribers (`src/plugins/subscribers/`) e `occ.aliases`:**
   - **Subscribers:** Observadores passivos da Store que disparam efeitos colaterais de marketing e segurança (eventos no `window.dataLayer` do Google Tag Manager, device fingerprint do **antifraude Braspag** e persistência de **código de promotor de vendas**) de forma 100% isolada da UI.
   - **`occ.aliases` no `package.json`:** Mapa de redirecionamento de imports do bundler do OSF que permite substituir um widget ou endpoint padrão da Oracle (`@oracle-cx-commerce/...`) por uma versão customizada da loja sem editar arquivos dentro de `node_modules`.

---

### Etapa 2 — Código de Produção, Armadilhas & Tabela Comparativa

#### Exemplo de Produção: `createArmazemApiRequest`, Endpoint OSF (`get-shipping-options/index.js`), Subscriber Blindado e `occ.aliases`

```javascript
// 1. ecommerce-lab/storefront/src/core/api/createArmazemApiRequest.js

/**
 * Construtor oficial de requisições para o Proxy de Integração (armazem-api/index.js).
 * Garante que o browser nunca exponha IPs internos ou tokens Service-to-Service,
 * roteando tudo via cabeçalhos x-armazem-method e x-armazem-route.
 */
export function createArmazemApiRequest({
  method = 'GET',
  route,
  body = undefined,
  query = undefined,
  headers = {},
  signal = undefined,
}) {
  if (!route || typeof route !== 'string' || !route.startsWith('/integracao/')) {
    throw new Error(
      `[createArmazemApiRequest] Rota inválida "${route}". Toda rota do back-end deve iniciar com "/integracao/".`
    );
  }

  const normalizedMethod = method.toUpperCase();
  const queryParams = query
    ? new URLSearchParams(
        Object.entries(query).filter(([, val]) => val !== undefined && val !== null)
      ).toString()
    : '';

  const fullTargetRoute = queryParams ? `${route}?${queryParams}` : route;

  return {
    url: '/ccstorex/custom/v1/armazem/proxy',
    method: 'POST', // O túnel BFF do OSF recebe POST e despacha usando x-armazem-method
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'x-armazem-method': normalizedMethod,
      'x-armazem-route': fullTargetRoute,
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal,
  };
}
```

```javascript
// 2. ecommerce-lab/storefront/src/plugins/endpoints/get-shipping-options/index.js
import { createArmazemApiRequest } from '../../../core/api/createArmazemApiRequest';

/**
 * Endpoint OSF real para cálculo de frete (src/plugins/endpoints/get-shipping-options/index.js)
 */
export default {
  getRequest(payload, state) {
    const fallbackCep = state?.myRepository?.shipping?.postalCode || '';
    const cleanCep = String(payload.cep || fallbackCep).replace(/\D/g, '');

    return createArmazemApiRequest({
      method: 'POST',
      route: '/integracao/frete',
      body: {
        cep: cleanCep,
        produtos: [
          {
            productId: payload.productId,
            skuId: payload.skuId,
            quantidade: payload.quantity || 1,
          },
        ],
      },
      signal: payload.signal,
    });
  },

  async getResponse(response, payload) {
    const json = await response.json().catch(() => ({}));

    if (!response.ok) {
      return {
        myRepository: {
          shipping: {
            loading: false,
            error: json.detail || `Falha ao consultar frete (HTTP ${response.status})`,
          },
        },
      };
    }

    const cleanCep = String(json.cep || payload.cep).replace(/\D/g, '');
    const quoteKey = `${payload.productId}:${payload.skuId}:${cleanCep}`;

    // Delta de estado mesclado pelo OSF na Store Redux
    return {
      myRepository: {
        shipping: {
          postalCode: cleanCep,
          loading: false,
          error: null,
          quotesByKey: {
            [quoteKey]: {
              ownerProductId: payload.productId,
              skuId: payload.skuId,
              cep: cleanCep,
              options: json.opcoes || [],
              cacheHit: Boolean(json.cache_hit),
            },
          },
        },
      },
    };
  },
};
```

```javascript
// 3. ecommerce-lab/storefront/src/plugins/subscribers/store-side-effects-subscriber.js

/**
 * Subscriber de produção (src/plugins/subscribers/):
 * Escuta mudanças de estado para acionar Google Analytics (dataLayer),
 * Antifraude Braspag e persistência de código de promotor sem acoplar à UI.
 */
export function registerStoreSideEffectsSubscriber(store) {
  let prevAuthStep = store.getState()?.myRepository?.authOtp?.step;
  let prevPromoterCode = store.getState()?.myRepository?.promoter?.activeCode;

  return store.subscribe(() => {
    try {
      const state = store.getState();
      const nextAuthStep = state?.myRepository?.authOtp?.step;
      const nextPromoterCode = state?.myRepository?.promoter?.activeCode;

      // Efeito 1: Login OTP autenticado -> Dispara evento GA4 + Vincula sessão no Antifraude Braspag
      if (nextAuthStep !== prevAuthStep) {
        prevAuthStep = nextAuthStep;

        if (nextAuthStep === 'AUTHENTICATED') {
          const authData = state.myRepository.authOtp;
          if (typeof window !== 'undefined') {
            window.dataLayer = window.dataLayer || [];
            window.dataLayer.push({
              event: 'otp_authentication_success',
              auth_channel: authData.selectedChannel,
              transaction_id: authData.transactionId,
            });

            if (typeof window.BraspagAntifraud?.bindUserSession === 'function') {
              window.BraspagAntifraud.bindUserSession({
                transactionId: authData.transactionId,
                identifierHash: authData.identifier,
              });
            }
          }
        }
      }

      // Efeito 2: Código de vendedor/promotor aplicado -> Persiste em sessionStorage para o checkout
      if (nextPromoterCode !== prevPromoterCode) {
        prevPromoterCode = nextPromoterCode;
        if (typeof window !== 'undefined' && nextPromoterCode) {
          window.sessionStorage.setItem('@armazem:promoter_code', nextPromoterCode);
        }
      }
    } catch (err) {
      // ISOLAMENTO DE FALHA: AdBlockers frequentemente bloqueiam scripts de GTM/Antifraude.
      // O catch garante que uma falha externa jamais interrompa o ciclo do Redux!
      console.warn('[OSF Subscriber] Efeito colateral ignorado com segurança:', err);
    }
  });
}
```

```json
// 4. Exemplo de occ.aliases em packages/apps/armazem-store/package.json
{
  "name": "@armazem/armazem-store",
  "version": "1.0.0",
  "occ": {
    "aliases": {
      "@oracle-cx-commerce/react-widgets/product/product-shipping": "src/plugins/components/custom-product-shipping",
      "@oracle-cx-commerce/endpoints/shipping/get-shipping-options": "src/plugins/endpoints/get-shipping-options"
    }
  }
}
```

<div class="callout-alerta">
<p><strong>Armadilhas de Produção (Pitfalls) — Módulo 2.4:</strong></p>
<ul>
  <li><strong>Pitfall 1 — Chamar URLs internas do microsserviço Django diretamente do Browser sem passar por <code>createArmazemApiRequest</code>:</strong> Além de falhar por bloqueio de CORS e Mixed Content, expor o host interno ou a chave <code>ARMAZEM_PROXY_SHARED_SECRET</code> no código JavaScript do navegador permite que atacantes invoquem a API de integração diretamente contornando o BFF.</li>
  <li><strong>Pitfall 2 — Deixar exceções escaparem de um Subscriber (Falha por AdBlocker):</strong> Navegadores com uBlock/Brave ou extensões de privacidade bloqueiam objetos globais como <code>window.BraspagAntifraud</code> ou scripts de pixel. Se o Subscriber não estiver protegido por <code>try / catch</code> e optional chaining (<code>?.</code>), uma exceção lançada dentro de <code>store.subscribe()</code> interrompe a notificação dos demais listeners do React-Redux, congelando a tela do cliente logo após o login!</li>
  <li><strong>Pitfall 3 — Despachar <code>store.dispatch()</code> incondicionalmente dentro de um <code>store.subscribe()</code>:</strong> Se um Subscriber despachar uma action toda vez que a store mudar sem comparar <code>prevSlice !== nextSlice</code>, ele provocará recursão infinita (<code>Maximum call stack size exceeded</code>).</li>
</ul>
</div>

#### Tabela Comparativa: As 5 Peças de Arquitetura do Oracle CX Commerce (OSF)

| Peça Arquitetural OSF | Localização em `armazem-store` | Responsabilidade Única | O que NUNCA deve fazer |
| :--- | :--- | :--- | :--- |
| **1. Actions (Sagas)** | `src/plugins/actions/` | Orquestrar fluxos assíncronos encadeados, aplicar `takeLatest` e invocar Endpoints | Montar URLs brutas de API ou manipular o DOM diretamente |
| **2. Endpoints** | `src/plugins/endpoints/` | Traduzir `(payload, state)` em request via `createArmazemApiRequest` (`getRequest`) e formatar o delta da Store (`getResponse`) | Conter lógica visual ou depender de variáveis globais do browser (`window`) |
| **3. Selectors** | `src/plugins/selectors/` | Derivar e cruzar dados da Store normalizada com memoização (`createSelector`) | Mutar o estado da Store ou disparar chamadas HTTP |
| **4. Subscribers** | `src/plugins/subscribers/` | Observar mudanças de estado para disparar Analytics (GA4), Antifraude (Braspag) e storage de promotor | Lançar exceções não tratadas ou bloquear o fluxo principal de login/compra |
| **5. Aliases (`occ.aliases`)** | `package.json` | Redirecionar em tempo de build imports nativos `@oracle-cx-commerce/*` para código customizado da loja | Editar arquivos diretamente dentro da pasta `node_modules/` |

---

### Etapa 3 — Entrega Contínua no Monorepo (`ecommerce-lab/storefront/`)

- **Diretório da Entrega:** `ecommerce-lab/storefront/src/core/api/createArmazemApiRequest.js`, `src/plugins/endpoints/` e `src/plugins/subscribers/`.
- **O que construir:**
  1. Implementar o cliente `createArmazemApiRequest` injetando `x-armazem-method` e `x-armazem-route`.
  2. Criar os endpoints modulares de frete (`get-shipping-options`) e de OTP (`request-otp`, `validate-otp`) seguindo o contrato `{ getRequest, getResponse }`.
  3. Registrar o Subscriber blindado de telemetria (`dataLayer`) e antifraude.

---

<span class="anchor-h2" id="ecom2-lab"></span>
## 5. Projeto Prático 2: Fluxo Completo de Autenticação OTP (One-Time Password) + Favoritos (`#ecom2-lab`)

### 5.1 Objetivo e Contexto de Engenharia
Implementar em `ecommerce-lab/storefront/` a camada completa de estado global, integração via Proxy OSF e interface reativa para o **Login Sem Senha via OTP (One-Time Password)** integrado à **Lista de Favoritos Normalizada**, espelhando a arquitetura real de `request-otp` e `validate-otp` do Armazém Paraíba.

### 5.2 Máquina de Estados Encadeada do Fluxo OTP + Favoritos
O fluxo deve ser modelado em **4 etapas encadeadas** orquestradas por Redux-Saga (`takeLatest`) + Endpoints OSF (`createArmazemApiRequest`):

```text
[Etapa 1: precheckOTP] (POST /integracao/otp/precheck)
   Recebe CPF ou E-mail -> Valida formato e identifica profileId do cliente
         │
         ▼
[Etapa 2: getOTPProfileChannels] (GET /integracao/otp/channels?profileId=...)
   Encadeado automaticamente após o precheck -> Retorna canais mascarados:
   • WhatsApp: "(86) 9****-1234"
   • SMS:      "(86) 9****-1234"
   • E-mail:   "ed***@gmail.com"
         │
         ▼
[Etapa 3: requestOTP] (POST /integracao/otp/request)
   Cliente escolhe o canal -> Dispara código de 6 dígitos (trata HTTP 429 Rate Limit de 3/min)
         │
         ▼
[Etapa 4: validateOTP] (POST /integracao/otp/validate)
   Valida código de 6 dígitos -> Autentica sessão -> Sincroniza Favoritos da Store normalizada
   -> Subscriber dispara evento no dataLayer e vincula sessão no Antifraude Braspag!
```

### 5.3 Os 2 Requisitos Obrigatórios de Aceite (Definition of Done)
1. **Requisito 1 — Orquestração das 4 Etapas com Redux + Redux-Saga + Endpoints OSF:** Modelar o fluxo `precheckOTP` $\rightarrow$ `getOTPProfileChannels` (WhatsApp/SMS/E-mail) $\rightarrow$ `requestOTP` $\rightarrow$ `validateOTP` passando obrigatoriamente por `createArmazemApiRequest` (`x-armazem-method` e `x-armazem-route`).
2. **Requisito 2 — Cancelamento de Concorrência (`takeLatest`) e Persistência de Favoritos Normalizados:**
   - Se o usuário clicar em *"Enviar por SMS"* e, enquanto a requisição ainda está carregando, clicar em *"Enviar por WhatsApp"*, o `takeLatest` deve cancelar a task do SMS (abortando o `AbortController` no bloco `finally`) para que apenas a transação do WhatsApp prevaleça.
   - Os produtos favoritados antes ou durante a sessão devem permanecer na Store Redux normalizada (`myRepository.wishlist` referenciando `catalogRepository.products` e `skus` por ID) e ser sincronizados automaticamente na conclusão do `validateOTP`.

### 5.4 Implementação Completa Integrada do Projeto Prático 2

```javascript
// 1. ecommerce-lab/storefront/src/plugins/endpoints/otp-endpoints/index.js
import { createArmazemApiRequest } from '../../../core/api/createArmazemApiRequest';

export const precheckOtpEndpoint = {
  getRequest(payload) {
    return createArmazemApiRequest({
      method: 'POST',
      route: '/integracao/otp/precheck',
      body: { identifier: payload.identifier },
      signal: payload.signal,
    });
  },
};

export const getOtpProfileChannelsEndpoint = {
  getRequest(payload) {
    return createArmazemApiRequest({
      method: 'GET',
      route: '/integracao/otp/channels',
      query: { profileId: payload.profileId },
      signal: payload.signal,
    });
  },
};

export const requestOtpEndpoint = {
  getRequest(payload) {
    return createArmazemApiRequest({
      method: 'POST',
      route: '/integracao/otp/request',
      body: {
        identifier: payload.identifier,
        channel: payload.channel, // 'whatsapp' | 'sms' | 'email'
      },
      signal: payload.signal,
    });
  },
};

export const validateOtpEndpoint = {
  getRequest(payload) {
    return createArmazemApiRequest({
      method: 'POST',
      route: '/integracao/otp/validate',
      body: {
        transaction_id: payload.transactionId,
        code: payload.code,
      },
      signal: payload.signal,
    });
  },
};
```

```javascript
// 2. ecommerce-lab/storefront/src/plugins/actions/otpAuthSagas.js
import { call, put, select, takeLatest, cancelled } from 'redux-saga/effects';
import {
  precheckOtpEndpoint,
  getOtpProfileChannelsEndpoint,
  requestOtpEndpoint,
  validateOtpEndpoint,
} from '../endpoints/otp-endpoints';

export const OTP_PRECHECK_TRIGGER = 'OTP_PRECHECK_TRIGGER';
export const OTP_REQUEST_TRIGGER = 'OTP_REQUEST_TRIGGER';
export const OTP_VALIDATE_TRIGGER = 'OTP_VALIDATE_TRIGGER';
export const OTP_RESET_FLOW = 'OTP_RESET_FLOW';
export const OTP_PATCH_STATE = 'OTP_PATCH_STATE';
export const WISHLIST_SYNC_SUCCEEDED = 'WISHLIST_SYNC_SUCCEEDED';

const initialAuthOtpState = {
  step: 'IDLE', // 'IDLE' | 'PRECHECK_LOADING' | 'CHANNELS_READY' | 'SENDING_OTP' | 'AWAITING_CODE' | 'VALIDATING_CODE' | 'AUTHENTICATED' | 'ERROR'
  identifier: '',
  profileId: null,
  availableChannels: [],
  selectedChannel: null,
  transactionId: null,
  maskedTarget: null,
  expiresIn: 0,
  accessToken: null,
  loading: false,
  error: null,
};

export function authOtpReducer(state = initialAuthOtpState, action) {
  switch (action.type) {
    case OTP_PATCH_STATE:
      return { ...state, ...action.payload };
    case OTP_RESET_FLOW:
      return initialAuthOtpState;
    default:
      return state;
  }
}

/**
 * Saga 1 & 2 Encadeadas: precheckOTP -> getOTPProfileChannels
 */
export function* precheckAndFetchChannelsWorker(action, apiExecutor) {
  const { identifier } = action.payload;
  const controller = new AbortController();

  try {
    yield put({
      type: OTP_PATCH_STATE,
      payload: {
        step: 'PRECHECK_LOADING',
        identifier,
        loading: true,
        error: null,
      },
    });

    // Passo 1: Precheck do CPF ou E-mail
    const precheckReq = precheckOtpEndpoint.getRequest({
      identifier,
      signal: controller.signal,
    });
    const precheckData = yield call(apiExecutor, precheckReq);

    // Passo 2: Encadeia automaticamente a busca de canais disponíveis para o profile_id
    const channelsReq = getOtpProfileChannelsEndpoint.getRequest({
      profileId: precheckData.profile_id,
      signal: controller.signal,
    });
    const channelsData = yield call(apiExecutor, channelsReq);

    yield put({
      type: OTP_PATCH_STATE,
      payload: {
        step: 'CHANNELS_READY',
        profileId: precheckData.profile_id,
        availableChannels: channelsData.channels || [],
        loading: false,
        error: null,
      },
    });
  } catch (error) {
    yield put({
      type: OTP_PATCH_STATE,
      payload: {
        step: 'ERROR',
        loading: false,
        error: error.message || 'Não foi possível localizar o cadastro informado.',
      },
    });
  } finally {
    if (yield cancelled()) {
      controller.abort();
    }
  }
}

/**
 * Saga 3: requestOTP (Envia o token de 6 dígitos pelo canal escolhido: WhatsApp, SMS ou E-mail)
 */
export function* requestOtpWorker(action, apiExecutor) {
  const { channel } = action.payload;
  const controller = new AbortController();

  try {
    const identifier = yield select((state) => state.myRepository?.authOtp?.identifier);

    yield put({
      type: OTP_PATCH_STATE,
      payload: {
        step: 'SENDING_OTP',
        selectedChannel: channel,
        loading: true,
        error: null,
      },
    });

    const reqConfig = requestOtpEndpoint.getRequest({
      identifier,
      channel,
      signal: controller.signal,
    });
    const resData = yield call(apiExecutor, reqConfig);

    yield put({
      type: OTP_PATCH_STATE,
      payload: {
        step: 'AWAITING_CODE',
        transactionId: resData.transaction_id,
        maskedTarget: resData.masked_target,
        expiresIn: resData.expires_in || 300,
        loading: false,
        error: null,
      },
    });
  } catch (error) {
    const rateLimited = error.status === 429;
    yield put({
      type: OTP_PATCH_STATE,
      payload: {
        step: 'CHANNELS_READY',
        loading: false,
        error: rateLimited
          ? 'Muitas tentativas seguidas (máx. 3/min). Aguarde 60 segundos antes de solicitar outro código.'
          : error.message || 'Erro ao enviar código de verificação.',
      },
    });
  } finally {
    if (yield cancelled()) {
      // Se o cliente clicou em SMS e trocou rapidamente para WhatsApp, aborta o envio de SMS!
      controller.abort();
    }
  }
}

/**
 * Saga 4: validateOTP + Sincronização Automática da Lista de Favoritos Normalizada
 */
export function* validateOtpWorker(action, apiExecutor) {
  const { code } = action.payload;
  const controller = new AbortController();

  try {
    const transactionId = yield select((state) => state.myRepository?.authOtp?.transactionId);

    yield put({
      type: OTP_PATCH_STATE,
      payload: {
        step: 'VALIDATING_CODE',
        loading: true,
        error: null,
      },
    });

    const reqConfig = validateOtpEndpoint.getRequest({
      transactionId,
      code,
      signal: controller.signal,
    });
    const resData = yield call(apiExecutor, reqConfig);

    yield put({
      type: OTP_PATCH_STATE,
      payload: {
        step: 'AUTHENTICATED',
        accessToken: resData.access_token,
        loading: false,
        error: null,
      },
    });

    // Lê os IDs de produtos favoritados na Store normalizada para sincronizar com a conta logada
    const wishlistProductIds = yield select(
      (state) => state.myRepository?.wishlist?.allProductIds || []
    );

    if (wishlistProductIds.length > 0) {
      yield put({
        type: WISHLIST_SYNC_SUCCEEDED,
        payload: {
          syncedProductIds: wishlistProductIds,
          syncedAt: Date.now(),
        },
      });
    }
  } catch (error) {
    yield put({
      type: OTP_PATCH_STATE,
      payload: {
        step: 'AWAITING_CODE',
        loading: false,
        error: error.message || 'Código OTP inválido ou expirado.',
      },
    });
  } finally {
    if (yield cancelled()) {
      controller.abort();
    }
  }
}

export function* createRootOtpWatcherSaga(apiExecutor) {
  yield takeLatest(OTP_PRECHECK_TRIGGER, precheckAndFetchChannelsWorker, apiExecutor);
  yield takeLatest(OTP_REQUEST_TRIGGER, requestOtpWorker, apiExecutor);
  yield takeLatest(OTP_VALIDATE_TRIGGER, validateOtpWorker, apiExecutor);
}
```

```jsx
// 3. ecommerce-lab/storefront/src/plugins/components/auth/OtpLoginAndWishlistDrawer.jsx
import React, { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  OTP_PRECHECK_TRIGGER,
  OTP_REQUEST_TRIGGER,
  OTP_VALIDATE_TRIGGER,
  OTP_RESET_FLOW,
} from '../../actions/otpAuthSagas';
import { WISHLIST_TOGGLE_PRODUCT } from '../../../state/reducers/storeReducers';
import { getPopulatedWishlistItems } from '../../selectors';

export function OtpLoginAndWishlistDrawer() {
  const dispatch = useDispatch();
  const authOtp = useSelector((state) => state.myRepository.authOtp);
  const wishlistItems = useSelector(getPopulatedWishlistItems);

  const [identifierInput, setIdentifierInput] = useState('');
  const [otpCodeInput, setOtpCodeInput] = useState('');

  const handlePrecheckSubmit = (e) => {
    e.preventDefault();
    if (!identifierInput.trim()) return;
    dispatch({
      type: OTP_PRECHECK_TRIGGER,
      payload: { identifier: identifierInput.trim() },
    });
  };

  const handleSelectChannel = (channelType) => {
    // Mesmo se o usuário clicar em WhatsApp enquanto SMS ainda está carregando,
    // o takeLatest cancela automaticamente a requisição anterior!
    dispatch({
      type: OTP_REQUEST_TRIGGER,
      payload: { channel: channelType },
    });
  };

  const handleValidateSubmit = (e) => {
    e.preventDefault();
    const cleanCode = otpCodeInput.replace(/\D/g, '');
    if (cleanCode.length !== 6) return;
    dispatch({
      type: OTP_VALIDATE_TRIGGER,
      payload: { code: cleanCode },
    });
  };

  return (
    <div className="otp-wishlist-panel">
      <section className="otp-box" aria-label="Autenticação Rápida OTP">
        <h2>Acesso Rápido Sem Senha (OTP)</h2>

        {authOtp.error && (
          <div role="alert" className="otp-box__error">
            {authOtp.error}
          </div>
        )}

        {(authOtp.step === 'IDLE' || authOtp.step === 'PRECHECK_LOADING' || authOtp.step === 'ERROR') && (
          <form onSubmit={handlePrecheckSubmit}>
            <label htmlFor="otp-identifier">CPF ou E-mail:</label>
            <input
              id="otp-identifier"
              type="text"
              value={identifierInput}
              onChange={(e) => setIdentifierInput(e.target.value)}
              placeholder="000.000.000-00 ou email@dominio.com"
              disabled={authOtp.loading}
            />
            <button type="submit" disabled={authOtp.loading || !identifierInput.trim()}>
              {authOtp.loading ? 'Verificando cadastro...' : 'Continuar'}
            </button>
          </form>
        )}

        {(authOtp.step === 'CHANNELS_READY' || authOtp.step === 'SENDING_OTP') && (
          <div className="otp-channels">
            <p>Onde deseja receber seu código de 6 dígitos?</p>
            {authOtp.availableChannels.map((ch) => (
              <button
                key={ch.type}
                type="button"
                onClick={() => handleSelectChannel(ch.type)}
                className={authOtp.selectedChannel === ch.type ? 'channel-btn--active' : 'channel-btn'}
              >
                Enviar por <strong>{ch.label}</strong> ({ch.masked})
              </button>
            ))}
          </div>
        )}

        {(authOtp.step === 'AWAITING_CODE' || authOtp.step === 'VALIDATING_CODE') && (
          <form onSubmit={handleValidateSubmit}>
            <p>
              Código enviado via <strong>{authOtp.selectedChannel}</strong> para{' '}
              <code>{authOtp.maskedTarget}</code> (expira em {authOtp.expiresIn}s).
            </p>
            <input
              type="tel"
              inputMode="numeric"
              maxLength={6}
              value={otpCodeInput}
              onChange={(e) => setOtpCodeInput(e.target.value.replace(/\D/g, ''))}
              placeholder="000000"
              aria-label="Código de 6 dígitos"
            />
            <button type="submit" disabled={authOtp.loading || otpCodeInput.length !== 6}>
              {authOtp.loading ? 'Validando...' : 'Confirmar Código'}
            </button>
          </form>
        )}

        {authOtp.step === 'AUTHENTICATED' && (
          <div className="otp-authenticated" data-testid="otp-auth-success">
            <p>
              Sessão autenticada com sucesso via <strong>{authOtp.selectedChannel}</strong>!
            </p>
            <button type="button" onClick={() => dispatch({ type: OTP_RESET_FLOW })}>
              Sair / Trocar Conta
            </button>
          </div>
        )}
      </section>

      <aside className="wishlist-drawer" aria-label="Meus Favoritos (Store Normalizada)">
        <h3>Meus Favoritos ({wishlistItems.length})</h3>
        {wishlistItems.length === 0 ? (
          <p>Nenhum produto favoritado ainda.</p>
        ) : (
          <ul>
            {wishlistItems.map((item) => (
              <li key={item.productId} className="wishlist-item">
                <div>
                  <strong>{item.displayName}</strong> ({item.skuDisplayName})
                  <span>
                    {' '}
                    — R$ {item.effectivePrice.toFixed(2)}{' '}
                    <em>{item.inStock ? '[Em estoque]' : '[Esgotado]'}</em>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    dispatch({
                      type: WISHLIST_TOGGLE_PRODUCT,
                      payload: {
                        productId: item.productId,
                        preferredSkuId: item.skuId,
                        timestamp: Date.now(),
                      },
                    })
                  }
                >
                  Remover
                </button>
              </li>
            ))}
          </ul>
        )}
      </aside>
    </div>
  );
}
```

<div class="callout-dica">
<p><strong>Checklist de Code Review do Projeto Prático 2:</strong></p>
<ol>
  <li><strong>Prova de Normalização ($O(1)$):</strong> Favorite a Geladeira (<code>prod101</code>, SKU <code>sku101_110v</code>). Em seguida, despache a action <code>SKU_STOCK_PRICE_UPDATED</code> alterando o preço de <code>sku101_110v</code> de R$ 2.999,00 para R$ 2.699,00. Verifique que tanto a Mini-PDP quanto o Drawer de Favoritos atualizam o preço instantaneamente sem precisar despachar nenhuma action na Wishlist.</li>
  <li><strong>Prova de Cancelamento Cooperativo (<code>takeLatest</code>):</strong> Na tela de escolha de canais OTP, clique em <em>"Enviar por SMS"</em> e imediatamente clique em <em>"Enviar por WhatsApp"</em>. Confirme no DevTools que a requisição do SMS foi abortada (status <code>(canceled)</code>) e que <code>authOtp.transactionId</code> pertence exclusivamente ao canal WhatsApp.</li>
  <li><strong>Prova de Roteamento OSF:</strong> Inspecione os headers gerados por <code>createArmazemApiRequest</code> e confirme a presença de <code>x-armazem-method</code> e <code>x-armazem-route: /integracao/otp/...</code> em todas as etapas.</li>
</ol>
</div>

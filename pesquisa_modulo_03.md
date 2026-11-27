# Dossiê de Pesquisa Oficial — Módulo 3 (Trilha 3): SSR, SEO Técnico (JSON-LD), Core Web Vitals & Testes com Jest (Spec-Driven Development)

> **Escopo do Documento:** Pesquisa aprofundada de documentação oficial, assinaturas de API, decisões arquiteturais do repositório `osf/workspace` (**ADRs 001 a 005, ADR 007, ADR 011 e ADR 014** + especificações em `src/core/app/specs/` e `src/core/common/utils/seo/specs/`), padrões de código de produção e armadilhas (*pitfalls*) para os **Módulos 3.1, 3.2, 3.3, 3.4** e o **Projeto Prático 3 (Gerador e Validador SSR de JSON-LD Guiado por `samples/`)**.
> **Destinatário:** Antigravity Professor (insumo técnico para aula e construção contínua no monorepo `ecommerce-lab/storefront/`).

---

## 1. Referências de Documentação Oficial Validadas

| Tecnologia / Padrão | Tópico Oficial | URL de Referência |
| :--- | :--- | :--- |
| **React 18 Server DOM** | `renderToString`, `renderToPipeableStream` (SSR Rendering) | `https://react.dev/reference/react-dom/server` |
| **React 18 Client DOM** | `hydrateRoot` & Suppressing/Fixing Hydration Mismatches | `https://react.dev/reference/react-dom/client/hydrateRoot` |
| **MDN HTTP Headers** | `X-Forwarded-Proto`, `X-Forwarded-Host`, `Forwarded` (Reverse Proxies) | `https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/X-Forwarded-Proto` |
| **Google Search Central** | Product Snippet (`Product`, `Offer`, `AggregateOffer`, `AggregateRating`) | `https://developers.google.com/search/docs/appearance/structured-data/product` |
| **Google Search Central** | Breadcrumb (`BreadcrumbList`, `ListItem`) & `FAQPage` Structured Data | `https://developers.google.com/search/docs/appearance/structured-data/breadcrumb` |
| **Schema.org** | Vocabulário Oficial `Product`, `Offer`, `AggregateOffer`, `WebPage`, `Organization` | `https://schema.org/Product` |
| **web.dev / Chrome** | Optimize LCP (`fetchpriority="high"`, `<link rel="preload">`, eager images) | `https://web.dev/articles/optimize-lcp` e `https://web.dev/articles/fetch-priority` |
| **web.dev / Chrome** | Optimize CLS (`aspect-ratio`, explicit dimensions, min-height skeletons) & INP | `https://web.dev/articles/optimize-cls` e `https://web.dev/articles/optimize-inp` |
| **MDN Web APIs** | `IntersectionObserver` API (`rootMargin`, `threshold`, `disconnect`) | `https://developer.mozilla.org/en-US/docs/Web/API/Intersection_Observer_API` |
| **Jest Official Docs** | Configuration (`jest.config.js`), Mocking Modules/Fetch & Table-Driven Tests | `https://jestjs.io/docs/configuration` |

---

## 2. Módulo 3.1 — Server-Side Rendering (SSR) e Hidratação no React/Node.js

### 2.1 Fundamento Técnico e Por Que Existe no E-commerce
Em uma Single-Page Application (SPA) puramente Client-Side Rendering (CSR), o servidor devolve um `<div id="root"></div>` vazio. O Googlebot, crawlers de redes sociais (WhatsApp, Facebook, Google Shopping) e dispositivos móveis em redes 4G precisam baixar todo o bundle JavaScript, executá-lo e fazer chamadas à API de catálogo antes de ver o título, preço, foto e JSON-LD do produto. No varejo, isso destrói a indexação orgânica (SEO), reprova anúncios no Google Merchant Center e degrada o **LCP (Largest Contentful Paint)**.

Com **Server-Side Rendering (SSR)** no Node.js (padrão do Oracle CX Commerce OSF documentado em `src/core/app/specs/`):
1. **Fase de Data Fetching no Servidor:** O servidor Node.js intercepta a rota (ex.: `/geladeira-brastemp-375l/p/prod101`), executa os *fetchers* de catálogo/preço/avaliações e popula uma instância isolada da Store Redux **por requisição**;
2. **Fase de Renderização HTML + Metadados:** O Node.js executa `renderToString(<App store={store} />)`, gera as tags `<head>` (canonical, title, preload da foto hero e `<script type="application/ld+json">`) e serializa o estado da store em `window.__INITIAL_STATE__`;
3. **Fase de Hidratação no Browser (`hydrateRoot`):** O navegador exibe o HTML completo imediatamente e, quando o bundle JS carrega, o React 18 executa `hydrateRoot(container, <App store={clientStore} />)`, reutilizando os nós DOM já existentes e apenas anexando os *event listeners* de interatividade.

### 2.2 Resolução Segura de Origem e HTTPS Atrás de Proxy Reverso (ADR 007 e ADR 011)
Em produção no Armazém Paraíba, o processo Node.js do SSR roda em containers internos (porta HTTP `3000` ou `8080`) atrás de camadas de **Terminação TLS / Proxy Reverso** (Cloudflare, Akamai, AWS ALB ou NGINX).
- Como a terminação SSL ocorre no Load Balancer, o socket TCP que chega ao Node.js é `http://`.
- Se o código do SSR usar `req.protocol` diretamente para montar `<link rel="canonical">`, URLs do JSON-LD ou imagens, ele emitirá `http://www.armazemparaiba.com.br/...` dentro de uma página servida via HTTPS, causando bloqueio de **Mixed Content** e perda de indexação SEO (**ADR 007 e ADR 011**).
- Além disso, confiar cegamente em `req.headers['x-forwarded-host']` sem validar contra uma *allowlist* abre vulnerabilidade de **Host Header Injection / Web Cache Poisoning**.

### 2.3 Código de Produção — Servidor SSR Node.js + Serialização Anti-XSS + Hidratação React 18

```javascript
// storefront/src/core/app/ssr/resolveOrigin.js
/**
 * Implementação de referência dos ADRs 007 e 011:
 * Resolve protocolo HTTPS e hostname público de forma segura atrás de proxy reverso,
 * bloqueando Host Header Injection via allowlist.
 */
const DEFAULT_PRODUCTION_HOST = 'www.armazemparaiba.com.br';
const ALLOWED_HOSTS = new Set([
  'www.armazemparaiba.com.br',
  'm.armazemparaiba.com.br',
  'homolog.armazemparaiba.com.br',
  'localhost:3000',
  '127.0.0.1:3000',
]);

export function resolveSafePublicOrigin(req) {
  const rawForwardedHost = req.headers?.['x-forwarded-host'] || req.headers?.host || '';
  const candidateHost = String(rawForwardedHost).split(',')[0].trim().toLowerCase();

  const safeHost = ALLOWED_HOSTS.has(candidateHost) ? candidateHost : DEFAULT_PRODUCTION_HOST;
  const isLoopback = safeHost.startsWith('localhost') || safeHost.startsWith('127.0.0.1');

  const rawProto = String(req.headers?.['x-forwarded-proto'] || req.protocol || '')
    .split(',')[0]
    .trim()
    .toLowerCase();

  // Em produção/homologação atrás de proxy, força sempre https mesmo se a conexão interna for http
  const safeProtocol = rawProto === 'https' || !isLoopback ? 'https' : 'http';

  return {
    protocol: safeProtocol,
    host: safeHost,
    origin: `${safeProtocol}://${safeHost}`,
  };
}
```

```javascript
// storefront/src/core/app/ssr/serializeState.js
/**
 * Serializa o estado Redux para injeção em <script> no HTML do SSR.
 * CRÍTICO: Escapa <, >, &, U+2028 e U+2029 para impedir Stored/Reflected XSS
 * caso o nome de um produto ou texto de avaliação contenha "</script><script>..."
 */
const UNSAFE_CHARS_REGEX = /[<>&\u2028\u2029]/g;
const ESCAPE_MAP = {
  '<': '\\u003c',
  '>': '\\u003e',
  '&': '\\u0026',
  '\u2028': '\\u2028',
  '\u2029': '\\u2029',
};

export function serializeStateForSsrHtml(state) {
  return JSON.stringify(state).replace(UNSAFE_CHARS_REGEX, (ch) => ESCAPE_MAP[ch]);
}
```

```jsx
// storefront/src/core/app/ssr/renderPdpSsr.jsx
import React from 'react';
import { renderToString } from 'react-dom/server';
import { Provider } from 'react-redux';
import { resolveSafePublicOrigin } from './resolveOrigin';
import { serializeStateForSsrHtml } from './serializeState';
import { buildPdpJsonLd, serializeJsonLdForScript } from '../../common/utils/seo/buildPdpJsonLd';
import { createServerStore } from '../../../state/store';
import { PdpApp } from '../../../components/PdpApp';

export async function handlePdpSsrRequest(req, res, fetchInitialPdpState) {
  const { origin } = resolveSafePublicOrigin(req);
  const productId = req.params.productId;

  // 1. CRÍTICO: Criar uma nova Store Redux isolada POR REQUISIÇÃO (nunca usar singleton global no Node!)
  const initialData = await fetchInitialPdpState(productId, origin);
  const store = createServerStore(initialData);
  const state = store.getState();

  // 2. Renderizar árvore React e construir metadados SEO + JSON-LD + Preload LCP
  const appHtml = renderToString(
    <Provider store={store}>
      <PdpApp origin={origin} />
    </Provider>
  );

  const product = state.product;
  const canonicalUrl = `${origin}${product?.route || `/produto/${productId}`}`;
  const heroImageUrl = product?.fullImageURLs?.[0]
    ? product.fullImageURLs[0].startsWith('http')
      ? product.fullImageURLs[0]
      : `${origin}${product.fullImageURLs[0]}`
    : null;

  const jsonLdGraph = buildPdpJsonLd(state, origin);
  const safeInitialStateJson = serializeStateForSsrHtml(state);

  const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(product?.displayName || 'Armazém Paraíba')}</title>
  <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />
  ${
    heroImageUrl
      ? `<link rel="preload" as="image" href="${escapeHtml(heroImageUrl)}" fetchpriority="high" />`
      : ''
  }
  ${
    jsonLdGraph
      ? `<script type="application/ld+json">${serializeJsonLdForScript(jsonLdGraph)}</script>`
      : ''
  }
</head>
<body>
  <div id="root">${appHtml}</div>
  <script>window.__INITIAL_STATE__ = ${safeInitialStateJson};</script>
  <script src="/static/js/client.bundle.js" defer></script>
</body>
</html>`;

  res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').send(html);
}

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
```

```jsx
// storefront/src/client/hydrateClient.jsx (Hidratação no Browser com React 18)
import React from 'react';
import { hydrateRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { createServerStore } from '../state/store';
import { PdpApp } from '../components/PdpApp';

const preloadedState = window.__INITIAL_STATE__ || {};
delete window.__INITIAL_STATE__;

const store = createServerStore(preloadedState);
const container = document.getElementById('root');

hydrateRoot(
  container,
  <Provider store={store}>
    <PdpApp origin={window.location.origin} />
  </Provider>
);
```

### 2.4 Armadilhas de Produção (Pitfalls) do Módulo 3.1
1. **Store Redux Singleton no Servidor Node.js (Cross-Request State Leakage):**
   - Se `const store = createStore(...)` for declarada no escopo de módulo no servidor Node.js, dois clientes acessando o site ao mesmo tempo compartilham a mesma Store em memória RAM: o Cliente B pode receber o HTML hidratado com os dados pessoais, CEP ou carrinho do Cliente A! No SSR, a Store **deve ser instanciada dentro do handler de cada request**.
2. **Hydration Mismatch (React 18 Errors `#418` e `#425`):**
   - Usar `typeof window !== 'undefined' ? localStorage.getItem('cep') : ''` diretamente dentro do JSX no primeiro render faz o servidor renderizar `""` e o cliente renderizar `"64000-000"`. O React 18 aborta a hidratação e reconstrói o DOM do zero (causando *flicker* visual e perda de performance). Leitura de APIs exclusivas do browser (`localStorage`, `window.innerWidth`) deve ocorrer dentro de `useEffect` (após a hidratação).
3. **Formatação dependente de Locale/Timezone (`toLocaleString()` sem argumentos):**
   - O container Node.js geralmente roda em `UTC` com locale `en-US`, enquanto o browser do cliente roda em `America/Sao_Paulo` (`pt-BR`). Sempre passe locale e timezone explícitos: `new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(price)`.

---

## 3. Módulo 3.2 — SEO Técnico e Dados Estruturados (Schema.org / JSON-LD)

### 3.1 Fundamento Técnico e Especificação Real (`src/core/common/utils/seo/specs/especificacao.md`)
Os motores de busca (Googlebot, Bingbot) e validadores de *Merchant Center* utilizam dados estruturados em **JSON-LD (`<script type="application/ld+json">`)** injetados no HTML do SSR para habilitar *Rich Results* (preço, parcelamento, badge "Em estoque", estrelas de avaliação e trilha de navegação *Breadcrumb* diretamente na SERP do Google).

De acordo com a especificação real do repositório (`src/core/common/utils/seo/specs/especificacao.md`), o gerador de JSON-LD da PDP deve obedecer a **6 regras de ouro**:
1. **Paridade Estrita HTML ↔ JSON-LD:** O preço, moeda e disponibilidade emitidos no JSON-LD devem corresponder exatamente ao que o usuário enxerga no HTML renderizado pelo SSR.
2. **SKU Único (`Offer`):** Quando o produto possui 1 único SKU ativo (ou múltiplos SKUs todos com exatamente o mesmo preço), emite `"@type": "Offer"` com `price` formatado com 2 casas decimais (`"2899.00"`), `priceCurrency` e `availability`.
3. **Múltiplos SKUs com Preços Distintos (`AggregateOffer`):** Quando variantes (ex.: 110V vs. 220V ou cores diferentes) possuem preços distintos, emite `"@type": "AggregateOffer"` contendo `lowPrice`, `highPrice`, `offerCount` e a lista interna `offers`.
4. **Fallback de Moeda e Estoque:** Se o estado do catálogo vier sem moeda definida (`currencyCode` nulo/indefinido) ou sem estoque em nenhum SKU, o builder deve assumir **`"priceCurrency": "BRL"`** por padrão e emitir **`"availability": "https://schema.org/OutOfStock"`** (e `"https://schema.org/InStock"` quando ao menos 1 SKU tiver estoque disponível).
5. **Avaliações (`AggregateRating`):** Só deve ser incluído no nó `Product` quando `reviewCount > 0` e `ratingValue >= 1 && ratingValue <= 5`. **Nunca emitir `AggregateRating` com `reviewCount: 0`** (causa erro fatal no Google Search Console).
6. **Grafo Conectado (`@graph`):** Permite combinar `WebSite`, `Organization`, `WebPage`, `Product`, `BreadcrumbList` e opcionalmente `FAQPage` em um único bloco `<script type="application/ld+json">` limpo e referenciado por `@id`.

### 3.2 Código de Produção — Módulo Puro Gerador de Grafo JSON-LD da PDP

```javascript
// storefront/src/core/common/utils/seo/buildPdpJsonLd.js

const DEFAULT_CURRENCY = 'BRL';
const SCHEMA_IN_STOCK = 'https://schema.org/InStock';
const SCHEMA_OUT_OF_STOCK = 'https://schema.org/OutOfStock';
const SCHEMA_NEW_CONDITION = 'https://schema.org/NewCondition';

/**
 * Converte valores numéricos ou strings monetárias em número finito positivo
 */
function parsePositivePrice(raw) {
  if (raw === null || raw === undefined || raw === '') return null;
  const num = typeof raw === 'number' ? raw : Number(String(raw).replace(',', '.'));
  return Number.isFinite(num) && num >= 0 ? num : null;
}

/**
 * Resolve o preço efetivo de um SKU (prioriza salePrice válido sobre listPrice)
 */
function resolveEffectiveSkuPrice(sku, fallbackProduct) {
  const sale = parsePositivePrice(sku?.salePrice);
  const list = parsePositivePrice(sku?.listPrice);
  if (sale !== null && sale > 0) return sale;
  if (list !== null && list > 0) return list;

  const prodSale = parsePositivePrice(fallbackProduct?.salePrice);
  const prodList = parsePositivePrice(fallbackProduct?.listPrice);
  if (prodSale !== null && prodSale > 0) return prodSale;
  if (prodList !== null && prodList > 0) return prodList;
  return 0;
}

/**
 * Verifica se um SKU específico está em estoque
 */
function isSkuInStock(sku) {
  if (!sku) return false;
  if (typeof sku.inStock === 'boolean') {
    return sku.inStock && (sku.stockLevel === undefined || Number(sku.stockLevel) > 0);
  }
  if (typeof sku.quantity === 'number') {
    return sku.quantity > 0;
  }
  if (typeof sku.stockStatus === 'string') {
    return sku.stockStatus.toUpperCase() === 'IN_STOCK';
  }
  return false;
}

/**
 * Constrói a trilha BreadcrumbList a partir da árvore/lista de categorias do produto
 */
export function buildBreadcrumbListNode(categories = [], origin, canonicalUrl) {
  if (!Array.isArray(categories) || categories.length === 0) return null;

  const itemListElement = categories
    .filter((cat) => cat && (cat.displayName || cat.name))
    .map((cat, index) => {
      const rawRoute = cat.route || `/categoria/${cat.id || index + 1}`;
      const itemUrl = rawRoute.startsWith('http') ? rawRoute : `${origin}${rawRoute}`;
      return {
        '@type': 'ListItem',
        position: index + 1,
        name: cat.displayName || cat.name,
        item: itemUrl,
      };
    });

  if (itemListElement.length === 0) return null;

  return {
    '@type': 'BreadcrumbList',
    '@id': `${canonicalUrl}#breadcrumb`,
    itemListElement,
  };
}

/**
 * Builder principal e puro de JSON-LD para PDP (testado por samples/ no Jest)
 */
export function buildPdpJsonLd(state, origin = 'https://www.armazemparaiba.com.br') {
  const product = state?.product || state?.catalogRepository?.activeProduct;
  if (!product || !product.id) return null;

  const cleanOrigin = origin.replace(/\/+$/, '');
  const rawRoute = product.route || `/produto/${product.id}`;
  const canonicalUrl = rawRoute.startsWith('http') ? rawRoute : `${cleanOrigin}${rawRoute}`;

  const currency =
    typeof product.currencyCode === 'string' && product.currencyCode.trim()
      ? product.currencyCode.trim().toUpperCase()
      : DEFAULT_CURRENCY;

  const rawSkus =
    Array.isArray(product.childSKUs) && product.childSKUs.length > 0
      ? product.childSKUs
      : [
          {
            repositoryId: product.skuId || product.id,
            salePrice: product.salePrice,
            listPrice: product.listPrice,
            inStock: product.inStock,
            quantity: product.quantity,
          },
        ];

  const skuEntries = rawSkus.map((sku, idx) => {
    const price = resolveEffectiveSkuPrice(sku, product);
    const inStock = isSkuInStock(sku);
    return {
      skuId: sku.repositoryId || sku.id || `${product.id}-sku-${idx + 1}`,
      name: sku.displayName || product.displayName,
      price,
      priceFormatted: price.toFixed(2),
      inStock,
      availability: inStock ? SCHEMA_IN_STOCK : SCHEMA_OUT_OF_STOCK,
    };
  });

  const positivePrices = skuEntries.map((s) => s.price).filter((p) => p > 0);
  const distinctPositivePrices = [...new Set(positivePrices.map((p) => p.toFixed(2)))];
  const anySkuAvailable = skuEntries.some((s) => s.inStock);
  const overallAvailability = anySkuAvailable ? SCHEMA_IN_STOCK : SCHEMA_OUT_OF_STOCK;

  let offersNode;

  // Regra da Especificação: Múltiplos SKUs com preços distintos -> AggregateOffer
  if (skuEntries.length > 1 && distinctPositivePrices.length > 1) {
    const lowPrice = Math.min(...positivePrices).toFixed(2);
    const highPrice = Math.max(...positivePrices).toFixed(2);

    offersNode = {
      '@type': 'AggregateOffer',
      priceCurrency: currency,
      lowPrice,
      highPrice,
      offerCount: skuEntries.length,
      availability: overallAvailability,
      url: canonicalUrl,
      offers: skuEntries.map((entry) => ({
        '@type': 'Offer',
        sku: entry.skuId,
        priceCurrency: currency,
        price: entry.priceFormatted,
        availability: entry.availability,
        itemCondition: SCHEMA_NEW_CONDITION,
        url: canonicalUrl,
      })),
    };
  } else {
    // SKU único (ou múltiplos SKUs com mesmo preço) -> Offer simples
    const singlePrice = (positivePrices[0] ?? 0).toFixed(2);
    offersNode = {
      '@type': 'Offer',
      sku: skuEntries[0].skuId,
      priceCurrency: currency,
      price: singlePrice,
      availability: overallAvailability,
      itemCondition: SCHEMA_NEW_CONDITION,
      url: canonicalUrl,
    };
  }

  const images = (product.fullImageURLs || product.images || [])
    .filter(Boolean)
    .map((imgUrl) => (imgUrl.startsWith('http') ? imgUrl : `${cleanOrigin}${imgUrl}`));

  const productNode = {
    '@type': 'Product',
    '@id': `${canonicalUrl}#product`,
    name: product.displayName || product.name,
    sku: skuEntries[0].skuId,
    mpn: product.mpn || skuEntries[0].skuId,
    description: product.description || product.longDescription || product.displayName,
    ...(images.length > 0 ? { image: images } : {}),
    brand: {
      '@type': 'Brand',
      name:
        typeof product.brand === 'object'
          ? product.brand?.name || 'Armazém Paraíba'
          : product.brand || 'Armazém Paraíba',
    },
    offers: offersNode,
  };

  // Regra de Avaliações: Somente inclui AggregateRating se houver reviewCount > 0 e ratingValue válido
  const reviewCount = Number(product.reviews?.totalCount ?? product.reviewCount ?? 0);
  const ratingValue = Number(product.reviews?.averageRating ?? product.ratingValue ?? 0);

  if (Number.isFinite(reviewCount) && reviewCount > 0 && ratingValue >= 1 && ratingValue <= 5) {
    productNode.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: ratingValue.toFixed(1),
      reviewCount: Math.trunc(reviewCount),
      bestRating: '5',
      worstRating: '1',
    };
  }

  const breadcrumbNode = buildBreadcrumbListNode(
    product.categories || product.parentCategories || [],
    cleanOrigin,
    canonicalUrl
  );

  const webPageNode = {
    '@type': 'WebPage',
    '@id': `${canonicalUrl}#webpage`,
    url: canonicalUrl,
    name: productNode.name,
    mainEntity: { '@id': `${canonicalUrl}#product` },
    ...(breadcrumbNode ? { breadcrumb: { '@id': `${canonicalUrl}#breadcrumb` } } : {}),
  };

  const graph = [webPageNode, productNode];
  if (breadcrumbNode) {
    graph.push(breadcrumbNode);
  }

  return {
    '@context': 'https://schema.org',
    '@graph': graph,
  };
}

/**
 * Serializa o grafo JSON-LD escapando tags HTML para injeção segura em <script type="application/ld+json">
 */
export function serializeJsonLdForScript(jsonLdObject) {
  return JSON.stringify(jsonLdObject)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
}
```

### 3.3 Armadilhas de Produção (Pitfalls) do Módulo 3.2
1. **Formatar `price` no JSON-LD com símbolo `"R$ 2.899,00"` ou vírgula decimal:**
   - A especificação Schema.org e o Google Merchant Center exigem padrão numérico ISO com ponto decimal (`"2899.00"`) no campo `price`/`lowPrice`/`highPrice` e o código ISO 4217 (`"BRL"`) separadamente em `priceCurrency`. Usar `"R$ 2.899,00"` invalida o Rich Snippet!
2. **Injetar JSON-LD apenas via `useEffect` no cliente (CSR) em vez de no SSR:**
   - Embora o Googlebot execute JavaScript em uma fila secundária (Web Rendering Service), crawlers de preço do Merchant Center, WhatsApp/OpenGraph e bots de baixa latência leem apenas o HTML bruto inicial do SSR. O JSON-LD **deve estar presente na resposta inicial do servidor Node.js**.
3. **URLs relativas (`"/produto/geladeira"`) dentro de `Offer.url`, `Product.image` ou `BreadcrumbList.item`:**
   - O Schema.org exige URLs absolutas completas (`"https://www.armazemparaiba.com.br/..."`) resolvidas com a origem segura dos **ADRs 007/011**.

---

## 4. Módulo 3.3 — Core Web Vitals (LCP, CLS, INP) e Otimização de DOM

### 4.1 Fundamento Técnico e Decisões Arquiteturais (ADRs 001 a 005 e ADR 014)
As três métricas do **Core Web Vitals** impactam diretamente o ranqueamento no Google e a taxa de conversão de e-commerce:

| Métrica | Limite "Bom" (p75) | Gargalo Típico na PDP / Home | Solução Arquitetural no Repositório (`armazem-store`) |
| :--- | :--- | :--- | :--- |
| **LCP** (*Largest Contentful Paint*) | **$\le 2.5\text{ s}$** | Foto principal do produto ou banner Hero com `loading="lazy"` ou descoberta tardia após carregar JS | **ADRs 001 a 005:** `<link rel="preload" as="image" fetchpriority="high">` no `<head>` do SSR + `<img loading="eager" fetchPriority="high" decoding="async">` apenas na imagem índice `0` (acima da dobra). |
| **CLS** (*Cumulative Layout Shift*) | **$\le 0.1$** | Imagens sem `width`/`height`, resultado de frete ou banner empurrando o botão "Comprar" para baixo | Reserva estrita de `width`, `height` e `aspect-ratio` nas imagens + containers de Skeleton com `min-height` idêntica à seção hidratada. |
| **INP** (*Interaction to Next Paint*) | **$\le 200\text{ ms}$** | Árvore DOM gigante (> 1.500 nós) hidratando tudo de uma vez e travando a Main Thread ao clicar em "220V" ou "Calcular Frete" | **ADR 014 (Lazy Mount com `IntersectionObserver`):** Adia a montagem de componentes interativos pesados abaixo da dobra (avaliações, carrosséis de recomendação) até o scroll se aproximar (`rootMargin: '200px 0px'`). |

### 4.2 Código de Produção — Galeria da PDP Otimizada para LCP/CLS (ADRs 001–005) + LazyMount (ADR 014)

```jsx
// storefront/src/components/pdp/OptimizedPdpGallery.jsx
import React from 'react';

/**
 * Implementação dos ADRs 001 a 005:
 * - A imagem ativa principal (index === 0) NUNCA usa loading="lazy" e recebe fetchPriority="high".
 * - As miniaturas e slides secundários (index > 0) usam loading="lazy" e fetchPriority="auto".
 * - Todas as imagens declaram width, height e aspect-ratio explícitos para CLS = 0.00.
 */
export function OptimizedPdpGallery({ productId, skuId, images = [], productName }) {
  if (!images.length) {
    return (
      <div
        className="pdp-gallery-placeholder"
        style={{ width: '100%', aspectRatio: '1 / 1', minHeight: 420, backgroundColor: '#f3f4f6' }}
        aria-label="Imagem indisponível"
      />
    );
  }

  const heroImage = images[0];
  const thumbnails = images.slice(1);

  return (
    <div className="pdp-gallery-root">
      <div
        className="pdp-hero-frame"
        style={{ width: '100%', maxWidth: 600, aspectRatio: '1 / 1', position: 'relative' }}
      >
        <img
          key={`${productId}-${skuId}-hero-${heroImage.url}`}
          src={heroImage.url}
          alt={heroImage.alt || productName}
          width={600}
          height={600}
          loading="eager"
          fetchPriority="high"
          decoding="async"
          style={{ width: '100%', height: 'auto', aspectRatio: '1 / 1', objectFit: 'contain' }}
        />
      </div>

      {thumbnails.length > 0 && (
        <div className="pdp-thumbnails-strip" style={{ display: 'flex', gap: 8, minHeight: 84 }}>
          {thumbnails.map((img, index) => (
            <img
              key={`${productId}-${skuId}-thumb-${img.id || img.url}`}
              src={img.url}
              alt={img.alt || `${productName} - foto ${index + 2}`}
              width={80}
              height={80}
              loading="lazy"
              fetchPriority="auto"
              decoding="async"
              style={{ width: 80, height: 80, aspectRatio: '1 / 1', objectFit: 'cover' }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
```

```jsx
// storefront/src/components/common/LazyMountBelowFold.jsx
import React, { useState, useEffect, useRef } from 'react';

/**
 * Implementação do ADR 014 — DOM Size & Lazy Mount preservando o SSR e prevenindo CLS:
 * 1. No SSR (ou antes do scroll), renderiza um container semântico com `minHeight` fixa
 *    e um resumo leve / skeleton para não inflar o DOM inicial nem causar Layout Shift.
 * 2. Quando o usuário rola a página até `rootMargin` (ex.: 200px antes da seção entrar na viewport),
 *    o IntersectionObserver dispara e monta a árvore completa da seção (ex.: lista interativa de avaliações).
 */
export function LazyMountBelowFold({
  id,
  title,
  minHeight = 360,
  rootMargin = '200px 0px',
  ssrPreview = null,
  children,
}) {
  const [isMounted, setIsMounted] = useState(false);
  const hostRef = useRef(null);

  useEffect(() => {
    if (isMounted) return;
    const node = hostRef.current;

    // Fallback seguro caso o browser antigo ou ambiente de teste não tenha IntersectionObserver
    if (!node || typeof window === 'undefined' || typeof window.IntersectionObserver === 'undefined') {
      setIsMounted(true);
      return;
    }

    const observer = new window.IntersectionObserver(
      (entries) => {
        const [entry] = entries;
        if (entry?.isIntersecting) {
          setIsMounted(true);
          observer.disconnect();
        }
      },
      { rootMargin, threshold: 0.01 }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [isMounted, rootMargin]);

  return (
    <section
      id={id}
      ref={hostRef}
      aria-label={title}
      style={{
        minHeight: isMounted ? undefined : minHeight,
        containIntrinsicSize: `auto ${minHeight}px`,
      }}
    >
      {isMounted ? (
        children
      ) : (
        <div className="lazy-mount-skeleton" style={{ minHeight }}>
          {ssrPreview}
        </div>
      )}
    </section>
  );
}
```

### 4.3 Armadilhas de Produção (Pitfalls) do Módulo 3.3
1. **Aplicar `loading="lazy"` globalmente em todos os componentes `<Image>` do Design System:**
   - Esse é o bug nº 1 de LCP em e-commerce (documentado nos **ADRs 001 a 005**). Quando a imagem Hero da PDP tem `loading="lazy"`, o navegador não inicia o download no parser HTML (Preload Scanner); ele espera o CSSOM, o layout e o cálculo de interseção terminar, atrasando o LCP em até 1,5 segundo.
2. **Desmontar a seção novamente quando `entry.isIntersecting` volta a ser `false`:**
   - Se o `IntersectionObserver` desmontar a seção quando o usuário rolar para cima, a altura real da seção colapsa de volta para `minHeight`, gerando um **CLS (Layout Shift)** severo durante a rolagem e perdendo o estado de paginação/filtros das avaliações. Uma vez montado (`setIsMounted(true)`), chame `observer.disconnect()`.

---

## 5. Módulo 3.4 & Projeto Prático 3 — Testes Automatizados com Jest e Spec-Driven Development (SDD) Guiado por `samples/`

### 5.1 Fundamento Técnico: Spec-Driven Development com `samples/` Congelados
No repositório `osf/workspace` (`src/core/common/utils/seo/specs/`), a engenharia utiliza **Spec-Driven Development (SDD)**:
1. A especificação funcional (`especificacao.md`) define todas as regras de negócio de SEO;
2. A pasta `samples/` armazena payloads JSON extraídos do estado real da Store em produção cobrindo os casos de borda do catálogo;
3. A suíte Jest roda sobre cada `sample` garantindo que nenhuma alteração futura no Storefront quebre os contratos exigidos pelo Google Search Console.

### 5.2 Os 4 Cenários Reais de `samples/` do Projeto Prático 3

```javascript
// storefront/src/core/common/utils/seo/specs/samples/ p/ testes determinísticos

// 1. samples/single-sku.json — Produto com SKU único em estoque
export const sampleSingleSku = {
  product: {
    id: 'prod-tv-50',
    displayName: 'Smart TV LED 50" 4K Samsung Crystal UHD',
    description: 'Smart TV 50 polegadas 4K com processador Crystal 4K.',
    brand: 'Samsung',
    route: '/smart-tv-led-50-4k-samsung/p/prod-tv-50',
    currencyCode: 'BRL',
    fullImageURLs: ['/file/v1/products/tv-50-front.jpg'],
    categories: [
      { id: 'cat-tv', displayName: 'TV e Vídeo', route: '/tv-e-video' },
      { id: 'cat-smart', displayName: 'Smart TV', route: '/tv-e-video/smart-tv' },
    ],
    childSKUs: [
      {
        repositoryId: 'sku-tv-50-bivolt',
        salePrice: 2399.9,
        listPrice: 2799.0,
        inStock: true,
        stockLevel: 12,
      },
    ],
  },
};

// 2. samples/multi-sku-variants.json — Produto com múltiplos SKUs e preços distintos (110V vs 220V)
export const sampleMultiSkuVariants = {
  product: {
    id: 'prod-geladeira-400',
    displayName: 'Geladeira Consul Frost Free 405L',
    brand: 'Consul',
    route: '/geladeira-consul-405l/p/prod-geladeira-400',
    currencyCode: 'BRL',
    fullImageURLs: ['https://cdn.armazemparaiba.com.br/img/geladeira-405.jpg'],
    categories: [
      { id: 'cat-eletro', displayName: 'Eletrodomésticos', route: '/eletrodomesticos' },
    ],
    childSKUs: [
      {
        repositoryId: 'sku-gel-110v',
        displayName: 'Geladeira Consul 405L 110V',
        salePrice: 3199.0,
        listPrice: 3599.0,
        inStock: true,
        stockLevel: 5,
      },
      {
        repositoryId: 'sku-gel-220v',
        displayName: 'Geladeira Consul 405L 220V',
        salePrice: 2999.0,
        listPrice: 3599.0,
        inStock: false,
        stockLevel: 0,
      },
    ],
  },
};

// 3. samples/out-of-stock-no-currency.json — Produto esgotado e sem currencyCode explícito
export const sampleOutOfStockNoCurrency = {
  product: {
    id: 'prod-ar-9000',
    displayName: 'Ar-Condicionado Split Inverter 9000 BTUs',
    brand: 'LG',
    route: '/ar-condicionado-lg-9000/p/prod-ar-9000',
    currencyCode: null, // Deve assumir fallback 'BRL'
    fullImageURLs: ['/file/v1/products/ar-lg.jpg'],
    categories: [],
    childSKUs: [
      {
        repositoryId: 'sku-ar-220v',
        salePrice: 1899.0,
        listPrice: 2199.0,
        inStock: false,
        stockLevel: 0,
      },
    ],
  },
};

// 4. samples/product-with-reviews.json — Produto com avaliações aprovadas e árvore completa de categorias
export const sampleProductWithReviews = {
  product: {
    id: 'prod-airfryer-4l',
    displayName: 'Fritadeira Elétrica Air Fryer Mondial 4L',
    brand: 'Mondial',
    route: '/air-fryer-mondial-4l/p/prod-airfryer-4l',
    currencyCode: 'BRL',
    fullImageURLs: ['/file/v1/products/airfryer-4l.jpg'],
    categories: [
      { id: 'cat-portateis', displayName: 'Eletroportáteis', route: '/eletroportateis' },
      { id: 'cat-cozinha', displayName: 'Cozinha', route: '/eletroportateis/cozinha' },
      { id: 'cat-fritadeiras', displayName: 'Fritadeiras', route: '/eletroportateis/cozinha/fritadeiras' },
    ],
    reviews: {
      averageRating: 4.85,
      totalCount: 127,
    },
    childSKUs: [
      {
        repositoryId: 'sku-af-110v',
        salePrice: 349.9,
        listPrice: 449.9,
        inStock: true,
        stockLevel: 30,
      },
      {
        repositoryId: 'sku-af-220v',
        salePrice: 349.9, // Mesmo preço do 110V -> deve emitir Offer simples!
        listPrice: 449.9,
        inStock: true,
        stockLevel: 18,
      },
    ],
  },
};
```

### 5.3 Suíte Completa Jest do Projeto Prático 3 (`buildPdpJsonLd.spec.js`)

```javascript
// storefront/src/core/common/utils/seo/specs/buildPdpJsonLd.spec.js
import { buildPdpJsonLd, serializeJsonLdForScript } from '../buildPdpJsonLd';
import {
  sampleSingleSku,
  sampleMultiSkuVariants,
  sampleOutOfStockNoCurrency,
  sampleProductWithReviews,
} from './samples';

describe('Projeto Prático 3 — Gerador e Validador SSR de JSON-LD Guiado por Samples', () => {
  const ORIGIN = 'https://www.armazemparaiba.com.br';

  const getGraphNode = (result, type) =>
    result?.['@graph']?.find((node) => node['@type'] === type);

  test('Cenário 1 (SKU Único): emite Product com Offer simples, preço 2399.90, InStock e sem AggregateRating', () => {
    const jsonLd = buildPdpJsonLd(sampleSingleSku, ORIGIN);
    expect(jsonLd['@context']).toBe('https://schema.org');

    const product = getGraphNode(jsonLd, 'Product');
    expect(product).toBeDefined();
    expect(product.name).toBe('Smart TV LED 50" 4K Samsung Crystal UHD');
    expect(product.sku).toBe('sku-tv-50-bivolt');
    expect(product.image).toEqual([
      'https://www.armazemparaiba.com.br/file/v1/products/tv-50-front.jpg',
    ]);

    expect(product.offers).toEqual({
      '@type': 'Offer',
      sku: 'sku-tv-50-bivolt',
      priceCurrency: 'BRL',
      price: '2399.90',
      availability: 'https://schema.org/InStock',
      itemCondition: 'https://schema.org/NewCondition',
      url: 'https://www.armazemparaiba.com.br/smart-tv-led-50-4k-samsung/p/prod-tv-50',
    });

    // Não possui avaliações -> jamais deve emitir aggregateRating vazio
    expect(product.aggregateRating).toBeUndefined();
  });

  test('Cenário 2 (Variantes com Preços Distintos): emite AggregateOffer com lowPrice 2999.00, highPrice 3199.00 e InStock parcial', () => {
    const jsonLd = buildPdpJsonLd(sampleMultiSkuVariants, ORIGIN);
    const product = getGraphNode(jsonLd, 'Product');

    expect(product.offers['@type']).toBe('AggregateOffer');
    expect(product.offers.priceCurrency).toBe('BRL');
    expect(product.offers.lowPrice).toBe('2999.00');
    expect(product.offers.highPrice).toBe('3199.00');
    expect(product.offers.offerCount).toBe(2);
    // Como o SKU 110V está em estoque, a disponibilidade agregada do produto é InStock
    expect(product.offers.availability).toBe('https://schema.org/InStock');
    expect(product.offers.offers).toHaveLength(2);
    expect(product.offers.offers[0].availability).toBe('https://schema.org/InStock');
    expect(product.offers.offers[1].availability).toBe('https://schema.org/OutOfStock');
  });

  test('Cenário 3 (Produto Sem Estoque e Sem Moeda): aplica fallback BRL, OutOfStock e omite BreadcrumbList vazia', () => {
    const jsonLd = buildPdpJsonLd(sampleOutOfStockNoCurrency, ORIGIN);
    const product = getGraphNode(jsonLd, 'Product');
    const breadcrumb = getGraphNode(jsonLd, 'BreadcrumbList');

    expect(product.offers['@type']).toBe('Offer');
    expect(product.offers.priceCurrency).toBe('BRL');
    expect(product.offers.price).toBe('1899.00');
    expect(product.offers.availability).toBe('https://schema.org/OutOfStock');
    expect(breadcrumb).toBeUndefined();
  });

  test('Cenário 4 (Produto com Avaliações e Árvore de Categorias): emite AggregateRating (4.8 / 127) e BreadcrumbList ordenada 1..3', () => {
    const jsonLd = buildPdpJsonLd(sampleProductWithReviews, ORIGIN);
    const product = getGraphNode(jsonLd, 'Product');
    const breadcrumb = getGraphNode(jsonLd, 'BreadcrumbList');

    // Como os 2 SKUs (110V e 220V) têm exatamente o mesmo preço (349.90), emite Offer simples
    expect(product.offers['@type']).toBe('Offer');
    expect(product.offers.price).toBe('349.90');

    expect(product.aggregateRating).toEqual({
      '@type': 'AggregateRating',
      ratingValue: '4.8',
      reviewCount: 127,
      bestRating: '5',
      worstRating: '1',
    });

    expect(breadcrumb).toBeDefined();
    expect(breadcrumb.itemListElement).toHaveLength(3);
    expect(breadcrumb.itemListElement.map((item) => item.position)).toEqual([1, 2, 3]);
    expect(breadcrumb.itemListElement[2]).toEqual({
      '@type': 'ListItem',
      position: 3,
      name: 'Fritadeiras',
      item: 'https://www.armazemparaiba.com.br/eletroportateis/cozinha/fritadeiras',
    });
  });

  test('Segurança SSR: serializeJsonLdForScript escapa tags </script> contra XSS', () => {
    const maliciousSample = {
      product: {
        ...sampleSingleSku.product,
        displayName: 'TV </script><script>alert("xss")</script>',
      },
    };
    const jsonLd = buildPdpJsonLd(maliciousSample, ORIGIN);
    const serialized = serializeJsonLdForScript(jsonLd);

    expect(serialized).not.toContain('</script>');
    expect(serialized).toContain('\\u003c/script\\u003e');
  });
});
```

---

## 6. Checklist de Revisão de Código (Code Review Gate para o Módulo 3)

1. **Isolamento de Store no SSR:** O handler Node.js cria uma nova instância de Store Redux por requisição e serializa `window.__INITIAL_STATE__` escapando `<` para `\u003c`?
2. **Conformidade com ADRs 007 e 011:** A origem pública do SSR valida `X-Forwarded-Host` contra uma *allowlist* e força `https://` quando `X-Forwarded-Proto: https` (ou fora de `localhost`)?
3. **Conformidade do JSON-LD com a Especificação:** O builder emite `Offer` para preço único, `AggregateOffer` para variantes com preços distintos, fallback `BRL`/`OutOfStock`, omite `AggregateRating` quando `reviewCount === 0` e passa nos 4 cenários Jest de `samples/`?
4. **Conformidade com ADRs 001 a 005 (LCP):** A primeira imagem da PDP (`index === 0`) possui `loading="eager"`, `fetchPriority="high"` e `<link rel="preload" as="image" fetchpriority="high">` no `<head>` do SSR?
5. **Conformidade com ADR 014 (DOM Size / INP / CLS):** As seções pesadas abaixo da dobra utilizam `IntersectionObserver` com `rootMargin` e reservam `minHeight` fixa antes da montagem para manter o CLS em `0.00`?

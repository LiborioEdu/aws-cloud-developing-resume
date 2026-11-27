# E-commerce LAB — Módulo 3 (Trilha 3): SSR, SEO Técnico (JSON-LD), Core Web Vitals & Testes com Jest

> **Referência de Formatação para o Antigravity Design:** Este documento segue a estrutura semântica da página Jihad (`modules/react-modulo-01.html`), contendo as âncoras oficiais (`#ecom3-mod3-1`, `#ecom3-mod3-2`, `#ecom3-mod3-3`, `#ecom3-mod3-4`, `#ecom3-lab`), blocos de callout (`callout-alerta`, `callout-dica`), tabelas comparativas e a metodologia pedagógica de 3 etapas do plano oficial.

<div class="callout-dica">
<p><strong>Contexto Arquitetural da Fase 2 (Trilha 3):</strong> No Storefront Armazém Paraíba (<code>osf/workspace</code>), a Página de Produto (PDP) e a Home são renderizadas no servidor Node.js (SSR) antes de chegar ao navegador. Este módulo consolida as decisões arquiteturais oficiais do repositório: <strong>ADRs 007 e 011</strong> (resolução segura de origem e HTTPS atrás de proxy reverso), <strong>Especificação SEO JSON-LD</strong> (<code>src/core/common/utils/seo/specs/especificacao.md</code>), <strong>ADRs 001 a 005</strong> (otimização de LCP da imagem Hero), <strong>ADR 014</strong> (Lazy Mount com <code>IntersectionObserver</code> preservando SSR) e <strong>Spec-Driven Development (SDD)</strong> com snapshots reais em <code>samples/</code>.</p>
</div>

---

<span class="anchor-h2" id="ecom3-mod3-1"></span>
## 1. Módulo 3.1 — Server-Side Rendering (SSR) e Hidratação no React/Node.js (`#ecom3-mod3-1`)

### Etapa 1 — Conceito Direto ao Ponto & Problema Real de E-commerce

#### Por que uma SPA Puramente Client-Side (CSR) Destrói o Tráfego Orgânico e o Google Shopping?
Em uma aplicação React puramente **Client-Side Rendering (CSR)**, o servidor HTTP responde a todas as rotas entregando apenas um `<div id="root"></div>` vazio. Para exibir o preço e a foto de uma Geladeira na PDP, o dispositivo do cliente (ou o crawler de busca) precisa:
1. Baixar o HTML vazio;
2. Baixar e parsear centenas de kilobytes do bundle JavaScript;
3. Executar o React e só então disparar chamadas `fetch()` para buscar o catálogo, preços e avaliações.

Em um e-commerce varejista de alto tráfego, o CSR puro causa três impactos críticos de negócio:
- **Reprovação no Google Merchant Center e Perda de Rich Snippets:** Crawlers de verificação de preço do Google Shopping, robôs de preview social (WhatsApp, Instagram, OpenGraph) e bots de comparação de preço não aguardam cascatas assíncronas de JavaScript; eles leem o HTML bruto da resposta inicial.
- **LCP (Largest Contentful Paint) Elevado em Redes Móveis 4G:** O navegador só descobre qual é a URL da imagem principal do produto depois que o JavaScript inteiro termina de carregar.

#### O Ciclo de Vida do SSR + Hidratação no React 18 (`src/core/app/specs/`)
No servidor Node.js do OSF, o ciclo de renderização ocorre em **3 fases coordenadas**:
1. **Data Fetching e Store Isolada por Request (Node.js):** Ao receber `GET /geladeira-brastemp-375l/p/prod101`, o Node.js executa os *fetchers* de catálogo, preço e avaliações no back-end, instancia uma **nova Store Redux exclusiva para aquela requisição** e popula o estado inicial.
2. **Renderização HTML + Serialização Segura (`renderToString`):** O servidor gera a string HTML dos componentes React, injeta no `<head>` as tags `<link rel="canonical">`, `<link rel="preload" as="image">` e `<script type="application/ld+json">`, e serializa o estado da Store em `window.__INITIAL_STATE__`.
3. **Hidratação no Browser (`hydrateRoot`):** O navegador pinta o HTML imediatamente na tela. Quando o bundle JS carrega, `hydrateRoot(container, <App />)` reconstrói a árvore virtual em memória a partir de `window.__INITIAL_STATE__` e **anexa os event listeners aos nós DOM já existentes**, sem recriar o HTML — *desde que o primeiro render do cliente produza exatamente a mesma árvore HTML que o servidor gerou*.

#### O Problema Real de Infraestrutura: Terminação TLS e Proxy Reverso (ADR 007 e ADR 011)
Em produção, o container Node.js do SSR não fica exposto diretamente na porta 443 da internet; ele roda em HTTP na porta interna (`3000` ou `8080`) atrás de camadas de **Proxy Reverso / Load Balancer** (Cloudflare, Akamai, AWS ALB ou NGINX) que fazem a **terminação SSL/TLS**.
- Quando o cliente acessa `https://www.armazemparaiba.com.br/produto/prod101`, o Load Balancer descriptografa o HTTPS e repassa a requisição em HTTP plano para o Node.js, adicionando os cabeçalhos `X-Forwarded-Proto: https` e `X-Forwarded-Host: www.armazemparaiba.com.br`.
- Se o servidor SSR ler `req.protocol` ingenuamente, ele enxergará `'http'` e gerará `<link rel="canonical" href="http://...">`, imagens `http://` (bloqueadas pelo navegador por **Mixed Content**) e URLs erradas no JSON-LD!
- Os **ADRs 007 e 011** determinam a resolução segura da origem pública: inspecionar `X-Forwarded-Proto` e validar `X-Forwarded-Host` contra uma **allowlist estrita de domínios da loja** (prevenindo ataques de *Host Header Injection* e *Cache Poisoning*).

---

### Etapa 2 — Código de Produção, Armadilhas & Tabela Comparativa

#### Exemplo de Produção: Resolução Segura de Origem (ADRs 007/011), Serialização Anti-XSS, Handler SSR e Hidratação React 18

```javascript
// 1. ecommerce-lab/storefront/src/core/app/ssr/resolveOrigin.js

/**
 * Implementação oficial dos ADRs 007 e 011:
 * Resolve o protocolo HTTPS e o host público atrás de Proxy Reverso / Load Balancer,
 * validando o Host contra uma allowlist para impedir Host Header Injection.
 */
const DEFAULT_PRODUCTION_HOST = 'www.armazemparaiba.com.br';
const ALLOWED_PUBLIC_HOSTS = new Set([
  'www.armazemparaiba.com.br',
  'm.armazemparaiba.com.br',
  'homolog.armazemparaiba.com.br',
  'localhost:3000',
  '127.0.0.1:3000',
]);

export function resolveSafePublicOrigin(req) {
  const rawHostHeader = req?.headers?.['x-forwarded-host'] || req?.headers?.host || '';
  // Em cadeias com múltiplos proxies (CDN -> ALB -> NGINX), pega o primeiro host da lista
  const candidateHost = String(rawHostHeader).split(',')[0].trim().toLowerCase();

  const safeHost = ALLOWED_PUBLIC_HOSTS.has(candidateHost)
    ? candidateHost
    : DEFAULT_PRODUCTION_HOST;

  const isLocalhost = safeHost.startsWith('localhost') || safeHost.startsWith('127.0.0.1');
  const rawProtoHeader = String(req?.headers?.['x-forwarded-proto'] || req?.protocol || '')
    .split(',')[0]
    .trim()
    .toLowerCase();

  // Força HTTPS em qualquer domínio público ou quando X-Forwarded-Proto indicar https
  const safeProtocol = rawProtoHeader === 'https' || !isLocalhost ? 'https' : 'http';

  return {
    protocol: safeProtocol,
    host: safeHost,
    origin: `${safeProtocol}://${safeHost}`,
  };
}
```

```javascript
// 2. ecommerce-lab/storefront/src/core/app/ssr/serializeState.js

/**
 * Serializa o estado da Store Redux para injeção dentro de <script> no HTML do SSR.
 * CRÍTICO DE SEGURANÇA: Um JSON.stringify(state) puro permite Stored XSS caso uma
 * resenha de cliente ou título de produto contenha a string "</script><script>alert(1)</script>".
 * O escape Unicode de <, >, &, U+2028 e U+2029 neutraliza 100% da quebra de tag <script>.
 */
const UNSAFE_HTML_CHARS = /[<>&\u2028\u2029]/g;
const UNICODE_ESCAPE_MAP = {
  '<': '\\u003c',
  '>': '\\u003e',
  '&': '\\u0026',
  '\u2028': '\\u2028',
  '\u2029': '\\u2029',
};

export function serializeStateForSsrScript(state) {
  return JSON.stringify(state).replace(
    UNSAFE_HTML_CHARS,
    (match) => UNICODE_ESCAPE_MAP[match]
  );
}

export function escapeHtmlAttr(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
```

```jsx
// 3. ecommerce-lab/storefront/src/core/app/ssr/pdpSsrHandler.jsx
import React from 'react';
import { renderToString } from 'react-dom/server';
import { Provider } from 'react-redux';
import { resolveSafePublicOrigin } from './resolveOrigin';
import { serializeStateForSsrScript, escapeHtmlAttr } from './serializeState';
import { buildPdpJsonLd, serializeJsonLdForScript } from '../../common/utils/seo/buildPdpJsonLd';

/**
 * Handler SSR da Página de Produto (Node.js / Express)
 */
export async function renderPdpPageSsr(req, res, { createStoreForRequest, fetchPdpCatalogData, PdpRootComponent }) {
  const { origin } = resolveSafePublicOrigin(req);
  const { productId } = req.params;

  // 1. Busca os dados do produto no back-end e cria uma Store ISOLADA para esta requisição
  const initialCatalogData = await fetchPdpCatalogData(productId, origin);
  const serverStore = createStoreForRequest(initialCatalogData);
  const state = serverStore.getState();

  // 2. Renderiza a árvore React de forma síncrona com o estado já populado
  const appMarkup = renderToString(
    <Provider store={serverStore}>
      <PdpRootComponent origin={origin} />
    </Provider>
  );

  // 3. Monta metadados canônicos, Preload da imagem Hero (LCP) e Grafo JSON-LD
  const product = state.product;
  const canonicalUrl = `${origin}${product?.route || `/produto/${productId}`}`;
  const rawHeroImg = product?.fullImageURLs?.[0] || null;
  const heroImageUrl = rawHeroImg
    ? rawHeroImg.startsWith('http')
      ? rawHeroImg
      : `${origin}${rawHeroImg}`
    : null;

  const jsonLdGraph = buildPdpJsonLd(state, origin);
  const safeInitialState = serializeStateForSsrScript(state);

  const htmlDocument = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtmlAttr(product?.displayName || 'Armazém Paraíba')}</title>
  <link rel="canonical" href="${escapeHtmlAttr(canonicalUrl)}" />
  ${
    heroImageUrl
      ? `<link rel="preload" as="image" href="${escapeHtmlAttr(heroImageUrl)}" fetchpriority="high" />`
      : ''
  }
  ${
    jsonLdGraph
      ? `<script type="application/ld+json">${serializeJsonLdForScript(jsonLdGraph)}</script>`
      : ''
  }
</head>
<body>
  <div id="root">${appMarkup}</div>
  <script>window.__INITIAL_STATE__ = ${safeInitialState};</script>
  <script src="/static/js/storefront-client.js" defer></script>
</body>
</html>`;

  res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').send(htmlDocument);
}
```

```jsx
// 4. ecommerce-lab/storefront/src/client/entryClient.jsx (Hidratação no Browser)
import React from 'react';
import { hydrateRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { createStoreForRequest } from '../state/createStore';
import { PdpRootComponent } from '../plugins/components/pdp/PdpRootComponent';

// Recupera o estado injetado pelo servidor Node.js e limpa a referência global
const preloadedState = window.__INITIAL_STATE__ || {};
delete window.__INITIAL_STATE__;

const clientStore = createStoreForRequest(preloadedState);
const rootElement = document.getElementById('root');

// hydrateRoot anexa eventos ao HTML existente sem recriar os nós DOM
hydrateRoot(
  rootElement,
  <Provider store={clientStore}>
    <PdpRootComponent origin={window.location.origin} />
  </Provider>
);
```

<div class="callout-alerta">
<p><strong>Armadilhas de Produção (Pitfalls) — Módulo 3.1:</strong></p>
<ul>
  <li><strong>Pitfall 1 — Store Redux Singleton no Servidor Node.js (Vazamento de Sessão Entre Clientes):</strong> No browser, cada aba pertence a um único usuário. No servidor Node.js, um único processo atende milhares de clientes simultaneamente. Se a Store for instanciada no topo do arquivo (fora da função do request), o Cliente B poderá receber o HTML renderizado com o CEP, o token OTP ou os dados pessoais do Cliente A!</li>
  <li><strong>Pitfall 2 — Hydration Mismatch (React Error #418 / #425) por leitura direta de <code>window</code> ou <code>localStorage</code> no Render:</strong> Escrever <code>const cep = typeof window !== 'undefined' ? localStorage.getItem('cep') : ''</code> no corpo do componente faz o servidor renderizar vazio e o browser renderizar o CEP salvo no 1º render. O React detecta a divergência de árvore e joga fora o DOM do SSR. Para dados exclusivos do browser, inicialize o estado idêntico ao servidor e sincronize dentro do <code>useEffect</code> (que só roda no cliente após a hidratação).</li>
  <li><strong>Pitfall 3 — XSS via <code>JSON.stringify(state)</code> sem escape de <code>&lt;/script&gt;</code>:</strong> O parser HTML do navegador não entende sintaxe JavaScript; ao encontrar a sequência literal <code>&lt;/script&gt;</code> dentro de uma string JSON (por exemplo, no comentário de uma avaliação maliciosa), ele encerra o bloco de script imediatamente e executa o restante como código arbitrário na página.</li>
</ul>
</div>

#### Tabela Comparativa: Ambiente Node.js (SSR) vs. Ambiente Browser (CSR / Hidratação)

| Dimensão Arquitetural | Servidor Node.js (Fase SSR) | Navegador do Cliente (Fase CSR / Hidratação) | Regra de Compatibilidade Universal (Isomórfica) |
| :--- | :--- | :--- | :--- |
| **Escopo de Memória** | Compartilhado por milhares de requisições concorrentes | Isolado para um único usuário por aba | Nunca guardar estado de requisição em variáveis globais de módulo |
| **APIs de DOM (`window`, `document`, `localStorage`)** | **Não existem** (`ReferenceError: window is not defined`) | Disponíveis nativamente | Acessar APIs do browser apenas dentro de `useEffect` ou Event Handlers |
| **Ciclo de Vida de Hooks** | Executa `useState` e `useMemo`; **NÃO executa `useEffect`** | Executa render inicial de hidratação e depois dispara todos os `useEffect` | O 1º render do componente nunca pode depender de efeito colateral para bater com o HTML do SSR |
| **Resolução de Protocolo e Origem** | Conexão interna chega em `http://` atrás do Load Balancer | `window.location.origin` já reflete `https://...` | Usar `resolveSafePublicOrigin(req)` validando `X-Forwarded-Proto` e *allowlist* (**ADRs 007/011**) |
| **Formatação de Moeda / Datas** | Container Linux pode estar em locale `en-US` / timezone `UTC` | Segue o sistema operacional do cliente (`pt-BR` / `America/Sao_Paulo`) | Explicitar sempre `Intl.NumberFormat('pt-BR', { currency: 'BRL' })` e `timeZone: 'America/Sao_Paulo'` |

---

### Etapa 3 — Entrega Contínua no Monorepo (`ecommerce-lab/storefront/`)

- **Diretório da Entrega:** `ecommerce-lab/storefront/src/core/app/ssr/` (`resolveOrigin.js`, `serializeState.js`, `pdpSsrHandler.jsx`) e `src/client/entryClient.jsx`.
- **O que construir:**
  1. Implementar `resolveSafePublicOrigin` seguindo os **ADRs 007 e 011** e `serializeStateForSsrScript` com proteção contra XSS.
  2. Implementar o servidor SSR em Node.js que cria uma Store por requisição, renderiza a PDP com `renderToString` e hidrata no cliente com `hydrateRoot` sem *Hydration Mismatch*.

---

<span class="anchor-h2" id="ecom3-mod3-2"></span>
## 2. Módulo 3.2 — SEO Técnico e Dados Estruturados Schema.org / JSON-LD (`#ecom3-mod3-2`)

### Etapa 1 — Conceito Direto ao Ponto & Problema Real de E-commerce

#### Como o Googlebot e o Google Merchant Center Enxergam uma Página de Produto
Quando o Google indexa uma PDP do Armazém Paraíba, ele busca no `<head>` um bloco `<script type="application/ld+json">` estruturado segundo o vocabulário **Schema.org**. É esse grafo JSON-LD que habilita os **Rich Snippets de Produto** na busca orgânica (exibindo preço, faixa de preço de variantes, selo *"Em estoque"*, estrelas de avaliação `4.8 ★ (127)` e a trilha de categorias *Eletroportáteis > Cozinha > Fritadeiras*) e valida automaticamente as ofertas do **Google Shopping / Merchant Center**.

**Qual é o problema real de e-commerce que derruba os Rich Snippets de uma loja?**
1. **Quebra de Paridade entre HTML Visível e JSON-LD:** Se a PDP renderiza na tela o preço promocional `R$ 2.899,00`, mas o JSON-LD emite o preço de tabela `3299.00` (ou emite `InStock` quando todos os SKUs estão esgotados), o Google aplica penalidade manual/automática por *Structured Data Mismatch* e suspende a exibição de preços da loja nos resultados de busca.
2. **Modelagem Errada de Variantes (`Offer` vs. `AggregateOffer`):** Um produto com SKU único (ex.: Smart TV Bivolt) tem um único preço; já uma Geladeira onde a variante `110V` custa `R$ 3.199,00` e a variante `220V` custa `R$ 2.999,00` possui uma faixa de preços. Emitir apenas um `Offer` arbitrário oculta a variante mais barata ou diverge do SKU selecionado.
3. **Emissão Inválida de `AggregateRating` com Zero Avaliações:** Emitir `"aggregateRating": { "ratingValue": "0", "reviewCount": 0 }` em produtos recém-cadastrados gera erro crítico no Google Search Console (*"Valor de reviewCount deve ser positivo"*).

#### As Regras Oficiais da Especificação (`src/core/common/utils/seo/specs/especificacao.md`)
O módulo gerador de JSON-LD do repositório segue um contrato determinístico:
- **Grafo Conectado (`@context: "https://schema.org"`, `@graph`):** Emite os nós `WebPage`, `Product` e `BreadcrumbList` (quando houver categorias) interligados por identificadores `@id` (`${canonicalUrl}#product`, `${canonicalUrl}#breadcrumb`).
- **Decisão `Offer` vs. `AggregateOffer`:**
  - Se houver **1 único SKU** (ou múltiplos SKUs com **exatamente o mesmo preço efetivo**), emite `"@type": "Offer"` com `price` formatado com duas casas decimais e ponto (`"2399.90"`).
  - Se houver **múltiplos SKUs com preços efetivos distintos**, emite `"@type": "AggregateOffer"` com `lowPrice`, `highPrice`, `offerCount` e o array `offers` detalhando cada SKU.
- **Fallback Resiliente de Moeda e Estoque:** Se `currencyCode` estiver ausente ou nulo no estado da store, assume **`"BRL"`**. Se ao menos um SKU estiver disponível, a disponibilidade geral é `https://schema.org/InStock`; se todos estiverem esgotados, emite `https://schema.org/OutOfStock`.
- **Guarda Estrita de `AggregateRating`:** Só anexa o nó `aggregateRating` se `reviewCount > 0` e `1 <= ratingValue <= 5`.

---

### Etapa 2 — Código de Produção, Armadilhas & Tabela Comparativa

#### Exemplo de Produção: Builder Puro e Determinístico `buildPdpJsonLd.js`

```javascript
// ecommerce-lab/storefront/src/core/common/utils/seo/buildPdpJsonLd.js

const DEFAULT_CURRENCY = 'BRL';
const SCHEMA_IN_STOCK = 'https://schema.org/InStock';
const SCHEMA_OUT_OF_STOCK = 'https://schema.org/OutOfStock';
const SCHEMA_NEW_CONDITION = 'https://schema.org/NewCondition';

/**
 * Normaliza entradas numéricas ou strings monetárias para Number finito >= 0
 */
function parsePriceValue(raw) {
  if (raw === null || raw === undefined || raw === '') return null;
  const parsed = typeof raw === 'number' ? raw : Number(String(raw).replace(',', '.'));
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

/**
 * Obtém o preço efetivo do SKU garantindo paridade com a regra visual da PDP (salePrice ?? listPrice)
 */
function resolveSkuEffectivePrice(sku, parentProduct) {
  const skuSale = parsePriceValue(sku?.salePrice);
  const skuList = parsePriceValue(sku?.listPrice);
  if (skuSale !== null && skuSale > 0) return skuSale;
  if (skuList !== null && skuList > 0) return skuList;

  const prodSale = parsePriceValue(parentProduct?.salePrice);
  const prodList = parsePriceValue(parentProduct?.listPrice);
  if (prodSale !== null && prodSale > 0) return prodSale;
  if (prodList !== null && prodList > 0) return prodList;
  return 0;
}

/**
 * Avalia disponibilidade de estoque do SKU suportando os formatos do catálogo OSF
 */
function checkSkuInStock(sku) {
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
 * Constrói o nó BreadcrumbList ordenado (position: 1..N) a partir da árvore de categorias
 */
export function buildBreadcrumbListNode(categories = [], cleanOrigin, canonicalUrl) {
  if (!Array.isArray(categories) || categories.length === 0) return null;

  const itemListElement = categories
    .filter((cat) => cat && (cat.displayName || cat.name))
    .map((cat, idx) => {
      const route = cat.route || `/categoria/${cat.id || idx + 1}`;
      const absoluteItemUrl = route.startsWith('http') ? route : `${cleanOrigin}${route}`;
      return {
        '@type': 'ListItem',
        position: idx + 1,
        name: cat.displayName || cat.name,
        item: absoluteItemUrl,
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
 * Gerador puro de grafo JSON-LD da PDP conforme src/core/common/utils/seo/specs/especificacao.md
 */
export function buildPdpJsonLd(state, origin = 'https://www.armazemparaiba.com.br') {
  const product = state?.product || state?.catalogRepository?.activeProduct;
  if (!product || !product.id) return null;

  const cleanOrigin = String(origin).replace(/\/+$/, '');
  const rawRoute = product.route || `/produto/${product.id}`;
  const canonicalUrl = rawRoute.startsWith('http') ? rawRoute : `${cleanOrigin}${rawRoute}`;

  // Fallback obrigatório para 'BRL' caso currencyCode seja nulo/vazio (Cenário 3 de samples/)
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

  const normalizedSkus = rawSkus.map((sku, index) => {
    const price = resolveSkuEffectivePrice(sku, product);
    const inStock = checkSkuInStock(sku);
    return {
      skuId: sku.repositoryId || sku.id || `${product.id}-sku-${index + 1}`,
      price,
      priceFormatted: price.toFixed(2),
      inStock,
      availabilityUrl: inStock ? SCHEMA_IN_STOCK : SCHEMA_OUT_OF_STOCK,
    };
  });

  const positivePrices = normalizedSkus.map((s) => s.price).filter((p) => p > 0);
  const uniqueFormattedPrices = [...new Set(positivePrices.map((p) => p.toFixed(2)))];
  const anyAvailable = normalizedSkus.some((s) => s.inStock);
  const overallAvailability = anyAvailable ? SCHEMA_IN_STOCK : SCHEMA_OUT_OF_STOCK;

  let offersNode;

  // Se houver múltiplos SKUs com preços distintos -> AggregateOffer
  if (normalizedSkus.length > 1 && uniqueFormattedPrices.length > 1) {
    const lowPrice = Math.min(...positivePrices).toFixed(2);
    const highPrice = Math.max(...positivePrices).toFixed(2);

    offersNode = {
      '@type': 'AggregateOffer',
      priceCurrency: currency,
      lowPrice,
      highPrice,
      offerCount: normalizedSkus.length,
      availability: overallAvailability,
      url: canonicalUrl,
      offers: normalizedSkus.map((s) => ({
        '@type': 'Offer',
        sku: s.skuId,
        priceCurrency: currency,
        price: s.priceFormatted,
        availability: s.availabilityUrl,
        itemCondition: SCHEMA_NEW_CONDITION,
        url: canonicalUrl,
      })),
    };
  } else {
    // SKU único ou múltiplos SKUs com mesmo preço -> Offer simples
    const singlePrice = (positivePrices[0] ?? 0).toFixed(2);
    offersNode = {
      '@type': 'Offer',
      sku: normalizedSkus[0].skuId,
      priceCurrency: currency,
      price: singlePrice,
      availability: overallAvailability,
      itemCondition: SCHEMA_NEW_CONDITION,
      url: canonicalUrl,
    };
  }

  const absoluteImages = (product.fullImageURLs || product.images || [])
    .filter(Boolean)
    .map((img) => (img.startsWith('http') ? img : `${cleanOrigin}${img}`));

  const productNode = {
    '@type': 'Product',
    '@id': `${canonicalUrl}#product`,
    name: product.displayName || product.name,
    sku: normalizedSkus[0].skuId,
    mpn: product.mpn || normalizedSkus[0].skuId,
    description: product.description || product.longDescription || product.displayName,
    ...(absoluteImages.length > 0 ? { image: absoluteImages } : {}),
    brand: {
      '@type': 'Brand',
      name:
        typeof product.brand === 'object'
          ? product.brand?.name || 'Armazém Paraíba'
          : product.brand || 'Armazém Paraíba',
    },
    offers: offersNode,
  };

  // Guarda estrita de AggregateRating: só emite quando reviewCount > 0 e ratingValue entre 1 e 5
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

  return {
    '@context': 'https://schema.org',
    '@graph': [
      webPageNode,
      productNode,
      ...(breadcrumbNode ? [breadcrumbNode] : []),
    ],
  };
}

export function serializeJsonLdForScript(jsonLdGraph) {
  return JSON.stringify(jsonLdGraph)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
}
```

<div class="callout-alerta">
<p><strong>Armadilhas de Produção (Pitfalls) — Módulo 3.2:</strong></p>
<ul>
  <li><strong>Pitfall 1 — Emitir <code>price: "R$ 2.399,90"</code> com símbolo monetário e vírgula dentro do JSON-LD:</strong> O validador do Schema.org e o Google Merchant Center exigem string numérica no formato IEEE/ISO com ponto decimal (<code>"2399.90"</code>) e código de moeda ISO 4217 separado em <code>"priceCurrency": "BRL"</code>. Strings com <code>R$</code> ou separador de milhar invalidam a oferta!</li>
  <li><strong>Pitfall 2 — Emitir <code>AggregateRating</code> quando <code>reviewCount === 0</code>:</strong> Muitos sistemas inicializam <code>reviews: { averageRating: 0, totalCount: 0 }</code> no banco. Se o builder não filtrar <code>reviewCount &gt; 0</code>, o Google Search Console reporta erro fatal de estruturação em todas as páginas de produtos novos.</li>
  <li><strong>Pitfall 3 — Deixar URLs relativas (<code>"/file/v1/products/tv.jpg"</code>) nos campos <code>image</code>, <code>url</code> ou <code>item</code> da <code>BreadcrumbList</code>:</strong> Todo campo do tipo URL no JSON-LD deve ser resolvido com a origem pública absoluta (<code>https://www.armazemparaiba.com.br/...</code>).</li>
</ul>
</div>

#### Tabela Comparativa: Tipos de Estruturas Schema.org Emitidas no SSR da PDP

| Entidade Schema.org | Condição de Emissão no `buildPdpJsonLd` | Campos Obrigatórios Validados pelo Google | O que Acontece se Houver Violação |
| :--- | :--- | :--- | :--- |
| **`Product`** | Sempre que `state.product.id` existir | `@id`, `name`, `sku`, `image` (URL absoluta), `brand`, `offers` | Página perde elegibilidade completa para Rich Snippets de Produto |
| **`Offer`** | 1 único SKU **ou** múltiplos SKUs todos com o mesmo preço efetivo | `priceCurrency` (`"BRL"`), `price` (`"2399.90"`), `availability`, `url` | Divergência de preço suspende o item no Google Merchant Center |
| **`AggregateOffer`** | 2 ou mais SKUs com **preços efetivos distintos** (ex.: 110V vs. 220V) | `priceCurrency`, `lowPrice`, `highPrice`, `offerCount`, `availability` | Sem `AggregateOffer`, o Google acusa conflito entre o preço de uma variante e outra |
| **`AggregateRating`** | **Somente** quando `reviewCount > 0` e `1 <= ratingValue <= 5` | `ratingValue` (`"4.8"`), `reviewCount` (inteiro positivo), `bestRating`, `worstRating` | Se emitido com `reviewCount: 0`, gera erro crítico no Search Console |
| **`BreadcrumbList`** | Somente quando `product.categories.length > 0` | `itemListElement` com objetos `ListItem` (`position: 1..N`, `name`, `item` absoluto) | Posição fora de ordem ou URL relativa invalida a trilha de navegação na SERP |

---

### Etapa 3 — Entrega Contínua no Monorepo (`ecommerce-lab/storefront/`)

- **Diretório da Entrega:** `ecommerce-lab/storefront/src/core/common/utils/seo/buildPdpJsonLd.js`.
- **O que construir:**
  1. Implementar o módulo puro `buildPdpJsonLd` e `serializeJsonLdForScript` atendendo a todos os requisitos de `src/core/common/utils/seo/specs/especificacao.md`.
  2. Integrar o gerador no `<head>` do handler SSR (`pdpSsrHandler.jsx`) garantindo paridade total entre o preço/estoque renderizados no HTML e os valores emitidos no JSON-LD.

---

<span class="anchor-h2" id="ecom3-mod3-3"></span>
## 3. Módulo 3.3 — Core Web Vitals (LCP, CLS, INP) e Otimização de DOM (`#ecom3-mod3-3`)

### Etapa 1 — Conceito Direto ao Ponto & Problema Real de E-commerce

#### As 3 Métricas Reais de Experiência do Usuário do Google (CrUX) na PDP
O Google mede o desempenho real da loja nos celulares dos clientes (Chrome User Experience Report — CrUX) através de três métricas fundamentais:
1. **LCP (*Largest Contentful Paint* — meta $\le 2.5\text{ s}$):** Tempo até o maior elemento visual acima da dobra (na PDP, a **1ª foto da galeria do produto**; na Home, o **banner Hero principal**) estar desenhado na tela.
2. **CLS (*Cumulative Layout Shift* — meta $\le 0.1$):** Estabilidade visual da página. Mede o quanto os elementos "pulam" enquanto o cliente tenta ler ou clicar (por exemplo, a foto do produto ou as opções de frete carregam sem altura reservada e empurram o botão *"Comprar"* para baixo no exato instante do toque).
3. **INP (*Interaction to Next Paint* — meta $\le 200\text{ ms}$):** Responsividade a interações. Mede o atraso entre o cliente tocar no botão de variante `"220V"` e o navegador pintar na tela o novo preço e a nova foto selecionada.

#### As Decisões Arquiteturais Reais do Repositório (ADRs 001 a 005 e ADR 014)
Para atingir nota verde nas três métricas em produção, o repositório `armazem-store` estabeleceu dois conjuntos de ADRs fundamentais:
- **ADRs 001 a 005 (Priorização Máxima do LCP & Proibição de Lazy-Load Acima da Dobra):**
  - Bibliotecas de carrossel e componentes genéricos `<Image>` costumam aplicar `loading="lazy"` em todas as imagens por padrão. Quando a imagem Hero acima da dobra recebe `loading="lazy"`, o *Preload Scanner* do navegador ignora a imagem durante o download do HTML e só inicia a requisição de rede depois que o layout CSS e o JavaScript do carrossel terminam de rodar — adicionando **800ms a 1.500ms** ao LCP!
  - **Regra dos ADRs 001–005:** A primeira imagem da PDP (`index === 0`) deve obrigatoriamente usar `loading="eager"`, `fetchPriority="high"`, `decoding="async"` e possuir um `<link rel="preload" as="image" href="..." fetchpriority="high">` injetado no `<head>` pelo SSR. Apenas as imagens secundárias (`index > 0`) recebem `loading="lazy"`.
- **ADR 014 (DOM Size & Lazy Mount Abaixo da Dobra Preservando o SSR):**
  - Uma PDP completa possui regiões muito pesadas abaixo da dobra: dezenas de avaliações com comentários e barras de estrelas, ficha técnica com 40 linhas e carrosséis de *"Quem viu, viu também"*.
  - Se o React montar e hidratar 2.500 nós DOM de uma só vez no carregamento inicial, a Main Thread fica bloqueada por centenas de milissegundos, degradando o **INP** quando o cliente tenta trocar a voltagem ou digitar o CEP no topo da página.
  - **Regra do ADR 014:** Usar `IntersectionObserver` com margem de antecipação (`rootMargin: '200px 0px'`) para **adiar a montagem dos componentes interativos pesados abaixo da dobra** até o usuário iniciar a rolagem em direção a eles, mantendo um container leve com `min-height` reservada e resumo SSR para **não prejudicar o SEO nem causar CLS**.

---

### Etapa 2 — Código de Produção, Armadilhas & Tabela Comparativa

#### Exemplo de Produção: Galeria Otimizada para LCP/CLS (ADRs 001–005) + `LazyMountBelowFold` (ADR 014)

```jsx
// 1. ecommerce-lab/storefront/src/plugins/components/pdp/CwvOptimizedPdpGallery.jsx
import React from 'react';

/**
 * Implementação oficial dos ADRs 001 a 005 (LCP & CLS na Galeria da PDP):
 * - Imagem índice 0 (Hero LCP): loading="eager" + fetchPriority="high" + width/height/aspect-ratio fixos.
 * - Imagens índice > 0 (Miniaturas): loading="lazy" + fetchPriority="auto".
 */
export function CwvOptimizedPdpGallery({ product, selectedSku, activeIndex = 0, onSelectIndex }) {
  const images = selectedSku?.images || product?.images || [];

  if (images.length === 0) {
    return (
      <div
        className="pdp-gallery-empty-skeleton"
        style={{ width: '100%', maxWidth: 560, aspectRatio: '1 / 1', minHeight: 400 }}
        aria-label="Sem imagem disponível"
      />
    );
  }

  const activeImage = images[activeIndex] || images[0];
  const isFirstImageActive = activeIndex === 0;

  return (
    <div className="cwv-pdp-gallery">
      {/* Container principal com aspect-ratio 1/1 reservado no CSS para garantir CLS = 0.00 */}
      <div
        className="cwv-pdp-gallery__stage"
        style={{
          width: '100%',
          maxWidth: 560,
          aspectRatio: '1 / 1',
          backgroundColor: '#fafafa',
          overflow: 'hidden',
        }}
      >
        <img
          key={`${product.id}-${selectedSku?.repositoryId}-hero-${activeImage.path}`}
          src={activeImage.url}
          alt={activeImage.altText || product.displayName}
          width={560}
          height={560}
          // ADRs 001-005: Jamais usar lazy na imagem inicial acima da dobra!
          loading={isFirstImageActive ? 'eager' : 'lazy'}
          fetchPriority={isFirstImageActive ? 'high' : 'auto'}
          decoding="async"
          style={{
            width: '100%',
            height: 'auto',
            aspectRatio: '1 / 1',
            objectFit: 'contain',
            display: 'block',
          }}
        />
      </div>

      {/* Faixa de miniaturas com altura mínima fixa (minHeight: 80px) para evitar Layout Shift */}
      <div
        className="cwv-pdp-gallery__thumbs"
        role="list"
        style={{ display: 'flex', gap: 8, minHeight: 80, marginTop: 12 }}
      >
        {images.map((img, idx) => {
          const isSelected = idx === activeIndex;
          return (
            <button
              key={`${product.id}-${selectedSku?.repositoryId}-thumb-${img.path}`}
              type="button"
              role="listitem"
              onClick={() => onSelectIndex(idx)}
              aria-pressed={isSelected}
              style={{ width: 76, height: 76, padding: 2 }}
            >
              <img
                src={img.url}
                alt={img.altText || `${product.displayName} miniatura ${idx + 1}`}
                width={72}
                height={72}
                loading="lazy"
                fetchPriority="auto"
                decoding="async"
                style={{ width: 72, height: 72, aspectRatio: '1 / 1', objectFit: 'cover' }}
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}
```

```jsx
// 2. ecommerce-lab/storefront/src/plugins/components/common/LazyMountSection.jsx
import React, { useState, useEffect, useRef } from 'react';

/**
 * Implementação oficial do ADR 014 — DOM Size & Lazy Mount com IntersectionObserver:
 * - No SSR e no carregamento inicial acima da dobra, mantém apenas o cabeçalho semântico
 *   e o resumo leve (`ssrSummaryFallback`) dentro de um container com `minHeight` reservado.
 * - Quando o scroll do usuário chega a 200px da seção (`rootMargin: '200px 0px'`),
 *   monta a árvore interativa completa (filtros de avaliações, paginação, galeria de fotos de clientes)
 *   e desconecta o observer para nunca desmontar de volta durante a rolagem.
 */
export function LazyMountSection({
  sectionId,
  title,
  minHeight = 380,
  rootMargin = '200px 0px',
  ssrSummaryFallback = null,
  children,
}) {
  const [hasEnteredViewport, setHasEnteredViewport] = useState(false);
  const sectionRef = useRef(null);

  useEffect(() => {
    if (hasEnteredViewport) return undefined;
    const targetEl = sectionRef.current;

    // Fallback imediato caso o ambiente não suporte IntersectionObserver
    if (
      !targetEl ||
      typeof window === 'undefined' ||
      typeof window.IntersectionObserver === 'undefined'
    ) {
      setHasEnteredViewport(true);
      return undefined;
    }

    const observer = new window.IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setHasEnteredViewport(true);
          observer.disconnect();
        }
      },
      { rootMargin, threshold: 0.01 }
    );

    observer.observe(targetEl);
    return () => observer.disconnect();
  }, [hasEnteredViewport, rootMargin]);

  return (
    <section
      id={sectionId}
      ref={sectionRef}
      aria-label={title}
      data-lazy-mounted={hasEnteredViewport}
      style={{
        minHeight: hasEnteredViewport ? undefined : minHeight,
        containIntrinsicSize: `auto ${minHeight}px`,
      }}
    >
      {hasEnteredViewport ? (
        children
      ) : (
        <div className="adr014-ssr-skeleton" style={{ minHeight }}>
          {ssrSummaryFallback}
        </div>
      )}
    </section>
  );
}
```

<div class="callout-alerta">
<p><strong>Armadilhas de Produção (Pitfalls) — Módulo 3.3:</strong></p>
<ul>
  <li><strong>Pitfall 1 — Colocar <code>loading="lazy"</code> na 1ª imagem da PDP ou no Banner Principal da Home (Violação dos ADRs 001 a 005):</strong> Nunca aplique <code>loading="lazy"</code> de forma cega em todas as fotos de um carrossel. Verifique sempre o índice: <code>loading={index === 0 ? 'eager' : 'lazy'}</code> e <code>fetchPriority={index === 0 ? 'high' : 'auto'}</code>.</li>
  <li><strong>Pitfall 2 — Colocar <code>fetchPriority="high"</code> em 15 imagens da vitrine ao mesmo tempo:</strong> Quando todas as imagens pedem prioridade alta, a fila HTTP/2 e HTTP/3 do navegador satura e a foto principal do LCP volta a competir por largura de banda com miniaturas secundárias. Use <code>fetchPriority="high"</code> em <strong>no máximo 1 ou 2 ativos críticos</strong> acima da dobra.</li>
  <li><strong>Pitfall 3 — Não desconectar o <code>IntersectionObserver</code> e desmontar a seção ao rolar para cima:</strong> Se você fizer <code>setHasEnteredViewport(entry.isIntersecting)</code> (alternando entre <code>true</code> e <code>false</code>), toda vez que o cliente rolar a página para cima a seção abaixo dele será destruída, mudando de altura brusca (causando <strong>CLS alto</strong>) e forçando remontagem cara na Main Thread (piorando o <strong>INP</strong>).</li>
</ul>
</div>

#### Tabela Comparativa: Estratégias de Otimização de Core Web Vitals na PDP

| Ativo / Região da PDP | Métrica Alvo | Configuração no SSR (`<head>` / HTML) | Configuração no Componente React | ADR de Referência |
| :--- | :--- | :--- | :--- | :--- |
| **1ª Foto do Produto (Hero Image)** | **LCP** ($\le 2.5\text{ s}$) & **CLS** ($\le 0.1$) | `<link rel="preload" as="image" href="..." fetchpriority="high" />` | `loading="eager"`, `fetchPriority="high"`, `width={560}`, `height={560}`, `aspectRatio: '1/1'` | **ADRs 001 a 005** |
| **Miniaturas 2..N da Galeria** | Economia de Banda & **CLS** | Sem preload no `<head>` | `loading="lazy"`, `fetchPriority="auto"`, `width={72}`, `height={72}` | **ADRs 001 a 005** |
| **Simulador de Frete & Cards de Preço** | **CLS** ($\le 0.1$) & **INP** ($\le 200\text{ ms}$) | Container com altura reservada | Skeleton de altura fixa (`minHeight`) durante o `loading` para não deslocar o rodapé | Boas práticas CWV |
| **Seção Completa de Avaliações Abaixo da Dobra** | **INP** ($\le 200\text{ ms}$), **DOM Size** & **CLS** | Resumo estático leve + JSON-LD `AggregateRating` já presente no `<head>` | `LazyMountSection` com `IntersectionObserver` (`rootMargin: '200px 0px'`) e `minHeight: 380` | **ADR 014** |

---

### Etapa 3 — Entrega Contínua no Monorepo (`ecommerce-lab/storefront/`)

- **Diretório da Entrega:** `ecommerce-lab/storefront/src/plugins/components/pdp/CwvOptimizedPdpGallery.jsx` e `src/plugins/components/common/LazyMountSection.jsx`.
- **O que construir:**
  1. Atualizar a galeria da PDP com `CwvOptimizedPdpGallery` aplicando `loading="eager"` e `fetchPriority="high"` apenas na imagem índice `0`, com reserva de `aspect-ratio: 1 / 1`.
  2. Encapsular a seção de listagem de avaliações abaixo da dobra no componente `LazyMountSection` (`IntersectionObserver` com `rootMargin: '200px 0px'` e `minHeight` contra CLS), preservando o resumo do SSR.

---

<span class="anchor-h2" id="ecom3-mod3-4"></span>
## 4. Módulo 3.4 — Testes Automatizados com Jest e Spec-Driven Development (`#ecom3-mod3-4`)

### Etapa 1 — Conceito Direto ao Ponto & Problema Real de E-commerce

#### O que é Spec-Driven Development (SDD) Guiado por `samples/` Reais?
Em sistemas de e-commerce tradicionais, os testes unitários costumam ser escritos *depois* do código usando objetos mockados inventados pelo próprio desenvolvedor (`{ id: 1, price: 10 }`). Quando o código vai para produção e encontra o estado real do catálogo do Oracle CX Commerce — onde um produto pode vir com `currencyCode: null`, `childSKUs` com strings monetárias ou `reviews.totalCount: 0` — o gerador de SEO quebra silenciosamente.

No repositório `osf/workspace` (`src/core/common/utils/seo/specs/`), a equipe adota o **Spec-Driven Development (SDD)**:
1. **A Especificação (`especificacao.md`) nasce primeiro:** Documenta todas as invariantes do domínio (regras de `Offer` vs. `AggregateOffer`, fallback `BRL`, omissão de `AggregateRating` zerado e `BreadcrumbList`).
2. **Snapshots Reais Congelados (`specs/samples/*.json`):** Em vez de mocks artificiais, a pasta `samples/` guarda extrações reais do `state.json` de produção representando os arquétipos críticos do catálogo:
   - `single-sku.json`: Produto com SKU único em estoque;
   - `multi-sku-variants.json`: Produto com variantes (110V e 220V) de preços e estoques distintos;
   - `out-of-stock-no-currency.json`: Produto 100% esgotado e sem `currencyCode` definido;
   - `product-with-reviews.json`: Produto com avaliações aprovadas e árvore completa de categorias.
3. **Suíte Jest Determinística:** Os testes importam diretamente os arquivos de `samples/` e fazem asserções cirúrgicas sobre os nós do grafo `@graph` emitido, servindo como portão de qualidade (*Quality Gate*) no CI/CD.

---

### Etapa 2 — Código de Produção, Armadilhas & Tabela Comparativa

#### Exemplo de Produção: Configuração do Jest (`jest.config.js`) e Testes de Contrato SDD

```javascript
// ecommerce-lab/storefront/jest.config.js
module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/src'],
  testMatch: ['**/__tests__/**/*.js', '**/?(*.)+(spec|test).js'],
  clearMocks: true,
  restoreMocks: true,
  collectCoverageFrom: [
    'src/core/common/utils/seo/**/*.js',
    'src/core/app/ssr/**/*.js',
    'src/plugins/selectors/**/*.js',
  ],
  coverageThreshold: {
    global: {
      branches: 90,
      functions: 95,
      lines: 95,
      statements: 95,
    },
  },
};
```

<div class="callout-alerta">
<p><strong>Armadilhas de Produção (Pitfalls) — Módulo 3.4:</strong></p>
<ul>
  <li><strong>Pitfall 1 — Vazar Mocks Globais (<code>global.fetch</code> ou <code>jest.spyOn</code>) entre Testes:</strong> Se um teste simula erro HTTP 500 substituindo <code>global.fetch = jest.fn(...)</code> e não limpa o mock no <code>afterEach</code> (ou via <code>clearMocks: true</code> e <code>restoreMocks: true</code> no <code>jest.config.js</code>), o teste seguinte herdará o mock quebrado e falhará de forma intermitente dependendo da ordem de execução.</li>
  <li><strong>Pitfall 2 — Usar <code>expect(jsonLd).toMatchSnapshot()</code> cego como único teste de SEO:</strong> Quando um snapshot grande de 200 linhas falha, desenvolvedores costumam rodar <code>jest -u</code> para atualizar o snapshot sem perceber que o campo <code>"@type": "AggregateOffer"</code> regrediu para <code>"Offer"</code> ou que <code>priceCurrency</code> virou <code>undefined</code>. Use sempre asserções explícitas nos campos de contrato do Schema.org!</li>
  <li><strong>Pitfall 3 — Mutar o objeto importado de <code>samples/</code> dentro de um teste:</strong> Em Node.js/Jest, módulos JSON importados são cacheados em memória. Se o Teste 1 fizer <code>sampleSingleSku.product.currencyCode = null</code> diretamente no objeto importado, o Teste 2 receberá o sample corrompido! Caso precise testar variações sobre um sample, faça clone profundo (<code>structuredClone(sampleSingleSku)</code>).</li>
</ul>
</div>

#### Tabela Comparativa: Abordagens de Teste no Front-end de E-commerce

| Abordagem de Teste | Fonte dos Dados de Entrada | Risco de Regressão Silenciosa | Velocidade de Execução | Adequação para Módulos SSR / SEO JSON-LD |
| :--- | :--- | :--- | :--- | :--- |
| **Testes com Mocks Artificiais (`{ id: 1 }`)** | Inventada manualmente pelo dev | **Alto:** Não reflete campos ausentes ou aninhamentos reais do OSF | Ultrarrápida (< 10ms) | **Insuficiente** (não valida contratos reais do catálogo) |
| **Snapshot Testing Cego (`toMatchSnapshot`)** | Qualquer objeto | **Muito Alto:** `jest -u` aprova regressões de schema sem revisão | Rápida | **Perigoso** quando usado isoladamente sem asserções de contrato |
| **Spec-Driven Development (SDD) com `samples/` Reais** | Snapshots congelados do `state.json` real de produção (`specs/samples/`) | **Mínimo:** Asserções explícitas validam cada regra de `especificacao.md` | Ultrarrápida (< 20ms em ambiente Node) | **Padrão Oficial de Produção (`osf/workspace`)** |

---

### Etapa 3 — Entrega Contínua no Monorepo (`ecommerce-lab/storefront/`)

- **Diretório da Entrega:** `ecommerce-lab/storefront/jest.config.js` e `src/core/common/utils/seo/specs/`.
- **O que construir:**
  1. Configurar o Jest no pacote `storefront/` com `clearMocks: true` e `restoreMocks: true`.
  2. Estruturar o diretório `src/core/common/utils/seo/specs/samples/` com os 4 snapshots reais de catálogo e a suíte completa `buildPdpJsonLd.spec.js`.

---

<span class="anchor-h2" id="ecom3-lab"></span>
## 5. Projeto Prático 3: Gerador e Validador SSR de JSON-LD (`Product` + `BreadcrumbList`) Guiado por Samples (`#ecom3-lab`)

### 5.1 Objetivo e Contexto de Engenharia
Construir e testar com **100% de precisão**, dentro de `ecommerce-lab/storefront/src/core/common/utils/seo/`, o módulo puro em JavaScript responsável por receber o `state.json` real do catálogo no SSR e emitir o grafo `<script type="application/ld+json">` completo de uma PDP, validado por uma suíte **Jest** guiada pelos 4 cenários de `samples/`.

### 5.2 Os 2 Requisitos Obrigatórios de Aceite (Definition of Done)
1. **Requisito 1 — Emissão Dinâmica de `Product`, `Offer`/`AggregateOffer`, `AggregateRating` e `BreadcrumbList`:**
   - Emitir `Offer` quando houver SKU único (ou variantes com mesmo preço) e `AggregateOffer` (`lowPrice`, `highPrice`, `offerCount`, `offers`) quando houver múltiplos SKUs com preços distintos;
   - Garantir fallback automático para `"priceCurrency": "BRL"` quando a moeda estiver ausente e `"availability": "https://schema.org/OutOfStock"` quando nenhum SKU tiver estoque;
   - Emitir `AggregateRating` exclusivamente quando o produto possuir avaliações válidas (`reviewCount > 0`), e montar a `BreadcrumbList` ordenada (`position: 1..N`) a partir da árvore de categorias.
2. **Requisito 2 — Suíte Jest Guiada pelos 4 Cenários de `samples/` + Teste Anti-XSS:**
   - Validar os 4 payloads reais congelados em `src/core/common/utils/seo/specs/samples/` e garantir que `serializeJsonLdForScript` escape qualquer tentativa de injeção de `</script>`.

### 5.3 Arquitetura de Arquivos do Projeto Prático 3 no Monorepo

```text
ecommerce-lab/storefront/
├── jest.config.js
└── src/
    └── core/
        └── common/
            └── utils/
                └── seo/
                    ├── buildPdpJsonLd.js                        # Gerador puro de grafo JSON-LD + serializador anti-XSS
                    └── specs/
                        ├── especificacao.md                     # Contrato formal SDD do grafo Schema.org da PDP
                        ├── buildPdpJsonLd.spec.js               # Suíte Jest validando os 4 cenários + segurança SSR
                        └── samples/
                            ├── index.js                         # Exportador dos 4 samples reais congelados
                            ├── single-sku.json                  # Cenário 1: SKU único em estoque
                            ├── multi-sku-variants.json          # Cenário 2: Variantes 110V/220V com preços distintos
                            ├── out-of-stock-no-currency.json    # Cenário 3: Sem estoque e sem currencyCode (fallback BRL)
                            └── product-with-reviews.json        # Cenário 4: Com avaliações (4.8 / 127) e 3 categorias
```

### 5.4 Implementação Completa dos 4 `samples/` e da Suíte Jest (`buildPdpJsonLd.spec.js`)

```javascript
// 1. ecommerce-lab/storefront/src/core/common/utils/seo/specs/samples/index.js

/**
 * Cenário 1: Produto com SKU único em estoque e sem avaliações cadastradas
 */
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

/**
 * Cenário 2: Produto com múltiplos SKUs (110V e 220V) com preços e estoques distintos
 */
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

/**
 * Cenário 3: Produto 100% sem estoque e sem currencyCode explícito (deve assumir fallback BRL e OutOfStock)
 */
export const sampleOutOfStockNoCurrency = {
  product: {
    id: 'prod-ar-9000',
    displayName: 'Ar-Condicionado Split Inverter 9000 BTUs',
    brand: 'LG',
    route: '/ar-condicionado-lg-9000/p/prod-ar-9000',
    currencyCode: null,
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

/**
 * Cenário 4: Produto com avaliações aprovadas (AggregateRating) e árvore completa de 3 categorias (BreadcrumbList)
 */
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
        salePrice: 349.9, // Mesmo preço do SKU 110V -> deve emitir Offer simples!
        listPrice: 449.9,
        inStock: true,
        stockLevel: 18,
      },
    ],
  },
};
```

```javascript
// 2. ecommerce-lab/storefront/src/core/common/utils/seo/specs/buildPdpJsonLd.spec.js
import { buildPdpJsonLd, serializeJsonLdForScript } from '../buildPdpJsonLd';
import {
  sampleSingleSku,
  sampleMultiSkuVariants,
  sampleOutOfStockNoCurrency,
  sampleProductWithReviews,
} from './samples';

describe('Projeto Prático 3 — Suíte Jest SDD do Gerador SSR de JSON-LD (PDP)', () => {
  const PUBLIC_ORIGIN = 'https://www.armazemparaiba.com.br';

  const findNodeByType = (graphRoot, schemaType) =>
    graphRoot?.['@graph']?.find((node) => node['@type'] === schemaType);

  test('Cenário 1 (samples/single-sku.json): emite Product com Offer simples, preço 2399.90, InStock e sem AggregateRating', () => {
    const graphRoot = buildPdpJsonLd(sampleSingleSku, PUBLIC_ORIGIN);

    expect(graphRoot['@context']).toBe('https://schema.org');
    const productNode = findNodeByType(graphRoot, 'Product');

    expect(productNode).toBeDefined();
    expect(productNode.name).toBe('Smart TV LED 50" 4K Samsung Crystal UHD');
    expect(productNode.sku).toBe('sku-tv-50-bivolt');
    expect(productNode.image).toEqual([
      'https://www.armazemparaiba.com.br/file/v1/products/tv-50-front.jpg',
    ]);

    expect(productNode.offers).toEqual({
      '@type': 'Offer',
      sku: 'sku-tv-50-bivolt',
      priceCurrency: 'BRL',
      price: '2399.90',
      availability: 'https://schema.org/InStock',
      itemCondition: 'https://schema.org/NewCondition',
      url: 'https://www.armazemparaiba.com.br/smart-tv-led-50-4k-samsung/p/prod-tv-50',
    });

    // Como não há avaliações no sample 1, aggregateRating deve ser undefined
    expect(productNode.aggregateRating).toBeUndefined();
  });

  test('Cenário 2 (samples/multi-sku-variants.json): emite AggregateOffer com lowPrice 2999.00 e highPrice 3199.00', () => {
    const graphRoot = buildPdpJsonLd(sampleMultiSkuVariants, PUBLIC_ORIGIN);
    const productNode = findNodeByType(graphRoot, 'Product');

    expect(productNode.offers['@type']).toBe('AggregateOffer');
    expect(productNode.offers.priceCurrency).toBe('BRL');
    expect(productNode.offers.lowPrice).toBe('2999.00');
    expect(productNode.offers.highPrice).toBe('3199.00');
    expect(productNode.offers.offerCount).toBe(2);
    // Basta 1 variante estar disponível (110V) para a oferta agregada estar InStock
    expect(productNode.offers.availability).toBe('https://schema.org/InStock');
    expect(productNode.offers.offers).toHaveLength(2);
    expect(productNode.offers.offers[0].availability).toBe('https://schema.org/InStock');
    expect(productNode.offers.offers[1].availability).toBe('https://schema.org/OutOfStock');
  });

  test('Cenário 3 (samples/out-of-stock-no-currency.json): assume fallback BRL, OutOfStock e omite BreadcrumbList vazia', () => {
    const graphRoot = buildPdpJsonLd(sampleOutOfStockNoCurrency, PUBLIC_ORIGIN);
    const productNode = findNodeByType(graphRoot, 'Product');
    const breadcrumbNode = findNodeByType(graphRoot, 'BreadcrumbList');

    expect(productNode.offers['@type']).toBe('Offer');
    expect(productNode.offers.priceCurrency).toBe('BRL');
    expect(productNode.offers.price).toBe('1899.00');
    expect(productNode.offers.availability).toBe('https://schema.org/OutOfStock');
    expect(breadcrumbNode).toBeUndefined();
  });

  test('Cenário 4 (samples/product-with-reviews.json): emite AggregateRating e BreadcrumbList ordenada 1..3', () => {
    const graphRoot = buildPdpJsonLd(sampleProductWithReviews, PUBLIC_ORIGIN);
    const productNode = findNodeByType(graphRoot, 'Product');
    const breadcrumbNode = findNodeByType(graphRoot, 'BreadcrumbList');

    // Os 2 SKUs possuem o mesmo preço (349.90), logo emite Offer simples
    expect(productNode.offers['@type']).toBe('Offer');
    expect(productNode.offers.price).toBe('349.90');

    expect(productNode.aggregateRating).toEqual({
      '@type': 'AggregateRating',
      ratingValue: '4.8',
      reviewCount: 127,
      bestRating: '5',
      worstRating: '1',
    });

    expect(breadcrumbNode).toBeDefined();
    expect(breadcrumbNode.itemListElement).toHaveLength(3);
    expect(breadcrumbNode.itemListElement.map((i) => i.position)).toEqual([1, 2, 3]);
    expect(breadcrumbNode.itemListElement[2]).toEqual({
      '@type': 'ListItem',
      position: 3,
      name: 'Fritadeiras',
      item: 'https://www.armazemparaiba.com.br/eletroportateis/cozinha/fritadeiras',
    });
  });

  test('Segurança SSR: serializeJsonLdForScript neutraliza injeção de </script> no JSON-LD', () => {
    const xssPayload = structuredClone(sampleSingleSku);
    xssPayload.product.displayName = 'Smart TV </script><script>window.pwned=true</script>';

    const graphRoot = buildPdpJsonLd(xssPayload, PUBLIC_ORIGIN);
    const safeString = serializeJsonLdForScript(graphRoot);

    expect(safeString).not.toContain('</script>');
    expect(safeString).toContain('\\u003c/script\\u003e');
  });
});
```

<div class="callout-dica">
<p><strong>Checklist de Code Review do Projeto Prático 3 (Fechamento das Fases 1 e 2 — Storefront):</strong></p>
<ol>
  <li><strong>Conformidade ADRs 007 e 011:</strong> Simule no teste uma requisição SSR chegando com <code>req.protocol = 'http'</code>, <code>X-Forwarded-Proto: https</code> e <code>X-Forwarded-Host: evil-attacker.com</code>. Confirme que <code>resolveSafePublicOrigin(req)</code> rejeita o host malicioso e retorna <code>https://www.armazemparaiba.com.br</code>.</li>
  <li><strong>Verificação dos 4 Cenários Jest:</strong> Execute <code>npx jest src/core/common/utils/seo/specs/buildPdpJsonLd.spec.js</code> e confirme 100% de aprovação nos 4 cenários de <code>samples/</code> e no teste de sanitização Anti-XSS.</li>
  <li><strong>Auditoria Core Web Vitals (ADRs 001–005 e ADR 014):</strong> Inspecione o HTML gerado pelo SSR da PDP e confirme que a tag <code>&lt;link rel="preload" as="image" fetchpriority="high"&gt;</code> aponta para a mesma URL da 1ª foto renderizada com <code>loading="eager"</code>, e que a seção de avaliações abaixo da dobra permanece desmontada com <code>minHeight: 380px</code> até a rolagem atingir <code>200px</code> de proximidade.</li>
</ol>
</div>

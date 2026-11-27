# E-commerce LAB — Módulo 1 (Trilha 1): React 18, Hooks & Componentização para E-commerce

> **Referência de Formatação para o Antigravity Design:** Este documento segue a estrutura semântica da página Jihad (`modules/react-modulo-01.html`), contendo as âncoras oficiais (`#ecom1-arquitetura`, `#ecom1-mod1-1`, `#ecom1-mod1-2`, `#ecom1-mod1-3`, `#ecom1-mod1-4`, `#ecom1-lab`), blocos de callout (`callout-alerta`, `callout-dica`), tabelas comparativas e a metodologia pedagógica de 3 etapas do plano oficial.

---

<span class="anchor-h2" id="ecom1-arquitetura"></span>
## 1. Visão Geral & Arquitetura do Monorepo (`#ecom1-arquitetura`)

O **E-commerce LAB** é um programa de engenharia de software Full-Stack desenhado sobre a arquitetura real de produção do ecossistema **Armazém Paraíba**:
- **Front-end (Fases 1 e 2 — Trilhas 1 a 3):** Baseado diretamente no repositório `osf/workspace` (`packages/apps/armazem-store`), construído sobre o **Oracle CX Commerce — Open Storefront Framework (OSF)** com **React 18**, **Redux**, **Redux-Saga**, **Server-Side Rendering (SSR)** em Node.js, **SEO Técnico (JSON-LD / Schema.org)**, **Core Web Vitals (LCP, CLS, INP)** e **Spec-Driven Development (SDD)** com **Jest**.
- **Back-end de Integração (Fases 3 a 5 — Trilhas 4 a 8):** Microsserviço de integração consumido pelo Storefront através das rotas `/integracao/*` (via proxy `armazem-api/index.js`), construído com **Python 3.12**, **Pydantic v2**, **HTTPX**, **Django 5**, **Django REST Framework (DRF)**, **PostgreSQL**, **Redis (`django-redis`)**, **Celery 5**, **RabbitMQ**, **Celery Beat (`django-celery-beat`)**, **Apache Kafka / Redis Streams**, **Server-Sent Events (SSE)** e **Django Channels (WebSockets/ASGI)**.

### 1.1 Arquitetura do Projeto Contínuo (`ecommerce-lab/`)

Em vez de scripts descartáveis ou exemplos isolados de *"Hello World"*, todos os 29 sub-módulos e 8 projetos práticos convergem na evolução incremental de um **único monorepo Full-Stack**. O Storefront React/OSF construído nas primeiras trilhas passa a consumir, de ponta a ponta, os endpoints REST, os caches no Redis, as filas assíncronas do Celery, as rotinas periódicas do Beat e os canais de streaming em tempo real construídos no back-end Python/Django.

```text
ecommerce-lab/
├── storefront/                 # Trilhas 1 a 3 (React 18, Hooks, ADR 015, Redux-Saga, Plugins OSF, SSR, JSON-LD, CWV e Jest)
│   ├── package.json            # Manifesto do app (inspirado em packages/apps/armazem-store/package.json e occ.aliases)
│   └── src/
│       ├── core/               # Clientes de API (armazem-api), utilitários SSR, SEO JSON-LD e specs/samples
│       └── plugins/            # Componentes, Contexts, Custom Hooks, Actions, Endpoints, Selectors e Subscribers
├── integracao-api/             # Trilhas 4 a 8 (Python 3.12, Django 5, DRF, Celery, Beat, Kafka/Redis Streams, SSE e Channels)
│   ├── Dockerfile              # Build multi-stage seguro para produção (usuário não-root, Gunicorn/Uvicorn ASGI)
│   ├── core_integracao/        # Pacote de domínio puro (Value Objects imutáveis, schemas Pydantic v2, clientes HTTPX)
│   ├── config/                 # Settings 12-Factor, WSGI/ASGI, Celery App e roteamento de filas (critical / batch)
│   └── integracao/             # Apps Django/DRF (/integracao/frete, /avaliacoes, /otp, /pedidos/<id>/stream)
└── docker-compose.yml          # Orquestração: PostgreSQL, Redis, RabbitMQ, Workers (critical/batch), Beat, Flower e Stream
```

### 1.2 Metodologia de Estudo e Mentoria em 3 Etapas

Cada sessão deste curso é conduzida no ritmo de um ambiente real de engenharia sênior, estruturada em **três etapas obrigatórias**:

1. **Etapa 1 — Conceito Direto ao Ponto & Problema Real de E-commerce:** Explicação objetiva do fundamento técnico, por que ele existe na arquitetura e qual dor real de produção (como vazamento de dados entre produtos na PDP, corrida de requisições de frete, *overselling* de estoque ou gargalo de LCP) ele resolve.
2. **Etapa 2 — Código de Produção, Armadilhas & Tabelas Comparativas:** Implementações completas com padrões reais do ecossistema, acompanhadas de alertas sobre **bugs silenciosos**, **condições de corrida (*race conditions*)**, **problemas de concorrência** e **degradação de performance**, além de matrizes comparativas para tomada de decisão arquitetural.
3. **Etapa 3 — Construção Contínua & Entrega no Monorepo `ecommerce-lab/`:** Passo a passo prático do que é entregue no repositório ao final de cada sub-módulo, culminando no **Projeto Prático** integrador com checklist de *Code Review*.

<div class="callout-dica">
<p><strong>Prompt de Referência para Sessões de Mentoria Prática:</strong></p>
<pre><code>Atue como meu mentor sênior de engenharia de software para um grande e-commerce
(que usa React + Oracle OSF no front-end e Python + Django + Celery + Schedule +
Streaming no back-end).
Estamos estudando o [MÓDULO X.Y - NOME DO MÓDULO].
Siga este formato de aula:
1. Explique o conceito de forma direta, mostrando por que ele existe e qual
   problema real de e-commerce ele resolve.
2. Mostre exemplos de código de produção (evitando exemplos artificiais de "Hello
   World") e aponte armadilhas comuns (bugs silenciosos, problemas de performance ou
   concorrência).
3. Ao final da explicação, vá criando comigo um projeto real e de forma contínua
   para eu ir escrevendo o código e montando uma aplicação real junto de você
   (professor).</code></pre>
</div>

### 1.3 Mapa Geral do Curso (5 Fases, 8 Trilhas, 29 Sub-Módulos e 8 Projetos)

| Fase | Trilha / Módulo | Foco Principal de Engenharia | Entregável Prático no Monorepo `ecommerce-lab/` |
| :--- | :--- | :--- | :--- |
| **Fase 1** | **Módulo 1 (Trilha 1)** | React 18, Reconciliação, Hooks, `AbortController`, Posse de Estado (**ADR 015**), Context API e Máscaras | **Projeto 1:** Mini-PDP com Troca de SKU e Simulador de Frete blindado contra *stale state* |
| **Fase 1** | **Módulo 2 (Trilha 2)** | Redux Normalizado, Selectors Memoizados (Reselect), Generators, Redux-Saga (`takeLatest`) e Plugins OSF | **Projeto 2:** Fluxo Completo de Autenticação OTP Multicanal + Lista de Favoritos |
| **Fase 2** | **Módulo 3 (Trilha 3)** | SSR Node.js (ADRs 007/011), SEO JSON-LD (`Product`/`Offer`), Core Web Vitals (ADRs 001–005, 014) e Jest SDD | **Projeto 3:** Gerador e Validador SSR de JSON-LD (`Product` + `BreadcrumbList`) Guiado por `samples/` |
| **Fase 3** | **Módulo 4 (Trilha 4)** | Python 3.12 (`dataclass`, Decorators), Pydantic v2, HTTPX Resiliente, `asyncio` Paralelo, Pytest e Docker | **Projeto 4:** Cliente Integrador Resiliente de Catálogo e Frete (CLI + Pytest Offline) |
| **Fase 3** | **Módulo 5 (Trilha 5)** | Django 5, Middlewares de Proxy OSF, ORM Avançado (Zero N+1, `on_commit`), DRF Throttling e Redis (**ADR 016**) | **Projeto 5:** API Back-end `/integracao/` (Frete com Cache, Avaliações Zero N+1 e OTP com Rate Limit) |
| **Fase 4** | **Módulo 6 (Trilha 6)** | Celery 5, Redis vs. RabbitMQ, Tasks Idempotentes, Fallback Multicanal, Filas `critical`/`batch`, Canvas `chord` e Flower | **Projeto 6:** Pipeline Assíncrono de OTP Multicanal e Importação Paralela de Avaliações com Aquecimento Redis |
| **Fase 4** | **Módulo 7 (Trilha 7)** | Agendamento Distribuído com Celery Beat Singleton, `django-celery-beat`, Timezones, `expires` e Redis Distributed Lock | **Projeto 7:** Motor de Rotinas Agendadas (Job 10 min de Reviews/Termos + Job 03:00 de Limpeza com `cache.lock`) |
| **Fase 5** | **Módulo 8 (Trilha 8)** | Event Streaming (Kafka / Redis Streams em Micro-lotes), `StreamingHttpResponse` (100k linhas), SSE e Django Channels | **Projeto 8:** Stream de Estoque/Preço, Exportador CSV de Memória Constante $O(1)$ e Status PIX em Tempo Real |

---

<span class="anchor-h2" id="ecom1-mod1-1"></span>
## 2. Módulo 1.1 — Fundamentos do React 18 e Renderização (`#ecom1-mod1-1`)

### Etapa 1 — Conceito Direto ao Ponto & Problema Real de E-commerce

#### O Motor de Reconciliação (React Fiber) e a Persistência de Árvore no OSF
No React 18, cada componente montado corresponde a um nó na árvore interna do **React Fiber**. Quando ocorre uma atualização de estado ou de propriedades (`props`), o React executa duas fases distintas:
1. **Fase de Render (Pura e Calculada em Memória):** O React invoca as funções de componente para construir a nova árvore virtual e aplica o algoritmo heurístico de **Diffing**, comparando cada elemento novo com o anterior a partir de dois critérios fundamentais: o **tipo do elemento (`type`)** e a **chave de identidade (`key`)**.
2. **Fase de Commit (Mutação Cirúrgica no DOM Real):** O React aplica no DOM nativo apenas as diferenças detectadas, preservando as instâncias e o estado interno dos nós cujo `type` e `key` permaneceram iguais na mesma posição da árvore.

**Qual é o problema real de e-commerce que isso provoca na PDP (Página de Detalhe de Produto)?**
No **Oracle CX Commerce (OSF)** (`packages/apps/armazem-store/package.json`), todas as páginas de produto compartilham a mesma estrutura de layout e os mesmos containers de widgets. Quando o cliente está visualizando a **Geladeira Frost Free (`/produto/geladeira-frost-free/prod101`)** e clica em um card de recomendação para abrir o **Fogão 5 Bocas (`/produto/fogao-5-bocas/prod202`)**:
- O roteador do OSF **não desmonta a árvore de widgets da PDP** (comportamento crítico documentado no **ADR 015**).
- Como o componente raiz da PDP permanece na mesma posição da árvore com o mesmo `type`, o React **reutiliza a instância montada** e apenas injeta novas `props` (`props.product` muda de `prod101` para `prod202`).
- Se a galeria de fotos, os seletores de SKU ou os carrosséis utilizarem **índices de array (`key={index}`)** como chave, o React entende que o item de índice `0` do Fogão é o *mesmo nó DOM* que o item de índice `0` da Geladeira! Consequentemente, estados internos do DOM (como uma imagem que falhou e disparou fallback de `onError`, a posição de zoom/scroll ou o slide ativo de um carrossel) ficam **presos no produto anterior**.

#### Props, Imutabilidade Estrita e Composição vs. Herança
- **Imutabilidade de Props (`Object.is`):** As `props` que chegam a um widget vindas da store global do OSF/Redux são referências compartilhadas em memória. Chamar métodos mutáveis in-place como `props.product.childSKUs.sort(...)` ou `props.images.reverse()` **corrompe silenciosamente a store global** e faz com que seletores baseados em comparação de referência (`prevProps.childSKUs === nextProps.childSKUs`) não detectem alterações.
- **Composição de Componentes vs. Herança:** Em um grande storefront, variações de vitrine (Card de Oferta Relâmpago, Card de Retirada em Loja, Card de Marketplace) nunca devem estender classes base via herança (`class FlashSaleCard extends BaseProductCard`). Em vez disso, utiliza-se **composição declarativa** via `children` e *slots* de renderização (`badgeSlot`, `footerSlot`, `priceSlot`), mantendo componentes desacoplados e testáveis.

---

### Etapa 2 — Código de Produção, Armadilhas & Tabela Comparativa

#### Exemplo de Produção: Galeria de PDP com Chaves Compostas Estáveis, Ordenação Imutável de SKUs e Composição

```jsx
// ecommerce-lab/storefront/src/plugins/components/pdp/ProductGalleryAndCard.jsx
import React from 'react';

/**
 * ERRADO (Anti-Padrão de Produção):
 * 1. Mutação direta de props.childSKUs com .sort() altera o array original na Store Redux/OSF.
 * 2. Uso de key={idx} faz o React reaproveitar o mesmo nó <img> ao trocar de SKU ou Produto.
 */
export function BrokenProductGallery({ product, selectedSku }) {
  // BUG SILENCIOSO: .sort() muta o array original dentro de props.product!
  const sortedSkus = product.childSKUs.sort((a, b) => a.salePrice - b.salePrice);

  return (
    <div className="pdp-gallery-broken">
      {selectedSku.images.map((img, idx) => (
        // BUG DE RECONCILIAÇÃO: key={idx} mantém estado DOM obsoleto na troca de SKU/Produto
        <img key={idx} src={img.url} alt={product.displayName} />
      ))}
    </div>
  );
}

/**
 * CORRETO (Padrão de Produção OSF / React 18):
 * 1. Cópia rasa imutável ([...childSKUs].sort()) preserva a integridade da Store.
 * 2. Chave semântica composta (productId + skuId + imagePath) força o React a reconciliar
 *    corretamente cada ativo visual na troca de variante ou de produto.
 */
export function ProductionProductGallery({ product, selectedSku, onSelectImage, activeImagePath }) {
  const images = selectedSku?.images || product?.images || [];

  // Ordenação 100% imutável: cria nova referência de array antes de ordenar
  const sortedSkus = [...(product?.childSKUs || [])].sort(
    (a, b) => (a.salePrice ?? a.listPrice) - (b.salePrice ?? b.listPrice)
  );

  return (
    <section className="pdp-gallery" aria-label={`Galeria de fotos de ${product.displayName}`}>
      <div className="pdp-gallery__thumbnails" role="list">
        {images.map((img) => {
          // Chave composta e determinística atrelada à identidade real do domínio
          const stableKey = `${product.id}-${selectedSku?.repositoryId || 'base'}-${img.path}`;
          const isSelected = activeImagePath === img.path;

          return (
            <button
              key={stableKey}
              type="button"
              role="listitem"
              className={`thumb-btn ${isSelected ? 'thumb-btn--active' : ''}`}
              onClick={() => onSelectImage(img.path)}
              aria-pressed={isSelected}
            >
              <img
                src={img.url}
                alt={img.altText || `${product.displayName} - ${selectedSku?.color || ''}`}
                width={72}
                height={72}
              />
            </button>
          );
        })}
      </div>

      <div className="pdp-gallery__sku-summary">
        <span>Menor preço entre {sortedSkus.length} variantes: </span>
        <strong>
          {sortedSkus[0]
            ? `R$ ${(sortedSkus[0].salePrice ?? sortedSkus[0].listPrice).toFixed(2)}`
            : 'Indisponível'}
        </strong>
      </div>
    </section>
  );
}

/**
 * Padrão de Composição de Componentes para Cards de Vitrine (Slots declarativos em vez de herança)
 */
export function ProductSurfaceCard({ product, badgeSlot, priceSlot, actionSlot, onOpenProduct }) {
  return (
    <article className="product-card" data-product-id={product.id}>
      {badgeSlot && <div className="product-card__badge">{badgeSlot}</div>}
      <button
        type="button"
        className="product-card__link"
        onClick={() => onOpenProduct(product.id)}
      >
        <img
          src={product.primaryFullImageURL}
          alt={product.displayName}
          width={220}
          height={220}
        />
        <h3 className="product-card__title">{product.displayName}</h3>
      </button>
      <div className="product-card__pricing">{priceSlot}</div>
      <footer className="product-card__actions">{actionSlot}</footer>
    </article>
  );
}
```

<div class="callout-alerta">
<p><strong>Armadilhas de Produção (Pitfalls) — Módulo 1.1:</strong></p>
<ul>
  <li><strong>Pitfall 1 — Uso de <code>index</code> como <code>key</code> em carrosséis (Swiper) e seletores de SKU:</strong> Quando o cliente navega de um produto com 5 fotos para outro com 4 fotos, ou filtra uma vitrine ordenando por menor preço, <code>key={index}</code> impede o React de saber que os itens mudaram de identidade. Elementos <code>&lt;input&gt;</code> não controlados, estado de erro de carregamento de imagem (<code>onError</code>) e animações de transição permanecem acoplados ao índice errado.</li>
  <li><strong>Pitfall 2 — Gerar chaves com <code>Math.random()</code> ou <code>crypto.randomUUID()</code> durante o render:</strong> Se a <code>key</code> mudar a cada renderização, o React destrói e recria toda a subárvore DOM em todo ciclo de render, destruindo a performance (Reflow completo), perdendo o foco do teclado (acessibilidade) e causando mismatch fatal com o HTML vindo do SSR.</li>
  <li><strong>Pitfall 3 — Mutação direta de arrays de props (<code>props.childSKUs.sort()</code> / <code>.splice()</code>):</strong> No JavaScript, <code>Array.prototype.sort</code> ordena o array <em>no local (in-place)</em> e retorna a mesma referência de memória. Isso corrompe o estado congelado do Redux/OSF e impede que <code>React.memo</code> ou <code>useSelector</code> identifiquem mudanças por referência.</li>
</ul>
</div>

#### Tabela Comparativa: Estratégias de Identidade (`key`) e Fluxo de Dados no React 18

| Estratégia / Padrão | Comportamento na Reconciliação (Fiber) | Impacto na Troca de Produto/SKU na PDP | Veredito em Produção (OSF) |
| :--- | :--- | :--- | :--- |
| **`key={index}` (Índice do Array)** | Associa o nó DOM à posição numérica `0, 1, 2...` | **Quebra estado visual:** mantém zoom, slide ativo ou fallback de imagem quebrada do produto anterior | **Proibido** em listas dinâmicas, galerias de SKU e vitrines filtráveis |
| **`key={Math.random()}` no Render** | Gera nova identidade a cada execução da função componente | **Destrói performance:** desmonta e recria nós DOM inteiros a cada re-render e quebra hidratação SSR | **Proibido** em qualquer componente React |
| **`key={`${product.id}-${sku.id}-${asset.path}`}`** | Vincula o nó DOM exatamente à entidade de domínio + variante | **Transição limpa:** substitui apenas os nós que mudaram de produto ou variante sem vazar DOM antigo | **Padrão Oficial de Produção** |
| **Mutação In-Place (`props.items.sort()`)** | Mantém a mesma referência de memória (`prev === next`) | Corrompe o cache da Store global e bloqueia atualizações de `useSelector`/`React.memo` | **Proibido** (sempre copiar com `[...items].sort()`) |

---

### Etapa 3 — Entrega Contínua no Monorepo (`ecommerce-lab/storefront/`)

- **Diretório da Entrega:** `ecommerce-lab/storefront/src/plugins/components/pdp/` e `vitrine/`.
- **O que construir:**
  1. Bootstrap inicial do `storefront/` com catálogo mockado realista de múltiplos produtos (`prod101` Geladeira Frost Free com SKUs `110V`/`220V` e `prod202` Fogão 5 Bocas Inox com SKUs `Branco`/`Inox`).
  2. Barra de vitrine superior que permite clicar e alternar entre `prod101` e `prod202` **mantendo o componente `<PdpContainer product={activeProduct} />` montado** (simulando exatamente o comportamento de roteamento sem desmontagem do Oracle OSF).
  3. Componente `ProductionProductGallery` utilizando chaves compostas estáveis (`${product.id}-${selectedSku.repositoryId}-${img.path}`) e ordenação imutável de variantes.

---

<span class="anchor-h2" id="ecom1-mod1-2"></span>
## 3. Módulo 1.2 — Hooks Essenciais e Armadilhas de Ciclo de Vida (`#ecom1-mod1-2`)

### Etapa 1 — Conceito Direto ao Ponto & Problema Real de E-commerce

#### Domínio Técnico dos 5 Hooks Fundamentais na PDP
1. **`useState(initialState | () => initialState)`:**
   - Quando o estado inicial exige processamento (ex.: parsear parâmetros de URL ou encontrar o primeiro SKU com estoque disponível), passe uma função (**lazy initializer**: `useState(() => findFirstAvailableSku(product))`) para que o cálculo execute apenas na montagem inicial, e não em todo re-render.
   - Quando o próximo estado depende do anterior dentro de callbacks assíncronos ou eventos rápidos, use sempre a **atualização funcional** (`setQty(prevQty => prevQty + 1)`), evitando ler valores capturados por closures antigas (*stale closures*).
2. **`useEffect(setup, dependencies?)`:**
   - Destina-se exclusivamente a **sincronizar o componente com sistemas externos** (rede HTTP/fetch, timers, `IntersectionObserver`, listeners globais do DOM).
   - **Nunca** deve ser usado para transformar dados que já estão disponíveis em `props` ou `state` durante o render.
   - A função `setup` **jamais pode ser declarada como `async function`** diretamente (`useEffect(async () => ...)`), pois uma função `async` retorna uma `Promise`, e o React exige que o retorno do `useEffect` seja `undefined` ou uma **função síncrona de cleanup (`() => void`)**.
3. **`useRef(initialValue)`:**
   - Retorna um container mutável `{ current: initialValue }` que persiste durante todo o ciclo de vida do componente.
   - Alterar `ref.current = novoValor` **não agenda re-renderização**. É a ferramenta ideal para guardar referências a elementos do DOM (`inputRef.current.focus()`), instâncias de bibliotecas imperativas (`swiperRef.current`), IDs de timers ou contadores de requisição.
4. **`useMemo(calculateValue, deps)` e `useCallback(fn, deps)`:**
   - `useMemo` memoriza o **resultado** de um cálculo puro entre renderizações; `useCallback` memoriza a **referência da função**.
   - Só trazem ganho real quando: (a) o cálculo em si é computacionalmente caro (ex.: cruzar matriz de regras de parcelamento/juros de 12x com dezenas de bandeiras), ou (b) o valor/função é passado como prop para um componente filho otimizado com `React.memo` ou incluído na lista de dependências de um `useEffect`.

#### O Problema Real de E-commerce: Race Condition em Cotações de Frete na Troca de SKU
Imagine o fluxo real na PDP do Armazém Paraíba:
1. O cliente está com o CEP `64000-000` preenchido e seleciona a variante **Geladeira 110V (`sku110`)**. O hook dispara um `POST /ccstorex/custom/v1/armazem/integracao/frete` para `sku110` (que está em um Centro de Distribuição distante, levando **1.200ms** para responder).
2. Meio segundo depois (`500ms`), o cliente percebe que sua região é 220V e clica na variante **Geladeira 220V (`sku220`)**. Uma segunda requisição de frete é disparada para `sku220` (que está no CD local com cache quente e responde em **200ms**).
3. No instante `700ms`, a tela exibe corretamente o frete de `sku220` (*"Entrega em 2 dias úteis — R$ 29,90"*).
4. Porém, no instante `1.200ms`, a primeira requisição atrasada (`sku110`) finalmente termina! Se o `useEffect` não tiver cancelado a requisição anterior no **cleanup** com `AbortController`, o `.then()` da requisição antiga executa `setQuoteState(...)` e **sobrescreve a tela do SKU 220V com o preço e o prazo errados do SKU 110V**!

---

### Etapa 2 — Código de Produção, Armadilhas & Tabela Comparativa

#### Exemplo de Produção: Hook `useShippingQuote` com `AbortController` e Seletor de SKU Otimizado

```jsx
// ecommerce-lab/storefront/src/plugins/hooks/useShippingQuote.js
import { useState, useEffect, useMemo, useCallback } from 'react';

/**
 * Custom Hook de produção para cotação de frete por Produto + SKU + CEP.
 * Resolve Race Conditions de rede cancelando imediatamente requisições em voo
 * via AbortController sempre que productId, skuId ou cep mudam.
 */
export function useShippingQuote(productId, skuId, rawCep, customFetcher = fetch) {
  const [quoteState, setQuoteState] = useState({
    ownerKey: null,
    loading: false,
    options: [],
    error: null,
  });

  useEffect(() => {
    const cleanCep = (rawCep || '').replace(/\D/g, '');

    // Se o CEP ainda não tem 8 dígitos ou não há SKU selecionado, limpa o estado de erro/loading
    if (!productId || !skuId || cleanCep.length !== 8) {
      setQuoteState((prev) =>
        prev.ownerKey === null && !prev.loading
          ? prev
          : { ownerKey: null, loading: false, options: [], error: null }
      );
      return undefined;
    }

    const controller = new AbortController();
    const requestKey = `${productId}:${skuId}:${cleanCep}`;

    setQuoteState({
      ownerKey: requestKey,
      loading: true,
      options: [],
      error: null,
    });

    customFetcher('/ccstorex/custom/v1/armazem/integracao/frete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        cep: cleanCep,
        produtos: [{ productId, skuId, quantidade: 1 }],
      }),
      signal: controller.signal,
    })
      .then((res) => {
        if (!res.ok) {
          throw new Error(`Falha HTTP ${res.status} ao consultar frete`);
        }
        return res.json();
      })
      .then((data) => {
        // Só atualiza se não foi abortado
        if (controller.signal.aborted) return;
        setQuoteState({
          ownerKey: requestKey,
          loading: false,
          options: Array.isArray(data.opcoes) ? data.opcoes : [],
          error: null,
        });
      })
      .catch((err) => {
        // CRÍTICO: Requisição abortada pelo cleanup NÃO é erro de usuário!
        if (err.name === 'AbortError') return;
        setQuoteState({
          ownerKey: requestKey,
          loading: false,
          options: [],
          error: 'Não foi possível calcular o frete no momento. Tente novamente.',
        });
      });

    // Função de Cleanup: executa automaticamente antes do próximo efeito ou no unmount
    return () => {
      controller.abort();
    };
  }, [productId, skuId, rawCep, customFetcher]);

  return quoteState;
}

/**
 * Seletor de Variantes (Cor / Voltagem) com cálculo memoizado de parcelamento
 */
export function SkuVariantSelector({ product, selectedSkuId, onSelectSku }) {
  const skus = product?.childSKUs || [];

  const activeSku = useMemo(() => {
    return skus.find((s) => s.repositoryId === selectedSkuId) || skus[0] || null;
  }, [skus, selectedSkuId]);

  // Cálculo da matriz de parcelamento (1x a 10x sem juros com parcela mínima de R$ 50,00)
  const installmentPlan = useMemo(() => {
    if (!activeSku) return null;
    const effectivePrice = activeSku.salePrice ?? activeSku.listPrice ?? 0;
    const maxInstallments = Math.min(10, Math.max(1, Math.floor(effectivePrice / 50)));
    const installmentValue = effectivePrice / maxInstallments;
    const pixPrice = effectivePrice * 0.95; // 5% de desconto no PIX

    return {
      effectivePrice,
      listPrice: activeSku.listPrice,
      pixPrice,
      maxInstallments,
      installmentValue,
      inStock: Boolean(activeSku.inStock && (activeSku.quantity ?? 1) > 0),
    };
  }, [activeSku]);

  const handleSkuClick = useCallback(
    (skuId) => {
      onSelectSku(skuId);
    },
    [onSelectSku]
  );

  if (!activeSku || !installmentPlan) return null;

  return (
    <div className="sku-selector">
      <div className="sku-selector__pricing">
        {installmentPlan.listPrice > installmentPlan.effectivePrice && (
          <span className="price-old">De R$ {installmentPlan.listPrice.toFixed(2)}</span>
        )}
        <strong className="price-pix">
          R$ {installmentPlan.pixPrice.toFixed(2)} <span>no PIX (5% off)</span>
        </strong>
        <p className="price-installments">
          ou R$ {installmentPlan.effectivePrice.toFixed(2)} em até{' '}
          <strong>
            {installmentPlan.maxInstallments}x de R$ {installmentPlan.installmentValue.toFixed(2)}
          </strong>{' '}
          sem juros
        </p>
        <span
          className={`stock-badge ${
            installmentPlan.inStock ? 'stock-badge--in' : 'stock-badge--out'
          }`}
        >
          {installmentPlan.inStock ? 'Em estoque' : 'Produto indisponível nesta voltagem/cor'}
        </span>
      </div>

      <div className="sku-selector__options" role="radiogroup" aria-label="Opções de Voltagem e Cor">
        {skus.map((sku) => {
          const isSelected = sku.repositoryId === activeSku.repositoryId;
          return (
            <button
              key={`${product.id}-${sku.repositoryId}`}
              type="button"
              role="radio"
              aria-checked={isSelected}
              className={`sku-pill ${isSelected ? 'sku-pill--selected' : ''} ${
                !sku.inStock ? 'sku-pill--disabled' : ''
              }`}
              onClick={() => handleSkuClick(sku.repositoryId)}
            >
              {sku.color ? `${sku.color} - ` : ''}
              {sku.voltage || sku.displayName}
            </button>
          );
        })}
      </div>
    </div>
  );
}
```

<div class="callout-alerta">
<p><strong>Armadilhas de Produção (Pitfalls) — Módulo 1.2:</strong></p>
<ul>
  <li><strong>Pitfall 1 — Stale Closure em <code>useEffect</code>, <code>setInterval</code> ou Event Listeners:</strong> Omitir <code>skuId</code> ou <code>cep</code> do array de dependências do <code>useEffect</code> (ou desabilitar a regra <code>react-hooks/exhaustive-deps</code> do ESLint) faz o callback capturar a variável congelada da primeira renderização. O cliente troca para <code>220V</code>, mas o efeito continua enviando o ID de <code>110V</code>.</li>
  <li><strong>Pitfall 2 — Tratar <code>AbortError</code> como erro de falha de API:</strong> Quando <code>controller.abort()</code> é chamado no cleanup do <code>useEffect</code>, a Promise do <code>fetch</code> rejeita com <code>err.name === 'AbortError'</code>. Se o bloco <code>catch</code> não fizer <code>if (err.name === 'AbortError') return;</code>, a interface piscará uma mensagem falsa de erro (<em>"Não foi possível calcular o frete"</em>) toda vez que o usuário trocar de SKU rapidamente.</li>
  <li><strong>Pitfall 3 — Over-engineering com <code>useMemo</code> e <code>useCallback</code> em elementos nativos triviais:</strong> Envolver <code>const fullName = useMemo(() =&gt; `${first} ${last}`, [first, last])</code> ou criar <code>useCallback</code> para um <code>&lt;button onClick={...}&gt;</code> HTML nativo custa mais caro (alocação de array de dependências + comparação `Object.is` em cada render) do que a operação em si. Reserve-os para cálculos estruturados, dependências de hooks ou componentes filhos envelopados em <code>React.memo</code>.</li>
</ul>
</div>

#### Tabela Comparativa: Hooks Essenciais do React 18 em Produção

| Hook | Assinatura Canônica | Dispara Re-render? | Caso de Uso Real no Storefront OSF | Armadilha Clássica em Produção |
| :--- | :--- | :--- | :--- | :--- |
| **`useState`** | `const [v, setV] = useState(init)` | **Sim** (quando ` !Object.is(prev, next)`) | Guardar SKU selecionado pelo usuário ou abertura de modal de parcelamento | Inicializar com prop (`useState(props.sku)`) sem tratar troca de produto (**ADR 015**) |
| **`useEffect`** | `useEffect(() => { ...; return cleanup; }, [deps])` | **Não diretamente** (roda *após* o paint do browser) | Disparar cotação de frete c/ `AbortController`, registrar listener de scroll | Esquecer `controller.abort()` no cleanup causando *Race Condition* entre SKUs |
| **`useRef`** | `const ref = useRef(initialValue)` | **Jamais** (`ref.current = x` é silencioso) | Focar input de CEP, controlar instância imperativa do `<Swiper>`, guardar timer ID | Ler ou escrever `ref.current` durante o render esperando que a tela atualize |
| **`useMemo`** | `const val = useMemo(() => compute(), [deps])` | **Não** (executa síncronamente durante o render) | Derivar tabela de parcelamento, filtrar lista grande de lojas para retirada | Usar `useMemo` para disparar efeitos colaterais (chamadas HTTP ou mutação global) |
| **`useCallback`** | `const fn = useCallback((a) => ..., [deps])` | **Não** (estabiliza referência de função) | Passar handler para cards memoizados (`React.memo`) ou dependências de `useEffect` | Omitir dependências internas da função, gerando *Stale Closure* ao clicar no botão |

---

### Etapa 3 — Entrega Contínua no Monorepo (`ecommerce-lab/storefront/`)

- **Diretório da Entrega:** `ecommerce-lab/storefront/src/plugins/hooks/useShippingQuote.js` e `src/plugins/components/pdp/SkuVariantSelector.jsx`.
- **O que construir:**
  1. Implementar o hook `useShippingQuote` com `AbortController` e tratamento silencioso de `AbortError`.
  2. Implementar o componente `SkuVariantSelector` que permite alternar entre variantes de cor e voltagem (`110V` / `220V`, `Branco` / `Inox`), recalculando instantaneamente o preço à vista no PIX, o plano de parcelamento e a disponibilidade em estoque, além de cancelar imediatamente qualquer cálculo de frete da variante anterior que ainda esteja em voo.

---

<span class="anchor-h2" id="ecom1-mod1-3"></span>
## 4. Módulo 1.3 — Estado Derivado e Posse de Estado — Padrão ADR 015 (`#ecom1-mod1-3`)

### Etapa 1 — Conceito Direto ao Ponto & Problema Real de E-commerce

#### Por que o ADR 015 é a Regra Mais Importante da PDP no Storefront?
Como vimos no Módulo 1.1, o roteador do **Oracle CX Commerce (OSF)** reutiliza a instância montada dos widgets da PDP ao navegar de um **Produto A (`prod101`)** para um **Produto B (`prod202`)**.

Quando um desenvolvedor constrói um widget da PDP da maneira ingênua tradicional, dois bugs graves acontecem em produção:

1. **Bug 1 — Espelhamento de Props em `useState` (Estado Congelado):**
   ```jsx
   // ANTI-PADRÃO FATAL NO OSF:
   const [selectedSkuId, setSelectedSkuId] = useState(props.product.childSKUs[0].repositoryId);
   ```
   O argumento passado para `useState(...)` **só é lido pelo React na primeira montagem do widget**. Quando o usuário navega da Geladeira (`prod101`, SKU `sku-gel-110`) para o Fogão (`prod202`, SKUs `sku-fog-inox` e `sku-fog-branco`), o componente **não desmonta**. Resultado: `selectedSkuId` continua valendo `'sku-gel-110'` dentro da página do Fogão!

2. **Bug 2 — Limpeza Tardía via `useEffect` (Flash de Dado Obsoleto & Promises Órfãs):**
   Para tentar corrigir o Bug 1, muitos desenvolvedores escrevem um `useEffect` para limpar o estado quando `product.id` muda:
   ```jsx
   // AINDA VULNERÁVEL A VAZAMENTO ENTRE PRODUTOS:
   useEffect(() => {
     setShippingOptions([]);
     setReviews([]);
   }, [product.id]);
   ```
   Por que isso falha em produção?
   - Primeiro: o `useEffect` só roda **depois** que o React já renderizou e pintou o **Produto B** na tela! Ou seja, no primeiro render do Produto B, a variável `shippingOptions` ainda contém o frete de R$ 19,90 do Produto A!
   - Segundo: se uma chamada assíncrona (de uma Action Redux, SDK de avaliações ou Promise sem `AbortController`) iniciada no Produto A resolver alguns milissegundos *depois* da troca para o Produto B, ela chamará `setShippingOptions(dadosDoProdutoA)` quando o usuário já está olhando para o Produto B!

#### A Solução Arquitetural do ADR 015: Carimbo de Posse (`ownerProductId`) + Validação Síncrona no Render
O **ADR 015** estabelece duas leis inegociáveis para qualquer componente de PDP:
1. **Lei do Estado Derivado:** Nunca copie `props` para dentro de `useState`. Preço ativo, desconto percentual, SKU padrão e disponibilidade devem ser derivados **durante o render** diretamente de `props.product` combinados com a intenção do usuário.
2. **Lei da Posse de Estado (`ownerProductId`):** Todo estado local ou assíncrono na PDP (SKU escolhido, cotação de frete, lista de avaliações, foto ativa da galeria) deve ser armazenado junto com o ID do produto dono daquele estado: `{ ownerProductId: product.id, data: ... }`. Durante o **render (de forma 100% síncrona)**, o componente verifica:
   ```javascript
   const effectiveData = state.ownerProductId === product.id ? state.data : initialFallback;
   ```
   Se `product.id` mudou de `'prod101'` para `'prod202'`, no **exato mesmo microssegundo do primeiro render de `'prod202'`**, `state.ownerProductId === product.id` avalia para `false` e os dados de `'prod101'` são ignorados instantaneamente — sem depender de `useEffect` e sem chance de vazamento visual!

---

### Etapa 2 — Código de Produção, Armadilhas & Tabela Comparativa

#### Exemplo de Produção: Hook `useProductScopedState` (ADR 015) e Blindagem de Frete/Galeria/SKU

```jsx
// ecommerce-lab/storefront/src/plugins/hooks/useProductScopedState.js
import { useState, useCallback } from 'react';

/**
 * Padrão Oficial ADR 015 — State Ownership & Anti-Stale State na PDP.
 * Carimba todo estado local/assíncrono com `ownerProductId` e valida a posse
 * SÍNCRONAMENTE durante o render, impedindo que dados do Produto A apareçam
 * nem por 1 frame na tela do Produto B.
 *
 * @param {string} currentProductId - ID do produto atualmente ativo nas props da PDP
 * @param {*} initialData - Valor padrão seguro quando o estado pertence a outro produto
 */
export function useProductScopedState(currentProductId, initialData = null) {
  const [scopedState, setScopedState] = useState(() => ({
    ownerProductId: currentProductId,
    data: initialData,
  }));

  // VALIDAÇÃO SÍNCRONA NO RENDER:
  // Se o usuário acabou de navegar do Produto A para o Produto B, isOwner é false
  // imediatamente no primeiro render do Produto B (antes de qualquer useEffect rodar!).
  const isOwner = Boolean(currentProductId) && scopedState.ownerProductId === currentProductId;
  const safeData = isOwner ? scopedState.data : initialData;

  /**
   * Setter blindado: aceita um valor direto, um updater funcional `prev => next`,
   * e opcionalmente valida o `targetProductId` de uma resposta assíncrona para
   * descartar Promises órfãs que resolveram após a navegação.
   */
  const setScopedData = useCallback(
    (nextDataOrUpdater, targetProductId = currentProductId) => {
      // Se uma Promise atrasada do Produto A tentar gravar quando já estamos no Produto B,
      // bloqueamos a gravação imediatamente!
      if (targetProductId !== currentProductId) {
        return;
      }

      setScopedState((prev) => {
        const baseData = prev.ownerProductId === currentProductId ? prev.data : initialData;
        const resolvedData =
          typeof nextDataOrUpdater === 'function'
            ? nextDataOrUpdater(baseData)
            : nextDataOrUpdater;

        return {
          ownerProductId: currentProductId,
          data: resolvedData,
        };
      });
    },
    [currentProductId, initialData]
  );

  return [safeData, setScopedData, isOwner];
}
```

#### Aplicando o `useProductScopedState` para Blindar SKU, Galeria e Frete na PDP

```jsx
// ecommerce-lab/storefront/src/plugins/components/pdp/Adr015ProtectedPdpSection.jsx
import React from 'react';
import { useProductScopedState } from '../../hooks/useProductScopedState';
import { useShippingQuote } from '../../hooks/useShippingQuote';

export function Adr015ProtectedPdpSection({ product, cep, customFetcher }) {
  // 1. SKU selecionado blindado pelo ADR 015 (null = assume o 1º SKU do produto atual)
  const [userSelectedSkuId, setUserSelectedSkuId] = useProductScopedState(product.id, null);

  // Estado Derivado SÍNCRONO no render: nunca fica preso no SKU do produto anterior!
  const defaultSku = product.childSKUs?.[0] || null;
  const activeSku =
    product.childSKUs?.find((s) => s.repositoryId === userSelectedSkuId) || defaultSku;

  // 2. Foto ativa da galeria blindada pelo ADR 015
  const [selectedImagePath, setSelectedImagePath] = useProductScopedState(product.id, null);
  const activeImagePath = selectedImagePath || activeSku?.images?.[0]?.path || null;

  // 3. Cotação de frete com validação dupla: AbortController + Carimbo síncrono de ownerKey
  const rawQuote = useShippingQuote(product.id, activeSku?.repositoryId, cep, customFetcher);
  const cleanCep = (cep || '').replace(/\D/g, '');
  const expectedQuoteOwnerKey = `${product.id}:${activeSku?.repositoryId}:${cleanCep}`;

  // Se rawQuote.ownerKey ainda pertence ao Produto A (ou SKU A), o render enxerga lista vazia na hora!
  const isQuoteOwnedByCurrentContext = rawQuote.ownerKey === expectedQuoteOwnerKey;
  const safeShippingOptions = isQuoteOwnedByCurrentContext ? rawQuote.options : [];
  const safeShippingLoading = isQuoteOwnedByCurrentContext ? rawQuote.loading : false;
  const safeShippingError = isQuoteOwnedByCurrentContext ? rawQuote.error : null;

  return (
    <div className="adr015-pdp-guard" data-active-product={product.id} data-active-sku={activeSku?.repositoryId}>
      <h2>{product.displayName}</h2>
      <p className="active-sku-label">
        Variante ativa: <strong>{activeSku?.displayName}</strong> (Foto: <code>{activeImagePath}</code>)
      </p>

      <div className="sku-buttons">
        {product.childSKUs?.map((sku) => (
          <button
            key={`${product.id}-${sku.repositoryId}`}
            type="button"
            onClick={() => setUserSelectedSkuId(sku.repositoryId, product.id)}
            aria-pressed={activeSku?.repositoryId === sku.repositoryId}
          >
            {sku.displayName} — R$ {(sku.salePrice ?? sku.listPrice).toFixed(2)}
          </button>
        ))}
      </div>

      <div className="shipping-results" aria-live="polite">
        {safeShippingLoading && <p>Calculando frete para {product.displayName}...</p>}
        {safeShippingError && <p role="alert">{safeShippingError}</p>}
        {!safeShippingLoading && safeShippingOptions.length > 0 && (
          <ul>
            {safeShippingOptions.map((opt) => (
              <li key={`${expectedQuoteOwnerKey}-${opt.modalidade}`}>
                <strong>{opt.modalidade}</strong>: R$ {Number(opt.valor).toFixed(2)} (até {opt.prazoDias} dias úteis)
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
```

<div class="callout-alerta">
<p><strong>Armadilhas de Produção (Pitfalls) — Módulo 1.3:</strong></p>
<ul>
  <li><strong>Pitfall 1 — Espelhar props diretamente em state (<code>const [price, setPrice] = useState(props.product.salePrice)</code>):</strong> Nunca armazene em <code>useState</code> um valor que pode ser calculado diretamente a partir de <code>props.product</code> e <code>activeSkuId</code>. Duplicar dados da prop no state cria duas fontes da verdade que inevitavelmente divergem na navegação entre produtos.</li>
  <li><strong>Pitfall 2 — Confiar apenas em <code>useEffect(() =&gt; reset(), [product.id])</code> para limpar dados sensíveis:</strong> Como o <code>useEffect</code> é executado <em>após</em> a fase de renderização e pintura, durante o primeiro ciclo de render do Produto B o usuário (e qualquer script de Analytics ou JSON-LD client-side) lerá o preço, o frete ou as avaliações do Produto A.</li>
  <li><strong>Pitfall 3 — Promises órfãs sem verificação de <code>targetProductId === currentProductId</code>:</strong> Se uma biblioteca de terceiros não suportar <code>AbortController</code>, a Promise continuará rodando após a troca de produto. Carimbar o estado com <code>ownerProductId</code> e exigir igualdade síncrona no render neutraliza 100% das respostas atrasadas.</li>
</ul>
</div>

#### Tabela Comparativa: Abordagens de Gerenciamento de Estado na Troca de Produto (PDP OSF)

| Abordagem | Comportamento no 1º Render do Produto B | Proteção contra Promise Atrasada do Produto A | Complexidade e Manutenção | Conformidade com ADR 015 |
| :--- | :--- | :--- | :--- | :--- |
| **1. `useState(props.product.x)` Puro** | **Quebrado:** Permanece congelado eternamente nos dados do Produto A | **Nenhuma:** Exibe frete/avaliações do Produto A no Produto B | Baixa, porém incorreta | **Reprovado (Bug Crítico)** |
| **2. Reset via `useEffect([product.id])`** | **Vaza por 1 frame:** Renderiza o Produto B com estado residual do Produto A antes do efeito rodar | **Parcial/Frágil:** Depende de `AbortController` perfeito em 100% das chamadas | Média (exige múltiplos efeitos de limpeza sincronizados) | **Insuficiente** |
| **3. Forçar `<Pdp key={product.id} />` na Raiz** | **Limpo, mas caro:** Desmonta e reconstrói toda a árvore de widgets do layout OSF | **Alta** (desmonta componentes filhos) | Nem sempre possível no container nativo do Oracle OSF | **Inviável em widgets OSF de layout fixo** |
| **4. Estado Derivado + Carimbo Síncrono (`ownerProductId` — ADR 015)** | **100% Limpo no 1º Render:** Descarta estado do Produto A síncronamente durante o render | **Blindagem Total:** `ownerKey === currentKey` bloqueia qualquer payload órfão | Baixa e reutilizável via `useProductScopedState` | **Padrão Oficial Homologado (ADR 015)** |

---

### Etapa 3 — Entrega Contínua no Monorepo (`ecommerce-lab/storefront/`)

- **Diretório da Entrega:** `ecommerce-lab/storefront/src/plugins/hooks/useProductScopedState.js` e integração na PDP.
- **O que construir:**
  1. Criar o hook `useProductScopedState` implementando a validação síncrona de `ownerProductId === currentProductId` no render.
  2. Aplicar o carimbo de posse de estado (`ownerProductId` / `ownerKey`) ao SKU selecionado, à foto ativa da galeria, às avaliações e ao resultado de frete da PDP.

---

<span class="anchor-h2" id="ecom1-mod1-4"></span>
## 5. Módulo 1.4 — Context API, Custom Hooks e Formulários/Máscaras (`#ecom1-mod1-4`)

### Etapa 1 — Conceito Direto ao Ponto & Problema Real de E-commerce

#### Arquitetura de Contexts e Custom Hooks no Repositório `armazem-store`
Em uma loja real de grande porte, diversas regiões da página precisam acessar e atualizar informações transversais do cliente — como o **CEP atual do usuário** (que afeta o cabeçalho *"Enviar para: 64000-000"*, o simulador de frete da PDP e a disponibilidade de *"Retire na Loja"*), além da **Lista de Favoritos (Wishlist)** e do contexto do produto corrente.

No repositório real (`packages/apps/armazem-store`), essa camada é organizada em dois diretórios padronizados:
- **`src/plugins/components/contexts/`**: Contém os **React Context Providers** de domínio (ex.: `CepContext`, `ProductContext`), sempre encapsulando o `value` com `useMemo` para evitar que atualizações no componente pai forcem a re-renderização de toda a árvore de consumidores.
- **`src/plugins/hooks/`**: Contém os **Custom Hooks** de negócio reutilizáveis (como `product.js` e `wishlist.js`), que abstraem a leitura de contexto, seletores, persistência local e regras de formatação para que os componentes visuais permaneçam enxutos e declarativos.

#### Formulários Controlados, Máscaras e Bibliotecas Homologadas do Ecossistema
Em fluxos críticos de conversão (Simulador de Frete, Cadastro Rápido OTP, Avaliação de Produto com Foto e Galeria de Imagens), erros de digitação do cliente derrubam a conversão ou enviam payloads inválidos para a API `/integracao/*`. O storefront utiliza quatro ferramentas homologadas:
1. **`react-input-mask`**: Aplica máscaras de entrada em tempo real para **CEP (`99999-999`)**, **CPF (`999.999.999-99`)** e **Celular (`(99) 99999-9999`)**, mantendo o input controlado pelo React e expondo teclado numérico (`inputMode="numeric"`) em dispositivos móveis.
2. **`mailcheck`**: Detecta erros de digitação em domínios de e-mail (ex.: o cliente digita `maria@gnail.com` ou `joao@hotmial.com`) e sugere interativamente `"Você quis dizer maria@gmail.com?"` antes de disparar o código OTP por e-mail.
3. **`react-dropzone`**: Gerencia upload *drag-and-drop* com validação imediata de MIME type (`image/jpeg`, `image/png`, `image/webp`) e tamanho máximo (ex.: 5MB) para envio de fotos em avaliações de produtos ou comprovantes de atendimento.
4. **`swiper` (`swiper/react`)**: Motor de carrosséis touch-friendly para a galeria de fotos da PDP e vitrines horizontais, exigindo sincronização de ciclo de vida na troca de produto/SKU.

---

### Etapa 2 — Código de Produção, Armadilhas & Tabela Comparativa

#### Exemplo de Produção: `CepProvider` Memoizado, Custom Hooks (`product.js`, `wishlist.js`) e Formulários com `react-input-mask` e `mailcheck`

```jsx
// 1. ecommerce-lab/storefront/src/plugins/components/contexts/CepContext.jsx
import React, { createContext, useContext, useState, useMemo, useCallback } from 'react';

const CepContext = createContext(null);

export function CepProvider({ initialCep = '', children }) {
  const [cep, setCepState] = useState(initialCep);

  const setCep = useCallback((nextCep) => {
    setCepState(nextCep);
  }, []);

  const cleanCep = useMemo(() => (cep || '').replace(/\D/g, ''), [cep]);
  const isValidCep = cleanCep.length === 8;

  // CRÍTICO: Memoizar o objeto value impede que todos os consumidores de useUserCep()
  // sofram re-render quando o componente ancestral do Provider re-renderizar por outro motivo.
  const contextValue = useMemo(
    () => ({
      cep,
      cleanCep,
      isValidCep,
      setCep,
    }),
    [cep, cleanCep, isValidCep, setCep]
  );

  return <CepContext.Provider value={contextValue}>{children}</CepContext.Provider>;
}

export function useUserCep() {
  const context = useContext(CepContext);
  if (!context) {
    throw new Error('useUserCep deve ser consumido dentro de um <CepProvider>.');
  }
  return context;
}
```

```javascript
// 2. ecommerce-lab/storefront/src/plugins/hooks/wishlist.js
import { useState, useCallback, useMemo } from 'react';

/**
 * Custom Hook de Lista de Favoritos (src/plugins/hooks/wishlist.js)
 * Mantém estado normalizado por productId + skuId.
 */
export function useWishlist(initialItems = []) {
  const [itemsById, setItemsById] = useState(() => {
    const map = {};
    initialItems.forEach((item) => {
      map[item.productId] = item;
    });
    return map;
  });

  const toggleWishlistItem = useCallback((productId, skuId) => {
    setItemsById((prev) => {
      const next = { ...prev };
      if (next[productId]) {
        delete next[productId];
      } else {
        next[productId] = {
          productId,
          skuId,
          addedAt: new Date().toISOString(),
        };
      }
      return next;
    });
  }, []);

  const isInWishlist = useCallback(
    (productId) => Boolean(itemsById[productId]),
    [itemsById]
  );

  const allWishlistIds = useMemo(() => Object.keys(itemsById), [itemsById]);

  return {
    itemsById,
    allWishlistIds,
    toggleWishlistItem,
    isInWishlist,
  };
}
```

```jsx
// 3. ecommerce-lab/storefront/src/plugins/components/pdp/ShippingCepForm.jsx
import React, { useState } from 'react';
import InputMask from 'react-input-mask';
import mailcheck from 'mailcheck';
import { useUserCep } from '../contexts/CepContext';

const BR_EMAIL_DOMAINS = [
  'gmail.com',
  'hotmail.com',
  'outlook.com',
  'yahoo.com.br',
  'uol.com.br',
  'icloud.com',
];

export function ShippingCepForm({ onSubmitCep, loading }) {
  const { cep, cleanCep, isValidCep, setCep } = useUserCep();
  const [touched, setTouched] = useState(false);

  const handleSubmit = (event) => {
    event.preventDefault();
    setTouched(true);
    if (isValidCep && !loading) {
      onSubmitCep(cleanCep);
    }
  };

  const showError = touched && cleanCep.length > 0 && !isValidCep;

  return (
    <form onSubmit={handleSubmit} className="shipping-cep-form" aria-label="Simulador de Frete por CEP">
      <label htmlFor="pdp-cep-input" className="shipping-cep-form__label">
        Calcular frete e prazo de entrega:
      </label>
      <div className="shipping-cep-form__row">
        <InputMask
          mask="99999-999"
          maskChar={null}
          value={cep}
          onChange={(e) => setCep(e.target.value)}
          onBlur={() => setTouched(true)}
        >
          {(inputProps) => (
            <input
              {...inputProps}
              id="pdp-cep-input"
              type="tel"
              inputMode="numeric"
              autoComplete="postal-code"
              placeholder="00000-000"
              aria-invalid={showError}
              aria-describedby={showError ? 'pdp-cep-error' : undefined}
              className="shipping-cep-form__input"
            />
          )}
        </InputMask>

        <button
          type="submit"
          className="shipping-cep-form__submit"
          disabled={!isValidCep || loading}
        >
          {loading ? 'Calculando...' : 'Calcular'}
        </button>
      </div>

      {showError && (
        <span id="pdp-cep-error" role="alert" className="shipping-cep-form__error">
          Informe um CEP válido com 8 dígitos (ex.: 64000-000).
        </span>
      )}
    </form>
  );
}

/**
 * Input de E-mail com sugestão inteligente via mailcheck (para alertas de estoque e login OTP)
 */
export function SmartEmailInput({ email, onChangeEmail }) {
  const [suggestion, setSuggestion] = useState(null);

  const handleBlur = () => {
    mailcheck.run({
      email,
      domains: BR_EMAIL_DOMAINS,
      suggested: (suggestedObj) => setSuggestion(suggestedObj.full),
      empty: () => setSuggestion(null),
    });
  };

  return (
    <div className="smart-email-field">
      <input
        type="email"
        value={email}
        onChange={(e) => {
          onChangeEmail(e.target.value);
          setSuggestion(null);
        }}
        onBlur={handleBlur}
        placeholder="seuemail@exemplo.com.br"
      />
      {suggestion && (
        <button
          type="button"
          className="smart-email-field__suggestion"
          onClick={() => {
            onChangeEmail(suggestion);
            setSuggestion(null);
          }}
        >
          Você quis dizer <strong>{suggestion}</strong>? Clique para corrigir.
        </button>
      )}
    </div>
  );
}
```

<div class="callout-alerta">
<p><strong>Armadilhas de Produção (Pitfalls) — Módulo 1.4:</strong></p>
<ul>
  <li><strong>Pitfall 1 — Passar objeto literal direto no Provider (<code>&lt;CepContext.Provider value={{ cep, setCep }}&gt;</code>):</strong> Em JavaScript, <code>{} !== {}</code>. Cada vez que o componente acima do Provider re-renderizar, um novo objeto <code>value</code> será alocado, forçando <strong>todos os componentes que chamam <code>useContext(CepContext)</code></strong> a re-renderizarem, ignorando <code>React.memo</code> intermediários. Sempre envolva o <code>value</code> em <code>useMemo</code>.</li>
  <li><strong>Pitfall 2 — Colocar estados de alta frequência (ex.: coordenadas de mouse ou input de busca digitando letra a letra) no mesmo Contexto global da loja:</strong> Faz dezenas de widgets da página re-renderizarem a cada tecla pressionada. Separe contextos por domínio e frequência de atualização (<code>CepContext</code> separado de <code>SearchAutocompleteContext</code>).</li>
  <li><strong>Pitfall 3 — Instância imperativa do <code>&lt;Swiper&gt;</code> não resetada na troca de Produto/SKU:</strong> O Swiper mantém internamente o índice do slide ativo (<code>activeIndex</code>) fora do React. Se o usuário arrastar até a foto 4 do Produto A e abrir o Produto B, o Swiper continuará na foto 4! Use <code>key={`${product.id}-${activeSku.repositoryId}`}</code> no componente <code>&lt;Swiper&gt;</code> ou chame <code>swiperRef.current?.slideTo(0, 0)</code> ao trocar de produto/variante.</li>
</ul>
</div>

#### Tabela Comparativa: Ferramental de UI, Contexts e Formulários no Storefront OSF

| Ferramenta / Padrão | Onde Reside no Repositório | Problema de E-commerce que Resolve | Regra de Ouro em Produção |
| :--- | :--- | :--- | :--- |
| **Context API + `useMemo`** | `src/plugins/components/contexts/` | Compartilhar CEP do cliente e contexto de produto entre Header, PDP e Modal de Lojas sem *Prop Drilling* | Sempre memoizar `value` com `useMemo` e validar presença do Provider no custom hook |
| **Custom Hooks de Domínio** | `src/plugins/hooks/` (`product.js`, `wishlist.js`) | Isolar lógica de seleção de variante, posse de estado (ADR 015) e favoritos fora do JSX | Retornar API semântica estável (funções envolvidas em `useCallback`) |
| **`react-input-mask`** | Simulador de Frete, Checkout e OTP | Garantir formatação exata de CEP (`99999-999`), CPF e Celular com teclado numérico mobile (`inputMode="numeric"`) | Sanitizar com `.replace(/\D/g, '')` antes de validar os 8 dígitos e chamar a API |
| **`mailcheck`** | Alertas de "Avise-me" e Login OTP | Evitar perda de códigos OTP ou comprovantes por erro de digitação em domínios (`gnail.com` -> `gmail.com`) | Acionar no evento `onBlur` com lista de domínios brasileiros (`uol.com.br`, `gmail.com`, etc.) |
| **`react-dropzone`** | Avaliações com Foto / SAC | Upload de fotos de clientes na PDP com validação de extensão e limite de tamanho no cliente | Rejeitar arquivos > 5MB ou fora de `image/jpeg`, `image/png`, `image/webp` antes do upload |
| **`swiper`** | Galeria da PDP e Vitrines | Carrossel touch com suporte a paginação, miniaturas (*thumbs*) e navegação por teclado | Resetar para o slide `0` ao trocar de Produto/SKU usando `key` composta estável |

---

### Etapa 3 — Entrega Contínua no Monorepo (`ecommerce-lab/storefront/`)

- **Diretório da Entrega:** `ecommerce-lab/storefront/src/plugins/components/contexts/CepContext.jsx`, `src/plugins/hooks/product.js`, `src/plugins/hooks/wishlist.js` e `src/plugins/components/pdp/ShippingCepForm.jsx`.
- **O que construir:**
  1. Provider `CepProvider` com `useMemo` compartilhando o CEP digitado pelo usuário.
  2. Custom Hooks `useProductVariant` (`product.js`) e `useWishlist` (`wishlist.js`).
  3. Componente `ShippingCepForm` com máscara `99999-999` via `react-input-mask` e galeria de fotos da PDP resetada automaticamente na troca de variante ou produto.

---

<span class="anchor-h2" id="ecom1-lab"></span>
## 6. Projeto Prático 1: Mini-PDP (Página de Produto) com Troca de SKU e Simulador de Frete (`#ecom1-lab`)

### 6.1 Objetivo e Contexto de Engenharia
Construir, dentro de `ecommerce-lab/storefront/`, uma **Mini-PDP (Página de Detalhe de Produto)** completa em **React 18** que reproduz fielmente a arquitetura do Storefront Armazém Paraíba (`osf/workspace`):
- Permite alternar entre **produtos distintos** (ex.: *Geladeira Frost Free 400L* $\leftrightarrow$ *Fogão 5 Bocas Mesa de Vidro*) **sem desmontar o componente principal da PDP**.
- Permite alternar entre **variantes/SKUs** (cor/voltagem) recalculando preço à vista no PIX, parcelamento e disponibilidade em estoque como **estado derivado**.
- Calcula o frete por CEP com máscara (`99999-999`), cancelamento de chamadas concorrentes via `AbortController` e **blindagem total do ADR 015**.

### 6.2 Os 3 Requisitos Obrigatórios de Aceite (Definition of Done)
1. **Requisito 1 — Seletor de Variante (Cor/Voltagem) com Estado Derivado:** Ao clicar em outro SKU (`110V` vs. `220V` ou `Branco` vs. `Inox`), a página deve recalcular instantaneamente o preço de tabela (`listPrice`), preço promocional (`salePrice`), desconto no PIX, plano de parcelamento sem juros, tag de disponibilidade (`Em estoque` / `Esgotado`) e a galeria de fotos com chaves compostas estáveis.
2. **Requisito 2 — Simulador de Frete com Máscara e Cancelamento em Voo:** O formulário deve aplicar máscara `99999-999` (`react-input-mask`), habilitar o envio apenas com 8 dígitos válidos e realizar a chamada assíncrona de cotação vinculada a um `AbortController`.
3. **Requisito 3 — Desafio ADR 015 (Anti-Stale State Under Race Condition):** Se o usuário digitar um CEP no **Produto A** (cuja resposta de rede demora `1.500ms`) e clicar imediatamente para abrir o **Produto B** aos `200ms` (antes da resposta do Produto A chegar), **o frete do Produto A jamais pode aparecer na tela do Produto B** — nem durante o primeiro frame de renderização do Produto B, nem quando o timer de `1.500ms` expirar.

### 6.3 Arquitetura de Arquivos do Projeto Prático 1 no Monorepo

```text
ecommerce-lab/storefront/
├── package.json
└── src/
    ├── mocks/
    │   └── catalogProducts.js                  # Catálogo realista (Geladeira prod101 + Fogão prod202 + Simulador de Latência de Frete)
    └── plugins/
        ├── components/
        │   ├── contexts/
        │   │   └── CepContext.jsx              # Provider de CEP memoizado
        │   └── pdp/
        │       ├── ProductionProductGallery.jsx # Galeria com keys compostas (${product.id}-${sku.id}-${img.path})
        │       ├── SkuVariantSelector.jsx       # Seletor de cor/voltagem com preço e parcelamento derivados
        │       ├── ShippingCepForm.jsx          # Input com máscara 99999-999 (react-input-mask)
        │       └── MiniPdpPage.jsx              # Container principal da PDP (não desmonta na troca de produto!)
        └── hooks/
            ├── useProductScopedState.js        # Implementação canônica do ADR 015 (ownerProductId síncrono no render)
            ├── useShippingQuote.js             # Fetch de frete com AbortController + ownerKey
            └── wishlist.js                     # Hook de favoritos normalizado por ID
```

### 6.4 Implementação Completa Integrada (`catalogProducts.js` + `MiniPdpPage.jsx`)

```javascript
// ecommerce-lab/storefront/src/mocks/catalogProducts.js
export const CATALOG_PRODUCTS = {
  prod101: {
    id: 'prod101',
    displayName: 'Geladeira/Refrigerador Brastemp Frost Free Duplex 375L',
    brand: 'Brastemp',
    route: '/produto/geladeira-brastemp-375l/prod101',
    childSKUs: [
      {
        repositoryId: 'sku-gel-110v-br',
        displayName: 'Branca - 110V',
        color: 'Branca',
        voltage: '110V',
        listPrice: 3499.0,
        salePrice: 2999.0,
        inStock: true,
        quantity: 12,
        images: [
          { path: '/img/prod101-br-1.jpg', url: 'https://img.armazem.local/prod101-br-1.jpg', altText: 'Geladeira Branca Frontal' },
          { path: '/img/prod101-br-2.jpg', url: 'https://img.armazem.local/prod101-br-2.jpg', altText: 'Geladeira Branca Interna' },
        ],
      },
      {
        repositoryId: 'sku-gel-220v-inox',
        displayName: 'Inox - 220V',
        color: 'Inox',
        voltage: '220V',
        listPrice: 3699.0,
        salePrice: 3199.0,
        inStock: true,
        quantity: 5,
        images: [
          { path: '/img/prod101-inox-1.jpg', url: 'https://img.armazem.local/prod101-inox-1.jpg', altText: 'Geladeira Inox Frontal' },
          { path: '/img/prod101-inox-2.jpg', url: 'https://img.armazem.local/prod101-inox-2.jpg', altText: 'Geladeira Inox Prateleiras' },
        ],
      },
    ],
  },
  prod202: {
    id: 'prod202',
    displayName: 'Fogão 5 Bocas Atlas Agile Up Glass Mesa de Vidro',
    brand: 'Atlas',
    route: '/produto/fogao-5-bocas-atlas/prod202',
    childSKUs: [
      {
        repositoryId: 'sku-fog-bivolt-preto',
        displayName: 'Preto - Bivolt',
        color: 'Preto',
        voltage: 'Bivolt',
        listPrice: 1799.0,
        salePrice: 1499.0,
        inStock: true,
        quantity: 20,
        images: [
          { path: '/img/prod202-pt-1.jpg', url: 'https://img.armazem.local/prod202-pt-1.jpg', altText: 'Fogão 5 Bocas Preto Frontal' },
        ],
      },
      {
        repositoryId: 'sku-fog-bivolt-inox',
        displayName: 'Inox - Bivolt',
        color: 'Inox',
        voltage: 'Bivolt',
        listPrice: 1899.0,
        salePrice: 1599.0,
        inStock: false,
        quantity: 0,
        images: [
          { path: '/img/prod202-inox-1.jpg', url: 'https://img.armazem.local/prod202-inox-1.jpg', altText: 'Fogão 5 Bocas Inox Frontal' },
        ],
      },
    ],
  },
};

/**
 * Simulador realista de chamada HTTP de frete com suporte real a AbortSignal.
 * O Produto A (prod101) demora 1200ms de propósito para testar o Desafio ADR 015!
 */
export function simulateShippingApiFetch(url, options = {}) {
  const { body, signal } = options;
  const parsed = JSON.parse(body || '{}');
  const item = parsed.produtos?.[0] || {};
  const latencyMs = item.productId === 'prod101' ? 1200 : 250;

  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      const abortErr = new Error('The operation was aborted.');
      abortErr.name = 'AbortError';
      reject(abortErr);
      return;
    }

    const timerId = setTimeout(() => {
      const isProd101 = item.productId === 'prod101';
      resolve({
        ok: true,
        status: 200,
        json: async () => ({
          cep: parsed.cep,
          productId: item.productId,
          skuId: item.skuId,
          opcoes: [
            {
              modalidade: isProd101 ? 'Transportadora Pesada Armazém (Geladeira)' : 'Entrega Expressa Armazém (Fogão)',
              valor: isProd101 ? 89.9 : 34.9,
              prazoDias: isProd101 ? 6 : 2,
            },
            {
              modalidade: 'Retirada em Loja Física Armazém Paraíba',
              valor: 0.0,
              prazoDias: 1,
            },
          ],
        }),
      });
    }, latencyMs);

    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(timerId);
        const abortErr = new Error('The operation was aborted.');
        abortErr.name = 'AbortError';
        reject(abortErr);
      },
      { once: true }
    );
  });
}
```

```jsx
// ecommerce-lab/storefront/src/plugins/components/pdp/MiniPdpPage.jsx
import React, { useState } from 'react';
import { CATALOG_PRODUCTS, simulateShippingApiFetch } from '../../../mocks/catalogProducts';
import { CepProvider, useUserCep } from '../contexts/CepContext';
import { useProductScopedState } from '../../hooks/useProductScopedState';
import { useShippingQuote } from '../../hooks/useShippingQuote';
import { useWishlist } from '../../hooks/wishlist';
import { ProductionProductGallery } from './ProductionProductGallery';
import { SkuVariantSelector } from './SkuVariantSelector';
import { ShippingCepForm } from './ShippingCepForm';

/**
 * Widget interno da PDP: NÃO desmonta quando o usuário troca de prod101 para prod202!
 */
function PdpWidgetContainer({ product }) {
  const { cleanCep } = useUserCep();
  const { isInWishlist, toggleWishlistItem } = useWishlist();

  // 1. Posse de Estado (ADR 015): SKU e Foto Ativa escopados ao product.id atual
  const [selectedSkuId, setSelectedSkuId] = useProductScopedState(product.id, null);
  const activeSku =
    product.childSKUs.find((s) => s.repositoryId === selectedSkuId) || product.childSKUs[0];

  const [selectedImagePath, setSelectedImagePath] = useProductScopedState(product.id, null);
  const activeImagePath = selectedImagePath || activeSku?.images?.[0]?.path || '';

  // 2. CEP submetido para cálculo de frete escopado ao produto atual (ADR 015)
  // Se o usuário calculou frete no Produto A e navegou para o Produto B, podemos manter o CEP
  // global no input, mas o resultado exibido na tela DEVE pertencer exclusivamente ao Produto B!
  const [submittedCep, setSubmittedCep] = useState('');

  const quoteState = useShippingQuote(
    product.id,
    activeSku?.repositoryId,
    submittedCep,
    simulateShippingApiFetch
  );

  // Validação Síncrona de Posse da Cotação no Render (ADR 015):
  const expectedQuoteKey = `${product.id}:${activeSku?.repositoryId}:${submittedCep}`;
  const isQuoteOwned = Boolean(submittedCep) && quoteState.ownerKey === expectedQuoteKey;

  const safeOptions = isQuoteOwned ? quoteState.options : [];
  const safeLoading = isQuoteOwned ? quoteState.loading : false;
  const safeError = isQuoteOwned ? quoteState.error : null;

  const favorited = isInWishlist(product.id);

  return (
    <main className="pdp-widget" data-testid="pdp-widget-instance">
      <header className="pdp-widget__header">
        <div>
          <span className="pdp-widget__brand">{product.brand}</span>
          <h1 className="pdp-widget__title">{product.displayName}</h1>
          <small className="pdp-widget__meta">
            ID do Produto: <code>{product.id}</code> | SKU Ativo: <code>{activeSku.repositoryId}</code>
          </small>
        </div>
        <button
          type="button"
          className={`wishlist-btn ${favorited ? 'wishlist-btn--active' : ''}`}
          onClick={() => toggleWishlistItem(product.id, activeSku.repositoryId)}
        >
          {favorited ? '♥ Nos Favoritos' : '♡ Favoritar'}
        </button>
      </header>

      <div className="pdp-widget__grid">
        <ProductionProductGallery
          product={product}
          selectedSku={activeSku}
          activeImagePath={activeImagePath}
          onSelectImage={(path) => setSelectedImagePath(path, product.id)}
        />

        <div className="pdp-widget__details">
          <SkuVariantSelector
            product={product}
            selectedSkuId={activeSku.repositoryId}
            onSelectSku={(skuId) => setSelectedSkuId(skuId, product.id)}
          />

          <section className="pdp-widget__shipping">
            <ShippingCepForm
              loading={safeLoading}
              onSubmitCep={(validDigits) => setSubmittedCep(validDigits)}
            />

            <div className="pdp-widget__shipping-output" aria-live="polite">
              {safeLoading && (
                <p data-testid="shipping-loading">
                  Consultando transportadoras para <strong>{product.displayName}</strong> ({activeSku.displayName})...
                </p>
              )}

              {safeError && (
                <p role="alert" data-testid="shipping-error">
                  {safeError}
                </p>
              )}

              {!safeLoading && safeOptions.length > 0 && (
                <ul className="shipping-list" data-testid="shipping-options-list">
                  {safeOptions.map((opt) => (
                    <li key={`${expectedQuoteKey}-${opt.modalidade}`} className="shipping-list__item">
                      <span>{opt.modalidade}</span>
                      <strong>
                        {opt.valor === 0 ? 'Grátis' : `R$ ${opt.valor.toFixed(2)}`} (em até {opt.prazoDias} dias úteis)
                      </strong>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}

/**
 * Aplicação Completa do Projeto Prático 1:
 * Permite trocar entre Produto A (prod101) e Produto B (prod202) sem desmontar <PdpWidgetContainer />
 */
export default function MiniPdpApp() {
  const [activeProductId, setActiveProductId] = useState('prod101');
  const activeProduct = CATALOG_PRODUCTS[activeProductId];

  return (
    <CepProvider initialCep="64000-000">
      <div className="ecommerce-lab-shell">
        <nav className="product-switcher-bar" aria-label="Simulador de Navegação OSF sem Desmontar PDP">
          <span>Navegação OSF (Mesma Instância de PDP):</span>
          {Object.values(CATALOG_PRODUCTS).map((prod) => (
            <button
              key={prod.id}
              type="button"
              className={prod.id === activeProductId ? 'nav-btn nav-btn--active' : 'nav-btn'}
              onClick={() => setActiveProductId(prod.id)}
            >
              Abrir {prod.displayName} ({prod.id})
            </button>
          ))}
        </nav>

        {/* Repare: NÃO há key={activeProductId} aqui! O componente permanece montado como no OSF real */}
        <PdpWidgetContainer product={activeProduct} />
      </div>
    </CepProvider>
  );
}
```

<div class="callout-dica">
<p><strong>Roteiro de Code Review e Teste de Estresse do Desafio ADR 015:</strong></p>
<ol>
  <li>Abra a Mini-PDP no <strong>Produto A (Geladeira — <code>prod101</code>)</strong> e selecione a variante <strong>Inox - 220V</strong>.</li>
  <li>Com o CEP <code>64000-000</code> preenchido, clique em <strong>Calcular</strong> (isso inicia uma requisição de <code>1200ms</code> para a Geladeira).</li>
  <li>Imediatamente (antes de 1 segundo passar), clique na barra superior em <strong>"Abrir Fogão 5 Bocas Atlas (<code>prod202</code>)"</strong>.</li>
  <li><strong>O que deve acontecer na sua implementação:</strong>
    <ul>
      <li>No exato frame em que o Fogão aparece, a variante ativa já deve ser <code>sku-fog-bivolt-preto</code> (R$ 1.499,00) — zero vestígio do SKU <code>sku-gel-220v-inox</code> da Geladeira.</li>
      <li>A requisição de <code>1200ms</code> da Geladeira é abortada imediatamente pelo cleanup do <code>useEffect</code> (<code>controller.abort()</code>).</li>
      <li>Mesmo que uma resposta atrasada da Geladeira chegasse sem abort, a guarda síncrona <code>quoteState.ownerKey === expectedQuoteKey</code> impede que <em>"Transportadora Pesada Armazém (Geladeira) — R$ 89,90"</em> jamais apareça na tela do Fogão!</li>
    </ul>
  </li>
</ol>
</div>

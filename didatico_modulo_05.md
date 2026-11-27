# E-commerce LAB — Módulo 5 (Trilha 5): Django & Django REST Framework (DRF) em Produção

> **Referência de Formatação para o Antigravity Design:** Este documento segue a estrutura semântica da página Jihad (`modules/react-modulo-01.html`), contendo as âncoras oficiais (`#ecom5-mod5-1`, `#ecom5-mod5-2`, `#ecom5-mod5-3`, `#ecom5-mod5-4`, `#ecom5-lab`), blocos de callout (`callout-alerta`, `callout-dica`), tabelas comparativas e a metodologia pedagógica de 3 etapas do plano oficial.

<div class="callout-dica">
<p><strong>Contexto Arquitetural da Fase 3 (Trilha 5 — Conectando o Storefront OSF à API Django):</strong> Nas Trilhas 1 e 2, construímos o Storefront React/OSF enviando chamadas através do helper <code>createArmazemApiRequest</code> com os cabeçalhos <code>x-armazem-method</code> e <code>x-armazem-route: /integracao/*</code>. Agora, construímos o serviço <strong>Django 5 + Django REST Framework (DRF) + PostgreSQL 16 + Redis 7.2</strong> que recebe essas chamadas, valida a autenticidade do proxy, elimina consultas N+1 no banco, protege o login OTP com Rate Limiting (3 tentativas/min) e implementa a estratégia de cache distribuído do <strong>ADR 016</strong>.</p>
</div>

---

<span class="anchor-h2" id="ecom5-mod5-1"></span>
## 1. Módulo 5.1 — Arquitetura Django, Settings e Middlewares (`#ecom5-mod5-1`)

### Etapa 1 — Conceito Direto ao Ponto & Problema Real de E-commerce

#### O Ciclo Request/Response, WSGI vs. ASGI e a Ponte Segura com o Proxy OSF
Quando o cliente interage com a PDP ou solicita um código OTP no Storefront Armazém Paraíba, a requisição atravessa o proxy Node.js (`armazem-api/index.js`) antes de chegar ao container `integracao-api`. Dois problemas graves acontecem quando o projeto Django é configurado com os padrões default de tutorial (`django-admin startproject`):

1. **Acesso Direto Não Autorizado e Perda de Rastreabilidade (Logs Cegos):**
   - Se o serviço Django aceitar requisições sem validar o token Service-to-Service injetado pelo proxy do OSF (`X-Armazem-Proxy-Token`), qualquer script externo que descubra o endereço da API pode contornar as regras do BFF.
   - Além disso, quando um erro de frete ou OTP ocorre em produção, rastrear a falha entre os logs do Node.js (SSR/OSF), do Django e dos workers do Celery é impossível se não houver um **`X-Correlation-ID`** único propagado do início ao fim da requisição.
2. **Exaustão de Conexões no PostgreSQL e Escolha entre WSGI e ASGI:**
   - Por padrão no Django, `CONN_MAX_AGE = 0` abre e fecha uma conexão física TCP com o PostgreSQL **a cada requisição HTTP**, adicionando 15ms–30ms de latência e saturando o CPU do banco sob pico de acessos.
   - Ao mesmo tempo, o Django 5 pode rodar sob **WSGI** (síncrono clássico) ou **ASGI** (`config.asgi:application` com Gunicorn + `UvicornWorker`). Como nosso serviço precisará suportar tanto endpoints REST tradicionais quanto chamadas paralelas `asyncio` (Módulo 4.3), Server-Sent Events (SSE) e WebSockets (Trilha 8), a arquitetura nasce pronta para **ASGI** e configurada segundo a metodologia **12-Factor App (`django-environ`)**.

---

### Etapa 2 — Código de Produção, Armadilhas & Tabela Comparativa

#### Exemplo de Produção: Settings 12-Factor (`config/settings.py`) e Middleware ASGI-Safe de Proxy & Correlation ID (`integracao/middleware.py`)

```python
# 1. ecommerce-lab/integracao-api/config/settings.py
from pathlib import Path
import environ

BASE_DIR = Path(__file__).resolve().parent.parent
env = environ.Env(
    DEBUG=(bool, False),
    ALLOWED_HOSTS=(list, ["localhost", "127.0.0.1", "integracao-api"]),
    CONN_MAX_AGE=(int, 60),
)

SECRET_KEY = env("DJANGO_SECRET_KEY", default="dev-only-secret-key-change-in-prod")
DEBUG = env("DEBUG")
ALLOWED_HOSTS = env("ALLOWED_HOSTS")

# Autenticação Service-to-Service entre o Proxy OSF (armazem-api/index.js) e o Django
ARMAZEM_PROXY_SHARED_SECRET = env("ARMAZEM_PROXY_SHARED_SECRET", default="")
ARMAZEM_ENFORCE_PROXY_TOKEN = env.bool("ARMAZEM_ENFORCE_PROXY_TOKEN", default=not DEBUG)

# PostgreSQL 16 otimizado para produção:
# - CONN_MAX_AGE=60 mantém conexões reutilizáveis por 60s com CONN_HEALTH_CHECKS=True
# - ATOMIC_REQUESTS=False impede que views de leitura ou chamadas HTTP externas segurem transações abertas
# - statement_timeout=5000 mata automaticamente queries travadas após 5 segundos
DATABASES = {
    "default": {
        **env.db(
            "DATABASE_URL",
            default="postgres://armazem:armazem_secret_dev@localhost:5432/ecommerce_integracao",
        ),
        "CONN_MAX_AGE": env("CONN_MAX_AGE"),
        "CONN_HEALTH_CHECKS": True,
        "ATOMIC_REQUESTS": False,
        "OPTIONS": {
            "connect_timeout": 3,
            "options": "-c statement_timeout=5000",
        },
    }
}

# Cache Distribuído Redis com django-redis (ADR 016)
CACHES = {
    "default": {
        "BACKEND": "django_redis.cache.RedisCache",
        "LOCATION": env("REDIS_URL", default="redis://localhost:6379/0"),
        "OPTIONS": {
            "CLIENT_CLASS": "django_redis.client.DefaultClient",
            "SOCKET_CONNECT_TIMEOUT": 2,
            "SOCKET_TIMEOUT": 2,
            "CONNECTION_POOL_KWARGS": {"max_connections": 100},
        },
        "KEY_PREFIX": "armazem_integracao",
    }
}

REST_FRAMEWORK = {
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
    "DEFAULT_PARSER_CLASSES": ["rest_framework.parsers.JSONParser"],
    "DEFAULT_PAGINATION_CLASS": "rest_framework.pagination.PageNumberPagination",
    "PAGE_SIZE": 10,
    # CRÍTICO: Define quantos proxies confiáveis existem antes do Django para o Throttling ler o IP real
    "NUM_PROXIES": env.int("DRF_NUM_PROXIES", default=1),
}
```

```python
# 2. ecommerce-lab/integracao-api/integracao/middleware.py
import contextvars
import hmac
import logging
import time
import uuid
from django.conf import settings
from django.http import HttpRequest, HttpResponse, JsonResponse

# contextvars é 100% seguro tanto em threads WSGI quanto em corrotinas concorrentes ASGI!
correlation_id_ctx: contextvars.ContextVar[str] = contextvars.ContextVar("correlation_id", default="-")
armazem_route_ctx: contextvars.ContextVar[str] = contextvars.ContextVar("armazem_route", default="-")

logger = logging.getLogger("integracao.middleware")


class CorrelationIdLogFilter(logging.Filter):
    """Injeta correlation_id e armazem_route em todas as linhas de log do Django e Celery."""

    def filter(self, record: logging.LogRecord) -> bool:
        record.correlation_id = correlation_id_ctx.get("-")
        record.armazem_route = armazem_route_ctx.get("-")
        return True


class ArmazemProxyMiddleware:
    """
    Middleware de Borda para /integracao/*:
    1. Extrai ou gera X-Correlation-ID e propaga via contextvars.
    2. Registra x-armazem-route enviada pelo createArmazemApiRequest do Storefront OSF.
    3. Valida X-Armazem-Proxy-Token em tempo constante (hmac.compare_digest) contra Timing Attacks.
    4. Mede latência em milissegundos e devolve headers de diagnóstico.
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request: HttpRequest) -> HttpResponse:
        corr_id = (request.headers.get("X-Correlation-ID") or "").strip() or str(uuid.uuid4())
        osf_route = (request.headers.get("X-Armazem-Route") or request.path).strip()

        token_corr = correlation_id_ctx.set(corr_id)
        token_route = armazem_route_ctx.set(osf_route)
        start_ts = time.perf_counter()

        try:
            request.correlation_id = corr_id
            request.armazem_route = osf_route

            if request.path.startswith("/integracao/") and getattr(
                settings, "ARMAZEM_ENFORCE_PROXY_TOKEN", False
            ):
                expected_secret = getattr(settings, "ARMAZEM_PROXY_SHARED_SECRET", "")
                provided_secret = request.headers.get("X-Armazem-Proxy-Token", "")
                if not expected_secret or not hmac.compare_digest(
                    provided_secret.encode("utf-8"),
                    expected_secret.encode("utf-8"),
                ):
                    logger.warning("proxy_token_rejected path=%s", request.path)
                    return JsonResponse(
                        {"detail": "Acesso negado: requisição fora do proxy autorizado do OSF."},
                        status=403,
                    )

            response = self.get_response(request)
            elapsed_ms = (time.perf_counter() - start_ts) * 1000.0
            response["X-Correlation-ID"] = corr_id
            response["X-Response-Time-Ms"] = f"{elapsed_ms:.2f}"
            return response
        finally:
            # Sempre reseta o contextvar ao fim da requisição para não vazar estado no worker
            correlation_id_ctx.reset(token_corr)
            armazem_route_ctx.reset(token_route)
```

<div class="callout-alerta">
<p><strong>Armadilhas de Produção (Pitfalls) — Módulo 5.1:</strong></p>
<ul>
  <li><strong>Pitfall 1 — Guardar estado da requisição em <code>self</code> dentro do Middleware (<code>self.correlation_id = ...</code>) ou em <code>threading.local()</code>:</strong> No Django, a classe de Middleware é instanciada <strong>uma única vez</strong> no boot do servidor (`__init__`). Atribuir <code>self.correlation_id</code> sobrescreve o ID de todas as requisições simultâneas no mesmo processo! E em servidores ASGI (Uvicorn), <code>threading.local()</code> vaza entre corrotinas que compartilham a mesma thread do Event Loop. Use sempre <code>contextvars.ContextVar</code> com <code>.reset(token)</code> no bloco <code>finally</code>.</li>
  <li><strong>Pitfall 2 — Comparar segredos de API com <code>provided_token == expected_token</code>:</strong> O operador <code>==</code> faz curto-circuito no primeiro byte diferente, permitindo que um atacante descubra o segredo byte a byte medindo variações de nanossegundos no tempo de resposta (<em>Timing Attack</em>). Use sempre <code>hmac.compare_digest(a, b)</code>.</li>
  <li><strong>Pitfall 3 — Habilitar <code>ATOMIC_REQUESTS = True</code> no banco de dados:</strong> Envolver 100% do ciclo HTTP em uma transação de banco faz com que uma chamada de API que demora 800ms consultando transportadoras mantenha uma transação aberta no PostgreSQL durante todo o I/O de rede, esgotando o pool de conexões em segundos.</li>
</ul>
</div>

#### Tabela Comparativa: WSGI vs. ASGI e Estratégias de Configuração no Django 5

| Dimensão Arquitetural | WSGI Tradicional (`gunicorn config.wsgi`) | ASGI Moderno (`gunicorn -k UvicornWorker config.asgi`) | Decisão para `integracao-api/` |
| :--- | :--- | :--- | :--- |
| **Execução de Views Síncronas (`def`)** | Nativa (1 thread por request) | Suportada via threadpool gerenciado (`sync_to_async`) | Compatível com todo o ORM e DRF síncrono |
| **Views Assíncronas (`async def`), SSE e WebSockets** | **Não suporta** (bloqueia o worker inteiro em SSE) | **Nativo** (milhares de conexões concorrentes no Event Loop) | **ASGI adotado** (habilita cotação `asyncio`, SSE e Django Channels) |
| **Propagação de Contexto de Log (`Correlation-ID`)** | `threading.local()` funcionava apenas em WSGI puro | **Obrigatório `contextvars.ContextVar`** | `contextvars.ContextVar` (seguro em WSGI e ASGI) |
| **Gerenciamento de Conexões PostgreSQL** | `CONN_MAX_AGE=0` (abre/fecha a cada request — lento) | `CONN_MAX_AGE=60` + `CONN_HEALTH_CHECKS=True` | Conexões persistentes com `statement_timeout=5000ms` |

---

### Etapa 3 — Entrega Contínua no Monorepo (`ecommerce-lab/integracao-api/`)

- **Diretório da Entrega:** `ecommerce-lab/integracao-api/config/settings.py` e `integracao/middleware.py`.
- **O que construir:**
  1. Configurar o projeto Django com `django-environ` (12-Factor App), conexões persistentes no PostgreSQL (`CONN_MAX_AGE=60`, `ATOMIC_REQUESTS=False`) e backend de cache `django-redis`.
  2. Registrar `ArmazemProxyMiddleware` e `CorrelationIdLogFilter` validando `X-Armazem-Proxy-Token` via `hmac.compare_digest` e injetando `X-Correlation-ID` em todos os logs e respostas HTTP.

---

<span class="anchor-h2" id="ecom5-mod5-2"></span>
## 2. Módulo 5.2 — Django ORM Avançado e Performance no PostgreSQL (`#ecom5-mod5-2`)

### Etapa 1 — Conceito Direto ao Ponto & Problema Real de E-commerce

#### Os 3 Vilões de Banco de Dados em E-commerce: Queries N+1, Overselling de Estoque e Tasks Órfãs Antes do Commit
Quando a PDP do Storefront solicita as avaliações e os SKUs de um produto (`GET /integracao/avaliacoes/<product_id>`), ou quando um cliente reserva estoque / solicita um código OTP:

1. **O Problema N+1 na Listagem de Catálogo e Avaliações:**
   - Como os QuerySets do Django têm **avaliação preguiçosa (*lazy evaluation*)**, acessar `review.product.category.name` dentro de um loop de 20 avaliações sem preparação prévia faz o Django disparar 1 query para buscar as avaliações + 20 queries para buscar o produto + 20 queries para buscar a categoria (**41 queries SQL para renderizar uma única seção!**).
   - **A Regra de Ouro do ORM:**
     - Para relações **1-para-1 ou N-para-1 (`ForeignKey` direta)**, usamos **`select_related('category')`**, que resolve tudo em um único `SQL JOIN`.
     - Para relações **1-para-N ou N-para-N (`ForeignKey` reversa como `product.skus` ou `product.reviews`)**, usamos **`prefetch_related(Prefetch(...))`**, que executa 1 query separada (`WHERE product_id IN (...)`) e faz o join em memória no Python.
     - Para métricas (nota média, total de avaliações e contagem de 1 a 5 estrelas), calculamos tudo dentro do próprio PostgreSQL em **uma única passada** usando **`annotate(Count(..., filter=Q(...)), Avg(...))`**.
2. **Condição de Corrida (Race Condition) em Estoque e OTP:**
   - Se dois clientes comprarem a última unidade de uma Geladeira no mesmo milissegundo e o código fizer `if sku.stock_quantity >= 1: sku.stock_quantity -= 1; sku.save()`, ambos leem `stock_quantity = 1` e ambos gravam `0` — vendendo 2 geladeiras quando só existia 1 (*overselling*).
   - **A Solução de Produção:** Abrir `with transaction.atomic():`, travar a linha no PostgreSQL com lock pessimista **`Sku.objects.select_for_update(of=("self",)).get(...)`** e atualizar atomicamente no banco com **`F("stock_quantity") - qty`**.
3. **O Bug Silencioso de Disparar Celery Tasks Antes do Commit (`transaction.on_commit`):**
   - Se dentro de um bloco `with transaction.atomic():` você criar uma `OtpTransaction` e chamar `send_otp_task.delay(tx.id)` na linha seguinte, a mensagem chega ao Redis em **1 milissegundo**, enquanto o Django ainda está finalizando a transação no PostgreSQL (que leva 5ms). O worker do Celery faz `OtpTransaction.objects.get(id=tx_id)` e explode com **`OtpTransaction.DoesNotExist`** porque o `COMMIT` ainda não aconteceu!
   - **A Regra Inegociável:** Todo disparo de task do Celery, evento de streaming ou invalidação de cache dentro de uma transação deve ser envelopado em **`transaction.on_commit(lambda: ...)`**.

---

### Etapa 2 — Código de Produção, Armadilhas & Tabela Comparativa

#### Exemplo de Produção: Modelagem PostgreSQL com Constraints/Indexes (`integracao/models.py`) e Consultas Zero N+1 + `select_for_update` + `on_commit` (`integracao/selectors.py`)

```python
# 1. ecommerce-lab/integracao-api/integracao/models.py
from decimal import Decimal
import uuid
from django.db import models
from django.db.models import CheckConstraint, Index, Q


class Category(models.Model):
    external_id = models.CharField(max_length=64, unique=True, db_index=True)
    name = models.CharField(max_length=160)
    route = models.CharField(max_length=255)

    class Meta:
        db_table = "integracao_category"


class Product(models.Model):
    external_id = models.CharField(max_length=64, unique=True, db_index=True)
    name = models.CharField(max_length=255)
    brand_name = models.CharField(max_length=120, default="Armazém Paraíba")
    category = models.ForeignKey(Category, on_delete=models.PROTECT, related_name="products")
    is_active = models.BooleanField(default=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "integracao_product"
        indexes = [
            Index(fields=["is_active", "external_id"], name="idx_prod_active_extid"),
        ]


class Sku(models.Model):
    external_id = models.CharField(max_length=64, unique=True, db_index=True)
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="skus")
    name = models.CharField(max_length=255)
    voltage = models.CharField(max_length=32, blank=True, default="")
    weight_kg = models.DecimalField(max_digits=8, decimal_places=3, default=Decimal("1.000"))
    list_price = models.DecimalField(max_digits=12, decimal_places=2)
    sale_price = models.DecimalField(max_digits=12, decimal_places=2)
    stock_quantity = models.IntegerField(default=0)
    is_active = models.BooleanField(default=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "integracao_sku"
        constraints = [
            # Garantia no nível do motor PostgreSQL: estoque e preço nunca podem ficar negativos!
            CheckConstraint(check=Q(stock_quantity__gte=0), name="chk_sku_stock_non_negative"),
            CheckConstraint(check=Q(sale_price__gte=0), name="chk_sku_sale_price_non_negative"),
        ]


class ProductReview(models.Model):
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="reviews")
    external_review_id = models.CharField(max_length=80, unique=True)
    author_name = models.CharField(max_length=120)
    rating = models.PositiveSmallIntegerField()
    title = models.CharField(max_length=160, blank=True, default="")
    comment = models.TextField()
    is_approved = models.BooleanField(default=True)
    created_at = models.DateTimeField()

    class Meta:
        db_table = "integracao_product_review"
        # Índice composto cobrindo exatamente o filtro e a ordenação da PDP (Index Scan puro)
        indexes = [
            Index(fields=["product", "is_approved", "-created_at"], name="idx_rev_prod_appr_created"),
        ]
        constraints = [
            CheckConstraint(check=Q(rating__gte=1) & Q(rating__lte=5), name="chk_review_rating_1_to_5"),
        ]


class FreightRule(models.Model):
    carrier_code = models.CharField(max_length=40)
    service_name = models.CharField(max_length=120)
    cep_start = models.CharField(max_length=8)
    cep_end = models.CharField(max_length=8)
    base_price = models.DecimalField(max_digits=10, decimal_places=2)
    price_per_kg = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("1.50"))
    delivery_days = models.PositiveSmallIntegerField()
    free_shipping_min_value = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "integracao_freight_rule"
        indexes = [
            Index(fields=["is_active", "cep_start", "cep_end"], name="idx_freight_cep_range"),
        ]


class OtpTransaction(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    identifier = models.CharField(max_length=120, db_index=True)
    channel = models.CharField(max_length=20)
    status = models.CharField(max_length=24, default="PENDING")
    attempts = models.PositiveSmallIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    validated_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "integracao_otp_transaction"
```

```python
# 2. ecommerce-lab/integracao-api/integracao/selectors.py
from django.db import transaction
from django.db.models import Avg, Count, F, OuterRef, Prefetch, Q, Subquery
from django.db.models.functions import Coalesce
from .models import Product, ProductReview, Sku


def fetch_product_reviews_summary_and_queryset(product_external_id: str):
    """
    Consulta de alta performance (Zero N+1):
    - Query 1: Busca Produto + Categoria (JOIN via select_related) + nota média, total e
      contagem de cada estrela (5..1) usando agregação condicional `Count(..., filter=Q(...))`.
    - Query 2: QuerySet enxuto (.only()) das resenhas aprovadas prontas para paginação.
    Total garantido: EXATAMENTE 2 queries SQL para qualquer volume de avaliações!
    """
    approved_filter = Q(reviews__is_approved=True)

    product = (
        Product.objects.select_related("category")
        .only("id", "external_id", "name", "brand_name", "category__external_id", "category__name")
        .annotate(
            average_rating=Coalesce(Avg("reviews__rating", filter=approved_filter), 0.0),
            total_reviews=Count("reviews", filter=approved_filter),
            stars_5=Count("reviews", filter=approved_filter & Q(reviews__rating=5)),
            stars_4=Count("reviews", filter=approved_filter & Q(reviews__rating=4)),
            stars_3=Count("reviews", filter=approved_filter & Q(reviews__rating=3)),
            stars_2=Count("reviews", filter=approved_filter & Q(reviews__rating=2)),
            stars_1=Count("reviews", filter=approved_filter & Q(reviews__rating=1)),
        )
        .get(external_id=product_external_id, is_active=True)
    )

    reviews_qs = (
        ProductReview.objects.filter(product_id=product.id, is_approved=True)
        .only("id", "external_review_id", "author_name", "rating", "title", "comment", "created_at")
        .order_by("-created_at", "-id")
    )

    return product, reviews_qs


def reserve_sku_stock_atomic(sku_external_id: str, quantity: int, post_commit_hook=None) -> Sku:
    """
    Reserva de estoque livre de Race Condition:
    - transaction.atomic() + select_for_update(of=('self',)) trava a linha do SKU no PostgreSQL.
    - F('stock_quantity') - quantity executa o decremento no motor SQL.
    - transaction.on_commit() garante que o Celery ou invalidação de cache só rode após o COMMIT físico!
    """
    if quantity <= 0:
        raise ValueError("A quantidade reservada deve ser maior que zero.")

    with transaction.atomic():
        sku = Sku.objects.select_for_update(of=("self",)).get(
            external_id=sku_external_id,
            is_active=True,
        )
        if sku.stock_quantity < quantity:
            raise ValueError(f"Estoque insuficiente para o SKU {sku_external_id}.")

        sku.stock_quantity = F("stock_quantity") - quantity
        sku.save(update_fields=["stock_quantity", "updated_at"])
        sku.refresh_from_db(fields=["stock_quantity", "updated_at"])

        if post_commit_hook is not None:
            transaction.on_commit(lambda: post_commit_hook(sku.external_id))

        return sku
```

<div class="callout-alerta">
<p><strong>Armadilhas de Produção (Pitfalls) — Módulo 5.2:</strong></p>
<ul>
  <li><strong>Pitfall 1 — Quebrar o cache do <code>prefetch_related</code> chamando <code>.filter()</code> no template ou no Serializer:</strong> Se você fez <code>Product.objects.prefetch_related('reviews')</code> e depois dentro do Serializer chamou <code>product.reviews.filter(is_approved=True)</code>, o Django <strong>ignora a lista que já estava em memória</strong> e dispara uma nova query SQL para cada produto! Sempre passe o filtro dentro de um objeto <code>Prefetch('reviews', queryset=ProductReview.objects.filter(is_approved=True), to_attr='approved_reviews')</code> e leia a lista Python <code>product.approved_reviews</code>.</li>
  <li><strong>Pitfall 2 — Chamar <code>select_for_update()</code> sem <code>of=("self",)</code> quando há <code>select_related()</code> em ForeignKey opcional:</strong> No PostgreSQL, um <code>SELECT ... FOR UPDATE</code> não pode travar o lado nulo de um <code>LEFT OUTER JOIN</code> (lança <code>NotSupportedError: FOR UPDATE cannot be applied to the nullable side of an outer join</code>). Passar <code>of=("self",)</code> trava exclusivamente a linha da tabela principal.</li>
  <li><strong>Pitfall 3 — Criar índice comum em tabela com 50 milhões de linhas sem <code>AddIndexConcurrently</code>:</strong> Uma migration padrão roda dentro de uma transação e bloqueia escritas na tabela enquanto o índice é construído. Em tabelas grandes de produção, defina <code>atomic = False</code> na classe <code>Migration</code> e use <code>AddIndexConcurrently</code> de <code>django.contrib.postgres.operations</code>.</li>
</ul>
</div>

#### Tabela Comparativa: Ferramentas de Otimização do Django ORM no PostgreSQL

| Primitiva do Django ORM | Operação SQL Gerada no PostgreSQL | Problema que Resolve | Quando Utilizar |
| :--- | :--- | :--- | :--- |
| **`select_related('category')`** | `INNER JOIN` / `LEFT OUTER JOIN` na mesma query | Elimina N+1 em relações `ForeignKey` (lado 1) | Buscar Produto + Categoria ou Avaliação + Autor |
| **`prefetch_related(Prefetch(..., to_attr=...))`** | Query separada `WHERE product_id IN (...)` + join em Python | Elimina N+1 em coleções `1:N` e `N:N` sem explodir produto cartesiano no SQL | Carregar lista de SKUs ativos de uma vitrine de produtos |
| **`annotate(Count(..., filter=Q(...)))`** | `COUNT(*) FILTER (WHERE ...)` em uma única leitura | Evita rodar 5 queries `COUNT` separadas para calcular distribuição de 1 a 5 estrelas | Resumo de avaliações da PDP (`stars_5` a `stars_1` + `Avg`) |
| **`only(*fields)` / `defer(*fields)`** | Seleciona apenas as colunas listadas no `SELECT` | Reduz tráfego de rede e uso de RAM evitando carregar colunas `TEXT`/JSON gigantes | Listagens paginadas e exportações de catálogo |
| **`select_for_update(of=('self',))` + `F()`** | `SELECT ... FOR UPDATE OF tabela` + `SET col = col - 1` | Impede *Race Conditions* (*Lost Update*) em compras simultâneas e validação de OTP | Reserva de estoque e consumo de tentativas de OTP |
| **`transaction.on_commit(fn)`** | Hook executado no Python **após** o `COMMIT` do Postgres | Impede que workers Celery leiam dados ainda não comitados ou enviem SMS em transação abortada | Todo disparo de `.delay()` / `.apply_async()` e invalidação Redis |

---

### Etapa 3 — Entrega Contínua no Monorepo (`ecommerce-lab/integracao-api/`)

- **Diretório da Entrega:** `ecommerce-lab/integracao-api/integracao/models.py` e `integracao/selectors.py`.
- **O que construir:**
  1. Modelar `Category`, `Product`, `Sku`, `ProductReview`, `FreightRule` e `OtpTransaction` com índices compostos e `CheckConstraint` de integridade.
  2. Implementar `fetch_product_reviews_summary_and_queryset` (2 queries fixas com zero N+1) e `reserve_sku_stock_atomic` com `select_for_update` e `transaction.on_commit`.

---

<span class="anchor-h2" id="ecom5-mod5-3"></span>
## 3. Módulo 5.3 — Django REST Framework (DRF): Serializers, Auth e Throttling (`#ecom5-mod5-3`)

### Etapa 1 — Conceito Direto ao Ponto & Problema Real de E-commerce

#### Protegendo Endpoints Sensíveis de E-commerce (OTP e Frete) com DRF
Ao expor os endpoints consumidos pelo Storefront OSF (`POST /integracao/frete`, `GET /integracao/avaliacoes/<product_id>`, `POST /integracao/otp/request` e `POST /integracao/otp/validate`), precisamos resolver três desafios de engenharia no **Django REST Framework**:

1. **`Serializer` vs. `ModelSerializer` e o Perigo de Queries Ocultas:**
   - Para payloads de comando e integração (como solicitar cotação de frete ou pedir código OTP), usar `serializers.Serializer` puro com `validate_<field>` e `RegexField` é mais rápido e explícito do que acoplar diretamente a um `ModelSerializer`.
   - Em listagens de leitura (como `ProductReviewItemSerializer`), devemos evitar que um `SerializerMethodField` execute queries SQL (`obj.author.profile...`) a cada linha serializada.
2. **Throttling (Rate Limiting de 3 Tentativas/Minuto no OTP):**
   - Um código OTP numérico de 6 dígitos (`000000` a `999999`) possui $10^6$ combinações. Sem **Rate Limiting** e sem limite de tentativas por transação, um atacante pode1) disparar milhares de SMS/WhatsApp para o telefone de uma vítima (*SMS Pumping / Denial of Wallet*, gerando dezenas de milhares de reais de prejuízo com provedores de mensageria), ou 2) tentar adivinhar o código por força bruta.
   - Com uma subclasse customizada de **`SimpleRateThrottle`** (`rate = "3/min"`), combinamos o IP real do cliente (`self.get_ident(request)`) com o identificador alvo (`CPF`/`e-mail`/`transaction_id`), bloqueando automaticamente a 4ª tentativa dentro de 60 segundos com **`HTTP 429 Too Many Requests`**.

---

### Etapa 2 — Código de Produção, Armadilhas & Tabela Comparativa

#### Exemplo de Produção: Serializers de Contrato (`integracao/serializers.py`) e Rate Limiting Estrito de OTP (`integracao/throttles.py`)

```python
# 1. ecommerce-lab/integracao-api/integracao/serializers.py
import re
from rest_framework import serializers
from .models import ProductReview

DIGITS_ONLY_RE = re.compile(r"\D+")


class FreightItemInputSerializer(serializers.Serializer):
    product_id = serializers.CharField(max_length=64, required=False, allow_blank=True)
    sku_id = serializers.CharField(max_length=64)
    quantidade = serializers.IntegerField(min_value=1, max_value=999, default=1)


class FreightQuoteInputSerializer(serializers.Serializer):
    cep = serializers.CharField(max_length=16)
    produtos = FreightItemInputSerializer(many=True, allow_empty=False)

    def validate_cep(self, value: str) -> str:
        digits = DIGITS_ONLY_RE.sub("", value or "")
        if len(digits) != 8 or digits == "00000000":
            raise serializers.ValidationError("Informe um CEP válido com 8 dígitos.")
        return digits


class ProductReviewOutputSerializer(serializers.ModelSerializer):
    id = serializers.CharField(source="external_review_id", read_only=True)

    class Meta:
        model = ProductReview
        fields = ["id", "author_name", "rating", "title", "comment", "created_at"]
        read_only_fields = fields


class OtpRequestInputSerializer(serializers.Serializer):
    identifier = serializers.CharField(max_length=120)
    channel = serializers.ChoiceField(choices=["whatsapp", "sms", "email"])

    def validate_identifier(self, value: str) -> str:
        cleaned = (value or "").strip()
        if "@" in cleaned:
            return cleaned.lower()
        digits = DIGITS_ONLY_RE.sub("", cleaned)
        if len(digits) != 11:
            raise serializers.ValidationError("Informe um CPF de 11 dígitos ou um e-mail válido.")
        return digits


class OtpValidateInputSerializer(serializers.Serializer):
    transaction_id = serializers.UUIDField()
    code = serializers.RegexField(
        regex=r"^\d{6}$",
        error_messages={"invalid": "O código OTP deve conter exatamente 6 dígitos numéricos."},
    )
```

```python
# 2. ecommerce-lab/integracao-api/integracao/throttles.py
from rest_framework.throttling import SimpleRateThrottle


class OtpStrictRateThrottle(SimpleRateThrottle):
    """
    Rate Limiter de Produção para Endpoints de OTP (/integracao/otp/request e /validate):
    - Limita a 3 requisições por minuto (3/min).
    - Compõe a chave no Redis usando IP do cliente + identifier (CPF/e-mail ou transaction_id),
      protegendo contra SMS Pumping e Brute-Force mesmo atrás de NAT corporativo/móvel.
    """
    scope = "otp"
    rate = "3/min"

    def get_cache_key(self, request, view) -> str:
        client_ip = self.get_ident(request)
        target_id = ""
        if isinstance(request.data, dict):
            target_id = str(
                request.data.get("identifier") or request.data.get("transaction_id") or ""
            ).strip().lower()

        return self.cache_format % {
            "scope": self.scope,
            "ident": f"{client_ip}:{target_id}",
        }
```

<div class="callout-alerta">
<p><strong>Armadilhas de Produção (Pitfalls) — Módulo 5.3:</strong></p>
<ul>
  <li><strong>Pitfall 1 — Disparar queries SQL dentro de <code>SerializerMethodField</code>:</strong> Escrever <code>def get_total_reviews(self, obj): return obj.reviews.count()</code> dentro de um serializer que formata 20 produtos executa 20 queries <code>SELECT COUNT(*)</code> em série! Sempre calcule agregações no QuerySet com <code>.annotate(total_reviews=Count('reviews'))</code> e exponha no serializer apenas como <code>serializers.IntegerField(read_only=True)</code>.</li>
  <li><strong>Pitfall 2 — Configurar Throttling por IP sem ajustar <code>NUM_PROXIES</code> no DRF atrás de Load Balancer:</strong> Quando o Django roda atrás do proxy Node.js/NGINX, <code>request.META['REMOTE_ADDR']</code> é o IP interno do proxy, e o IP real do cliente vem em <code>X-Forwarded-For</code>. Se <code>REST_FRAMEWORK['NUM_PROXIES']</code> não estiver configurado (ou se um atacante falsificar múltiplos IPs no <code>X-Forwarded-For</code>), o rate limiter pode bloquear o IP do próprio proxy (derrubando o login de todos os clientes da loja) ou permitir bypass do rate limit!</li>
  <li><strong>Pitfall 3 — Gerar código OTP com <code>random.randint(100000, 999999)</code>:</strong> O módulo <code>random</code> padrão do Python usa o algoritmo Mersenne Twister, que é determinístico e <strong>não é criptograficamente seguro</strong>. Para tokens de autenticação OTP, use sempre o módulo <strong><code>secrets</code></strong> da biblioteca padrão: <code>f"{secrets.randbelow(1_000_000):06d}"</code>.</li>
</ul>
</div>

#### Tabela Comparativa: Componentes do Django REST Framework em Produção

| Componente DRF | Quando Escolher em `integracao-api/` | Vantagem Principal | Cuidado Essencial em Produção |
| :--- | :--- | :--- | :--- |
| **`serializers.Serializer`** | Payloads de comando/integração (`FreightQuoteInputSerializer`, `OtpRequestInputSerializer`) | Desacoplado de tabelas do banco; validação ultra-rápida de contrato | Validar e higienizar campos em `validate_<field>` |
| **`serializers.ModelSerializer`** | Leitura direta de entidades (`ProductReviewOutputSerializer`) | Mapeamento conciso dos campos do Model | Declarar `read_only_fields` e nunca fazer queries em `SerializerMethodField` |
| **`APIView`** | Endpoints de ação específica (`/integracao/frete`, `/integracao/otp/request`) | Controle explícito do fluxo, cache Redis e status HTTP (`200`, `202`, `400`) | Sempre chamar `serializer.is_valid(raise_exception=True)` |
| **`SimpleRateThrottle` Customizado** | Endpoints sensíveis a abuso financeiro ou força bruta (`/integracao/otp/*`) | Bloqueia excessos no Redis antes mesmo de tocar no PostgreSQL (`HTTP 429`) | Combinar `self.get_ident(request)` + identificador do payload na chave de cache |

---

### Etapa 3 — Entrega Contínua no Monorepo (`ecommerce-lab/integracao-api/`)

- **Diretório da Entrega:** `ecommerce-lab/integracao-api/integracao/serializers.py` e `integracao/throttles.py`.
- **O que construir:**
  1. Implementar os serializers de entrada e saída para Frete, Avaliações e OTP.
  2. Implementar o `OtpStrictRateThrottle` limitando solicitações e validações de OTP a no máximo 3 tentativas por minuto (`HTTP 429`).

---

<span class="anchor-h2" id="ecom5-mod5-4"></span>
## 4. Módulo 5.4 — Cache com Redis (ADR 016) e Testes de API com `pytest-django` (`#ecom5-mod5-4`)

### Etapa 1 — Conceito Direto ao Ponto & Problema Real de E-commerce

#### Por que o Cache no Redis (ADR 016) é Vital para o SSR da PDP e para o Simulador de Frete?
Pense na escala de tráfego durante uma campanha de TV ou Black Friday no Armazém Paraíba:
- **10.000 clientes por minuto** abrem a PDP da mesma Smart TV em promoção. A cada abertura da PDP, o servidor SSR Node.js (Trilha 3) consulta `GET /integracao/avaliacoes/prod-tv-50` para montar as estrelas de avaliação e o grafo JSON-LD `AggregateRating`.
- Se todas as 10.000 requisições baterem no PostgreSQL para recalcular `AVG(rating)` e `COUNT(*)`, o banco de dados sofrerá saturação de CPU por leituras repetitivas de um dado que muda poucas vezes ao dia!
- Da mesma forma, clientes da mesma cidade consultam repetidamente o frete do mesmo SKU em oferta para a mesma faixa de CEP.

#### A Arquitetura de Cache Distribuído no Redis (`django-redis` & ADR 016)
1. **Cache de Frete por CEP + SKU (`freight:v1:{cep}:{sku_id}:{qty}` — TTL de 10 minutos / 600s):**
   - Na primeira consulta (*Cache Miss*), calculamos as opções sobre as regras de transporte e gravamos no Redis com `timeout=600`. Nas consultas seguintes pelos próximos 10 minutos (*Cache Hit*), a resposta retorna em **menos de 2 milissegundos** com zero queries de cálculo!
2. **Cache-Aside de Avaliações da PDP (**ADR 016** — `reviews:v1:{product_id}:page:{page}` — TTL de 15 minutos / 900s):**
   - O endpoint `GET /integracao/avaliacoes/<product_id>` verifica o Redis primeiro. Se encontrar, retorna imediatamente (0 queries SQL). Se não encontrar, executa as 2 queries otimizadas do Módulo 5.2, popula o Redis e retorna.
   - Quando novas avaliações são importadas em lote (via Celery na Trilha 6), o cache daquele produto específico é invalidado seletivamente via `cache.delete_pattern(f"reviews:v1:{product_id}:*")` (que usa o cursor não-bloqueante `SCAN` do Redis, jamais o comando bloqueante `KEYS *`) ou reaquecido proativamente.
3. **Armazenamento Efêmero de OTP no Redis (`otp:code:v1:{transaction_id}` — TTL de 5 minutos / 300s):**
   - O código de 6 dígitos em texto claro vive exclusivamente na memória volátil do Redis com expiração automática do próprio motor Redis (`SETEX` / `PX`), sendo **deletado imediatamente no primeiro uso válido (`cache.delete`)** para garantir semântica estrita de *One-Time Password*.

---

### Etapa 2 — Código de Produção, Armadilhas & Tabela Comparativa

#### Exemplo de Produção: Camada de Serviços com Redis (`integracao/services.py`) e Views DRF (`integracao/views.py`)

```python
# 1. ecommerce-lab/integracao-api/integracao/services.py
from decimal import Decimal, ROUND_HALF_UP
import hmac
import secrets
from django.core.cache import cache
from django.db import transaction
from django.utils import timezone
from .models import FreightRule, OtpTransaction, Sku

FREIGHT_CACHE_TTL_SEC = 600   # 10 minutos (Requisito do Projeto Prático 5)
REVIEWS_CACHE_TTL_SEC = 900   # 15 minutos (ADR 016 — Cache de Avaliações da PDP)
OTP_CODE_TTL_SEC = 300        # 5 minutos para expiração automática do código de 6 dígitos
OTP_MAX_ATTEMPTS = 3


def get_or_calculate_freight_quotes(cep: str, items: list[dict]) -> dict:
    """
    Calcula opções de frete e cacheia por CEP + SKU + quantidade no Redis por 10 minutos.
    """
    requested_sku_ids = [item["sku_id"] for item in items]
    skus_map = {
        s.external_id: s
        for s in Sku.objects.filter(external_id__in=requested_sku_ids, is_active=True).only(
            "external_id", "weight_kg", "sale_price", "stock_quantity"
        )
    }

    matching_rules = list(
        FreightRule.objects.filter(
            is_active=True,
            cep_start__lte=cep,
            cep_end__gte=cep,
        ).order_by("base_price", "delivery_days")
    )

    quotes_by_sku: dict[str, list[dict]] = {}
    all_from_cache = True

    for item in items:
        sku_id = item["sku_id"]
        qty = int(item.get("quantidade", 1))
        cache_key = f"freight:v1:{cep}:{sku_id}:{qty}"

        cached_list = cache.get(cache_key)
        if cached_list is not None:
            quotes_by_sku[sku_id] = cached_list
            continue

        all_from_cache = False
        sku_obj = skus_map.get(sku_id)
        if not sku_obj:
            quotes_by_sku[sku_id] = []
            continue

        total_weight = sku_obj.weight_kg * Decimal(qty)
        total_order_value = sku_obj.sale_price * Decimal(qty)

        computed_options = []
        for rule in matching_rules:
            if rule.free_shipping_min_value and total_order_value >= rule.free_shipping_min_value:
                freight_cost = Decimal("0.00")
            else:
                freight_cost = (rule.base_price + (rule.price_per_kg * total_weight)).quantize(
                    Decimal("0.01"), rounding=ROUND_HALF_UP
                )

            computed_options.append(
                {
                    "carrier_code": rule.carrier_code,
                    "service_name": rule.service_name,
                    "price": str(freight_cost),
                    "delivery_days": rule.delivery_days,
                    "is_free_shipping": freight_cost == Decimal("0.00"),
                }
            )

        cache.set(cache_key, computed_options, timeout=FREIGHT_CACHE_TTL_SEC)
        quotes_by_sku[sku_id] = computed_options

    primary_sku = items[0]["sku_id"]
    return {
        "cep": cep,
        "sku_id": primary_sku,
        "cache_hit": all_from_cache,
        "opcoes": quotes_by_sku.get(primary_sku, []),
        "por_sku": quotes_by_sku,
    }


def invalidate_pdp_reviews_cache(product_external_id: str) -> None:
    """
    Invalidação seletiva e não-bloqueante do cache de avaliações (ADR 016).
    Usa delete_pattern (baseado em SCAN no django-redis) em vez de KEYS *.
    """
    if hasattr(cache, "delete_pattern"):
        cache.delete_pattern(f"reviews:v1:{product_external_id}:*")
    else:
        cache.delete_many([f"reviews:v1:{product_external_id}:page:{p}" for p in range(1, 11)])


def generate_and_store_otp(identifier: str, channel: str, on_commit_callback=None) -> OtpTransaction:
    """
    Gera código de 6 dígitos com secrets.randbelow, grava a transação no PostgreSQL,
    salva o código no Redis com TTL de 300s e agenda callback via transaction.on_commit.
    """
    code = f"{secrets.randbelow(1_000_000):06d}"

    with transaction.atomic():
        tx = OtpTransaction.objects.create(
            identifier=identifier,
            channel=channel,
            status="PENDING",
        )
        cache.set(f"otp:code:v1:{tx.id}", code, timeout=OTP_CODE_TTL_SEC)

        if on_commit_callback is not None:
            transaction.on_commit(lambda: on_commit_callback(str(tx.id), code))

    return tx


def verify_and_consume_otp(transaction_id, candidate_code: str) -> tuple[bool, str]:
    """
    Verifica o código OTP em tempo constante (hmac.compare_digest), consome e remove
    a chave do Redis no primeiro acerto e invalida a transação após 3 erros.
    """
    redis_key = f"otp:code:v1:{transaction_id}"

    with transaction.atomic():
        try:
            tx = OtpTransaction.objects.select_for_update().get(id=transaction_id)
        except OtpTransaction.DoesNotExist:
            return False, "Transação OTP não encontrada."

        if tx.status == "VALIDATED":
            return False, "Este código OTP já foi utilizado."
        if tx.status == "EXPIRED" or tx.attempts >= OTP_MAX_ATTEMPTS:
            return False, "Código OTP expirado ou bloqueado por excesso de tentativas."

        expected_code = cache.get(redis_key)
        if not expected_code:
            tx.status = "EXPIRED"
            tx.save(update_fields=["status"])
            return False, "Código OTP expirado."

        if not hmac.compare_digest(str(expected_code), str(candidate_code)):
            tx.attempts += 1
            if tx.attempts >= OTP_MAX_ATTEMPTS:
                tx.status = "EXPIRED"
                cache.delete(redis_key)
            tx.save(update_fields=["attempts", "status"])
            return False, "Código OTP inválido."

        # One-Time Password: apaga do Redis imediatamente para impedir reuso (Replay Attack)
        cache.delete(redis_key)
        tx.status = "VALIDATED"
        tx.validated_at = timezone.now()
        tx.save(update_fields=["status", "validated_at"])
        return True, "Código validado com sucesso."
```

<div class="callout-alerta">
<p><strong>Armadilhas de Produção (Pitfalls) — Módulo 5.4:</strong></p>
<ul>
  <li><strong>Pitfall 1 — Usar o comando <code>KEYS *</code> no Redis para limpar cache de produtos:</strong> O Redis processa comandos em uma <strong>única thread principal</strong>. Executar <code>KEYS reviews:*</code> em um banco Redis com 2 milhões de chaves congela o Redis inteiro por centenas de milissegundos, causando timeouts em cascata no login OTP e no carrinho de compras! Use sempre chaves determinísticas ou <code>cache.delete_pattern()</code> do <code>django-redis</code> (que utiliza o iterador incremental <code>SCAN</code>).</li>
  <li><strong>Pitfall 2 — Não apagar o código OTP do Redis após a validação bem-sucedida (Vulnerabilidade de Replay):</strong> Se a chave <code>otp:code:v1:{tx_id}</code> permanecer viva até o fim dos 300 segundos de TTL após o primeiro uso, a mesma requisição interceptada poderia ser reproduzida. Sempre execute <code>cache.delete(redis_key)</code> dentro da transação de validação.</li>
  <li><strong>Pitfall 3 — Deixar de validar a contagem exata de queries SQL nos testes (Regressão Silenciosa de N+1):</strong> Um teste que verifica apenas <code>assert response.status_code == 200</code> passa mesmo se um desenvolvedor alterar o Serializer e introduzir 50 queries N+1 extras! O uso do context manager <code>with django_assert_num_queries(2):</code> do <code>pytest-django</code> transforma a performance do ORM em um contrato quebrável na pipeline de CI.</li>
</ul>
</div>

#### Tabela Comparativa: Estratégias de Cache no Redis para E-commerce (ADR 016)

| Domínio / Caso de Uso | Formato da Chave no Redis | TTL (Expiração) | Estratégia de Escrita e Invalidação | Benefício Direto em Produção |
| :--- | :--- | :--- | :--- | :--- |
| **Cotação de Frete (`POST /integracao/frete`)** | `freight:v1:{cep}:{sku_id}:{qty}` | **10 min (`600s`)** | **Cache-Aside** (popula na 1ª consulta; expira por TTL ou mudança de regra) | Reduz latência de cálculo de frete para `< 2ms` em CEPs recorrentes |
| **Avaliações da PDP (`GET /integracao/avaliacoes/<id>`)** | `reviews:v1:{product_id}:page:{p}` | **15 min (`900s`)** | **Cache-Aside + Cache Warming via Celery** (invalidação seletiva via `delete_pattern` — **ADR 016**) | SSR da PDP lê estrelas e resenhas com **0 queries SQL** no PostgreSQL |
| **Código OTP (`POST /integracao/otp/*`)** | `otp:code:v1:{transaction_id}` | **5 min (`300s`)** | **Write-Through Efêmero + Delete on Read** (`cache.delete` no 1º acerto ou no 3º erro) | Expiração automática garantida pelo Redis e proteção contra *Replay Attack* |
| **Contador de Rate Limit (`OtpStrictRateThrottle`)** | `throttle_otp_{ip}:{identifier}` | **1 min (`60s`)** | Janela deslizante gerenciada pelo DRF no Redis | Bloqueia força bruta e *SMS Pumping* com `HTTP 429` sem tocar no PostgreSQL |

---

### Etapa 3 — Entrega Contínua no Monorepo (`ecommerce-lab/integracao-api/`)

- **Diretório da Entrega:** `ecommerce-lab/integracao-api/integracao/services.py`, `integracao/views.py`, `integracao/urls.py` e `tests/test_projeto_pratico_05.py`.
- **O que construir:**
  1. Implementar os serviços de cache de frete (10 min), cache de avaliações da PDP (**ADR 016**) e ciclo completo de geração/validação de OTP no Redis.
  2. Conectar as rotas `/integracao/frete`, `/integracao/avaliacoes/<product_id>`, `/integracao/otp/request` e `/integracao/otp/validate` ao Storefront OSF e validar tudo com `pytest-django` e `django_assert_num_queries`.

---

<span class="anchor-h2" id="ecom5-lab"></span>
## 5. Projeto Prático 5: API Back-end `/integracao/` (Frete, Lojas, Avaliações e OTP) (`#ecom5-lab`)

### 5.1 Objetivo e Contexto de Engenharia
Construir em **Django 5 + DRF + PostgreSQL 16 + Redis 7.2**, dentro de `ecommerce-lab/integracao-api/`, o serviço completo que responde às rotas `/integracao/*` consumidas pelo Storefront OSF construído nas Fases 1 e 2.

### 5.2 Os 3 Requisitos Obrigatórios de Aceite (Definition of Done)
1. **Requisito 1 — `POST /integracao/frete` com Cache Redis de 10 Minutos:** Receber `{ "cep": "64000-000", "produtos": [{ "sku_id": "...", "quantidade": 1 }] }`, consultar as regras de transporte (`FreightRule`) e cachear as cotações por `CEP + SKU` no Redis por **10 minutos (`600s`)**.
2. **Requisito 2 — `GET /integracao/avaliacoes/<product_id>` com Zero Queries N+1:** Retornar nota média, contagem total, distribuição de estrelas (`5` a `1`) e resenhas aprovadas paginadas usando `select_related` + `annotate` (com **zero queries N+1**, provado formalmente com `django_assert_num_queries` nos testes) e Cache-Aside no Redis (**ADR 016**).
3. **Requisito 3 — `POST /integracao/otp/request` e `POST /integracao/otp/validate` com TTL e Rate Limit:** Gerar código criptográfico de 6 dígitos com TTL de 5 minutos no Redis, consumo único (*one-time*) e **Rate Limiting estrito de no máximo 3 tentativas por minuto (`HTTP 429`)**.

### 5.3 Arquitetura de Arquivos do Projeto Prático 5 no Monorepo

```text
ecommerce-lab/integracao-api/
├── config/
│   ├── settings.py                         # Settings 12-Factor, Postgres CONN_MAX_AGE=60, django-redis e DRF
│   ├── urls.py                             # Roteamento raiz apontando para path('integracao/', include('integracao.urls'))
│   └── asgi.py                             # Entrypoint ASGI para Gunicorn/Uvicorn
├── integracao/
│   ├── middleware.py                       # ArmazemProxyMiddleware (X-Armazem-Proxy-Token + X-Correlation-ID via contextvars)
│   ├── models.py                           # Category, Product, Sku, ProductReview, FreightRule, OtpTransaction
│   ├── selectors.py                        # Consultas Zero N+1 (select_related + annotate) e select_for_update + on_commit
│   ├── serializers.py                      # Validação DRF de Frete, Avaliações e OTP
│   ├── throttles.py                        # OtpStrictRateThrottle (rate = '3/min')
│   ├── services.py                         # Regras de negócio e cache Redis (Frete 10m, Reviews ADR 016, OTP 5m)
│   ├── views.py                            # FreightQuoteAPIView, ProductReviewsAPIView, OtpRequestAPIView, OtpValidateAPIView
│   └── urls.py                             # Rotas oficiais /integracao/*
└── tests/
    └── test_projeto_pratico_05.py          # Suíte pytest-django + factory_boy + django_assert_num_queries
```

### 5.4 Implementação Completa das Views, URLs e Suíte de Testes (`views.py`, `urls.py` e `test_projeto_pratico_05.py`)

```python
# 1. ecommerce-lab/integracao-api/integracao/views.py
from django.core.cache import cache
from django.http import Http404
from rest_framework import status
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Product
from .selectors import fetch_product_reviews_summary_and_queryset
from .serializers import (
    FreightQuoteInputSerializer,
    OtpRequestInputSerializer,
    OtpValidateInputSerializer,
    ProductReviewOutputSerializer,
)
from .services import (
    REVIEWS_CACHE_TTL_SEC,
    generate_and_store_otp,
    get_or_calculate_freight_quotes,
    verify_and_consume_otp,
)
from .throttles import OtpStrictRateThrottle


class ReviewsPagePagination(PageNumberPagination):
    page_size = 10
    page_size_query_param = "page_size"
    max_page_size = 50


class FreightQuoteAPIView(APIView):
    """POST /integracao/frete — Calcula frete e cacheia por CEP+SKU no Redis por 10 min."""

    def post(self, request):
        serializer = FreightQuoteInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        validated = serializer.validated_data

        result = get_or_calculate_freight_quotes(
            cep=validated["cep"],
            items=validated["produtos"],
        )
        return Response(result, status=status.HTTP_200_OK)


class ProductReviewsAPIView(APIView):
    """GET /integracao/avaliacoes/<product_id> — Zero N+1 + Cache Redis (ADR 016)."""

    pagination_class = ReviewsPagePagination

    def get(self, request, product_id: str):
        page_number = request.query_params.get("page", "1")
        cache_key = f"reviews:v1:{product_id}:page:{page_number}"

        cached = cache.get(cache_key)
        if cached is not None:
            return Response({**cached, "cache_hit": True}, status=status.HTTP_200_OK)

        try:
            product, reviews_qs = fetch_product_reviews_summary_and_queryset(product_id)
        except Product.DoesNotExist as exc:
            raise Http404("Produto não encontrado.") from exc

        paginator = self.pagination_class()
        # Evita query COUNT(*) redundante usando a fatia direta na página 1 pois já temos product.total_reviews
        if page_number == "1":
            page_slice = list(reviews_qs[: paginator.page_size])
        else:
            page_slice = paginator.paginate_queryset(reviews_qs, request, view=self)

        serialized_items = ProductReviewOutputSerializer(page_slice, many=True).data

        response_payload = {
            "product_id": product.external_id,
            "product_name": product.name,
            "category": product.category.name,
            "average_rating": round(float(product.average_rating or 0.0), 2),
            "total_reviews": product.total_reviews,
            "stars_distribution": {
                "5": product.stars_5,
                "4": product.stars_4,
                "3": product.stars_3,
                "2": product.stars_2,
                "1": product.stars_1,
            },
            "results": serialized_items,
            "cache_hit": False,
        }
        cache.set(cache_key, response_payload, timeout=REVIEWS_CACHE_TTL_SEC)
        return Response(response_payload, status=status.HTTP_200_OK)


class OtpRequestAPIView(APIView):
    """POST /integracao/otp/request — Gera código de 6 dígitos com TTL 300s e Rate Limit 3/min."""

    throttle_classes = [OtpStrictRateThrottle]

    def post(self, request):
        serializer = OtpRequestInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        validated = serializer.validated_data

        tx = generate_and_store_otp(
            identifier=validated["identifier"],
            channel=validated["channel"],
        )
        return Response(
            {
                "transaction_id": str(tx.id),
                "channel": tx.channel,
                "expires_in": 300,
            },
            status=status.HTTP_202_ACCEPTED,
        )


class OtpValidateAPIView(APIView):
    """POST /integracao/otp/validate — Valida e consome código OTP com Rate Limit 3/min."""

    throttle_classes = [OtpStrictRateThrottle]

    def post(self, request):
        serializer = OtpValidateInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        validated = serializer.validated_data

        is_valid, detail = verify_and_consume_otp(
            transaction_id=validated["transaction_id"],
            candidate_code=validated["code"],
        )
        if not is_valid:
            return Response({"detail": detail}, status=status.HTTP_400_BAD_REQUEST)

        return Response(
            {
                "authenticated": True,
                "transaction_id": str(validated["transaction_id"]),
                "detail": detail,
            },
            status=status.HTTP_200_OK,
        )
```

```python
# 2. ecommerce-lab/integracao-api/integracao/urls.py
from django.urls import path
from .views import (
    FreightQuoteAPIView,
    OtpRequestAPIView,
    OtpValidateAPIView,
    ProductReviewsAPIView,
)

urlpatterns = [
    path("frete", FreightQuoteAPIView.as_view(), name="integracao-frete"),
    path("avaliacoes/<str:product_id>", ProductReviewsAPIView.as_view(), name="integracao-avaliacoes"),
    path("otp/request", OtpRequestAPIView.as_view(), name="integracao-otp-request"),
    path("otp/validate", OtpValidateAPIView.as_view(), name="integracao-otp-validate"),
]
```

```python
# 3. ecommerce-lab/integracao-api/tests/test_projeto_pratico_05.py
from decimal import Decimal
from django.core.cache import cache
from django.utils import timezone
import factory
import pytest
from rest_framework.test import APIClient

from integracao.models import Category, FreightRule, Product, ProductReview, Sku


class CategoryFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = Category

    external_id = factory.Sequence(lambda n: f"cat-{n}")
    name = "Eletrodomésticos"
    route = "/eletrodomesticos"


class ProductFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = Product

    external_id = factory.Sequence(lambda n: f"prod-{n}")
    name = "Geladeira Brastemp Frost Free 375L"
    category = factory.SubFactory(CategoryFactory)


class SkuFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = Sku

    external_id = factory.Sequence(lambda n: f"sku-{n}")
    product = factory.SubFactory(ProductFactory)
    name = "Geladeira 375L 220V"
    weight_kg = Decimal("50.000")
    list_price = Decimal("3499.00")
    sale_price = Decimal("2999.00")
    stock_quantity = 12


class ProductReviewFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = ProductReview

    product = factory.SubFactory(ProductFactory)
    external_review_id = factory.Sequence(lambda n: f"rev-{n}")
    author_name = factory.Sequence(lambda n: f"Cliente {n}")
    rating = 5
    title = "Ótima geladeira"
    comment = "Chegou antes do prazo!"
    is_approved = True
    created_at = factory.LazyFunction(timezone.now)


@pytest.fixture(autouse=True)
def reset_cache():
    cache.clear()
    yield
    cache.clear()


@pytest.mark.django_db
def test_avaliacoes_endpoint_has_zero_n_plus_1_and_caches_in_redis(django_assert_num_queries):
    product = ProductFactory(external_id="prod101")
    ProductReviewFactory.create_batch(15, product=product, rating=5)
    ProductReviewFactory.create_batch(5, product=product, rating=4)

    client = APIClient()
    url = f"/integracao/avaliacoes/{product.external_id}"

    # 1ª requisição (Cache Miss): Independentemente de existirem 20 ou 2.000 avaliações,
    # o Django executa EXATAMENTE 2 queries SQL (1 Product+Category+Aggregates, 1 Page Slice)!
    with django_assert_num_queries(2):
        res_miss = client.get(url)

    assert res_miss.status_code == 200
    body = res_miss.json()
    assert body["cache_hit"] is False
    assert body["total_reviews"] == 20
    assert body["average_rating"] == 4.75
    assert body["stars_distribution"] == {"5": 15, "4": 5, "3": 0, "2": 0, "1": 0}
    assert len(body["results"]) == 10

    # 2ª requisição (Cache Hit no Redis — ADR 016): ZERO queries SQL executadas no PostgreSQL!
    with django_assert_num_queries(0):
        res_hit = client.get(url)

    assert res_hit.status_code == 200
    assert res_hit.json()["cache_hit"] is True


@pytest.mark.django_db
def test_frete_endpoint_caches_quote_by_cep_and_sku_for_10_minutes(django_assert_num_queries):
    sku = SkuFactory(external_id="sku101_110v", weight_kg=Decimal("10.000"), sale_price=Decimal("500.00"))
    FreightRule.objects.create(
        carrier_code="FROTA_AP",
        service_name="Entrega Padrão Armazém",
        cep_start="64000000",
        cep_end="64999999",
        base_price=Decimal("20.00"),
        price_per_kg=Decimal("1.50"),
        delivery_days=2,
    )

    client = APIClient()
    payload = {"cep": "64000-000", "produtos": [{"sku_id": sku.external_id, "quantidade": 1}]}

    res1 = client.post("/integracao/frete", payload, format="json")
    assert res1.status_code == 200
    assert res1.json()["cache_hit"] is False
    assert res1.json()["opcoes"][0]["price"] == "35.00"  # 20.00 + (10kg * 1.50)

    res2 = client.post("/integracao/frete", payload, format="json")
    assert res2.status_code == 200
    assert res2.json()["cache_hit"] is True


@pytest.mark.django_db
def test_otp_generation_validation_and_3_per_minute_rate_limit():
    client = APIClient()
    req_payload = {"identifier": "123.456.789-01", "channel": "whatsapp"}

    # As 3 primeiras tentativas dentro de 1 minuto retornam HTTP 202 Accepted
    for _ in range(3):
        response = client.post("/integracao/otp/request", req_payload, format="json")
        assert response.status_code == 202

    tx_id = response.json()["transaction_id"]
    otp_code = cache.get(f"otp:code:v1:{tx_id}")
    assert otp_code is not None and len(otp_code) == 6

    # A 4ª tentativa no mesmo minuto é bloqueada pelo OtpStrictRateThrottle com HTTP 429!
    throttled_response = client.post("/integracao/otp/request", req_payload, format="json")
    assert throttled_response.status_code == 429

    # Validação consome o código e o remove imediatamente do Redis
    val_response = client.post(
        "/integracao/otp/validate",
        {"transaction_id": tx_id, "code": otp_code},
        format="json",
    )
    assert val_response.status_code == 200
    assert val_response.json()["authenticated"] is True
    assert cache.get(f"otp:code:v1:{tx_id}") is None
```

<div class="callout-dica">
<p><strong>Checklist de Code Review do Projeto Prático 5 (Fechamento da Fase 3):</strong></p>
<ol>
  <li><strong>Prova Formal de Zero N+1:</strong> Execute <code>pytest tests/test_projeto_pratico_05.py -v</code> e verifique que <code>with django_assert_num_queries(2):</code> passa com 20 avaliações e depois <code>with django_assert_num_queries(0):</code> comprova a leitura 100% via Redis (**ADR 016**).</li>
  <li><strong>Prova de Rate Limit (HTTP 429):</strong> Dispare 4 chamadas seguidas para <code>POST /integracao/otp/request</code> com o mesmo CPF e confirme que a 4ª retorna <code>429 Too Many Requests</code>.</li>
  <li><strong>Prova de Rastreabilidade com o Storefront:</strong> Envie uma chamada com <code>X-Correlation-ID: trace-pdp-999</code> e confirme que o mesmo ID retorna no header <code>X-Correlation-ID</code> da resposta HTTP junto com <code>X-Response-Time-Ms</code>.</li>
</ol>
</div>

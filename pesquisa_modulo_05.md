# Dossiê de Pesquisa Oficial — Módulo 5 (Trilha 5): Django & Django REST Framework (DRF) em Produção (PostgreSQL + Redis + ADR 016)

> **Escopo do Documento:** Pesquisa aprofundada de documentação oficial, assinaturas de API, arquitetura de produção (**ADR 016** e integração com o Proxy OSF `/integracao/*`), padrões de código e armadilhas (*pitfalls*) para os **Módulos 5.1, 5.2, 5.3, 5.4** e o **Projeto Prático 5 (API Back-end `/integracao/` — Frete, Lojas, Avaliações e OTP)**.
> **Destinatário:** Antigravity Professor (insumo técnico para aula e construção contínua do serviço Django em `ecommerce-lab/integracao-api/`).

---

## 1. Referências de Documentação Oficial Validadas

| Tecnologia / Padrão | Tópico Oficial | URL de Referência |
| :--- | :--- | :--- |
| **Django 5.x Core** | Middleware Layer, Request/Response Lifecycle & ASGI vs. WSGI | `https://docs.djangoproject.com/en/5.0/topics/http/middleware/` |
| **Django 5.x ORM** | `select_related`, `prefetch_related`, `Prefetch`, `only`/`defer`, `Subquery`, `OuterRef`, `F()`, `Q()` | `https://docs.djangoproject.com/en/5.0/ref/models/querysets/` |
| **Django 5.x Transactions** | `transaction.atomic`, `select_for_update(of=..., skip_locked=...)`, `transaction.on_commit` | `https://docs.djangoproject.com/en/5.0/topics/db/transactions/` |
| **Django PostgreSQL** | Zero-Downtime Migrations (`AddIndexConcurrently`, `RemoveIndexConcurrently`, `atomic = False`) | `https://docs.djangoproject.com/en/5.0/ref/contrib/postgres/operations/` |
| **Django REST Framework** | Serializers, `APIView`, `ViewSets`, Permissions, `SimpleRateThrottle` & Pagination | `https://www.django-rest-framework.org/api-guide/throttling/` |
| **django-redis** | Redis Cache Backend, Connection Pooling, `delete_pattern` (SCAN) & Locks | `https://github.com/jazzband/django-redis` |
| **pytest-django & factory_boy** | `django_assert_num_queries`, `APIClient` & `DjangoModelFactory` | `https://pytest-django.readthedocs.io/en/latest/helpers.html` |

---

## 2. Módulo 5.1 — Arquitetura Django, Settings (12-Factor) e Middlewares

### 2.1 Fundamento Técnico: Ciclo Request/Response, WSGI vs. ASGI e Integração com o Proxy OSF
No ecossistema Armazém Paraíba, o Storefront React/OSF não expõe o back-end Django diretamente à internet pública sem camada de controle: as chamadas passam pelo proxy `armazem-api/index.js`, que encaminha para `/integracao/*` anexando:
- `x-armazem-route`: rota canônica solicitada pelo plugin OSF;
- `x-armazem-method`: verbo HTTP original (`GET`, `POST`);
- `x-armazem-proxy-token`: segredo compartilhado Service-to-Service;
- `x-correlation-id`: identificador único de rastreamento distribuído.

**Comparativo WSGI vs. ASGI no Django 5:**
- **WSGI (`config.wsgi:application` com Gunicorn Sync/Gthread):** Modelo síncrono clássico (1 requisição ocupa 1 thread/worker até retornar). Excelente para CRUD tradicional, mas inadequado para conexões longas (SSE/WebSockets) ou chamadas paralelas `asyncio`.
- **ASGI (`config.asgi:application` com Gunicorn + `UvicornWorker` ou Daphne):** Suporta views síncronas (`def`, rodadas automaticamente em threadpool via `sync_to_async`) **e** views assíncronas nativas (`async def`), além de `StreamingHttpResponse` assíncrono (SSE) e WebSockets (Django Channels — Trilha 8).

### 2.2 Código de Produção — Settings 12-Factor (`django-environ`) + Middleware de Proxy & Correlation ID nos Logs

```python
# integracao-api/config/settings/base.py
from pathlib import Path
import environ

BASE_DIR = Path(__file__).resolve().parent.parent.parent
env = environ.Env(
    DEBUG=(bool, False),
    ALLOWED_HOSTS=(list, ["localhost", "127.0.0.1", "integracao-api"]),
    CONN_MAX_AGE=(int, 60),
)

SECRET_KEY = env("DJANGO_SECRET_KEY", default="dev-insecure-change-in-production")
DEBUG = env("DEBUG")
ALLOWED_HOSTS = env("ALLOWED_HOSTS")

# Segredo compartilhado entre o proxy Node (armazem-api/index.js) e o Django
ARMAZEM_PROXY_SHARED_SECRET = env("ARMAZEM_PROXY_SHARED_SECRET", default="")
ARMAZEM_ENFORCE_PROXY_TOKEN = env.bool("ARMAZEM_ENFORCE_PROXY_TOKEN", default=not DEBUG)

# Banco de dados PostgreSQL com conexões persistentes (CONN_MAX_AGE=60s evita overhead de conexão por request)
# ATOMIC_REQUESTS=False (padrão recomendado em alta escala): transações são abertas explicitamente via transaction.atomic()
DATABASES = {
    "default": {
        **env.db("DATABASE_URL", default="postgres://armazem:armazem_secret_dev@localhost:5432/ecommerce_integracao"),
        "CONN_MAX_AGE": env("CONN_MAX_AGE"),
        "CONN_HEALTH_CHECKS": True,
        "ATOMIC_REQUESTS": False,
        "OPTIONS": {
            "connect_timeout": 3,
            "options": "-c statement_timeout=5000",  # Aborta queries zumbis acima de 5s no PostgreSQL
        },
    }
}

# Cache Redis com django-redis (ADR 016)
CACHES = {
    "default": {
        "BACKEND": "django_redis.cache.RedisCache",
        "LOCATION": env("REDIS_URL", default="redis://localhost:6379/0"),
        "OPTIONS": {
            "CLIENT_CLASS": "django_redis.client.DefaultClient",
            "SOCKET_CONNECT_TIMEOUT": 2,
            "SOCKET_TIMEOUT": 2,
            "IGNORE_EXCEPTIONS": False,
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
    "NUM_PROXIES": env.int("DRF_NUM_PROXIES", default=1),
}
```

```python
# integracao-api/integracao/middleware.py
import contextvars
import hmac
import logging
import time
import uuid
from django.conf import settings
from django.http import HttpRequest, HttpResponse, JsonResponse

correlation_id_var: contextvars.ContextVar[str] = contextvars.ContextVar("correlation_id", default="-")
route_header_var: contextvars.ContextVar[str] = contextvars.ContextVar("armazem_route", default="-")

logger = logging.getLogger("integracao.access")


class CorrelationIdLogFilter(logging.Filter):
    """Injeta automaticamente correlation_id e armazem_route em todos os LogRecords."""

    def filter(self, record: logging.LogRecord) -> bool:
        record.correlation_id = correlation_id_var.get("-")
        record.armazem_route = route_header_var.get("-")
        return True


class ArmazemProxyAndCorrelationMiddleware:
    """
    1. Extrai ou gera X-Correlation-ID e salva em contextvars (seguro tanto em WSGI quanto em ASGI).
    2. Valida headers de roteamento do OSF (`x-armazem-route`, `x-armazem-method`) e token de proxy
       usando comparação em tempo constante (`hmac.compare_digest`).
    3. Anexa `X-Correlation-ID` e `X-Response-Time-Ms` na resposta HTTP.
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request: HttpRequest) -> HttpResponse:
        corr_id = (request.headers.get("X-Correlation-ID") or "").strip() or str(uuid.uuid4())
        osf_route = (request.headers.get("X-Armazem-Route") or request.path).strip()

        corr_token = correlation_id_var.set(corr_id)
        route_token = route_header_var.set(osf_route)
        start = time.perf_counter()

        try:
            request.correlation_id = corr_id
            request.armazem_route = osf_route

            if request.path.startswith("/integracao/") and getattr(settings, "ARMAZEM_ENFORCE_PROXY_TOKEN", False):
                expected = getattr(settings, "ARMAZEM_PROXY_SHARED_SECRET", "")
                provided = request.headers.get("X-Armazem-Proxy-Token", "")
                if not expected or not hmac.compare_digest(provided.encode("utf-8"), expected.encode("utf-8")):
                    logger.warning("proxy_auth_rejected path=%s ip=%s", request.path, request.META.get("REMOTE_ADDR"))
                    return JsonResponse(
                        {"detail": "Chamada bloqueada: token de proxy OSF ausente ou inválido."},
                        status=403,
                    )

            response = self.get_response(request)
            elapsed_ms = (time.perf_counter() - start) * 1000.0
            response["X-Correlation-ID"] = corr_id
            response["X-Response-Time-Ms"] = f"{elapsed_ms:.2f}"

            logger.info(
                "http_request method=%s path=%s osf_route=%s status=%d elapsed_ms=%.2f",
                request.method,
                request.path,
                osf_route,
                response.status_code,
                elapsed_ms,
            )
            return response
        finally:
            correlation_id_var.reset(corr_token)
            route_header_var.reset(route_token)
```

### 2.3 Armadilhas de Produção (Pitfalls) do Módulo 5.1
1. **Usar `threading.local()` em vez de `contextvars.ContextVar`:**
   - Em servidores ASGI (Uvicorn/Daphne) ou views assíncronas, múltiplas corrotinas alternam na **mesma thread de SO**. `threading.local()` mistura o `correlation_id` do Cliente A nos logs do Cliente B! `contextvars.ContextVar` é isolado tanto por thread quanto por `asyncio.Task`.
2. **Ativar `ATOMIC_REQUESTS = True` globalmente no banco de dados:**
   - Envolve toda view (inclusive leituras lentas ou chamadas HTTP para transportadoras) dentro de uma transação aberta no PostgreSQL, segurando locks e conexões (`idle in transaction`). Use `ATOMIC_REQUESTS = False` e abra `with transaction.atomic():` apenas ao redor das escritas no banco.

---

## 3. Módulo 5.2 — Django ORM Avançado e Performance no PostgreSQL

### 3.1 Fundamento Técnico: Eliminação do Problema N+1, Migrations Zero-Downtime e `transaction.on_commit`
1. **`select_related(*fields)` vs. `prefetch_related(*lookups)`:**
   - `select_related`: Traduz-se em um `SQL JOIN` na mesma consulta. Deve ser usado para relações de cardinalidade **1** (`ForeignKey` direta e `OneToOneField`, ex.: `Product -> Category`, `ProductReview -> AuthorProfile`).
   - `prefetch_related`: Executa uma **segunda query SQL separada** (`SELECT ... WHERE product_id IN (...)`) e faz a junção em memória no Python. Deve ser usado para relações de cardinalidade **N** (`ManyToManyField` e `ForeignKey` reversa, ex.: `Product -> skus`, `Product -> reviews`). Usando `Prefetch('skus', queryset=Sku.objects.filter(is_active=True), to_attr='active_skus')`, filtramos e ordenamos a relação sem disparar novas queries durante a serialização.
2. **Transações Atômicas (`transaction.atomic`), Locks Pessimistas (`select_for_update`) e `transaction.on_commit`:**
   - Ao reservar estoque ou validar um OTP de uso único, um simples `sku.stock -= 1; sku.save()` sofre *Lost Update* sob concorrência. `Sku.objects.select_for_update(of=('self',)).get(...)` dentro de `with transaction.atomic():` trava a linha no PostgreSQL até o `COMMIT` e combina-se com `F('stock_quantity') - qty`.
   - **`transaction.on_commit(fn)`:** Qualquer efeito colateral externo ao PostgreSQL (publicar uma task `send_otp.delay(id)` no Celery/Redis ou invalidar o cache Redis) **jamais pode ser chamado diretamente no meio de `transaction.atomic()`**. Se chamado antes do `COMMIT`, o worker do Celery lê o banco antes da transação ser comitada (causando `DoesNotExist`), ou a transação sofre rollback posterior depois que o SMS já foi enviado!
3. **Migrations Seguras sem Downtime em Tabelas Grandes:**
   - Criar índice padrão no PostgreSQL (`CREATE INDEX`) aplica lock de escrita na tabela inteira. Em tabelas com milhões de avaliações ou pedidos, a migration deve declarar `atomic = False` e usar `AddIndexConcurrently` de `django.contrib.postgres.operations`.

### 3.2 Código de Produção — Modelagem Otimizada + Queries Zero N+1 + `select_for_update` e `on_commit` (`integracao/models.py` e `integracao/selectors.py`)

```python
# integracao-api/integracao/models.py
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
            CheckConstraint(check=Q(stock_quantity__gte=0), name="chk_sku_stock_non_negative"),
            CheckConstraint(check=Q(sale_price__gte=0), name="chk_sku_sale_price_non_negative"),
        ]


class ProductReview(models.Model):
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="reviews")
    external_review_id = models.CharField(max_length=80, unique=True)
    author_name = models.CharField(max_length=120)
    rating = models.PositiveSmallIntegerField()  # 1..5
    title = models.CharField(max_length=160, blank=True, default="")
    comment = models.TextField()
    is_approved = models.BooleanField(default=True)
    created_at = models.DateTimeField()

    class Meta:
        db_table = "integracao_product_review"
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
    channel = models.CharField(max_length=20)  # 'whatsapp' | 'sms' | 'email'
    status = models.CharField(max_length=24, default="PENDING")  # PENDING | SENT | VALIDATED | EXPIRED
    attempts = models.PositiveSmallIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    validated_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "integracao_otp_transaction"
```

```python
# integracao-api/integracao/selectors.py
from decimal import Decimal
from django.db import transaction
from django.db.models import Avg, Count, F, OuterRef, Prefetch, Q, Subquery
from django.db.models.functions import Coalesce
from .models import FreightRule, Product, ProductReview, Sku


def get_product_reviews_aggregate_and_queryset(product_external_id: str):
    """
    Executa APENAS 1 query SQL para buscar o Produto + Categoria (via select_related)
    + nota média e distribuição completa de estrelas 1..5 (via annotate com Count/Avg filtrados).
    """
    approved_q = Q(reviews__is_approved=True)

    product = (
        Product.objects.select_related("category")
        .only("id", "external_id", "name", "brand_name", "category__external_id", "category__name")
        .annotate(
            average_rating=Coalesce(Avg("reviews__rating", filter=approved_q), 0.0),
            total_reviews=Count("reviews", filter=approved_q),
            stars_5=Count("reviews", filter=approved_q & Q(reviews__rating=5)),
            stars_4=Count("reviews", filter=approved_q & Q(reviews__rating=4)),
            stars_3=Count("reviews", filter=approved_q & Q(reviews__rating=3)),
            stars_2=Count("reviews", filter=approved_q & Q(reviews__rating=2)),
            stars_1=Count("reviews", filter=approved_q & Q(reviews__rating=1)),
        )
        .get(external_id=product_external_id, is_active=True)
    )

    reviews_qs = (
        ProductReview.objects.filter(product_id=product.id, is_approved=True)
        .only("id", "external_review_id", "author_name", "rating", "title", "comment", "created_at")
        .order_by("-created_at", "-id")
    )

    return product, reviews_qs


def list_catalog_with_lowest_sku_price_subquery():
    """
    Exemplo de Subquery + OuterRef para anotar o menor preço ativo de SKU diretamente
    na query de produtos sem precisar carregar todos os SKUs na memória.
    """
    cheapest_sku_subquery = (
        Sku.objects.filter(product_id=OuterRef("pk"), is_active=True, stock_quantity__gt=0)
        .order_by("sale_price")
        .values("sale_price")[:1]
    )

    return (
        Product.objects.filter(is_active=True)
        .select_related("category")
        .annotate(lowest_active_price=Subquery(cheapest_sku_subquery))
    )


def decrement_sku_stock_safely(sku_external_id: str, quantity: int, on_commit_callback=None) -> Sku:
    """
    Padrão de produção com transaction.atomic + select_for_update(of=('self',)) + F() expression
    + transaction.on_commit para enfileirar eventos ou invalidar cache somente após o COMMIT.
    """
    if quantity <= 0:
        raise ValueError("A quantidade deve ser positiva.")

    with transaction.atomic():
        # of=('self',) evita travar tabelas associadas em caso de select_related
        sku = Sku.objects.select_for_update(of=("self",)).get(external_id=sku_external_id, is_active=True)
        if sku.stock_quantity < quantity:
            raise ValueError(f"Estoque insuficiente para o SKU {sku_external_id}.")

        sku.stock_quantity = F("stock_quantity") - quantity
        sku.save(update_fields=["stock_quantity", "updated_at"])
        sku.refresh_from_db(fields=["stock_quantity", "updated_at"])

        if on_commit_callback is not None:
            transaction.on_commit(lambda: on_commit_callback(sku.external_id))

        return sku
```

### 3.3 Armadilhas de Produção (Pitfalls) do Módulo 5.2
1. **Usar `select_for_update()` combinado com `select_related()` em relação nullable (`LEFT OUTER JOIN`):**
   - O PostgreSQL rejeita `SELECT ... FOR UPDATE` no lado anulável de um `OUTER JOIN` com o erro `FOR UPDATE cannot be applied to the nullable side of an outer join`. Sempre especifique `select_for_update(of=("self",))` para travar apenas a linha da tabela principal.
2. **Chamar `len(queryset)` ou `if queryset:` antes de iterar, quando só precisava de `queryset.count()` ou `queryset.exists()`:**
   - `if queryset:` avalia o QuerySet inteiro e carrega todos os registros na memória do Python. Para testar existência, use sempre `if queryset.exists():` (`SELECT 1 ... LIMIT 1`).

---

## 4. Módulo 5.3 — Django REST Framework (DRF): Serializers, Throttling e Views

### 4.1 Fundamento Técnico
O serviço `/integracao/` expõe os contratos consumidos pelo Storefront OSF:
- **`POST /integracao/frete`**: Recebe `{ "cep": "64000-000", "produtos": [{ "sku_id": "...", "quantidade": 1 }] }`, valida com Serializer, consulta cache Redis por `CEP+SKU` (TTL 10 min) e calcula sobre as regras de transporte (`FreightRule`).
- **`GET /integracao/avaliacoes/<product_id>`**: Retorna nota média, distribuição de 1 a 5 estrelas e resenhas paginadas em no máximo 3 queries SQL (Zero N+1) + Cache-Aside no Redis (**ADR 016**).
- **`POST /integracao/otp/request` e `POST /integracao/otp/validate`**: Geração de código OTP criptograficamente seguro de 6 dígitos com TTL de 5 minutos (300s) no Redis e **Rate Limiting estrito de 3 tentativas por minuto** (`SimpleRateThrottle`).

### 4.2 Código de Produção — Serializers, Rate Limiting (3/min) e Views DRF (`integracao/api.py`)

```python
# integracao-api/integracao/serializers.py
import re
from rest_framework import serializers
from .models import ProductReview

CEP_REGEX = re.compile(r"\D+")


class FreightProductItemSerializer(serializers.Serializer):
    product_id = serializers.CharField(max_length=64, required=False, allow_blank=True)
    sku_id = serializers.CharField(max_length=64)
    quantidade = serializers.IntegerField(min_value=1, max_value=999, default=1)


class FreightQuoteInputSerializer(serializers.Serializer):
    cep = serializers.CharField(max_length=16)
    produtos = FreightProductItemSerializer(many=True, allow_empty=False)

    def validate_cep(self, value: str) -> str:
        digits = CEP_REGEX.sub("", value or "")
        if len(digits) != 8 or digits == "00000000":
            raise serializers.ValidationError("CEP inválido. Informe 8 dígitos numéricos.")
        return digits


class ProductReviewItemSerializer(serializers.ModelSerializer):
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
        digits = CEP_REGEX.sub("", cleaned)
        if len(digits) != 11:
            raise serializers.ValidationError("Informe um CPF válido (11 dígitos) ou e-mail.")
        return digits


class OtpValidateInputSerializer(serializers.Serializer):
    transaction_id = serializers.UUIDField()
    code = serializers.RegexField(regex=r"^\d{6}$", error_messages={"invalid": "O código OTP deve ter 6 dígitos."})
```

```python
# integracao-api/integracao/throttles.py
from rest_framework.throttling import SimpleRateThrottle


class OtpStrictRateThrottle(SimpleRateThrottle):
    """
    Rate limit estrito de 3 tentativas por minuto combinando IP do cliente + identifier/transaction_id.
    Impede força bruta de códigos de 6 dígitos e abuso de envio de SMS/WhatsApp.
    """
    scope = "otp"
    rate = "3/min"

    def get_cache_key(self, request, view):
        ident_ip = self.get_ident(request)
        target = ""
        if isinstance(request.data, dict):
            target = str(
                request.data.get("identifier") or request.data.get("transaction_id") or ""
            ).strip().lower()
        return self.cache_format % {
            "scope": self.scope,
            "ident": f"{ident_ip}:{target}",
        }
```

---

## 5. Módulo 5.4 & Projeto Prático 5 — Cache com Redis (`django-redis` / ADR 016), Serviço OTP e Testes `pytest-django`

### 5.1 Código de Produção — Serviço de Cache de Frete (10 min), Cache de Avaliações (ADR 016) e OTP no Redis (`integracao/services.py` e `integracao/views.py`)

```python
# integracao-api/integracao/services.py
from decimal import Decimal, ROUND_HALF_UP
import hmac
import secrets
from django.core.cache import cache
from django.db import transaction
from django.utils import timezone
from .models import FreightRule, OtpTransaction, Sku

FREIGHT_CACHE_TTL_SECONDS = 600   # 10 minutos por CEP + SKU + quantidade
REVIEWS_CACHE_TTL_SECONDS = 900   # 15 minutos para resumo de avaliações da PDP (ADR 016)
OTP_REDIS_TTL_SECONDS = 300       # 5 minutos para expiração do código de 6 dígitos
OTP_MAX_VALIDATION_ATTEMPTS = 3


def calculate_or_get_cached_freight(cep: str, items: list[dict]) -> dict:
    """
    Consulta e cacheia no Redis por 10 minutos as cotações de frete por CEP + SKU + quantidade.
    """
    sku_ids = [item["sku_id"] for item in items]
    skus_by_id = {
        s.external_id: s
        for s in Sku.objects.filter(external_id__in=sku_ids, is_active=True).only(
            "external_id", "weight_kg", "sale_price", "stock_quantity"
        )
    }

    rules = list(
        FreightRule.objects.filter(is_active=True, cep_start__lte=cep, cep_end__gte=cep).order_by(
            "base_price", "delivery_days"
        )
    )

    all_options_by_sku: dict[str, list[dict]] = {}
    all_cache_hits = True

    for item in items:
        sku_id = item["sku_id"]
        qty = int(item.get("quantidade", 1))
        cache_key = f"freight:v1:{cep}:{sku_id}:{qty}"

        cached_options = cache.get(cache_key)
        if cached_options is not None:
            all_options_by_sku[sku_id] = cached_options
            continue

        all_cache_hits = False
        sku_obj = skus_by_id.get(sku_id)
        if not sku_obj:
            all_options_by_sku[sku_id] = []
            continue

        total_weight = sku_obj.weight_kg * Decimal(qty)
        total_value = sku_obj.sale_price * Decimal(qty)

        sku_options = []
        for rule in rules:
            if rule.free_shipping_min_value and total_value >= rule.free_shipping_min_value:
                final_cost = Decimal("0.00")
            else:
                final_cost = (rule.base_price + (rule.price_per_kg * total_weight)).quantize(
                    Decimal("0.01"), rounding=ROUND_HALF_UP
                )

            sku_options.append(
                {
                    "carrier_code": rule.carrier_code,
                    "service_name": rule.service_name,
                    "price": str(final_cost),
                    "delivery_days": rule.delivery_days,
                    "is_free_shipping": final_cost == Decimal("0.00"),
                }
            )

        cache.set(cache_key, sku_options, timeout=FREIGHT_CACHE_TTL_SECONDS)
        all_options_by_sku[sku_id] = sku_options

    first_sku_id = items[0]["sku_id"]
    return {
        "cep": cep,
        "sku_id": first_sku_id,
        "cache_hit": all_cache_hits,
        "opcoes": all_options_by_sku.get(first_sku_id, []),
        "por_sku": all_options_by_sku,
    }


def invalidate_product_reviews_cache(product_external_id: str) -> None:
    """
    Invalidação segura do cache de avaliações da PDP (ADR 016).
    Usa delete_pattern do django-redis (SCAN) ou deleção direta de chaves conhecidas.
    """
    if hasattr(cache, "delete_pattern"):
        cache.delete_pattern(f"reviews:v1:{product_external_id}:*")
    else:
        cache.delete_many([f"reviews:v1:{product_external_id}:page:{p}" for p in range(1, 11)])


def create_otp_code_in_redis(identifier: str, channel: str, on_commit_dispatch=None) -> OtpTransaction:
    """
    Gera código OTP de 6 dígitos criptograficamente seguro (secrets.randbelow),
    persiste a transação no PostgreSQL, armazena o código no Redis com TTL de 300s
    e dispara o envio assíncrono via transaction.on_commit.
    """
    otp_code = f"{secrets.randbelow(1_000_000):06d}"

    with transaction.atomic():
        tx = OtpTransaction.objects.create(
            identifier=identifier,
            channel=channel,
            status="PENDING",
        )
        redis_key = f"otp:code:v1:{tx.id}"
        cache.set(redis_key, otp_code, timeout=OTP_REDIS_TTL_SECONDS)

        if on_commit_dispatch is not None:
            transaction.on_commit(lambda: on_commit_dispatch(str(tx.id), otp_code))

    return tx


def validate_otp_code_from_redis(transaction_id, provided_code: str) -> tuple[bool, str]:
    """
    Valida o código de 6 dígitos contra o Redis em tempo constante (hmac.compare_digest),
    invalida o código imediatamente após o uso (one-time) e bloqueia após 3 erros.
    """
    redis_key = f"otp:code:v1:{transaction_id}"

    with transaction.atomic():
        try:
            tx = OtpTransaction.objects.select_for_update().get(id=transaction_id)
        except OtpTransaction.DoesNotExist:
            return False, "Transação OTP não encontrada."

        if tx.status == "VALIDATED":
            return False, "Este código já foi utilizado."
        if tx.status == "EXPIRED" or tx.attempts >= OTP_MAX_VALIDATION_ATTEMPTS:
            return False, "Código expirado ou bloqueado por excesso de tentativas."

        stored_code = cache.get(redis_key)
        if not stored_code:
            tx.status = "EXPIRED"
            tx.save(update_fields=["status"])
            return False, "Código OTP expirado."

        is_match = hmac.compare_digest(str(stored_code), str(provided_code))
        if not is_match:
            tx.attempts += 1
            if tx.attempts >= OTP_MAX_VALIDATION_ATTEMPTS:
                tx.status = "EXPIRED"
                cache.delete(redis_key)
            tx.save(update_fields=["attempts", "status"])
            return False, "Código OTP inválido."

        # Sucesso: consome o OTP no Redis imediatamente para impedir replay
        cache.delete(redis_key)
        tx.status = "VALIDATED"
        tx.validated_at = timezone.now()
        tx.save(update_fields=["status", "validated_at"])
        return True, "Autenticado com sucesso."
```

```python
# integracao-api/integracao/views.py
from django.core.cache import cache
from django.http import Http404
from rest_framework import status
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Product
from .selectors import get_product_reviews_aggregate_and_queryset
from .serializers import (
    FreightQuoteInputSerializer,
    OtpRequestInputSerializer,
    OtpValidateInputSerializer,
    ProductReviewItemSerializer,
)
from .services import (
    REVIEWS_CACHE_TTL_SECONDS,
    calculate_or_get_cached_freight,
    create_otp_code_in_redis,
    validate_otp_code_from_redis,
)
from .throttles import OtpStrictRateThrottle


class ReviewsPagination(PageNumberPagination):
    page_size = 10
    page_size_query_param = "page_size"
    max_page_size = 50


class FreightQuoteAPIView(APIView):
    """POST /integracao/frete"""

    def post(self, request):
        serializer = FreightQuoteInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        result = calculate_or_get_cached_freight(
            cep=data["cep"],
            items=data["produtos"],
        )
        return Response(result, status=status.HTTP_200_OK)


class ProductReviewsAPIView(APIView):
    """GET /integracao/avaliacoes/<product_id> (Zero N+1 + Cache-Aside ADR 016)"""

    pagination_class = ReviewsPagination

    def get(self, request, product_id: str):
        page_num = request.query_params.get("page", "1")
        cache_key = f"reviews:v1:{product_id}:page:{page_num}"

        cached_payload = cache.get(cache_key)
        if cached_payload is not None:
            return Response({**cached_payload, "cache_hit": True}, status=status.HTTP_200_OK)

        try:
            product, reviews_qs = get_product_reviews_aggregate_and_queryset(product_id)
        except Product.DoesNotExist as exc:
            raise Http404("Produto não encontrado.") from exc

        paginator = self.pagination_class()
        # Como já calculamos total_reviews na query 1 via annotate, evitamos até o SELECT COUNT(*) extra
        page_items = list(reviews_qs[: paginator.page_size]) if page_num == "1" else paginator.paginate_queryset(reviews_qs, request, view=self)
        serialized_reviews = ProductReviewItemSerializer(page_items, many=True).data

        payload = {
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
            "results": serialized_reviews,
            "cache_hit": False,
        }
        cache.set(cache_key, payload, timeout=REVIEWS_CACHE_TTL_SECONDS)
        return Response(payload, status=status.HTTP_200_OK)


class OtpRequestAPIView(APIView):
    """POST /integracao/otp/request (Rate limit: 3/min)"""

    throttle_classes = [OtpStrictRateThrottle]

    def post(self, request):
        serializer = OtpRequestInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        tx = create_otp_code_in_redis(
            identifier=data["identifier"],
            channel=data["channel"],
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
    """POST /integracao/otp/validate (Rate limit: 3/min)"""

    throttle_classes = [OtpStrictRateThrottle]

    def post(self, request):
        serializer = OtpValidateInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        ok, message = validate_otp_code_from_redis(
            transaction_id=data["transaction_id"],
            provided_code=data["code"],
        )
        if not ok:
            return Response({"detail": message}, status=status.HTTP_400_BAD_REQUEST)

        return Response(
            {
                "authenticated": True,
                "transaction_id": str(data["transaction_id"]),
                "detail": message,
            },
            status=status.HTTP_200_OK,
        )
```

### 5.2 Suíte de Testes `pytest-django` + `factory_boy` + `django_assert_num_queries` (`tests/test_projeto_pratico_05.py`)

```python
# integracao-api/tests/test_projeto_pratico_05.py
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
    name = "Geladeira Frost Free 400L"
    category = factory.SubFactory(CategoryFactory)


class SkuFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = Sku

    external_id = factory.Sequence(lambda n: f"sku-{n}")
    product = factory.SubFactory(ProductFactory)
    name = "Geladeira 400L 220V"
    weight_kg = Decimal("50.000")
    list_price = Decimal("3200.00")
    sale_price = Decimal("2800.00")
    stock_quantity = 10


class ProductReviewFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = ProductReview

    product = factory.SubFactory(ProductFactory)
    external_review_id = factory.Sequence(lambda n: f"rev-{n}")
    author_name = factory.Sequence(lambda n: f"Cliente {n}")
    rating = 5
    title = "Excelente produto"
    comment = "Entrega rápida no Piauí!"
    is_approved = True
    created_at = factory.LazyFunction(timezone.now)


@pytest.fixture(autouse=True)
def clear_redis_cache():
    cache.clear()
    yield
    cache.clear()


@pytest.mark.django_db
def test_get_product_reviews_executes_zero_n_plus_1_and_caches_in_redis(django_assert_num_queries):
    product = ProductFactory(external_id="prod-gel-101")
    ProductReviewFactory.create_batch(15, product=product, rating=5)
    ProductReviewFactory.create_batch(5, product=product, rating=4)

    client = APIClient()
    url = f"/integracao/avaliacoes/{product.external_id}"

    # 1ª chamada (Cache Miss): executa EXATAMENTE 2 queries SQL (1 Product+Category+Aggregates, 1 Page Reviews)
    # Mesmo com 20 avaliações no banco, o número de queries é constante O(1) = 2!
    with django_assert_num_queries(2):
        res1 = client.get(url)

    assert res1.status_code == 200
    data1 = res1.json()
    assert data1["cache_hit"] is False
    assert data1["total_reviews"] == 20
    assert data1["average_rating"] == 4.75
    assert data1["stars_distribution"] == {"5": 15, "4": 5, "3": 0, "2": 0, "1": 0}
    assert len(data1["results"]) == 10

    # 2ª chamada (Cache Hit no Redis — ADR 016): executa ZERO queries no PostgreSQL!
    with django_assert_num_queries(0):
        res2 = client.get(url)

    assert res2.status_code == 200
    assert res2.json()["cache_hit"] is True


@pytest.mark.django_db
def test_freight_endpoint_caches_by_cep_and_sku_for_10_minutes(django_assert_num_queries):
    sku = SkuFactory(external_id="sku-110v", weight_kg=Decimal("10.000"), sale_price=Decimal("500.00"))
    FreightRule.objects.create(
        carrier_code="FROTA_AP",
        service_name="Entrega Armazém",
        cep_start="64000000",
        cep_end="64999999",
        base_price=Decimal("20.00"),
        price_per_kg=Decimal("1.50"),
        delivery_days=2,
    )

    client = APIClient()
    payload = {"cep": "64000-100", "produtos": [{"sku_id": sku.external_id, "quantidade": 1}]}

    res1 = client.post("/integracao/frete", payload, format="json")
    assert res1.status_code == 200
    assert res1.json()["cache_hit"] is False
    assert res1.json()["opcoes"][0]["price"] == "35.00"  # 20.00 + (10kg * 1.50)

    # 2ª chamada para o mesmo CEP + SKU vem do Redis
    res2 = client.post("/integracao/frete", payload, format="json")
    assert res2.status_code == 200
    assert res2.json()["cache_hit"] is True


@pytest.mark.django_db
def test_otp_flow_and_rate_limiting_3_requests_per_minute():
    client = APIClient()
    payload = {"identifier": "123.456.789-01", "channel": "whatsapp"}

    # As 3 primeiras requisições dentro de 1 minuto passam com HTTP 202
    for _ in range(3):
        res = client.post("/integracao/otp/request", payload, format="json")
        assert res.status_code == 202

    tx_id = res.json()["transaction_id"]
    stored_code = cache.get(f"otp:code:v1:{tx_id}")
    assert len(stored_code) == 6

    # A 4ª requisição no mesmo minuto é bloqueada com HTTP 429 Too Many Requests
    res_throttled = client.post("/integracao/otp/request", payload, format="json")
    assert res_throttled.status_code == 429

    # Validação em outro identificador com o código correto consome e apaga a chave do Redis
    client_val = APIClient()
    val_res = client_val.post(
        "/integracao/otp/validate",
        {"transaction_id": tx_id, "code": stored_code},
        format="json",
    )
    assert val_res.status_code == 200
    assert val_res.json()["authenticated"] is True
    assert cache.get(f"otp:code:v1:{tx_id}") is None  # One-time: apagado imediatamente!
```

---

## 6. Checklist de Revisão de Código (Code Review Gate para o Módulo 5)

1. **Propagação de Contexto ASGI/WSGI-Safe:** O middleware usa `contextvars.ContextVar` (e nunca atributos `self.x` ou `threading.local()`) para propagar o `X-Correlation-ID` e valida o segredo do proxy OSF com `hmac.compare_digest`?
2. **Zero N+1 Provado por Teste:** A rota `GET /integracao/avaliacoes/<product_id>` usa `select_related` + `annotate(Count/Avg)` e passa no teste `with django_assert_num_queries(2):` no *cache miss* e `with django_assert_num_queries(0):` no *cache hit*?
3. **Integridade Transacional e Pós-Commit:** Toda mutação concorrente de estoque ou consumo de OTP usa `select_for_update(of=("self",))` dentro de `transaction.atomic()`, e qualquer disparo assíncrono externo está registrado dentro de `transaction.on_commit(...)`?
4. **Segurança e Rate Limit do OTP:** O código de 6 dígitos é gerado com `secrets.randbelow(1_000_000)`, armazenado no Redis com `timeout=300`, comparado com `hmac.compare_digest`, deletado no primeiro uso e protegido por `OtpStrictRateThrottle` (`rate = "3/min"`)?
5. **Conformidade com o ADR 016:** O cache no Redis usa chaves prefixadas e versionadas (`freight:v1:...`, `reviews:v1:...`) com TTL explícito e invalidação seletiva sem usar `KEYS *`?

# Dossiê de Pesquisa Oficial — Módulo 6 (Trilha 6): Processamento Assíncrono com Celery & Message Brokers (Redis / RabbitMQ, Filas por Prioridade, Canvas `chord` e Flower)

> **Escopo do Documento:** Pesquisa aprofundada de documentação oficial, assinaturas de API, arquitetura de produção (integração com **ADR 016** e o serviço Django `/integracao/*`), padrões de código e armadilhas (*pitfalls*) para os **Módulos 6.1, 6.2, 6.3** e o **Projeto Prático 6 (Pipeline Assíncrono de OTP Multicanal na fila `critical` + Importação Paralela de Avaliações com `chord` na fila `batch`)**.
> **Destinatário:** Antigravity Professor (insumo técnico para aula e construção contínua no monorepo `ecommerce-lab/integracao-api/` e `ecommerce-lab/docker-compose.yml`).

---

## 1. Referências de Documentação Oficial Validadas

| Tecnologia / Padrão | Tópico Oficial | URL de Referência |
| :--- | :--- | :--- |
| **Celery 5.4+ Docs** | Using Redis & `visibility_timeout` vs. RabbitMQ (AMQP) Broker | `https://docs.celeryq.dev/en/stable/getting-started/backends-and-brokers/redis.html` |
| **Celery 5.4+ Docs** | Tasks Reference (`acks_late`, `reject_on_worker_lost`, `autoretry_for`, `retry_backoff`, `retry_jitter`) | `https://docs.celeryq.dev/en/stable/userguide/tasks.html` |
| **Celery 5.4+ Docs** | Canvas: Designing Workflows (`signature`, `chain`, `group`, `chord`) | `https://docs.celeryq.dev/en/stable/userguide/canvas.html` |
| **Celery 5.4+ Docs** | Routing Tasks (`task_routes`, `task_queues`, `kombu.Queue`, Dead-Letter Exchanges) | `https://docs.celeryq.dev/en/stable/userguide/routing.html` |
| **Celery 5.4+ Docs** | Optimizing Workers (`worker_prefetch_multiplier`, `-Ofair`, `prefork` vs `gevent`) | `https://docs.celeryq.dev/en/stable/userguide/optimizing.html` |
| **Django 5.x Docs** | `transaction.on_commit` with Celery Task Enqueueing | `https://docs.djangoproject.com/en/5.0/topics/db/transactions/#performing-actions-after-commit` |
| **Flower Docs** | Real-Time Celery Monitoring, Prometheus Metrics & Basic Auth | `https://flower.readthedocs.io/en/latest/` |

---

## 2. Módulo 6.1 — Arquitetura de Filas e Message Brokers (Redis vs. RabbitMQ)

### 2.1 Fundamento Técnico: Quando Tirar Trabalho do Ciclo HTTP do Django
No e-commerce, o ciclo HTTP síncrono da requisição do usuário (PDP, Login OTP, Checkout) deve responder em **$p95 < 150\text{ ms}$**. Qualquer operação que dependa de provedores externos sujeitos a instabilidade ou processamento em lote deve sair do ciclo HTTP:
1. **Envio de OTP Multicanal (WhatsApp / SMS / E-mail):** Provedores de mensageria sofrem oscilações de 2s a 10s. O endpoint `POST /integracao/otp/request` grava o OTP no Redis, agenda a task após `transaction.on_commit` e devolve `HTTP 202 Accepted` em `< 15ms`.
2. **Importação e Sincronização de Avaliações / Catálogo / Preço:** Importar avaliações de centenas de produtos da Trustvox / App Store / Play Store e recalcular médias exige dezenas de chamadas HTTP e `UPSERT` em lote.
3. **Webhooks de Gateways de Pagamento e Antifraude (PIX / Braspag):** O webhook deve apenas validar a assinatura HMAC, persistir o evento bruto e enfileirar o processamento assíncrono para responder `200 OK` rápido ao gateway.

### 2.2 Anatomia do Celery e Comparativo Profundo: Redis vs. RabbitMQ
O ecossistema Celery é dividido em **4 componentes desacoplados**:
- **Producer (Django API / Celery Beat):** Serializa o nome da task e os argumentos em JSON e publica a mensagem no Broker.
- **Message Broker (RabbitMQ ou Redis):** Recebe, armazena e roteia as mensagens para as filas (`critical`, `batch`).
- **Consumer / Worker (`celery worker`):** Processos que consomem mensagens das filas e executam o código Python.
- **Result Backend (Redis):** Armazena o retorno das tasks e coordena contadores atômicos de sincronização de workflows do **Celery Canvas (`group` e `chord`)**.

| Dimensão Arquitetural | Redis como Broker (`redis://`) | RabbitMQ como Broker (`amqp://`) |
| :--- | :--- | :--- |
| **Protocolo e Estruturas** | Emula filas usando Listas Redis (`LPUSH` / `BRPOPLPUSH`) e Sets Ordenados (`ZSET`) para tracking de mensagens *unacked* | Protocolo nativo **AMQP 0-9-1** com `Exchanges`, `Bindings`, `Queues` e confirmação real por canal TCP (`basic.ack` / `basic.nack`) |
| **Detecção de Worker Morto** | Baseada em timer (**`visibility_timeout`**, padrão `3600s` = 1h). O Redis não sabe se a conexão TCP do worker caiu; ele apenas reentrega a mensagem se o `ACK` não chegar antes do `visibility_timeout` expirar | Instantânea via **TCP / AMQP Heartbeat**: se o container do worker morrer (`SIGKILL` / OOM), o RabbitMQ detecta o fechamento do canal e reenfileira a mensagem imediatamente |
| **Dead-Letter Queue (DLQ)** | Não possui DLQ nativa no nível do broker | Suporte nativo a **Dead-Letter Exchanges (`x-dead-letter-exchange`)** para isolar mensagens venenosas (*poison pills*) após exaurir retries |
| **Caso de Uso Ideal no LAB** | Excelente como **Result Backend** (obrigatório para o `chord` ter alta performance via script Lua/incr atômico no Redis) e como Cache/Lock | Excelente como **Message Broker principal** para garantir entrega confiável e isolamento das filas `critical` e `batch` |

### 2.3 Código de Produção — Configuração Completa do Celery 5 com RabbitMQ/Redis e Filas Isoladas (`config/celery.py` e `config/settings/base.py`)

```python
# integracao-api/config/celery.py
import os
from celery import Celery
from kombu import Exchange, Queue

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings.base")

app = Celery("integracao_api")
app.config_from_object("django.conf:settings", namespace="CELERY")
app.autodiscover_tasks()

# Definição explícita das Exchanges e Filas (critical vs batch + Dead-Letter Queue)
default_exchange = Exchange("armazem.direct", type="direct", durable=True)
dlx_exchange = Exchange("armazem.dlx", type="direct", durable=True)

app.conf.task_queues = (
    # Fila de alta prioridade e baixíssima latência (OTP, notificações transacionais de pedido)
    Queue(
        "critical",
        exchange=default_exchange,
        routing_key="critical",
         durable=True,
        queue_arguments={
            "x-dead-letter-exchange": "armazem.dlx",
            "x-dead-letter-routing-key": "dead_letter",
        },
    ),
    # Fila de processamento pesado em lote (importação de avaliações, catálogo, relatórios)
    Queue(
        "batch",
        exchange=default_exchange,
        routing_key="batch",
        durable=True,
        queue_arguments={
            "x-dead-letter-exchange": "armazem.dlx",
            "x-dead-letter-routing-key": "dead_letter",
        },
    ),
    # Dead-Letter Queue para auditoria de falhas permanentes
    Queue(
        "dead_letter",
        exchange=dlx_exchange,
        routing_key="dead_letter",
        durable=True,
    ),
)

app.conf.task_default_queue = "batch"
app.conf.task_default_exchange = "armazem.direct"
app.conf.task_default_routing_key = "batch"
```

```python
# integracao-api/config/settings/base.py (Seção Celery de Produção)
CELERY_BROKER_URL = env("CELERY_BROKER_URL", default="amqp://guest:guest@rabbitmq:5672//")
# O Result Backend no Redis é essencial para que o Celery Canvas `chord` funcione com contadores atômicos O(1)
CELERY_RESULT_BACKEND = env("CELERY_RESULT_BACKEND", default="redis://redis:6379/1")
CELERY_RESULT_EXPIRES = 3600  # Limpa metadados de resultados do Redis após 1 hora (evita vazamento de RAM)

# Segurança de Serialização: NUNCA aceitar pickle (previne Remote Code Execution)
CELERY_TASK_SERIALIZER = "json"
CELERY_RESULT_SERIALIZER = "json"
CELERY_ACCEPT_CONTENT = ["json"]

# Resiliência e Controle de Concorrência
CELERY_TASK_TRACK_STARTED = True
CELERY_TASK_ACKS_LATE = True
CELERY_TASK_REJECT_ON_WORKER_LOST = True
CELERY_WORKER_PREFETCH_MULTIPLIER = 1  # Crítico: cada processo worker reserva apenas 1 task por vez
CELERY_TASK_TIME_LIMIT = 300           # Hard limit (SIGKILL após 5 min)
CELERY_TASK_SOFT_TIME_LIMIT = 240      # Soft limit (lança SoftTimeLimitExceeded após 4 min)
CELERY_BROKER_CONNECTION_RETRY_ON_STARTUP = True

# Caso o Redis também seja usado como Broker em dev/testes, visibility_timeout DEVE ser > CELERY_TASK_TIME_LIMIT
CELERY_BROKER_TRANSPORT_OPTIONS = {
    "visibility_timeout": 7200,  # 2 horas (> 300s de time_limit)
}

# Roteamento declarativo por nome da task
CELERY_TASK_ROUTES = {
    "integracao.tasks.send_otp_multichannel_task": {"queue": "critical", "routing_key": "critical"},
    "integracao.tasks.import_single_product_reviews_task": {"queue": "batch", "routing_key": "batch"},
    "integracao.tasks.warm_pdp_reviews_cache_callback_task": {"queue": "batch", "routing_key": "batch"},
}
```

### 2.4 Armadilhas de Produção (Pitfalls) do Módulo 6.1
1. **Armadilha Fatal do `visibility_timeout` no Redis Broker:**
   - Se uma task de relatório/catálogo demorar 70 minutos e o `visibility_timeout` do Redis estiver no padrão de `3600s` (60 minutos), no minuto 60 o Redis assume que o Worker 1 morreu e **entrega a mesma mensagem para o Worker 2**, enquanto o Worker 1 ainda está rodando! Os dois workers gravam em paralelo no banco e corrompem o lote. Regra: `visibility_timeout` deve ser sempre muito maior que `CELERY_TASK_TIME_LIMIT`.
2. **Esquecer `CELERY_RESULT_EXPIRES` ao usar `chord` ou `group`:**
   - Cada task executada em um `chord` grava uma chave `celery-task-meta-<uuid>` no Redis Result Backend. Sem `CELERY_RESULT_EXPIRES = 3600`, milhões de chaves acumulam até estourar a memória (`maxmemory`) do Redis.

---

## 3. Módulo 6.2 — Design de Tasks Resilientes em Produção

### 3.1 Fundamento Técnico: Serialização Primitiva, Idempotência (*At-Least-Once*), `acks_late` e `transaction.on_commit`
1. **Por que passar apenas IDs primitivos (`str` / `int` / `UUID`) e NUNCA objetos ORM para a fila:**
   - **Segurança:** Objetos Python exigem `pickle`, que permite execução arbitrária de código (`RCE`) se o broker for comprometido.
   - **Dado Obsoleto (*Stale State*):** Se você serializar o objeto `OtpTransaction(status="PENDING")` ou `Order(status="AWAITING_PAYMENT")` no momento do `.delay()`, e a task demorar 10 segundos na fila enquanto o cliente cancelou o pedido em outra requisição, o worker acordará com a foto velha do objeto na memória e sobrescreverá o cancelamento! Passe **apenas o ID (`transaction_id: str`)** e faça `Model.objects.select_for_update().get(id=transaction_id)` dentro do worker.
2. **Semântica de Entrega *At-Least-Once* (`acks_late=True` + `reject_on_worker_lost=True`):**
   - Por padrão no Celery (`acks_late=False`), o worker envia o `ACK` ao broker **antes** de executar a função Python; se o container sofrer *OOMKilled* ou restart de deploy 100ms depois, a mensagem do OTP é perdida para sempre.
   - Com `acks_late=True` e `reject_on_worker_lost=True`, o `ACK` só é enviado **após** a função retornar com sucesso. Contudo, isso significa que **uma task pode ser executada mais de uma vez** se o worker cair logo após chamar a API externa e antes de dar o `ACK`.
   - Portanto, **`acks_late=True` exige que a task seja estritamente idempotente**!
3. **Obrigatoriedade do `transaction.on_commit` no Django:**
   - Chamar `send_otp_multichannel_task.delay(str(tx.id))` diretamente dentro de `with transaction.atomic():` publica a mensagem no RabbitMQ/Redis **antes** do PostgreSQL efetivar o `COMMIT` da transação. O worker (em outro container) recebe a mensagem em ~1ms, faz `OtpTransaction.objects.get(id=tx_id)` e recebe `OtpTransaction.DoesNotExist`!
   - Usar `transaction.on_commit(lambda: send_otp_multichannel_task.delay(str(tx.id)))` garante que a mensagem só vá para o broker após a confirmação física do commit no PostgreSQL.

### 3.2 Código de Produção — Task de OTP Multicanal Idempotente com Retries Automáticos e Fallback (`whatsapp` → `sms` → `email`)

```python
# integracao-api/integracao/tasks.py
import logging
from celery import shared_task
from celery.exceptions import MaxRetriesExceededError, SoftTimeLimitExceeded
from django.core.cache import cache
from django.db import transaction
import httpx

from .models import OtpTransaction

logger = logging.getLogger("integracao.tasks")

CHANNEL_FALLBACK_CHAIN: dict[str, str | None] = {
    "whatsapp": "sms",
    "sms": "email",
    "email": None,
}


class TransientMessagingProviderError(Exception):
    """Erro transitório (HTTP 5xx, 429 ou Timeout) no provedor de WhatsApp/SMS/E-mail."""


def deliver_via_external_provider(
    channel: str,
    identifier: str,
    otp_code: str,
    idempotency_key: str,
) -> dict:
    """
    Cliente HTTP para provedor de mensageria enviando Idempotency-Key no header
    para que o próprio gateway externo deduplicar caso receba retry de timeout de leitura.
    """
    try:
        with httpx.Client(timeout=httpx.Timeout(3.0, connect=1.0)) as client:
            response = client.post(
                f"https://messaging-gateway.internal/v1/send/{channel}",
                headers={"Idempotency-Key": idempotency_key},
                json={"to": identifier, "code": otp_code},
            )
    except (httpx.TimeoutException, httpx.NetworkError) as exc:
        raise TransientMessagingProviderError(f"Timeout/rede no canal {channel}: {exc}") from exc

    if response.status_code in (408, 429, 500, 502, 503, 504):
        raise TransientMessagingProviderError(
            f"Provedor {channel} retornou erro transitório HTTP {response.status_code}"
        )

    response.raise_for_status()
    return response.json()


@shared_task(
    bind=True,
    name="integracao.tasks.send_otp_multichannel_task",
    queue="critical",
    acks_late=True,
    reject_on_worker_lost=True,
    max_retries=3,
    soft_time_limit=15,
    time_limit=20,
)
def send_otp_multichannel_task(self, transaction_id: str) -> dict:
    """
    Task crítica de envio de OTP com:
    1. Recebimento apenas de tipo primitivo (`transaction_id: str`).
    2. Idempotência via lock de linha (`select_for_update`) + verificação de status (`SENT`/`VALIDATED`).
    3. Fallback automático de canal (WhatsApp -> SMS -> E-mail) em caso de erro 5xx ou timeout.
    4. Backoff exponencial com jitter entre tentativas.
    """
    redis_code_key = f"otp:code:v1:{transaction_id}"

    with transaction.atomic():
        try:
            tx = OtpTransaction.objects.select_for_update(of=("self",)).get(id=transaction_id)
        except OtpTransaction.DoesNotExist:
            logger.error("otp_tx_not_found tx_id=%s", transaction_id)
            return {"status": "ABORTED_NOT_FOUND", "transaction_id": transaction_id}

        # GUARDA DE IDEMPOTÊNCIA: Se já foi enviado, validado ou expirado, encerra sem reenviar!
        if tx.status in ("SENT", "VALIDATED", "EXPIRED"):
            logger.info("otp_idempotent_skip tx_id=%s current_status=%s", transaction_id, tx.status)
            return {"status": "SKIPPED_IDEMPOTENT", "current_status": tx.status}

        otp_code = cache.get(redis_code_key)
        if not otp_code:
            tx.status = "EXPIRED"
            tx.save(update_fields=["status"])
            return {"status": "ABORTED_CODE_EXPIRED", "transaction_id": transaction_id}

        active_channel = tx.channel
        identifier = tx.identifier

    idempotency_key = f"otp-send:{transaction_id}:{active_channel}"

    try:
        deliver_via_external_provider(
            channel=active_channel,
            identifier=identifier,
            otp_code=str(otp_code),
            idempotency_key=idempotency_key,
        )

        with transaction.atomic():
            tx = OtpTransaction.objects.select_for_update(of=("self",)).get(id=transaction_id)
            if tx.status == "PENDING":
                tx.status = "SENT"
                tx.save(update_fields=["status"])

        logger.info("otp_sent_success tx_id=%s channel=%s", transaction_id, active_channel)
        return {"status": "SENT", "channel": active_channel, "transaction_id": transaction_id}

    except (TransientMessagingProviderError, SoftTimeLimitExceeded) as exc:
        next_channel = CHANNEL_FALLBACK_CHAIN.get(active_channel)
        if next_channel is not None:
            OtpTransaction.objects.filter(id=transaction_id, status="PENDING").update(
                channel=next_channel
            )
            logger.warning(
                "otp_channel_fallback tx_id=%s from=%s to=%s retry=%d err=%s",
                transaction_id,
                active_channel,
                next_channel,
                self.request.retries + 1,
                exc,
            )

        # Backoff exponencial: 1s, 2s, 4s
        backoff_countdown = 2 ** self.request.retries
        try:
            raise self.retry(exc=exc, countdown=backoff_countdown)
        except MaxRetriesExceededError:
            OtpTransaction.objects.filter(id=transaction_id, status="PENDING").update(
                status="EXPIRED"
            )
            logger.error("otp_all_channels_exhausted tx_id=%s", transaction_id)
            raise
```

### 3.3 Armadilhas de Produção (Pitfalls) do Módulo 6.2
1. **Manter `transaction.atomic()` e `select_for_update()` abertos DURANTE a chamada HTTP externa (`deliver_via_external_provider`):**
   - Se o bloco `with transaction.atomic():` englobar a chamada HTTP que demora 3 segundos para dar timeout, a conexão e o row lock no PostgreSQL ficam presos por 3 segundos inteiros! Se 50 clientes pedirem OTP ao mesmo tempo, o pool de conexões do PostgreSQL esgota. **Padrão correto (acima):** Abra uma transação rápida de 1ms para ler/validar estado, feche-a, faça a chamada HTTP fora da transação do banco, e abra outra transação rápida de 1ms para gravar `status = "SENT"`.
2. **Usar `autoretry_for=(Exception,)` genérico:**
   - Capturar `Exception` faz retry até em `ValueError`, `KeyError`, `TypeError` ou `MaxRetriesExceededError`. Sempre restrinja `autoretry_for` (ou o `except` que chama `self.retry`) às exceções de rede/upstream transitórias (`TransientMessagingProviderError`, `httpx.TimeoutException`).

---

## 4. Módulo 6.3 & Projeto Prático 6 — Roteamento de Filas (`critical` vs. `batch`), Workflows com Celery Canvas (`chord`) e Monitoramento com Flower

### 4.1 Fundamento Técnico: Primitivas do Celery Canvas (`signature`, `chain`, `group`, `chord`)
O **Celery Canvas** permite compor tasks granulares em pipelines distribuídos declarativos:
- **Signatures (`.s()` e `.si()`):**
  - `task.s(arg1)` cria uma assinatura parcial (recebe o retorno da task anterior no `chain` como primeiro argumento).
  - `task.si(arg1)` cria uma **assinatura imutável** (ignora o retorno da task anterior).
- **`chain(t1.s(), t2.s(), t3.s())` (ou `t1.s() | t2.s() | t3.s()`):** Execução sequencial encadeada (`output` de `t1` entra como `input` de `t2`).
- **`group(t.s(pid) for pid in product_ids)`:** Execução **100% paralela** distribuída entre todos os workers da fila.
- **`chord(header_group, body_callback.s())`:** Barreira de sincronização distribuída (*MapReduce*). Executa todas as tasks do `header_group` em paralelo e, quando a última task do grupo termina (coordenado atomicamente via Redis Result Backend), dispara uma única vez a task `body_callback` recebendo a lista `results` de todas as tasks do header!

### 4.2 Código de Produção — Workflow `chord` na Fila `batch` para Importar Avaliações em Paralelo e Aquecer o Cache Redis da PDP (ADR 016)

```python
# integracao-api/integracao/workflows.py
from datetime import datetime, timezone as dt_timezone
import logging
from celery import chord, group, shared_task
from django.core.cache import cache
from django.db import transaction

from .models import Product, ProductReview
from .selectors import get_product_reviews_aggregate_and_queryset
from .serializers import ProductReviewItemSerializer
from .services import REVIEWS_CACHE_TTL_SECONDS

logger = logging.getLogger("integracao.workflows")


@shared_task(
    bind=True,
    name="integracao.tasks.import_single_product_reviews_task",
    queue="batch",
    acks_late=True,
    autoretry_for=(ConnectionError, TimeoutError),
    retry_backoff=True,
    retry_jitter=True,
    max_retries=3,
    ignore_result=False,  # CRÍTICO: tasks do header de um chord NUNCA podem ter ignore_result=True!
)
def import_single_product_reviews_task(self, product_external_id: str, raw_reviews: list[dict]) -> dict:
    """
    Processa em paralelo (Map) as avaliações de 1 produto vindas de provedor externo (Trustvox / Play Store).
    Usa bulk_create com update_conflicts=True (PostgreSQL ON CONFLICT DO UPDATE) para idempotência total!
    """
    try:
        product = Product.objects.only("id", "external_id").get(external_id=product_external_id)
    except Product.DoesNotExist:
        return {"product_id": product_external_id, "upserted": 0, "status": "PRODUCT_NOT_FOUND"}

    review_models = [
        ProductReview(
            product_id=product.id,
            external_review_id=str(item["external_review_id"]),
            author_name=str(item.get("author_name") or "Cliente Verificado")[:120],
            rating=max(1, min(5, int(item.get("rating", 5)))),
            title=str(item.get("title") or "")[:160],
            comment=str(item.get("comment") or ""),
            is_approved=bool(item.get("is_approved", True)),
            created_at=item.get("created_at") or datetime.now(dt_timezone.utc),
        )
        for item in raw_reviews
        if item.get("external_review_id")
    ]

    if review_models:
        with transaction.atomic():
            # Upsert nativo do PostgreSQL no Django 4.1+/5.x: idempotente se o worker rodar 2x!
            ProductReview.objects.bulk_create(
                review_models,
                update_conflicts=True,
                unique_fields=["external_review_id"],
                update_fields=["author_name", "rating", "title", "comment", "is_approved"],
            )

    return {
        "product_id": product_external_id,
        "upserted": len(review_models),
        "status": "OK",
    }


@shared_task(
    bind=True,
    name="integracao.tasks.warm_pdp_reviews_cache_callback_task",
    queue="batch",
    acks_late=True,
)
def warm_pdp_reviews_cache_callback_task(self, header_results: list[dict]) -> dict:
    """
    Callback final do chord (Reduce):
    Executado automaticamente pelo Celery apenas quando 100% dos produtos do lote paralelo
    terminaram o upsert no PostgreSQL.
    Recalcula as agregações (Zero N+1) e aquece o cache do Redis em lote (`cache.set_many`)
    para que o SSR da PDP (ADR 016) encontre todos os produtos em Cache Hit!
    """
    successful_product_ids = [
        res["product_id"]
        for res in (header_results or [])
        if isinstance(res, dict) and res.get("status") == "OK"
    ]

    cache_batch_mapping: dict[str, dict] = {}
    for product_ext_id in successful_product_ids:
        try:
            product, reviews_qs = get_product_reviews_aggregate_and_queryset(product_ext_id)
            first_page_items = list(reviews_qs[:10])
            serialized_reviews = ProductReviewItemSerializer(first_page_items, many=True).data

            cache_key = f"reviews:v1:{product_ext_id}:page:1"
            cache_batch_mapping[cache_key] = {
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
            }
        except Product.DoesNotExist:
            continue

    if cache_batch_mapping:
        # Pipeline único MSET/SETEX no Redis via django-redis
        cache.set_many(cache_batch_mapping, timeout=REVIEWS_CACHE_TTL_SECONDS)

    total_upserted = sum(
        int(res.get("upserted", 0)) for res in (header_results or []) if isinstance(res, dict)
    )
    logger.info(
        "chord_reviews_completed products_warmed=%d total_reviews_upserted=%d",
        len(cache_batch_mapping),
        total_upserted,
    )
    return {
        "products_warmed": len(cache_batch_mapping),
        "total_reviews_upserted": total_upserted,
    }


def start_parallel_reviews_import_chord(batches_by_product: dict[str, list[dict]]):
    """
    Dispara o workflow Celery Canvas `chord`:
    Header: group paralelo na fila `batch` (1 task por produto).
    Body: callback final `warm_pdp_reviews_cache_callback_task` que aquece o Redis.
    """
    header_tasks = [
        import_single_product_reviews_task.s(product_id, reviews_list)
        for product_id, reviews_list in batches_by_product.items()
    ]
    workflow = chord(group(header_tasks), warm_pdp_reviews_cache_callback_task.s())
    return workflow.apply_async()
```

### 4.3 Orquestração no `docker-compose.yml` (Workers `critical` e `batch` Isolados + Flower)

```yaml
# Trecho do ecommerce-lab/docker-compose.yml para o Módulo 6
  celery-worker-critical:
    build:
      context: ./integracao-api
      target: runtime
    command: >
      celery -A config worker
      --queues=critical
      --hostname=worker-critical@%h
      --concurrency=4
      --prefetch-multiplier=1
      -Ofair
      --loglevel=INFO
    environment:
      DATABASE_URL: postgres://armazem:armazem_secret_dev@postgres:5432/ecommerce_integracao
      REDIS_URL: redis://redis:6379/0
      CELERY_BROKER_URL: amqp://guest:guest@rabbitmq:5672//
      CELERY_RESULT_BACKEND: redis://redis:6379/1
    depends_on:
      postgres:
        condition: service_healthy
      redis:
        condition: service_healthy
      rabbitmq:
        condition: service_healthy

  celery-worker-batch:
    build:
      context: ./integracao-api
      target: runtime
    command: >
      celery -A config worker
      --queues=batch
      --hostname=worker-batch@%h
      --concurrency=2
      --prefetch-multiplier=1
      -Ofair
      --loglevel=INFO
    environment:
      DATABASE_URL: postgres://armazem:armazem_secret_dev@postgres:5432/ecommerce_integracao
      REDIS_URL: redis://redis:6379/0
      CELERY_BROKER_URL: amqp://guest:guest@rabbitmq:5672//
      CELERY_RESULT_BACKEND: redis://redis:6379/1
    depends_on:
      postgres:
        condition: service_healthy
      redis:
        condition: service_healthy
      rabbitmq:
        condition: service_healthy

  flower:
    build:
      context: ./integracao-api
      target: runtime
    command: >
      celery -A config flower
      --port=5555
      --basic-auth=armazem:flower_secret_dev
    ports:
      - "5555:5555"
    environment:
      CELERY_BROKER_URL: amqp://guest:guest@rabbitmq:5672//
      CELERY_RESULT_BACKEND: redis://redis:6379/1
    depends_on:
      rabbitmq:
        condition: service_healthy
      redis:
        condition: service_healthy
```

### 4.4 Suíte de Testes `pytest-django` para o Projeto Prático 6 (`tests/test_projeto_pratico_06.py`)

```python
# integracao-api/tests/test_projeto_pratico_06.py
from django.core.cache import cache
import pytest
from integracao.models import OtpTransaction, ProductReview
from integracao.tasks import TransientMessagingProviderError, send_otp_multichannel_task
from integracao.workflows import (
    import_single_product_reviews_task,
    warm_pdp_reviews_cache_callback_task,
)
from .test_projeto_pratico_05 import ProductFactory


@pytest.mark.django_db
def test_otp_task_is_idempotent_and_falls_back_from_whatsapp_to_sms(monkeypatch):
    tx = OtpTransaction.objects.create(
        identifier="86999991234",
        channel="whatsapp",
        status="PENDING",
    )
    cache.set(f"otp:code:v1:{tx.id}", "654321", timeout=300)

    calls: list[str] = []

    def fake_provider(channel: str, identifier: str, otp_code: str, idempotency_key: str):
        calls.append(channel)
        if channel == "whatsapp":
            raise TransientMessagingProviderError("WhatsApp provider 503 Service Unavailable")
        return {"delivered": True, "channel": channel}

    monkeypatch.setattr("integracao.tasks.deliver_via_external_provider", fake_provider)

    # 1ª tentativa: falha no WhatsApp e atualiza o canal da transação para o fallback 'sms'
    with pytest.raises( Exception ):
        send_otp_multichannel_task.apply(args=[str(tx.id)], throw=True)

    tx.refresh_from_db()
    assert tx.channel == "sms"
    assert tx.status == "PENDING"

    # 2ª tentativa (Retry): executa no canal 'sms' e marca como 'SENT'
    res = send_otp_multichannel_task.apply(args=[str(tx.id)]).get()
    assert res["status"] == "SENT"
    assert res["channel"] == "sms"

    # 3ª tentativa duplicada (Simulando reentrega at-least-once do broker): idempotência impede novo envio!
    res_dup = send_otp_multichannel_task.apply(args=[str(tx.id)]).get()
    assert res_dup["status"] == "SKIPPED_IDEMPOTENT"
    assert calls == ["whatsapp", "sms"]  # Não houve 3ª chamada ao provedor externo!


@pytest.mark.django_db
def test_chord_reviews_workflow_is_idempotent_and_warms_pdp_redis_cache():
    prod1 = ProductFactory(external_id="prod-tv-01")
    prod2 = ProductFactory(external_id="prod-gel-02")

    raw_batch_1 = [
        {"external_review_id": "trustvox-101", "author_name": "Maria", "rating": 5, "comment": "Ótima TV!"},
        {"external_review_id": "trustvox-102", "author_name": "João", "rating": 4, "comment": "Muito boa"},
    ]
    raw_batch_2 = [
        {"external_review_id": "trustvox-201", "author_name": "Ana", "rating": 5, "comment": "Gela muito rápido"},
    ]

    # Executa as tasks do header (e re-executa prod1 duas vezes para provar idempotência do ON CONFLICT DO UPDATE)
    r1 = import_single_product_reviews_task(prod1.external_id, raw_batch_1)
    r1_dup = import_single_product_reviews_task(prod1.external_id, raw_batch_1)
    r2 = import_single_product_reviews_task(prod2.external_id, raw_batch_2)

    assert ProductReview.objects.filter(product=prod1).count() == 2  # Zero duplicatas!
    assert ProductReview.objects.filter(product=prod2).count() == 1

    # Executa o callback final do chord passando os resultados do header
    callback_res = warm_pdp_reviews_cache_callback_task([r1_dup, r2])
    assert callback_res["products_warmed"] == 2

    # Verifica se o cache do Redis usado pelo SSR da PDP (ADR 016) já está aquecido!
    cached_p1 = cache.get(f"reviews:v1:{prod1.external_id}:page:1")
    assert cached_p1 is not None
    assert cached_p1["average_rating"] == 4.5
    assert cached_p1["total_reviews"] == 2
```

### 4.5 Armadilhas de Produção (Pitfalls) do Módulo 6.3
1. **Chamar `.get()` síncrono dentro de uma Task aguardando outra Task (`result = subtask.delay().get()`):**
   - Nunca aguarde de forma bloqueante o resultado de uma subtask dentro de um worker! Se você tiver 4 processos workers e 4 tasks pai chamarem `.get()` esperando 4 subtasks filhas, **todos os 4 workers ficam bloqueados esperando as filhas que nunca poderão rodar porque não há workers livres (Deadlock Total do Pool)**. O Celery inclusive lança `RuntimeError: Never call result.get() within a task!`. Sempre encadeie usando `chain` ou `chord`.
2. **Qualquer task do `header` de um `chord` falhar sem tratamento (`ChordError`):**
   - Se 1 de 100 tasks do `group` dentro de um `chord` lançar exceção não tratada após exaurir os retries, o Celery aborta o `chord` inteiro com `ChordError` e **não executa o callback de aquecimento de cache** para os outros 99 produtos que deram certo. Nas tasks de importação em lote do header, capture falhas de domínio não-transitórias (como produto não encontrado) e retorne um dicionário de status `{"status": "SKIPPED", "product_id": ...}` para que o callback final aqueça todos os produtos válidos.

---

## 5. Checklist de Revisão de Código (Code Review Gate para o Módulo 6)

1. **Disparo Pós-Commit:** Todos os `.delay()` / `.apply_async()` originados em views ou serviços transacionais do Django estão encapsulados dentro de `transaction.on_commit(lambda: ...)`?
2. **Serialização JSON e Argumentos Primitivos:** `CELERY_TASK_SERIALIZER = "json"` e `CELERY_ACCEPT_CONTENT = ["json"]` estão ativos e todas as tasks recebem apenas IDs/tipos primitivos?
3. **Isolamento Físico de Filas:** A fila `critical` (OTP) e a fila `batch` (Catálogo/Avaliações) possuem workers dedicados no `docker-compose.yml` com `--prefetch-multiplier=1 -Ofair`?
4. **Idempotência + Fallback no OTP:** A task `send_otp_multichannel_task` verifica `tx.status` sob `select_for_update` antes de enviar (sem manter a transação aberta durante a chamada HTTP) e faz fallback automático `whatsapp` → `sms` → `email` em falhas transitórias?
5. **Chord com Result Backend e Upsert Idempotente:** As tasks do header do `chord` usam `bulk_create(..., update_conflicts=True)` com `ignore_result=False` e o callback final aquece o Redis via `cache.set_many` (**ADR 016**)?

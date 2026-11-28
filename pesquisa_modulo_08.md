# Dossiê de Pesquisa Oficial — Módulo 8 (Trilha 8): Streaming — Eventos Entre Serviços (Kafka / Redis Streams), Streaming HTTP (`StreamingHttpResponse` / SSE) e Tempo Real Bidirecional (ASGI / Django Channels)

> **Escopo do Documento:** Pesquisa aprofundada de documentação oficial, assinaturas de API, arquitetura de streaming ponta a ponta (Back-end `integracao-api/` ↔ Front-end `storefront/`), padrões de código de produção e armadilhas (*pitfalls*) para os **Módulos 8.1, 8.2, 8.3** e o **Projeto Prático 8 (Stream de Atualização de Estoque/Preço em Micro-Lotes + Endpoint SSE de Status de Pedido/PIX + Exportação de 100.000 Produtos em $O(1)$ RAM + WebSockets com Django Channels)**.
> **Destinatário:** Antigravity Professor (insumo técnico final para aula e fechamento da Fase 5 no monorepo `ecommerce-lab/`).

---

## 1. Referências de Documentação Oficial Validadas

| Tecnologia / Padrão | Tópico Oficial | URL de Referência |
| :--- | :--- | :--- |
| **Apache Kafka / Confluent** | `confluent-kafka-python` Producer, Consumer (`consume`, `commit`, Partition Keys & Consumer Groups) | `https://docs.confluent.io/platform/current/clients/confluent-kafka-python/html/index.html` |
| **Redis Streams** | `XADD`, `XGROUP CREATE`, `XREADGROUP`, `XACK`, `XAUTOCLAIM` (Pending Entries List - PEL) | `https://redis.io/docs/latest/develop/data-types/streams/` |
| **Django 5.x HTTP** | `StreamingHttpResponse` (Sync & Async iterators) & Memory-Constant CSV Streaming | `https://docs.djangoproject.com/en/5.0/ref/request-response/#streaminghttpresponse-objects` |
| **Django 5.x ORM** | `QuerySet.iterator(chunk_size=2000)` (Server-Side Cursors & Memory Optimization) | `https://docs.djangoproject.com/en/5.0/ref/models/querysets/#iterator` |
| **MDN Web APIs (SSE)** | Server-Sent Events (`EventSource`, `text/event-stream` wire protocol & auto-reconnect) | `https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events` |
| **Django Channels 4.x** | `AsyncJsonWebsocketConsumer`, `ProtocolTypeRouter`, `channels_redis` (`RedisChannelLayer`, `group_send`) | `https://channels.readthedocs.io/en/latest/topics/consumers.html` e `https://channels.readthedocs.io/en/latest/topics/channel_layers.html` |

---

## 2. Módulo 8.1 — Event Streaming com Apache Kafka / Redis Streams

### 2.1 Fundamento Técnico: Fila Tradicional (RabbitMQ/Celery) vs. Log de Eventos (Kafka / Redis Streams)
Em um grande e-commerce como o Armazém Paraíba, quando o ERP ou o WMS altera o estoque ou o preço de um SKU (`estoque.atualizado` ou `preco.atualizado`), **múltiplos sistemas independentes** precisam reagir ao mesmo fato:
1. O serviço Django (`integracao-api`) precisa atualizar sua base local PostgreSQL e invalidar o cache daquele SKU no Redis;
2. O motor de busca (Elasticsearch / Algolia / OSF Search) precisa reindexar a disponibilidade;
3. O pipeline de Data Warehouse / BI (BigQuery) precisa registrar o histórico de variação de preço;
4. O canal WebSocket precisa alertar clientes com a PDP aberta se restarem "Apenas 2 unidades em estoque".

| Característica | Fila de Trabalho Tradicional (RabbitMQ / Celery) | Log de Eventos Distribuído (Apache Kafka / Redis Streams) |
| :--- | :--- | :--- |
| **Ciclo de Vida da Mensagem** | **Destrutivo após consumo:** Assim que o worker envia `basic.ack`, a mensagem é **apagada** da fila | **Log Imutável Append-Only:** O evento permanece gravado no disco/memória por um período de retenção (`retention.ms` ou `MAXLEN`), mesmo após ser lido |
| **Múltiplos Consumidores Distintos** | Exige criar e rotear cópias para múltiplas filas via `Fanout/Topic Exchange` antes do evento acontecer | **Consumer Groups Nativos:** Cada serviço cria seu próprio `group.id` e lê o mesmo stream no seu próprio ponteiro (*offset*) e velocidade, sem interferir nos outros |
| **Replay Histórico** | Impossível (mensagens já consumidas sumiram) | Basta reposicionar o *offset* do Consumer Group para reprocessar as últimas 24h de eventos após corrigir um bug |
| **Garantia de Ordem** | Ordem pode ser perdida se 2 workers consumirem da mesma fila com tempos diferentes ou se houver retry | **Ordem Estrita por Partition Key:** Eventos publicados com `key = sku_id` (ou `order_id`) caem sempre na mesma partição ($\text{hash}(\text{key}) \bmod N_{\text{partitions}}$) e são lidos em ordem estrita por 1 único consumer do grupo |

### 2.2 Conceitos-Chave de Produção: Partition Key, Micro-Batching, Commit Manual e Dead-Letter Topic (DLT)
1. **Garantia de Ordem por Chave (`sku_id` / `order_id`):**
   - Se o ERP emitir `Evento 1: sku_110v -> estoque = 10` (às `14:00:00.100`) e `Evento 2: sku_110v -> estoque = 0` (às `14:00:00.200`), publicar ambos com `key=b"sku_110v"` garante que eles sejam gravados sequencialmente na mesma partição do Kafka e entregues na ordem `10 → 0`.
2. **Micro-Batching com Deduplicação (*Coalescing*) e Invalidação Seletiva no Redis:**
   - Durante uma carga massiva do ERP na Black Friday, podem chegar 500 eventos de atualização de preço/estoque por segundo.
   - Fazer 1 `UPDATE` no PostgreSQL e 1 chamada ao Redis por evento ($500\text{ queries/s}$) satura o banco.
   - Com **Micro-Batching** (`consumer.consume(num_messages=200, timeout=0.5)` no Kafka ou `xreadgroup(..., count=200, block=500)` no Redis Streams), o consumer coleta até 200 eventos a cada 500ms, **deduplica pelo evento mais recente de cada `sku_id` no lote**, executa **1 único `Sku.objects.bulk_update(...)`** no PostgreSQL, invalida apenas os SKUs afetados via `cache.delete_many(...)` e só então faz o **commit manual do offset** (`consumer.commit(asynchronous=False)` ou `redis.xack(...)`)!

### 2.3 Código de Produção — Producer, Micro-Batching Consumer (Kafka & Redis Streams) com Dead-Letter Topic e Invalidação Seletiva (`integracao/streaming_consumer.py`)

```python
# integracao-api/integracao/streaming_consumer.py
from decimal import Decimal, InvalidOperation
import json
import logging
from typing import Any

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.core.cache import cache
from django.db import transaction

from .models import Sku

logger = logging.getLogger("integracao.streaming")


def parse_and_validate_stream_event(raw_payload: str | bytes | dict) -> dict[str, Any]:
    """
    Valida o contrato do evento `estoque.atualizado` ou `preco.atualizado`.
    Lança ValueError se o payload estiver corrompido (para envio ao Dead-Letter Topic/Stream).
    """
    data = json.loads(raw_payload) if isinstance(raw_payload, (str, bytes)) else raw_payload
    if not isinstance(data, dict):
        raise ValueError("Payload do evento não é um objeto JSON.")

    event_type = data.get("event_type")
    sku_id = str(data.get("sku_id") or "").strip()
    if event_type not in ("estoque.atualizado", "preco.atualizado") or not sku_id:
        raise ValueError(f"Evento inválido: event_type={event_type!r}, sku_id={sku_id!r}")

    normalized: dict[str, Any] = {
        "event_type": event_type,
        "sku_id": sku_id,
        "version_ts": int(data.get("version_ts") or 0),
    }

    if "stock_quantity" in data and data["stock_quantity"] is not None:
        stock = int(data["stock_quantity"])
        if stock < 0:
            raise ValueError(f"Estoque negativo inválido para SKU {sku_id}: {stock}")
        normalized["stock_quantity"] = stock

    if "sale_price" in data and data["sale_price"] is not None:
        try:
            price = Decimal(str(data["sale_price"])).quantize(Decimal("0.01"))
        except InvalidOperation as exc:
            raise ValueError(f"Preço inválido para SKU {sku_id}: {data['sale_price']!r}") from exc
        if price < Decimal("0.00"):
            raise ValueError(f"Preço negativo inválido para SKU {sku_id}: {price}")
        normalized["sale_price"] = price

    if "list_price" in data and data["list_price"] is not None:
        normalized["list_price"] = Decimal(str(data["list_price"])).quantize(Decimal("0.01"))

    return normalized


def apply_sku_events_microbatch(
    raw_messages: list[str | bytes | dict],
    dead_letter_handler=None,
    broadcast_realtime: bool = True,
) -> dict[str, int]:
    """
    Processa um micro-lote de eventos `estoque.atualizado` e `preco.atualizado`:
    1. Isola mensagens corrompidas enviando-as para a Dead-Letter Queue/Stream sem travar o lote.
    2. Coalesce/Deduplica múltiplos eventos do mesmo SKU no lote preservando a ordem/versão mais recente.
    3. Executa 1 único `bulk_update` atômico no PostgreSQL.
    4. Invalida seletivamente no Redis APENAS as chaves de catálogo e frete dos SKUs alterados.
    5. Opcionalmente notifica o Channel Layer (WebSockets) sobre mudanças críticas de estoque/preço.
    """
    coalesced_by_sku: dict[str, dict[str, Any]] = {}
    valid_events_count = 0
    dlq_count = 0

    for raw_msg in raw_messages:
        try:
            evt = parse_and_validate_stream_event(raw_msg)
        except (ValueError, TypeError, json.JSONDecodeError) as exc:
            dlq_count += 1
            logger.error("stream_event_sent_to_dlt err=%s raw=%r", exc, raw_msg)
            if dead_letter_handler is not None:
                dead_letter_handler(raw_msg, str(exc))
            continue

        valid_events_count += 1
        sku_id = evt["sku_id"]
        prev = coalesced_by_sku.get(sku_id)

        # Ignora evento fora de ordem caso tenha version_ts menor que o já visto no lote
        if prev is not None and evt["version_ts"] < prev.get("version_ts", 0):
            continue

        merged = {**(prev or {}), **evt}
        coalesced_by_sku[sku_id] = merged

    if not coalesced_by_sku:
        return {"valid_events": valid_events_count, "skus_updated": 0, "dlq_count": dlq_count}

    target_sku_ids = list(coalesced_by_sku.keys())
    updated_skus: list[Sku] = []
    affected_product_ids: set[str] = set()

    with transaction.atomic():
        skus_in_db = (
            Sku.objects.select_for_update(of=("self",))
            .select_related("product")
            .filter(external_id__in=target_sku_ids)
        )

        for sku_obj in skus_in_db:
            delta = coalesced_by_sku[sku_obj.external_id]
            changed = False

            if "stock_quantity" in delta and sku_obj.stock_quantity != delta["stock_quantity"]:
                sku_obj.stock_quantity = delta["stock_quantity"]
                changed = True

            if "sale_price" in delta and sku_obj.sale_price != delta["sale_price"]:
                sku_obj.sale_price = delta["sale_price"]
                changed = True

            if "list_price" in delta and sku_obj.list_price != delta["list_price"]:
                sku_obj.list_price = delta["list_price"]
                changed = True

            if changed:
                updated_skus.append(sku_obj)
                affected_product_ids.add(sku_obj.product.external_id)

        if updated_skus:
            Sku.objects.bulk_update(
                updated_skus,
                fields=["stock_quantity", "sale_price", "list_price"],
                batch_size=500,
            )

    # Invalidação SELETIVA no Redis (apenas dos SKUs e Produtos modificados no micro-lote!)
    cache_keys_to_invalidate = [f"catalog:sku:v1:{sid}" for sid in target_sku_ids]
    cache_keys_to_invalidate.extend(f"catalog:product:v1:{pid}" for pid in affected_product_ids)
    cache.delete_many(cache_keys_to_invalidate)

    if hasattr(cache, "delete_pattern"):
        for sid in target_sku_ids:
            cache.delete_pattern(f"freight:v1:*:{sid}:*")

    # Notifica clientes conectados via WebSocket (Django Channels) se houver Channel Layer configurado
    if broadcast_realtime and updated_skus:
        channel_layer = get_channel_layer()
        if channel_layer is not None:
            for sku_obj in updated_skus:
                async_to_sync(channel_layer.group_send)(
                    f"product_{sku_obj.product.external_id}",
                    {
                        "type": "catalog.sku.updated",
                        "product_id": sku_obj.product.external_id,
                        "sku_id": sku_obj.external_id,
                        "sale_price": str(sku_obj.sale_price),
                        "stock_quantity": sku_obj.stock_quantity,
                        "in_stock": sku_obj.stock_quantity > 0,
                    },
                )

    return {
        "valid_events": valid_events_count,
        "skus_updated": len(updated_skus),
        "dlq_count": dlq_count,
    }
```

```python
# Loop de Consumo de Produção para Redis Streams (XREADGROUP + XACK manual) e Apache Kafka (confluent-kafka)
def consume_redis_streams_once(
    redis_client,
    stream_name: str = "stream:catalog:events",
    group_name: str = "cg-integracao-api",
    consumer_name: str = "consumer-1",
    batch_size: int = 200,
    block_ms: int = 500,
) -> dict[str, int]:
    """
    Lê um micro-lote via Redis Streams Consumer Group (`XREADGROUP`),
    persiste no PostgreSQL, invalida o cache seletivamente e só então envia `XACK`.
    """
    try:
        redis_client.xgroup_create(stream_name, group_name, id="0", mkstream=True)
    except Exception:
        pass  # Grupo já existe

    response = redis_client.xreadgroup(
        groupname=group_name,
        consumername=consumer_name,
        streams={stream_name: ">"},
        count=batch_size,
        block=block_ms,
    )
    if not response:
        return {"valid_events": 0, "skus_updated": 0, "dlq_count": 0}

    msg_ids: list[bytes | str] = []
    raw_payloads: list[str | bytes] = []

    for _stream, entries in response:
        for msg_id, fields in entries:
            msg_ids.append(msg_id)
            payload = fields.get(b"payload") or fields.get("payload") or b"{}"
            raw_payloads.append(payload)

    def send_to_dlt(bad_payload, error_reason: str):
        redis_client.xadd(
            f"{stream_name}:dlt",
            {"payload": bad_payload, "error": error_reason},
            maxlen=10000,
            approximate=True,
        )

    stats = apply_sku_events_microbatch(raw_payloads, dead_letter_handler=send_to_dlt)

    # CRÍTICO: XACK manual executado SOMENTE após o commit no banco e a invalidação no Redis!
    if msg_ids:
        redis_client.xack(stream_name, group_name, *msg_ids)

    return stats
```

### 2.4 Armadilhas de Produção (Pitfalls) do Módulo 8.1
1. **Poison Pill Loop (Mensagem Corrompida Travando a Partição Inteira):**
   - Em um Log de Eventos (Kafka / Redis Streams), o offset avança sequencialmente. Se a mensagem no offset `4501` tiver um JSON inválido ou preço negativo e o consumer apenas lançar uma exceção sem dar commit/ACK, ele relerá o offset `4501` em loop infinito para sempre, bloqueando todas as mensagens `4502..9999` daquela partição! **Solução obrigatória:** Capturar erros de contrato/schema, publicar a mensagem problemática no **Dead-Letter Topic (`stream:catalog:events:dlt`)** com o motivo do erro e avançar o offset.
2. **Invalidar o Redis inteiro (`cache.clear()`) a cada atualização de estoque:**
   - Em e-commerce, eventos de estoque chegam dezenas de vezes por segundo. Se o consumer chamar `cache.clear()`, a taxa de *cache hit* da loja cai para 0%. A invalidação deve ser cirúrgica (`cache.delete_many([f"catalog:sku:v1:{sku_id}"])`).

---

## 3. Módulo 8.2 — Streaming HTTP no Django (`StreamingHttpResponse` e Server-Sent Events - SSE)

### 3.1 Fundamento Técnico: Exportação de 100.000 Produtos em Memória Constante $O(1)$ e SSE (`text/event-stream`)
1. **Por que `HttpResponse` + `QuerySet` padrão derrubam o container ao exportar 100.000 produtos:**
   - Quando você itera sobre `for sku in Sku.objects.all():` normalmente, o Django ORM faz cache de **todas as 100.000 linhas** dentro de `queryset._result_cache` na memória RAM do processo Python (~400MB a 900MB por chamada). Se 2 operadores baixarem o catálogo ao mesmo tempo, o container sofre **OOMKilled (Exit Code 137)**.
   - Usando **`QuerySet.iterator(chunk_size=2000)`** aliado a um **Generator Python (`yield`)** dentro de **`StreamingHttpResponse`**, o driver `psycopg` abre um cursor que busca apenas 2.000 registros por vez no PostgreSQL, formata as linhas CSV e as transmite imediatamente pelo socket HTTP, descartando o bloco anterior da memória. O uso de RAM permanece **constante em $O(1)$ (~20MB)** quer a tabela tenha 10.000 ou 10.000.000 de produtos!
2. **Server-Sent Events (SSE — `GET /integracao/pedidos/<id>/stream`):**
   - Para acompanhar em tempo real na tela de checkout a aprovação de um pagamento **PIX** e o avanço do pedido (`AWAITING_PIX` → `PAYMENT_APPROVED` → `IN_SEPARATION`), o front-end não precisa fazer *HTTP Polling* a cada 2 segundos nem abrir um WebSocket bidirecional complexo se o fluxo for **100% unidirecional (Servidor → Browser)**.
   - O protocolo W3C **Server-Sent Events (`Content-Type: text/event-stream`)** trafega sobre HTTP padrão, atravessa firewalls/proxies corporativos sem bloqueio e a API nativa do browser `new EventSource(url)` reconecta automaticamente enviando o header `Last-Event-ID` se o sinal 4G do cliente oscilar!

### 3.2 Código de Produção — Exportador Streaming de 100.000 Produtos ($O(1)$ RAM) + Endpoint SSE de Status de Pedido/PIX (`integracao/streaming_views.py`)

```python
# integracao-api/integracao/streaming_views.py
import asyncio
import csv
import json
from typing import AsyncIterator, Iterator

from django.core.cache import cache
from django.http import HttpRequest, StreamingHttpResponse
from .models import Sku


class CsvEchoWriterBuffer:
    """
    Pseudo-buffer de memória constante O(1) para o módulo `csv.writer` da biblioteca padrão.
    Em vez de acumular linhas em um StringIO, devolve imediatamente a string formatada no `write()`.
    """

    def write(self, value: str) -> str:
        return value


def stream_catalog_100k_csv_generator(chunk_size: int = 2000) -> Iterator[str]:
    """
    Generator síncrono que transmite 100.000+ SKUs do PostgreSQL em blocos de `chunk_size=2000`.
    Usa `.values_list(...).iterator(chunk_size=2000)` para evitar até o custo de instanciar
    100.000 objetos `Model` Python na memória!
    """
    echo_buffer = CsvEchoWriterBuffer()
    writer = csv.writer(echo_buffer)

    # 1. Cabeçalho CSV emitido no primeiro chunk
    yield writer.writerow(
        ["sku_id", "product_id", "sku_name", "category_name", "list_price", "sale_price", "stock_quantity"]
    )

    queryset = (
        Sku.objects.filter(is_active=True)
        .select_related("product", "product__category")
        .order_by("id")
        .values_list(
            "external_id",
            "product__external_id",
            "name",
            "product__category__name",
            "list_price",
            "sale_price",
            "stock_quantity",
        )
    )

    # 2. Cursor fatiado de 2.000 em 2.000 linhas (memória RAM constante O(1))
    for row in queryset.iterator(chunk_size=chunk_size):
        sku_id, prod_id, name, cat_name, list_p, sale_p, stock = row
        yield writer.writerow(
            [
                sku_id,
                prod_id,
                name,
                cat_name or "",
                f"{list_p:.2f}",
                f"{sale_p:.2f}",
                stock,
            ]
        )


def export_catalog_streaming_view(request: HttpRequest) -> StreamingHttpResponse:
    """
    GET /integracao/catalogo/export.csv
    Exporta 100.000 produtos via StreamingHttpResponse sem estourar a memória do container.
    """
    response = StreamingHttpResponse(
        streaming_content=stream_catalog_100k_csv_generator(chunk_size=2000),
        content_type="text/csv; charset=utf-8",
    )
    response["Content-Disposition"] = 'attachment; filename="catalogo-armazem-paraiba.csv"'
    response["Cache-Control"] = "no-store"
    response["X-Accel-Buffering"] = "no"  # CRÍTICO: desativa buffering no NGINX
    return response


# ============================================================================
# Server-Sent Events (SSE): GET /integracao/pedidos/<order_id>/stream
# Transições: AWAITING_PIX -> PAYMENT_APPROVED -> IN_SEPARATION
# ============================================================================
TERMINAL_ORDER_STATUSES = {"IN_SEPARATION", "SHIPPED", "DELIVERED", "CANCELLED"}


def format_sse_frame(data: dict, event: str = "order_status", event_id: str | None = None, retry_ms: int | None = None) -> str:
    """
    Formata um frame estritamente compatível com a especificação W3C Server-Sent Events.
    Todo frame termina obrigatoriamente com dupla quebra de linha (`\\n\\n`).
    """
    lines: list[str] = []
    if event_id is not None:
        lines.append(f"id: {event_id}")
    if retry_ms is not None:
        lines.append(f"retry: {retry_ms}")
    if event:
        lines.append(f"event: {event}")
    lines.append(f"data: {json.dumps(data, ensure_ascii=False)}")
    return "\n".join(lines) + "\n\n"


async def order_status_sse_async_generator(
    order_id: str,
    poll_interval_sec: float = 1.0,
    max_ticks: int = 180,
) -> AsyncIterator[str]:
    """
    Async Generator (para Django 5 ASGI) que emite em tempo real as mudanças de status do pedido
    armazenadas no Redis (`order:status:v1:<order_id>`).
    """
    redis_key = f"order:status:v1:{order_id}"
    last_emitted_status: str | None = None
    sequence = 0

    for tick in range(max_ticks):
        state = cache.get(redis_key) or {"status": "AWAITING_PIX", "updated_at": None}
        current_status = state.get("status", "AWAITING_PIX")

        if current_status != last_emitted_status:
            sequence += 1
            last_emitted_status = current_status
            yield format_sse_frame(
                data={
                    "orderId": order_id,
                    "status": current_status,
                    "updatedAt": state.get("updated_at"),
                },
                event="order_status",
                event_id=f"{order_id}-{sequence}",
                retry_ms=3000 if sequence == 1 else None,
            )
            if current_status in TERMINAL_ORDER_STATUSES:
                break
        elif tick > 0 and tick % 15 == 0:
            # Comentário de keep-alive a cada 15 ciclos para impedir timeout de Load Balancer / NGINX
            yield ": heartbeat\n\n"

        if poll_interval_sec > 0:
            await asyncio.sleep(poll_interval_sec)


async def order_status_sse_view(request: HttpRequest, order_id: str) -> StreamingHttpResponse:
    """
    GET /integracao/pedidos/<order_id>/stream
    Endpoint SSE consumido ao vivo pelo Storefront React via `new EventSource(...)`.
    """
    response = StreamingHttpResponse(
        streaming_content=order_status_sse_async_generator(order_id=order_id),
        content_type="text/event-stream; charset=utf-8",
    )
    response["Cache-Control"] = "no-cache, no-transform"
    response["X-Accel-Buffering"] = "no"
    return response
```

### 3.3 Consumo do Endpoint SSE no React 18 (`storefront/src/hooks/useOrderStatusSse.js`)

```jsx
// storefront/src/hooks/useOrderStatusSse.js
import { useState, useEffect } from 'react';

const STATUS_LABELS = {
  AWAITING_PIX: 'Aguardando Pagamento PIX',
  PAYMENT_APPROVED: 'Pagamento Aprovado',
  IN_SEPARATION: 'Pedido em Separação no CD',
};

export function useOrderStatusSse(orderId) {
  const [orderStream, setOrderStream] = useState({
    ownerOrderId: orderId,
    status: 'AWAITING_PIX',
    label: STATUS_LABELS.AWAITING_PIX,
    connected: false,
    error: null,
  });

  useEffect(() => {
    if (!orderId || typeof window === 'undefined' || typeof window.EventSource === 'undefined') {
      return undefined;
    }

    const source = new window.EventSource(`/integracao/pedidos/${encodeURIComponent(orderId)}/stream`);

    source.onopen = () => {
      setOrderStream((prev) => ({ ...prev, ownerOrderId: orderId, connected: true, error: null }));
    };

    const handleOrderStatus = (event) => {
      try {
        const payload = JSON.parse(event.data);
        if (payload.orderId !== orderId) return; // Blindagem de posse (ADR 015)

        setOrderStream({
          ownerOrderId: orderId,
          status: payload.status,
          label: STATUS_LABELS[payload.status] || payload.status,
          connected: true,
          error: null,
        });

        // Fecha a conexão SSE limpa no cliente assim que atinge o estado final do checkout
        if (payload.status === 'IN_SEPARATION' || payload.status === 'CANCELLED') {
          source.close();
        }
      } catch (err) {
        console.warn('[SSE Parse Warning]', err);
      }
    };

    source.addEventListener('order_status', handleOrderStatus);

    source.onerror = () => {
      setOrderStream((prev) => ({ ...prev, connected: false }));
    };

    // Cleanup obrigatório ao desmontar o componente ou trocar de pedido
    return () => {
      source.removeEventListener('order_status', handleOrderStatus);
      source.close();
    };
  }, [orderId]);

  return orderStream;
}
```

### 3.4 Armadilhas de Produção (Pitfalls) do Módulo 8.2
1. **Usar `gzip` middleware ou compressão do proxy reverso sem flush em `text/event-stream`:**
   - Se o compressor `GZipMiddleware` do Django ou do NGINX estiver ativo sem `Cache-Control: no-transform` e `X-Accel-Buffering: no`, o compressor retém os pequenos frames SSE esperando acumular kilobytes para comprimir o bloco, congelando as notificações em tempo real no cliente!
2. **Não fechar `source.close()` no cleanup do `useEffect` no React:**
   - Os navegadores limitam o número de conexões HTTP/1.1 simultâneas para o mesmo domínio a **6 conexões**. Se o componente remontar 6 vezes sem chamar `source.close()`, todas as 6 conexões ficam presas no SSE e o site inteiro para de carregar imagens e chamadas de API!

---

## 4. Módulo 8.3 & Projeto Prático 8 — Tempo Real Bidirecional com ASGI e Django Channels (WebSockets + `channels_redis`)

### 4.1 Fundamento Técnico: Arquitetura ASGI + `ProtocolTypeRouter` + `RedisChannelLayer`
Quando a comunicação precisa ser **bidirecional** ou quando um cliente na PDP/Checkout precisa inscrever-se dinamicamente em múltiplos tópicos na mesma conexão TCP (ex.: acompanhar o status do pedido **e** receber alertas de queda de preço/estoque da PDP em tempo real), utilizamos **WebSockets** com **Django Channels**:
1. **Servidor ASGI (Uvicorn / Daphne):** Recebe tanto requisições HTTP (`scope["type"] == "http"`) quanto conexões WebSocket (`scope["type"] == "websocket"`).
2. **`ProtocolTypeRouter` (`config/asgi.py`):** Roteia `http` para a aplicação ASGI padrão do Django e `websocket` para o `URLRouter` do Channels.
3. **`RedisChannelLayer` (`channels_redis.core.RedisChannelLayer`):** É o barramento Pub/Sub distribuído no Redis que conecta todos os containers ASGI, Celery Workers e Consumers Kafka/Redis Streams. Quando o Consumer do Módulo 8.1 atualiza o estoque no banco, ele chama `channel_layer.group_send("product_prod101", {"type": "catalog.sku.updated", ...})` e todos os navegadores com a PDP daquele produto aberta recebem o JSON via WebSocket em `< 5ms`!

### 4.2 Código de Produção — Configuração ASGI, `RedisChannelLayer` e `AsyncJsonWebsocketConsumer` (`config/asgi.py` e `integracao/consumers.py`)

```python
# integracao-api/config/settings/base.py (Seção ASGI & Django Channels)
ASGI_APPLICATION = "config.asgi.application"

CHANNEL_LAYERS = {
    "default": {
        "BACKEND": "channels_redis.core.RedisChannelLayer",
        "CONFIG": {
            "hosts": [env("REDIS_URL", default="redis://redis:6379/2")],
            "capacity": 1500,  # Máximo de mensagens em fila por canal antes de backpressure
            "expiry": 60,      # Expiração de mensagens não lidas em segundos
        },
    },
}
```

```python
# integracao-api/config/asgi.py
import os
from channels.auth import AuthMiddlewareStack
from channels.routing import ProtocolTypeRouter, URLRouter
from django.core.asgi import get_asgi_application
from django.urls import re_path

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings.base")
django_http_asgi_app = get_asgi_application()

from integracao.consumers import EcommerceRealtimeWebsocketConsumer  # noqa: E402

websocket_urlpatterns = [
    re_path(
        r"^ws/integracao/pedidos/(?P<order_id>[\w-]+)/$",
        EcommerceRealtimeWebsocketConsumer.as_asgi(),
    ),
    re_path(
        r"^ws/integracao/produtos/(?P<product_id>[\w-]+)/$",
        EcommerceRealtimeWebsocketConsumer.as_asgi(),
    ),
]

application = ProtocolTypeRouter(
    {
        "http": django_http_asgi_app,
        "websocket": AuthMiddlewareStack(URLRouter(websocket_urlpatterns)),
    }
)
```

```python
# integracao-api/integracao/consumers.py
import logging
from asgiref.sync import async_to_sync
from channels.generic.websocket import AsyncJsonWebsocketConsumer
from channels.layers import get_channel_layer
from django.core.cache import cache
from django.utils import timezone

logger = logging.getLogger("integracao.consumers")


class EcommerceRealtimeWebsocketConsumer(AsyncJsonWebsocketConsumer):
    """
    Consumer WebSocket Assíncrono (Django Channels) que atende:
    1. Canal de Pedido (`order_<order_id>`): recebe transições `AWAITING_PIX -> PAYMENT_APPROVED -> IN_SEPARATION`.
    2. Canal de Produto (`product_<product_id>`): recebe alertas em tempo real de preço e estoque
       disparados pelo Consumer Kafka/Redis Streams (`catalog.sku.updated`).
    """

    async def connect(self):
        kwargs = self.scope.get("url_route", {}).get("kwargs", {})
        self.order_id = kwargs.get("order_id")
        self.product_id = kwargs.get("product_id")
        self.joined_groups: list[str] = []

        if self.order_id:
            group = f"order_{self.order_id}"
            await self.channel_layer.group_add(group, self.channel_name)
            self.joined_groups.append(group)

        if self.product_id:
            group = f"product_{self.product_id}"
            await self.channel_layer.group_add(group, self.channel_name)
            self.joined_groups.append(group)

        if not self.joined_groups:
            await self.close(code=4000)
            return

        await self.accept()
        await self.send_json(
            {
                "type": "CONNECTION_ESTABLISHED",
                "groups": self.joined_groups,
            }
        )

    async def disconnect(self, close_code):
        for group in getattr(self, "joined_groups", []):
            await self.channel_layer.group_discard(group, self.channel_name)

    async def receive_json(self, content, **kwargs):
        """
        Permite ping/pong bidirecional ou inscrição dinâmica em um SKU específico a partir do React.
        """
        action = content.get("action")
        if action == "PING":
            await self.send_json({"type": "PONG", "ts": timezone.now().isoformat()})
        elif action == "SUBSCRIBE_PRODUCT" and content.get("product_id"):
            new_group = f"product_{content['product_id']}"
            if new_group not in self.joined_groups:
                await self.channel_layer.group_add(new_group, self.channel_name)
                self.joined_groups.append(new_group)
                await self.send_json({"type": "SUBSCRIBED", "group": new_group})

    # Handler para eventos {"type": "order.status.changed", ...} enviados via group_send
    async def order_status_changed(self, event: dict):
        await self.send_json(
            {
                "type": "ORDER_STATUS_UPDATED",
                "orderId": event["order_id"],
                "status": event["status"],
                "updatedAt": event.get("updated_at"),
            }
        )

    # Handler para eventos {"type": "catalog.sku.updated", ...} enviados pelo Consumer de Estoque/Preço
    async def catalog_sku_updated(self, event: dict):
        await self.send_json(
            {
                "type": "CATALOG_SKU_UPDATED",
                "productId": event["product_id"],
                "skuId": event["sku_id"],
                "salePrice": event["sale_price"],
                "stockQuantity": event["stock_quantity"],
                "inStock": event["in_stock"],
            }
        )


def transition_order_status_and_broadcast(order_id: str, new_status: str) -> dict:
    """
    Atualiza o status do pedido no Redis (lido pelo endpoint SSE) E transmite imediatamente
    no grupo WebSocket `order_<order_id>` do Django Channels!
    """
    now_iso = timezone.now().isoformat()
    state = {"order_id": order_id, "status": new_status, "updated_at": now_iso}
    cache.set(f"order:status:v1:{order_id}", state, timeout=3600)

    channel_layer = get_channel_layer()
    if channel_layer is not None:
        async_to_sync(channel_layer.group_send)(
            f"order_{order_id}",
            {
                "type": "order.status.changed",
                "order_id": order_id,
                "status": new_status,
                "updated_at": now_iso,
            },
        )
    return state
```

### 4.3 Suíte de Testes `pytest-django` para o Projeto Prático 8 (`tests/test_projeto_pratico_08.py`)

```python
# integracao-api/tests/test_projeto_pratico_08.py
import asyncio
from decimal import Decimal
import json
from django.core.cache import cache
from django.test import RequestFactory
import pytest

from integracao.streaming_consumer import apply_sku_events_microbatch
from integracao.streaming_views import (
    export_catalog_streaming_view,
    order_status_sse_async_generator,
)
from .test_projeto_pratico_05 import SkuFactory


@pytest.fixture(autouse=True)
def clean_cache():
    cache.clear()
    yield
    cache.clear()


@pytest.mark.django_db
def test_event_streaming_microbatch_coalesces_sku_updates_and_selectively_invalidates_redis():
    sku1 = SkuFactory(external_id="sku-tv-01", sale_price=Decimal("2500.00"), stock_quantity=10)
    sku2 = SkuFactory(external_id="sku-gel-02", sale_price=Decimal("3100.00"), stock_quantity=5)

    # Popula cache de 3 SKUs no Redis (sku1, sku2 e um sku3 que NÃO sofrerá alteração)
    cache.set("catalog:sku:v1:sku-tv-01", {"price": "2500.00"}, timeout=600)
    cache.set("catalog:sku:v1:sku-gel-02", {"price": "3100.00"}, timeout=600)
    cache.set("catalog:sku:v1:sku-untouched-03", {"price": "999.00"}, timeout=600)

    # Micro-lote com 2 eventos para o mesmo sku-tv-01 (coalescing deve manter a versão mais nova version_ts=2),
    # 1 evento para sku-gel-02 e 1 poison pill inválida (que deve ir para a DLT sem abortar o lote!)
    raw_batch = [
        json.dumps({"event_type": "preco.atualizado", "sku_id": "sku-tv-01", "sale_price": "2399.00", "version_ts": 1}),
        json.dumps({"event_type": "estoque.atualizado", "sku_id": "sku-tv-01", "stock_quantity": 0, "version_ts": 2}),
        json.dumps({"event_type": "preco.atualizado", "sku_id": "sku-gel-02", "sale_price": "2899.90", "version_ts": 1}),
        json.dumps({"event_type": "evento.invalido", "sku_id": ""}),
    ]
    dlt_captured = []

    stats = apply_sku_events_microbatch(
        raw_batch,
        dead_letter_handler=lambda msg, err: dlt_captured.append((msg, err)),
        broadcast_realtime=False,
    )

    assert stats["valid_events"] == 3
    assert stats["skus_updated"] == 2
    assert stats["dlq_count"] == 1
    assert len(dlt_captured) == 1

    sku1.refresh_from_db()
    sku2.refresh_from_db()
    assert sku1.sale_price == Decimal("2399.00")
    assert sku1.stock_quantity == 0
    assert sku2.sale_price == Decimal("2899.90")

    # Invalidação SELETIVA: sku1 e sku2 foram invalidados, mas sku-untouched-03 continua intacto no Redis!
    assert cache.get("catalog:sku:v1:sku-tv-01") is None
    assert cache.get("catalog:sku:v1:sku-gel-02") is None
    assert cache.get("catalog:sku:v1:sku-untouched-03") == {"price": "999.00"}


@pytest.mark.django_db
def test_streaming_http_response_exports_catalog_csv_via_generator():
    SkuFactory(external_id="sku-exp-1", name="Geladeira Inox", sale_price=Decimal("2999.00"), stock_quantity=8)
    SkuFactory(external_id="sku-exp-2", name="Fogão 5 Bocas", sale_price=Decimal("1499.50"), stock_quantity=12)

    request = RequestFactory().get("/integracao/catalogo/export.csv")
    response = export_catalog_streaming_view(request)

    assert response.streaming is True
    assert response["X-Accel-Buffering"] == "no"
    assert "text/csv" in response["Content-Type"]

    chunks = [
        chunk.decode("utf-8") if isinstance(chunk, bytes) else chunk
        for chunk in response.streaming_content
    ]
    full_csv = "".join(chunks)
    assert "sku_id,product_id,sku_name,category_name,list_price,sale_price,stock_quantity" in full_csv
    assert "sku-exp-1" in full_csv
    assert "2999.00" in full_csv
    assert "sku-exp-2" in full_csv


def test_sse_order_status_stream_emits_pix_transitions_and_stops_at_terminal_state():
    order_id = "PED-9001"
    statuses = ["AWAITING_PIX", "PAYMENT_APPROVED", "IN_SEPARATION"]

    async def collect_sse_frames():
        frames = []
        idx = 0

        # Atualiza o status no Redis a cada frame emitido
        cache.set(f"order:status:v1:{order_id}", {"status": statuses[0], "updated_at": "t1"}, timeout=60)
        async for frame in order_status_sse_async_generator(order_id, poll_interval_sec=0.0, max_ticks=5):
            frames.append(frame)
            idx += 1
            if idx < len(statuses):
                cache.set(
                    f"order:status:v1:{order_id}",
                    {"status": statuses[idx], "updated_at": f"t{idx + 1}"},
                    timeout=60,
                )
        return frames

    emitted_frames = asyncio.run(collect_sse_frames())
    assert len(emitted_frames) == 3
    assert '"status": "AWAITING_PIX"' in emitted_frames[0]
    assert '"status": "PAYMENT_APPROVED"' in emitted_frames[1]
    assert '"status": "IN_SEPARATION"' in emitted_frames[2]
```

---

## 5. Checklist de Revisão de Código (Code Review Gate para o Módulo 8)

1. **Ordem por Partição e Commit Manual no Event Streaming:** Eventos de estoque e preço são particionados por `sku_id`, processados em micro-lotes (`bulk_update`), têm mensagens inválidas desviadas para Dead-Letter Topic/Stream e o commit de offset (`XACK` / `consumer.commit()`) só ocorre após a persistência no banco e invalidação seletiva no Redis?
2. **Invalidação Seletiva no Redis:** O consumer remove do Redis apenas as chaves dos SKUs/Produtos presentes no micro-lote (`cache.delete_many`), preservando o restante do cache do catálogo?
3. **Exportação em Memória Constante $O(1)$:** O endpoint de exportação de 100.000 produtos usa `StreamingHttpResponse` + generator Python (`yield`) + `QuerySet.values_list(...).iterator(chunk_size=2000)` sem carregar listas completas na RAM?
4. **Protocolo SSE e Desativação de Buffer de Proxy:** O endpoint `GET /integracao/pedidos/<id>/stream` retorna `content_type="text/event-stream"`, frames terminados com `\n\n`, comentários `: heartbeat\n\n`, header `X-Accel-Buffering: no`, e o hook React fecha `source.close()` no cleanup do `useEffect`?
5. **Tempo Real Bidirecional com `RedisChannelLayer`:** O `config/asgi.py` roteia conexões `websocket` para `AsyncJsonWebsocketConsumer`, usa `channels_redis.core.RedisChannelLayer` e remove o canal dos grupos (`group_discard`) no `disconnect`?

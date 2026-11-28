# E-commerce LAB — Módulo 8 (Trilha 8): Streaming — Eventos Entre Serviços & Dados em Tempo Real

> **Referência de Formatação para o Antigravity Design:** Este documento segue a estrutura semântica da página Jihad (`modules/react-modulo-01.html`), contendo as âncoras oficiais (`#ecom8-mod8-1`, `#ecom8-mod8-2`, `#ecom8-mod8-3`, `#ecom8-lab`), blocos de callout (`callout-alerta`, `callout-dica`), tabelas comparativas, o Mapa Resumido de Entregas dos 29 sub-módulos (`1.1` a `8.3`) e a metodologia pedagógica de 3 etapas do plano oficial.

<div class="callout-dica">
<p><strong>Nota Técnica — Os Dois Significados de "Streaming" em Engenharia Python/Django:</strong> Na arquitetura de back-end moderno, o termo <em>streaming</em> refere-se a dois padrões complementares que cobrimos integralmente nesta trilha final:
<br>1. <strong>Event Streaming entre Microsserviços (Apache Kafka / Redis Streams — Módulo 8.1):</strong> Logs de eventos imutáveis e particionados (<code>estoque.atualizado</code>, <code>preco.atualizado</code>) consumidos em micro-lotes com invalidação seletiva de cache;
<br>2. <strong>HTTP &amp; WebSocket Streaming para o Navegador e Grandes Volumes (<code>StreamingHttpResponse</code>, Server-Sent Events e Django Channels — Módulos 8.2 e 8.3):</strong> Exportação de 100.000 produtos com consumo de memória RAM constante $O(1)$ e notificações ao vivo de confirmação de pagamento PIX e alertas de estoque conectadas ao Storefront React.</p>
</div>

---

<span class="anchor-h2" id="ecom8-mod8-1"></span>
## 1. Módulo 8.1 — Event Streaming com Apache Kafka e Redis Streams (`#ecom8-mod8-1`)

### Etapa 1 — Conceito Direto ao Ponto & Problema Real de E-commerce

#### Por que uma Fila Tradicional (RabbitMQ/Celery) Não Substitui um Log de Eventos (Kafka / Redis Streams)?
Nos Módulos 6 e 7, utilizamos o Celery com RabbitMQ para processar comandos direcionados a um único trabalhador (ex.: *"Envie este código OTP para o telefone X"*). Assim que o worker executa a tarefa e envia o `ACK`, **a mensagem é destruída da fila**.

Mas pense no que acontece quando o ERP ou o WMS do Armazém Paraíba emite um fato de domínio como **`estoque.atualizado`** ou **`preco.atualizado`** para o SKU `sku101_110v`:
- **Quatro sistemas independentes** precisam reagir a esse mesmo evento:
  1. O serviço **`integracao-api` (Django)** precisa atualizar sua tabela local no PostgreSQL e invalidar a chave daquele SKU no cache Redis;
  2. O **Motor de Busca da Loja** precisa reindexar o preço e a faceta de disponibilidade;
  3. O **Data Lake / BI (Analytics)** precisa gravar o histórico da mudança de preço;
  4. O **Servidor de Tempo Real (WebSockets)** precisa avisar os clientes que estão com a PDP aberta.
- Além disso, durante uma sincronização de Black Friday, o ERP pode disparar **1.000 eventos de atualização de estoque por segundo**. Se um worker Celery fizesse 1 `UPDATE` individual no PostgreSQL para cada evento ($1.000\text{ transações/s}$), o banco de dados sofreria contenção severa de I/O.

#### A Arquitetura de Event Streaming: Partições, Consumer Groups e Micro-Batching
Em um **Log de Eventos Distribuído (Apache Kafka ou Redis Streams)**:
1. **Eventos Imutáveis Append-Only & Múltiplos Consumer Groups:** Os eventos não somem ao serem lidos. Cada sistema consumidor possui seu próprio **Consumer Group (`cg-integracao-api`, `cg-search-indexer`, `cg-analytics`)** e avança seu próprio ponteiro de leitura (**Offset**) na sua própria velocidade.
2. **Garantia Estrita de Ordem por Chave de Partição (`key = sku_id` ou `order_id`):** No Kafka, um tópico é dividido em múltiplas **Partitions**. Ao publicar todo evento de estoque/preço usando `key = sku_id`, a função de hash ($\text{hash}(\text{sku\_id}) \bmod N_{\text{partitions}}$) garante que todas as atualizações do mesmo SKU caiam sempre na **mesma partição**, sendo entregues em ordem cronológica estrita (`estoque=10` $\rightarrow$ `estoque=0`) a um único consumidor do grupo!
3. **Micro-Batching com Coalescing (Deduplicação no Lote) e Invalidação Seletiva no Redis:** Em vez de gravar no banco evento por evento, o consumer Python lê um **micro-lote** (ex.: até 200 eventos a cada `500ms`), agrupa pelo estado mais recente de cada `sku_id`, executa **um único `Sku.objects.bulk_update(...)`** no PostgreSQL, remove do Redis **apenas** as chaves dos SKUs alterados (`cache.delete_many`) e só então faz o **commit manual do offset (`XACK` / `consumer.commit()`)**!

---

### Etapa 2 — Código de Produção, Armadilhas & Tabela Comparativa

#### Exemplo de Produção: Consumer em Micro-Lotes com Coalescing, Dead-Letter Topic (DLT), `bulk_update` e Invalidação Seletiva no Redis (`integracao/streaming_consumer.py`)

```python
# ecommerce-lab/integracao-api/integracao/streaming_consumer.py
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


def parse_and_validate_catalog_event(raw_payload: str | bytes | dict) -> dict[str, Any]:
    """
    Valida o schema de um evento `estoque.atualizado` ou `preco.atualizado`.
    Lança ValueError em caso de payload corrompido para desvio seguro ao Dead-Letter Topic/Stream.
    """
    data = json.loads(raw_payload) if isinstance(raw_payload, (str, bytes)) else raw_payload
    if not isinstance(data, dict):
        raise ValueError("O evento de streaming deve ser um objeto JSON.")

    event_type = data.get("event_type")
    sku_id = str(data.get("sku_id") or "").strip()
    if event_type not in ("estoque.atualizado", "preco.atualizado") or not sku_id:
        raise ValueError(f"Contrato de evento inválido: type={event_type!r}, sku_id={sku_id!r}")

    parsed: dict[str, Any] = {
        "event_type": event_type,
        "sku_id": sku_id,
        "version_ts": int(data.get("version_ts") or 0),
    }

    if "stock_quantity" in data and data["stock_quantity"] is not None:
        stock = int(data["stock_quantity"])
        if stock < 0:
            raise ValueError(f"Estoque negativo rejeitado para SKU {sku_id}: {stock}")
        parsed["stock_quantity"] = stock

    if "sale_price" in data and data["sale_price"] is not None:
        try:
            price = Decimal(str(data["sale_price"])).quantize(Decimal("0.01"))
        except InvalidOperation as exc:
            raise ValueError(f"Preço inválido para SKU {sku_id}: {data['sale_price']!r}") from exc
        if price < Decimal("0.00"):
            raise ValueError(f"Preço negativo rejeitado para SKU {sku_id}: {price}")
        parsed["sale_price"] = price

    if "list_price" in data and data["list_price"] is not None:
        parsed["list_price"] = Decimal(str(data["list_price"])).quantize(Decimal("0.01"))

    return parsed


def process_catalog_events_microbatch(
    raw_messages: list[str | bytes | dict],
    dead_letter_callback=None,
    notify_websockets: bool = True,
) -> dict[str, int]:
    """
    Motor de Micro-Batching para Kafka / Redis Streams:
    1. Desvia mensagens venenosas (poison pills) para a Dead-Letter Topic sem travar a partição.
    2. Deduplica (coalesce) múltiplos eventos do mesmo SKU dentro da janela do micro-lote.
    3. Atualiza o PostgreSQL em uma única operação `bulk_update` sob lock de linha.
    4. Invalida seletivamente no Redis apenas as chaves dos SKUs/Produtos tocados pelo lote.
    """
    latest_by_sku: dict[str, dict[str, Any]] = {}
    valid_count = 0
    dlq_count = 0

    for raw_msg in raw_messages:
        try:
            evt = parse_and_validate_catalog_event(raw_msg)
        except (ValueError, TypeError, json.JSONDecodeError) as exc:
            dlq_count += 1
            logger.error("event_routed_to_dlt err=%s payload=%r", exc, raw_msg)
            if dead_letter_callback is not None:
                dead_letter_callback(raw_msg, str(exc))
            continue

        valid_count += 1
        sku_id = evt["sku_id"]
        existing = latest_by_sku.get(sku_id)

        # Se já vimos um evento mais novo para o mesmo SKU neste lote, preservamos a versão mais recente
        if existing is not None and evt["version_ts"] < existing.get("version_ts", 0):
            continue

        latest_by_sku[sku_id] = {**(existing or {}), **evt}

    if not latest_by_sku:
        return {"valid_events": valid_count, "skus_updated": 0, "dlq_count": dlq_count}

    sku_ids = list(latest_by_sku.keys())
    skus_to_update: list[Sku] = []
    touched_product_ids: set[str] = set()

    with transaction.atomic():
        locked_skus = (
            Sku.objects.select_for_update(of=("self",))
            .select_related("product")
            .filter(external_id__in=sku_ids)
        )

        for sku_obj in locked_skus:
            delta = latest_by_sku[sku_obj.external_id]
            dirty = False

            if "stock_quantity" in delta and sku_obj.stock_quantity != delta["stock_quantity"]:
                sku_obj.stock_quantity = delta["stock_quantity"]
                dirty = True

            if "sale_price" in delta and sku_obj.sale_price != delta["sale_price"]:
                sku_obj.sale_price = delta["sale_price"]
                dirty = True

            if "list_price" in delta and sku_obj.list_price != delta["list_price"]:
                sku_obj.list_price = delta["list_price"]
                dirty = True

            if dirty:
                skus_to_update.append(sku_obj)
                touched_product_ids.add(sku_obj.product.external_id)

        if skus_to_update:
            Sku.objects.bulk_update(
                skus_to_update,
                fields=["stock_quantity", "sale_price", "list_price"],
                batch_size=500,
            )

    # Invalidação SELETIVA no Redis: apaga apenas as chaves dos SKUs alterados no micro-lote
    keys_to_delete = [f"catalog:sku:v1:{sid}" for sid in sku_ids]
    keys_to_delete.extend(f"catalog:product:v1:{pid}" for pid in touched_product_ids)
    cache.delete_many(keys_to_delete)

    if hasattr(cache, "delete_pattern"):
        for sid in sku_ids:
            cache.delete_pattern(f"freight:v1:*:{sid}:*")

    # Broadcast em tempo real via Django Channels para navegadores que estão na PDP do produto
    if notify_websockets and skus_to_update:
        channel_layer = get_channel_layer()
        if channel_layer is not None:
            for sku_obj in skus_to_update:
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
        "valid_events": valid_count,
        "skus_updated": len(skus_to_update),
        "dlq_count": dlq_count,
    }


def consume_redis_stream_microbatch_tick(
    redis_conn,
    stream_key: str = "stream:catalog:events",
    group_name: str = "cg-integracao-api",
    consumer_name: str = "worker-stream-1",
    max_batch: int = 200,
    block_ms: int = 500,
) -> dict[str, int]:
    """
    Consome um micro-lote do Redis Streams via `XREADGROUP`, aplica no banco + cache
    e só executa `XACK` manual após o commit da transação!
    """
    try:
        redis_conn.xgroup_create(stream_key, group_name, id="0", mkstream=True)
    except Exception:
        pass  # Consumer Group já inicializado

    entries = redis_conn.xreadgroup(
        groupname=group_name,
        consumername=consumer_name,
        streams={stream_key: ">"},
        count=max_batch,
        block=block_ms,
    )
    if not entries:
        return {"valid_events": 0, "skus_updated": 0, "dlq_count": 0}

    entry_ids: list[bytes | str] = []
    payloads: list[str | bytes] = []

    for _stream, messages in entries:
        for msg_id, fields in messages:
            entry_ids.append(msg_id)
            raw_json = fields.get(b"payload") or fields.get("payload") or b"{}"
            payloads.append(raw_json)

    def push_to_dlt(corrupted_payload, reason: str):
        redis_conn.xadd(
            f"{stream_key}:dlt",
            {"payload": corrupted_payload, "error": reason},
            maxlen=10000,
            approximate=True,
        )

    stats = process_catalog_events_microbatch(payloads, dead_letter_callback=push_to_dlt)

    # Commit manual do offset (XACK) SOMENTE após o bulk_update no Postgres e invalidação no Redis!
    if entry_ids:
        redis_conn.xack(stream_key, group_name, *entry_ids)

    return stats
```

<div class="callout-alerta">
<p><strong>Armadilhas de Produção (Pitfalls) — Módulo 8.1:</strong></p>
<ul>
  <li><strong>Pitfall 1 — Publicar Eventos de Estoque/Preço no Kafka sem Chave de Partição (<code>key=None</code>):</strong> Sem <code>key=sku_id.encode()</code>, o producer distribui os eventos em <em>round-robin</em> entre diferentes partições. O evento <code>estoque=10</code> cai na Partição 0 e o evento seguinte <code>estoque=0</code> cai na Partição 1; se o Consumer da Partição 0 estiver 50ms mais lento que o da Partição 1, ele sobrescreverá o estoque esgotado (<code>0</code>) de volta para <code>10</code>!</li>
  <li><strong>Pitfall 2 — Deixar <code>enable.auto.commit=True</code> no Kafka (ou dar <code>XACK</code> antes de persistir no PostgreSQL):</strong> Com auto-commit ligado, o cliente marca o offset como lido assim que recebe os bytes da rede. Se o container Python sofrer crash ou restart durante o <code>bulk_update</code>, todas as 200 atualizações de preço/estoque daquele lote são perdidas silenciosamente.</li>
  <li><strong>Pitfall 3 — Poison Pill Bloqueando a Partição em Loop Infinito:</strong> Se um evento vier com JSON truncado ou preço inválido e o consumer apenas estourar exceção sem avançar o offset, a partição inteira fica travada relendo a mesma mensagem defeituosa eternamente. Desvie erros de schema para um <strong>Dead-Letter Topic (DLT)</strong> e avance o offset.</li>
</ul>
</div>

#### Tabela Comparativa: Fila Tradicional (RabbitMQ/Celery) vs. Apache Kafka vs. Redis Streams

| Critério Arquitetural | Fila Tradicional (RabbitMQ + Celery) | Apache Kafka (Event Streaming) | Redis Streams (`XADD` / `XREADGROUP`) |
| :--- | :--- | :--- | :--- |
| **Persistência após Leitura** | Mensagem é **removida** após o `ACK` | Log imutável em disco retido por dias/semanas | Log em memória (com AOF/RDB) limitado por `MAXLEN` |
| **Múltiplos Sistemas Lendo o Mesmo Evento** | Requer binding prévio de múltiplas filas a uma Exchange | **Nativo via Consumer Groups** independentes e replay de offset | **Nativo via Consumer Groups** (`XGROUP CREATE`) |
| **Garantia de Ordem por `sku_id`** | Não garantida quando há múltiplos workers na mesma fila | **Estrita por Partition Key (`key=sku_id`)** | **Estrita** dentro da mesma chave de Stream |
| **Caso de Uso Ideal no E-commerce** | Disparo de OTP, envio de e-mail, workflows `chord` | Barramento corporativo de eventos ERP $\leftrightarrow$ Loja $\leftrightarrow$ Data Lake | Streaming de baixa latência já aproveitando o cluster Redis |

---

### Etapa 3 — Entrega Contínua no Monorepo (`ecommerce-lab/integracao-api/`)

- **Diretório da Entrega:** `ecommerce-lab/integracao-api/integracao/streaming_consumer.py`.
- **O que construir:**
  1. Implementar `process_catalog_events_microbatch` e `consume_redis_stream_microbatch_tick` processando eventos `estoque.atualizado` e `preco.atualizado` em micro-lotes com deduplicação (*coalescing*), envio de mensagens inválidas para Dead-Letter Stream, `Sku.objects.bulk_update` e invalidação seletiva no Redis.

---

<span class="anchor-h2" id="ecom8-mod8-2"></span>
## 2. Módulo 8.2 — Streaming HTTP no Django (`StreamingHttpResponse`) e Server-Sent Events (SSE) (`#ecom8-mod8-2`)

### Etapa 1 — Conceito Direto ao Ponto & Problema Real de E-commerce

#### Problema Real 1: OOMKilled (Exit Code 137) ao Exportar 100.000 Produtos em CSV/JSON
Parceiros de marketplace (Google Shopping, Buscapé, Meta Catalog) e auditores internos precisam baixar periodicamente o feed completo de catálogo da loja contendo **100.000 produtos/SKUs** (`GET /integracao/catalogo/export.csv`).
- Se um desenvolvedor usar `HttpResponse` tradicional com `for sku in Sku.objects.select_related("product").all():`, duas explosões de memória acontecem ao mesmo tempo:
  1. O `QuerySet` padrão do Django carrega e guarda todas as **100.000 instâncias de `Model`** dentro do cache interno `queryset._result_cache` na memória RAM (~500 MB);
  2. O buffer `io.StringIO()` acumula o arquivo CSV inteiro de 100.000 linhas em memória antes de enviar o primeiro byte pela rede (~200 MB).
- Basta que dois crawlers solicitem o feed simultaneamente para o container estourar o limite de 1 GB de RAM e morrer com **`OOMKilled (Exit Code 137)`**, derrubando todas as requisições em andamento naquele processo!

**A Solução de Engenharia com Memória Constante $O(1)$:**
Combinar três peças nativas do Python e do Django:
1. **`QuerySet.values_list(...).iterator(chunk_size=2000)`:** Não preenche `_result_cache` e não instancia objetos `Model` pesados; busca tuplas enxutas do PostgreSQL em lotes de 2.000 linhas por vez e descarta o lote anterior da RAM à medida que avança;
2. **Generator Python (`yield`) + Pseudo-Buffer (`CsvEchoBuffer`):** Formata 1 linha CSV por vez no `yield`, mantendo apenas alguns kilobytes na memória;
3. **`StreamingHttpResponse(generator, content_type="text/csv")` + `X-Accel-Buffering: no`:** Transmite os chunks HTTP progressivamente para o cliente com consumo de RAM **estável em ~20 MB**, seja para 10 mil ou 10 milhões de produtos!

#### Problema Real 2: Acompanhamento ao Vivo do Pagamento PIX e Status do Pedido com Server-Sent Events (SSE)
Quando o cliente gera o QR Code do **PIX** no checkout do Armazém Paraíba e paga no aplicativo do banco, ele espera que a tela do navegador mude instantaneamente de **`Aguardando PIX`** $\rightarrow$ **`Pagamento Aprovado`** $\rightarrow$ **`Em Separação`** sem precisar recarregar a página e sem o custo de 10.000 clientes fazendo *HTTP Polling* a cada segundo no banco de dados.
- Como essa notificação é **100% unidirecional (Servidor $\rightarrow$ Navegador)**, o padrão **Server-Sent Events (SSE — `Content-Type: text/event-stream`)** é imbatível: funciona sobre HTTP padrão, reconecta sozinho nativamente via `new EventSource(url)` no React 18 e exige apenas um `async generator` dentro de `StreamingHttpResponse` rodando sob ASGI!

---

### Etapa 2 — Código de Produção, Armadilhas & Tabela Comparativa

#### Exemplo de Produção: Exportação de 100.000 Produtos em $O(1)$ RAM + Endpoint SSE Assíncrono no Django + Hook React `EventSource` (`integracao/streaming_views.py` e `useOrderStatusSse.js`)

```python
# 1. ecommerce-lab/integracao-api/integracao/streaming_views.py
import asyncio
import csv
import json
from typing import AsyncIterator, Iterator

from django.core.cache import cache
from django.http import HttpRequest, StreamingHttpResponse
from .models import Sku


class CsvEchoBuffer:
    """
    Pseudo-buffer que implementa apenas o método .write() exigido pelo csv.writer.
    Em vez de acumular todas as 100.000 linhas na memória RAM (como faria um StringIO),
    retorna imediatamente a linha recém-formatada para ser emitida pelo `yield`.
    """

    def write(self, value: str) -> str:
        return value


def generate_catalog_csv_chunks(chunk_size: int = 2000) -> Iterator[str]:
    """
    Generator de memória constante O(1) para exportação de 100.000+ SKUs.
    Combina .values_list() + .iterator(chunk_size=2000) para máximo throughput e mínimo uso de RAM.
    """
    pseudo_buffer = CsvEchoBuffer()
    writer = csv.writer(pseudo_buffer)

    # Emite o cabeçalho CSV imediatamente no 1º chunk
    yield writer.writerow(
        ["sku_id", "product_id", "sku_name", "category_name", "list_price", "sale_price", "stock_quantity"]
    )

    qs = (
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

    for row in qs.iterator(chunk_size=chunk_size):
        sku_id, prod_id, sku_name, cat_name, list_price, sale_price, stock = row
        yield writer.writerow(
            [
                sku_id,
                prod_id,
                sku_name,
                cat_name or "",
                f"{list_price:.2f}",
                f"{sale_price:.2f}",
                stock,
            ]
        )


def export_catalog_100k_csv_view(request: HttpRequest) -> StreamingHttpResponse:
    """
    GET /integracao/catalogo/export.csv
    Transmite 100.000 produtos via StreamingHttpResponse com consumo constante de RAM.
    """
    response = StreamingHttpResponse(
        streaming_content=generate_catalog_csv_chunks(chunk_size=2000),
        content_type="text/csv; charset=utf-8",
    )
    response["Content-Disposition"] = 'attachment; filename="catalogo-100k-armazem.csv"'
    response["Cache-Control"] = "no-store"
    response["X-Accel-Buffering"] = "no"  # Instrui o NGINX a não reter chunks em buffer
    return response


# ============================================================================
# Server-Sent Events (SSE): GET /integracao/pedidos/<order_id>/stream
# ============================================================================
TERMINAL_STATUSES = {"IN_SEPARATION", "SHIPPED", "DELIVERED", "CANCELLED"}


def encode_sse_message(
    payload: dict,
    event_name: str = "order_status",
    event_id: str | None = None,
    retry_ms: int | None = None,
) -> str:
    """
    Formata uma mensagem conforme a especificação oficial W3C Server-Sent Events.
    Obrigatoriamente finalizada por duas quebras de linha (`\\n\\n`).
    """
    lines: list[str] = []
    if event_id is not None:
        lines.append(f"id: {event_id}")
    if retry_ms is not None:
        lines.append(f"retry: {retry_ms}")
    if event_name:
        lines.append(f"event: {event_name}")
    lines.append(f"data: {json.dumps(payload, ensure_ascii=False)}")
    return "\n".join(lines) + "\n\n"


async def stream_order_status_events(
    order_id: str,
    poll_interval_sec: float = 1.0,
    max_cycles: int = 180,
) -> AsyncIterator[str]:
    """
    Async Generator que monitora o estado do pedido no Redis (`order:status:v1:<order_id>`)
    e emite eventos SSE sempre que ocorre transição (AWAITING_PIX -> PAYMENT_APPROVED -> IN_SEPARATION).
    """
    redis_key = f"order:status:v1:{order_id}"
    last_status: str | None = None
    seq = 0

    for cycle in range(max_cycles):
        snapshot = cache.get(redis_key) or {"status": "AWAITING_PIX", "updated_at": None}
        current_status = snapshot.get("status", "AWAITING_PIX")

        if current_status != last_status:
            seq += 1
            last_status = current_status
            yield encode_sse_message(
                payload={
                    "orderId": order_id,
                    "status": current_status,
                    "updatedAt": snapshot.get("updated_at"),
                },
                event_name="order_status",
                event_id=f"{order_id}-{seq}",
                retry_ms=3000 if seq == 1 else None,
            )
            if current_status in TERMINAL_STATUSES:
                break
        elif cycle > 0 and cycle % 15 == 0:
            # Comentário SSE de heartbeat para evitar que proxies/Load Balancers fechem a conexão por idle timeout
            yield ": heartbeat\n\n"

        if poll_interval_sec > 0:
            await asyncio.sleep(poll_interval_sec)


async def order_status_sse_view(request: HttpRequest, order_id: str) -> StreamingHttpResponse:
    """
    GET /integracao/pedidos/<order_id>/stream
    """
    response = StreamingHttpResponse(
        streaming_content=stream_order_status_events(order_id=order_id),
        content_type="text/event-stream; charset=utf-8",
    )
    response["Cache-Control"] = "no-cache, no-transform"
    response["X-Accel-Buffering"] = "no"
    return response
```

```jsx
// 2. ecommerce-lab/storefront/src/plugins/hooks/useOrderStatusSse.js
import { useState, useEffect } from 'react';

const ORDER_STATUS_LABELS = {
  AWAITING_PIX: 'Aguardando Pagamento PIX',
  PAYMENT_APPROVED: 'Pagamento PIX Aprovado!',
  IN_SEPARATION: 'Pedido em Separação no Centro de Distribuição',
};

/**
 * Custom Hook React 18 para consumir o stream SSE `GET /integracao/pedidos/<id>/stream`
 * com blindagem de posse (ownerOrderId — ADR 015) e fechamento determinístico da conexão.
 */
export function useOrderStatusSse(orderId) {
  const [streamState, setStreamState] = useState({
    ownerOrderId: orderId,
    status: 'AWAITING_PIX',
    label: ORDER_STATUS_LABELS.AWAITING_PIX,
    connected: false,
  });

  useEffect(() => {
    if (!orderId || typeof window === 'undefined' || typeof window.EventSource === 'undefined') {
      return undefined;
    }

    const eventSource = new window.EventSource(
      `/integracao/pedidos/${encodeURIComponent(orderId)}/stream`
    );

    eventSource.onopen = () => {
      setStreamState((prev) => ({
        ...prev,
        ownerOrderId: orderId,
        connected: true,
      }));
    };

    const handleStatusEvent = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.orderId !== orderId) return; // Guarda de posse ADR 015

        setStreamState({
          ownerOrderId: orderId,
          status: data.status,
          label: ORDER_STATUS_LABELS[data.status] || data.status,
          connected: true,
        });

        // Encerra o stream quando o pedido chega à etapa final do acompanhamento de checkout
        if (data.status === 'IN_SEPARATION' || data.status === 'CANCELLED') {
          eventSource.close();
        }
      } catch (err) {
        console.warn('[SSE Order Stream] Erro ao parsear frame:', err);
      }
    };

    eventSource.addEventListener('order_status', handleStatusEvent);

    eventSource.onerror = () => {
      setStreamState((prev) => ({ ...prev, connected: false }));
    };

    return () => {
      eventSource.removeEventListener('order_status', handleStatusEvent);
      eventSource.close();
    };
  }, [orderId]);

  const isOwner = streamState.ownerOrderId === orderId;
  return isOwner
    ? streamState
    : {
        ownerOrderId: orderId,
        status: 'AWAITING_PIX',
        label: ORDER_STATUS_LABELS.AWAITING_PIX,
        connected: false,
      };
}
```

<div class="callout-alerta">
<p><strong>Armadilhas de Produção (Pitfalls) — Módulo 8.2:</strong></p>
<ul>
  <li><strong>Pitfall 1 — Esquecer o cabeçalho <code>X-Accel-Buffering: no</code> e <code>Cache-Control: no-cache, no-transform</code> no SSE:</strong> Sem esses headers, o NGINX e middlewares de compressão GZip retêm os eventos SSE em um buffer interno de 4KB/8KB esperando acumular mais bytes. O cliente paga o PIX, mas o navegador só recebe o evento minutos depois quando o stream fecha!</li>
  <li><strong>Pitfall 2 — Não chamar <code>eventSource.close()</code> no cleanup do <code>useEffect</code> no React:</strong> Todo objeto <code>new EventSource()</code> mantém um socket HTTP aberto. Em HTTP/1.1, o navegador permite no máximo 6 conexões abertas por domínio; vazar instâncias de <code>EventSource</code> bloqueia completamente o carregamento da loja.</li>
  <li><strong>Pitfall 3 — Usar <code>.prefetch_related()</code> indiscriminadamente ou esquecer <code>chunk_size=2000</code> no <code>QuerySet.iterator()</code>:</strong> Para exportação tabular linear de 100.000 linhas, combine <code>select_related()</code> + <code>values_list()</code> + <code>iterator(chunk_size=2000)</code>, evitando instanciar 100.000 objetos <code>Model</code> completos na memória.</li>
</ul>
</div>

#### Tabela Comparativa: `HttpResponse` Padrão vs. `StreamingHttpResponse` (CSV) vs. Server-Sent Events (SSE)

| Característica | `HttpResponse` Padrão | `StreamingHttpResponse` + `iterator(chunk_size=2000)` | Server-Sent Events (SSE — `text/event-stream`) |
| :--- | :--- | :--- | :--- |
| **Consumo de Memória RAM (100k linhas)** | **$O(N)$ (~500 MB a 900 MB)** — Alto risco de *OOMKilled* | **$O(1)$ (~20 MB constantes)** — Envia e descarta blocos de 2.000 | **$O(1)$ (~2 KB por frame)** |
| **Time to First Byte (TTFB)** | Lento (só envia após montar 100% do arquivo) | **Imediato** (envia cabeçalho CSV no 1º milissegundo) | **Imediato** (mantém conexão aberta para push de eventos) |
| **Reconexão Automática no Browser** | N/A (download de arquivo) | N/A (download de arquivo) | **Nativa no `EventSource`** (reenvia header `Last-Event-ID`) |
| **Servidor Recomendado** | WSGI ou ASGI | WSGI ou ASGI | **Obrigatório ASGI (`async def` + Uvicorn)** para não prender threads |

---

### Etapa 3 — Entrega Contínua no Monorepo (`ecommerce-lab/`)

- **Diretório da Entrega:** `ecommerce-lab/integracao-api/integracao/streaming_views.py` e `ecommerce-lab/storefront/src/plugins/hooks/useOrderStatusSse.js`.
- **O que construir:**
  1. Implementar o endpoint `GET /integracao/catalogo/export.csv` transmitindo 100.000 produtos via `StreamingHttpResponse` + `iterator(chunk_size=2000)`.
  2. Implementar o endpoint SSE `GET /integracao/pedidos/<order_id>/stream` no Django ASGI e o hook `useOrderStatusSse` no Storefront React.

---

<span class="anchor-h2" id="ecom8-mod8-3"></span>
## 3. Módulo 8.3 — Tempo Real Bidirecional com ASGI e Django Channels (WebSockets) (`#ecom8-mod8-3`)

### Etapa 1 — Conceito Direto ao Ponto & Problema Real de E-commerce

#### Quando Usar WebSockets (Django Channels) em Vez de SSE?
Enquanto o Server-Sent Events (SSE) é perfeito para fluxos unidirecionais simples (Servidor $\rightarrow$ Cliente), existem cenários no e-commerce onde precisamos de **comunicação bidirecional full-duplex** ou de **multiplexação dinâmica de grupos de broadcast** em um único canal persistente:
- O cliente navega pela PDP ou pelo Checkout e o front-end envia comandos pelo mesmo socket (`{"action": "SUBSCRIBE_PRODUCT", "product_id": "prod101"}` ou heartbeats `{"action": "PING"}`) sem abrir novas conexões HTTP;
- Simultaneamente, quando um **Celery Worker** ou o **Consumer de Event Streaming (Módulo 8.1)** processa uma queda de preço ou esgotamento de estoque do `prod101`, ele publica uma única mensagem de broadcast no grupo `product_prod101` do **Channel Layer (`channels_redis`)**, atualizando imediatamente todos os milhares de navegadores que estão visualizando aquele produto!

#### Como Funciona a Arquitetura ASGI + `ProtocolTypeRouter` + `RedisChannelLayer`
1. **Servidor ASGI (Uvicorn / Daphne):** Substitui o WSGI tradicional como ponto de entrada. Para cada conexão que chega, o servidor cria um dicionário `scope` (`scope["type"] == "http"` ou `scope["type"] == "websocket"`).
2. **`ProtocolTypeRouter` (`config/asgi.py`):** Direciona requisições HTTP normais (e SSE) para `get_asgi_application()` do Django, e conexões `ws://` ou `wss://` para a pilha `AuthMiddlewareStack(URLRouter(...))` do **Django Channels**.
3. **`RedisChannelLayer` (`channels_redis.core.RedisChannelLayer`):** É a espinha dorsal que interliga processos diferentes. Um Celery Worker (processo síncrono em outro container) chama `async_to_sync(channel_layer.group_send)("order_PED9001", {"type": "order.status.changed", ...})`. O `channels_redis` entrega esse evento via Redis para todos os containers ASGI que possuem sockets WebSocket inscritos no grupo `order_PED9001`, invocando automaticamente o método `async def order_status_changed(self, event)` dentro do `AsyncJsonWebsocketConsumer`!

---

### Etapa 2 — Código de Produção, Armadilhas & Tabela Comparativa

#### Exemplo de Produção: Roteador ASGI (`config/asgi.py`), `AsyncJsonWebsocketConsumer` e Broadcast Cross-Process (`integracao/consumers.py`)

```python
# 1. ecommerce-lab/integracao-api/config/asgi.py
import os
from channels.auth import AuthMiddlewareStack
from channels.routing import ProtocolTypeRouter, URLRouter
from django.core.asgi import get_asgi_application
from django.urls import re_path

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
# IMPORTANTE: Inicializar a aplicação ASGI do Django ANTES de importar consumers que usam models!
django_asgi_app = get_asgi_application()

from integracao.consumers import EcommerceRealtimeConsumer  # noqa: E402

websocket_urlpatterns = [
    re_path(
        r"^ws/integracao/pedidos/(?P<order_id>[\w-]+)/$",
        EcommerceRealtimeConsumer.as_asgi(),
    ),
    re_path(
        r"^ws/integracao/produtos/(?P<product_id>[\w-]+)/$",
        EcommerceRealtimeConsumer.as_asgi(),
    ),
]

application = ProtocolTypeRouter(
    {
        "http": django_asgi_app,
        "websocket": AuthMiddlewareStack(URLRouter(websocket_urlpatterns)),
    }
)
```

```python
# 2. ecommerce-lab/integracao-api/integracao/consumers.py
from asgiref.sync import async_to_sync
from channels.generic.websocket import AsyncJsonWebsocketConsumer
from channels.layers import get_channel_layer
from django.core.cache import cache
from django.utils import timezone


class EcommerceRealtimeConsumer(AsyncJsonWebsocketConsumer):
    """
    Consumer WebSocket Assíncrono (Django Channels + channels_redis):
    - Inscreve a conexão do navegador nos grupos `order_<order_id>` e/ou `product_<product_id>`.
    - Suporta mensagens bidirecionais do cliente (`PING` e `SUBSCRIBE_PRODUCT` na navegação de PDP sem desmontar).
    - Recebe broadcasts disparados por Celery Workers ou pelo Consumer Kafka/Redis Streams.
    """

    async def connect(self):
        url_kwargs = self.scope.get("url_route", {}).get("kwargs", {})
        self.order_id = url_kwargs.get("order_id")
        self.product_id = url_kwargs.get("product_id")
        self.subscribed_groups: list[str] = []

        if self.order_id:
            order_group = f"order_{self.order_id}"
            await self.channel_layer.group_add(order_group, self.channel_name)
            self.subscribed_groups.append(order_group)

        if self.product_id:
            product_group = f"product_{self.product_id}"
            await self.channel_layer.group_add(product_group, self.channel_name)
            self.subscribed_groups.append(product_group)

        if not self.subscribed_groups:
            await self.close(code=4000)
            return

        await self.accept()
        await self.send_json(
            {
                "type": "WS_CONNECTED",
                "groups": self.subscribed_groups,
            }
        )

    async def disconnect(self, close_code):
        # Limpeza obrigatória: remove o canal de todos os grupos no Redis
        for group_name in getattr(self, "subscribed_groups", []):
            await self.channel_layer.group_discard(group_name, self.channel_name)

    async def receive_json(self, content, **kwargs):
        action = content.get("action")

        if action == "PING":
            await self.send_json({"type": "PONG", "timestamp": timezone.now().isoformat()})

        elif action == "SWITCH_PRODUCT" and content.get("product_id"):
            # Suporte nativo ao ADR 015: quando o usuário navega do Produto A para o Produto B
            # sem desmontar a PDP, trocamos a inscrição do grupo WebSocket na mesma conexão TCP!
            new_group = f"product_{content['product_id']}"
            old_product_groups = [g for g in self.subscribed_groups if g.startswith("product_")]
            for old_group in old_product_groups:
                await self.channel_layer.group_discard(old_group, self.channel_name)
                self.subscribed_groups.remove(old_group)

            await self.channel_layer.group_add(new_group, self.channel_name)
            self.subscribed_groups.append(new_group)
            await self.send_json({"type": "PRODUCT_GROUP_SWITCHED", "group": new_group})

    async def order_status_changed(self, event: dict):
        """Acionado quando group_send publica {"type": "order.status.changed", ...}."""
        await self.send_json(
            {
                "type": "ORDER_STATUS_UPDATED",
                "orderId": event["order_id"],
                "status": event["status"],
                "updatedAt": event.get("updated_at"),
            }
        )

    async def catalog_sku_updated(self, event: dict):
        """Acionado quando o Consumer de Estoque/Preço publica {"type": "catalog.sku.updated", ...}."""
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


def publish_order_status_transition(order_id: str, new_status: str) -> dict:
    """
    Função invocável a partir de qualquer Celery Worker, View DRF ou Consumer Kafka:
    1. Atualiza o estado no Redis (para clientes conectados via SSE).
    2. Dispara broadcast imediato no grupo WebSocket `order_<order_id>` via RedisChannelLayer.
    """
    now_iso = timezone.now().isoformat()
    payload = {"order_id": order_id, "status": new_status, "updated_at": now_iso}
    cache.set(f"order:status:v1:{order_id}", payload, timeout=3600)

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
    return payload
```

<div class="callout-alerta">
<p><strong>Armadilhas de Produção (Pitfalls) — Módulo 8.3:</strong></p>
<ul>
  <li><strong>Pitfall 1 — Usar <code>InMemoryChannelLayer</code> em ambientes multi-processo ou Docker Compose:</strong> O <code>InMemoryChannelLayer</code> guarda os grupos apenas na memória RAM local do próprio processo Python. Quando um <strong>Celery Worker</strong> ou um <strong>Consumer Kafka</strong> (que rodam em outros containers) chamam <code>channel_layer.group_send(...)</code>, a mensagem morre na memória local do worker e <strong>nunca chega ao container ASGI onde os navegadores estão conectados</strong>! Em produção e no Docker Compose, use sempre <code>channels_redis.core.RedisChannelLayer</code>.</li>
  <li><strong>Pitfall 2 — Executar queries síncronas do Django ORM dentro de <code>AsyncJsonWebsocketConsumer</code>:</strong> Chamar <code>Order.objects.get(...)</code> diretamente dentro de um método <code>async def</code> lança <code>SynchronousOnlyOperation</code> (ou bloqueia o Event Loop ASGI de todos os milhares de clientes conectados). Use os métodos assíncronos nativos do Django 5 (<code>await Order.objects.aget(...)</code>) ou <code>await database_sync_to_async(...)</code>.</li>
  <li><strong>Pitfall 3 — Esquecer de chamar <code>group_discard</code> no método <code>disconnect</code>:</strong> Se o socket fechar e o canal não for removido do grupo no Redis, o <code>RedisChannelLayer</code> continuará tentando empilhar mensagens para canais fantasmas até o TTL de expiração.</li>
</ul>
</div>

#### Tabela Comparativa: HTTP Polling vs. Server-Sent Events (SSE) vs. WebSockets (Django Channels)

| Critério Técnico | HTTP Short Polling (`setInterval` 2s) | Server-Sent Events (SSE — `EventSource`) | WebSockets (ASGI + Django Channels) |
| :--- | :--- | :--- | :--- |
| **Direção da Comunicação** | Cliente $\rightarrow$ Servidor (Request/Response) | **Unidirecional** (Servidor $\rightarrow$ Cliente) | **Bidirecional Full-Duplex** (Cliente $\leftrightarrow$ Servidor) |
| **Protocolo de Transporte** | HTTP/1.1 ou HTTP/2 repetitivo | HTTP padrão (`Content-Type: text/event-stream`) | Upgrade TCP `ws://` / `wss://` (RFC 6455) |
| **Overhead de Rede e Banco** | **Altíssimo** (99% das requisições retornam *"nada mudou"*) | **Baixíssimo** (envia bytes apenas na transição de estado) | **Mínimo** (frames binários/JSON sob demanda via Pub/Sub) |
| **Troca Dinâmica de Tópico (ex.: Troca de Produto ADR 015)** | Muda parâmetro da URL no próximo poll | Requer fechar `EventSource` antigo e abrir um novo | **Nativa no mesmo socket** (`send_json({"action": "SWITCH_PRODUCT"})`) |
| **Caso de Uso no E-commerce LAB** | Evitar em fluxos de tempo real | Tela de espera de aprovação de **Pagamento PIX** | **Alertas ao vivo de Estoque/Preço na PDP** + Broadcast cross-process |

---

### Etapa 3 — Entrega Contínua no Monorepo (`ecommerce-lab/`)

- **Diretório da Entrega:** `ecommerce-lab/integracao-api/config/asgi.py`, `config/settings.py` e `integracao/consumers.py`.
- **O que construir:**
  1. Configurar `CHANNEL_LAYERS` com `channels_redis.core.RedisChannelLayer` e o `ProtocolTypeRouter` em `config/asgi.py`.
  2. Implementar `EcommerceRealtimeConsumer` e `publish_order_status_transition`, integrando os eventos do Consumer de Estoque/Preço e as transições de pedido em tempo real com o Storefront.

---

<span class="anchor-h2" id="ecom8-lab"></span>
## 4. Projeto Prático 8: Stream de Atualização de Estoque/Preço e Notificação de Status de Pedido + Mapa Geral de Entregas (`#ecom8-lab`)

### 4.1 Objetivo e Contexto de Engenharia
Construir e testar o serviço completo de **Streaming Ponta a Ponta** acoplado ao projeto Django (`integracao-api/`) e conectado ao Storefront React (`storefront/`), fechando a **Fase 5** do monorepo `ecommerce-lab/`.

### 4.2 Os 3 Requisitos Obrigatórios de Aceite (Definition of Done)
1. **Requisito 1 — Event Streaming Consumer (Micro-Batching + Invalidação Seletiva no Redis):** Um consumidor Python (Kafka ou Redis Streams) que lê um stream contínuo de eventos `estoque.atualizado` e `preco.atualizado`, deduplica eventos do mesmo SKU no micro-lote, desvia mensagens corrompidas para Dead-Letter Topic, atualiza o PostgreSQL em lote (`bulk_update`) e **invalida seletivamente apenas as chaves de cache dos produtos/SKUs afetados no Redis**.
2. **Requisito 2 — HTTP Streaming via Server-Sent Events (`GET /integracao/pedidos/<id>/stream`):** Um endpoint SSE assíncrono que emite em tempo real para o front-end as transições de status do pedido (**`AWAITING_PIX` $\rightarrow$ `PAYMENT_APPROVED` $\rightarrow$ `IN_SEPARATION`**) com `X-Accel-Buffering: no`.
3. **Requisito 3 — HTTP Streaming de Exportação (`GET /integracao/catalogo/export.csv`):** Um endpoint de exportação de catálogo capaz de transmitir **100.000 produtos** via `StreamingHttpResponse` usando `QuerySet.values_list(...).iterator(chunk_size=2000)` com consumo de memória RAM constante $O(1)$ sem estourar o container.

### 4.3 Implementação Completa da Suíte de Testes do Projeto Prático 8 (`tests/test_projeto_pratico_08.py`)

```python
# ecommerce-lab/integracao-api/tests/test_projeto_pratico_08.py
import asyncio
from decimal import Decimal
import json
from django.core.cache import cache
from django.test import RequestFactory
import pytest

from integracao.streaming_consumer import process_catalog_events_microbatch
from integracao.streaming_views import (
    export_catalog_100k_csv_view,
    stream_order_status_events,
)
from .test_projeto_pratico_05 import SkuFactory


@pytest.fixture(autouse=True)
def reset_redis_cache():
    cache.clear()
    yield
    cache.clear()


@pytest.mark.django_db
def test_req1_event_streaming_microbatch_updates_db_and_selectively_invalidates_redis():
    """
    Valida o Requisito 1 do Projeto Prático 8:
    - Processa eventos `estoque.atualizado` e `preco.atualizado` em micro-lotes (`bulk_update`).
    - Faz coalescing (deduplicação) quando o mesmo SKU recebe múltiplos eventos no mesmo lote.
    - Envia mensagens corrompidas para a Dead-Letter Queue sem interromper o lote.
    - Invalida SELETIVAMENTE no Redis apenas os SKUs alterados, mantendo os demais intactos!
    """
    sku_tv = SkuFactory(external_id="sku-tv-50", sale_price=Decimal("2499.00"), stock_quantity=10)
    sku_gel = SkuFactory(external_id="sku-gel-375", sale_price=Decimal("3199.00"), stock_quantity=6)

    # Semeia 3 chaves no cache Redis (2 serão alteradas pelo stream e 1 não será tocada)
    cache.set("catalog:sku:v1:sku-tv-50", {"price": "2499.00"}, timeout=600)
    cache.set("catalog:sku:v1:sku-gel-375", {"price": "3199.00"}, timeout=600)
    cache.set("catalog:sku:v1:sku-fogao-intacto", {"price": "1499.00"}, timeout=600)

    raw_stream_batch = [
        json.dumps({"event_type": "preco.atualizado", "sku_id": "sku-tv-50", "sale_price": "2299.00", "version_ts": 10}),
        json.dumps({"event_type": "estoque.atualizado", "sku_id": "sku-tv-50", "stock_quantity": 0, "version_ts": 11}),
        json.dumps({"event_type": "preco.atualizado", "sku_id": "sku-gel-375", "sale_price": "2999.90", "version_ts": 10}),
        json.dumps({"event_type": "evento.desconhecido", "sku_id": ""}),  # Poison pill -> vai para DLT
    ]
    dlt_messages: list[tuple[str, str]] = []

    stats = process_catalog_events_microbatch(
        raw_stream_batch,
        dead_letter_callback=lambda raw, reason: dlt_messages.append((str(raw), reason)),
        notify_websockets=False,
    )

    assert stats["valid_events"] == 3
    assert stats["skus_updated"] == 2
    assert stats["dlq_count"] == 1
    assert len(dlt_messages) == 1

    sku_tv.refresh_from_db()
    sku_gel.refresh_from_db()
    assert sku_tv.sale_price == Decimal("2299.00")
    assert sku_tv.stock_quantity == 0
    assert sku_gel.sale_price == Decimal("2999.90")

    # Prova de Invalidação Seletiva no Redis:
    assert cache.get("catalog:sku:v1:sku-tv-50") is None
    assert cache.get("catalog:sku:v1:sku-gel-375") is None
    assert cache.get("catalog:sku:v1:sku-fogao-intacto") == {"price": "1499.00"}


def test_req2_sse_endpoint_streams_real_time_order_status_transitions():
    """
    Valida o Requisito 2 do Projeto Prático 8:
    - O stream SSE emite em tempo real as transições:
      AWAITING_PIX -> PAYMENT_APPROVED -> IN_SEPARATION e encerra ao atingir o estado de separação.
    """
    order_id = "PED-2026-99"
    transitions = ["AWAITING_PIX", "PAYMENT_APPROVED", "IN_SEPARATION"]

    async def consume_sse():
        received_frames: list[str] = []
        step = 0
        cache.set(f"order:status:v1:{order_id}", {"status": transitions[0], "updated_at": "t1"}, timeout=60)

        async for sse_chunk in stream_order_status_events(order_id, poll_interval_sec=0.0, max_cycles=5):
            received_frames.append(sse_chunk)
            step += 1
            if step < len(transitions):
                cache.set(
                    f"order:status:v1:{order_id}",
                    {"status": transitions[step], "updated_at": f"t{step + 1}"},
                    timeout=60,
                )
        return received_frames

    frames = asyncio.run(consume_sse())
    assert len(frames) == 3
    assert "event: order_status" in frames[0]
    assert '"status": "AWAITING_PIX"' in frames[0]
    assert '"status": "PAYMENT_APPROVED"' in frames[1]
    assert '"status": "IN_SEPARATION"' in frames[2]


@pytest.mark.django_db
def test_req3_catalog_export_streams_csv_via_generator_and_iterator():
    """
    Valida o Requisito 3 do Projeto Prático 8:
    - Transmite o catálogo via StreamingHttpResponse + QuerySet.iterator(chunk_size=2000)
      com X-Accel-Buffering: no e memória constante O(1).
    """
    SkuFactory(external_id="sku-100k-1", name="Geladeira Duplex", sale_price=Decimal("2899.00"), stock_quantity=15)
    SkuFactory(external_id="sku-100k-2", name="Smart TV 55", sale_price=Decimal("2599.90"), stock_quantity=9)

    req = RequestFactory().get("/integracao/catalogo/export.csv")
    resp = export_catalog_100k_csv_view(req)

    assert resp.streaming is True
    assert resp["X-Accel-Buffering"] == "no"
    assert "text/csv" in resp["Content-Type"]

    csv_output = "".join(
        chunk.decode("utf-8") if isinstance(chunk, bytes) else chunk
        for chunk in resp.streaming_content
    )
    assert "sku_id,product_id,sku_name,category_name,list_price,sale_price,stock_quantity" in csv_output
    assert "sku-100k-1" in csv_output
    assert "2899.00" in csv_output
    assert "sku-100k-2" in csv_output
```

---

### 4.4 Mapa Resumido de Entregas por Módulo (Todos os 29 Sub-Módulos `1.1` a `8.3` no Monorepo `ecommerce-lab/`)

| Módulo | Tema Central de Engenharia | Entrega Contínua no Monorepo `ecommerce-lab/` |
| :--- | :--- | :--- |
| **1.1** | React 18, Virtual DOM, reconciliação e `key` | Bootstrap `storefront/`, vitrine e galeria com chaves compostas estáveis |
| **1.2** | `useState`, `useEffect`, `useRef`, `useMemo`, `useCallback` | Seletor de SKU + cancelamento de requisições de frete via `AbortController` |
| **1.3** | Estado derivado e posse de estado (**ADR 015**) | Carimbo síncrono de `ownerProductId` em frete, avaliações e galeria |
| **1.4** | Context API, Custom Hooks e formulários/máscaras | Simulador de frete com máscara de CEP (`99999-999`), carrossel Swiper e Custom Hooks |
| **2.1** | Redux e estado normalizado (`byId` / `allIds`) | Store normalizada de catálogo (`catalogRepository`) e favoritos (`myRepository.wishlist`) |
| **2.2** | Selectors e memoização (`createSelector` / Reselect) | Camada `plugins/selectors/` (preço ativo, CEP do usuário, lojas para retirada, avaliações) |
| **2.3** | Generators (`function*`) e Redux-Saga | Sagas com `takeLatest` e `race` para cálculo de frete e autenticação OTP |
| **2.4** | Plugins OSF, Proxy, Subscribers e `occ.aliases` | Fluxo OTP completo, cliente proxy `createArmazemApiRequest` (`/integracao/*`) e Subscriber blindado |
| **3.1** | SSR, hidratação e Node vs. Browser (**ADRs 007/011**) | Servidor SSR em Node.js hidratando a PDP com resolução segura de HTTPS e serialização Anti-XSS |
| **3.2** | SEO técnico e JSON-LD no SSR (`especificacao.md`) | Gerador puro de grafos Schema.org `Product`, `Offer`/`AggregateOffer`, `AggregateRating` e `BreadcrumbList` |
| **3.3** | Core Web Vitals (LCP, CLS, INP) e Lazy Mount (**ADRs 001–005, 014**) | Preload da imagem Hero (`fetchPriority="high"`), reserva de `aspect-ratio` e `LazyMountSection` (`IntersectionObserver`) |
| **3.4** | Jest e Spec-Driven Development (SDD) com `samples/` | Suíte Jest validando os 4 cenários reais congelados de catálogo em `specs/samples/` |
| **4.1** | Python 3.12 idiomático, generators, `dataclass` e decorators | Pacote `core_integracao/` com modelos financeiros imutáveis (`Decimal`, `frozen=True, slots=True`) e decorator de retry |
| **4.2** | Type Hints, Pydantic v2 e clientes HTTP resilientes | Integrador tipado de transportadoras e ERP sanitizando `"0.00"`/vazios/nulos com `httpx.Client` (Connection Pool) |
| **4.3** | `threading`, `multiprocessing` e `asyncio` | Cotação paralela em múltiplas transportadoras com SLA/timeout global (`asyncio.wait`) e degradação graciosa |
| **4.4** | Pytest, `Dockerfile` multi-stage e Docker Compose | Testes 100% offline (`httpx.MockTransport`) + stack containerizada (App não-root, PostgreSQL 16, Redis 7.2, RabbitMQ 3.13) |
| **5.1** | Django 5, WSGI/ASGI, Middlewares e 12-Factor | Projeto Django com `ArmazemProxyMiddleware` (`hmac.compare_digest`) e `X-Correlation-ID` via `contextvars` |
| **5.2** | Django ORM avançado, Zero N+1 e `transaction.atomic` | Modelagem PostgreSQL otimizada (`select_related`, `annotate`, `select_for_update`) e uso de `transaction.on_commit` |
| **5.3** | DRF, Serializers, Auth, Permissions e Throttling | Endpoints `/integracao/frete`, `/avaliacoes/<id>` e `/otp/*` com `OtpStrictRateThrottle` (3 tentativas/min) |
| **5.4** | Cache com `django-redis` (**ADR 016**) e `pytest-django` | Cache de frete (10 min) e avaliações no Redis + validação formal `django_assert_num_queries` |
| **6.1** | Celery 5 e trade-offs Redis vs. RabbitMQ | Configuração do Celery, Dead-Letter Exchange (`armazem.dlx`), Workers e painel Flower no Docker Compose |
| **6.2** | Idempotência, retries com backoff e `on_commit` | Envio assíncrono de OTP pós-commit na fila `critical` com guarda de idempotência e fallback WhatsApp $\rightarrow$ SMS $\rightarrow$ E-mail |
| **6.3** | Filas por prioridade e Celery Canvas (`chord`) | Isolamento físico das filas `critical` / `batch` e pipeline `chord` importando avaliações em paralelo e aquecendo o Redis |
| **7.1** | Agendamento distribuído com Celery Beat | Serviço dedicado `celery-beat` de instância única (`replicas: 1`) separado dos workers |
| **7.2** | `django-celery-beat`, crontabs e timezones | Gestão dinâmica de jobs pelo Django Admin sem redeploy alinhada ao fuso `America/Sao_Paulo` (`UTC-3`) |
| **7.3** | Distributed Lock no Redis (`cache.lock`) e `expires` | Jobs periódicos de 10 min e diário das `03:00` protegidos contra sobreposição (`blocking=False`) e *Chunked Delete* |
| **8.1** | Event Streaming (Apache Kafka / Redis Streams) | Consumer em micro-lotes com deduplicação, Dead-Letter Topic, `bulk_update` e invalidação seletiva no Redis |
| **8.2** | `StreamingHttpResponse` e Server-Sent Events (SSE) | Exportador de 100.000 produtos via `iterator(chunk_size=2000)` em $O(1)$ RAM + stream SSE de status de pedido/PIX |
| **8.3** | ASGI, Django Channels e WebSockets (`channels_redis`) | Canal WebSocket bidirecional em tempo real conectado ao `storefront/` refletindo mudanças de pedido e alertas de estoque |

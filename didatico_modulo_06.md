# E-commerce LAB — Módulo 6 (Trilha 6): Processamento Assíncrono com Celery & Message Brokers (Redis / RabbitMQ)

> **Referência de Formatação para o Antigravity Design:** Este documento segue a estrutura semântica da página Jihad (`modules/react-modulo-01.html`), contendo as âncoras oficiais (`#ecom6-mod6-1`, `#ecom6-mod6-2`, `#ecom6-mod6-3`, `#ecom6-lab`), blocos de callout (`callout-alerta`, `callout-dica`), tabelas comparativas e a metodologia pedagógica de 3 etapas do plano oficial.

<div class="callout-dica">
<p><strong>Contexto Arquitetural da Fase 4 (Trilha 6 — Filas Assíncronas e Resiliência em Background):</strong> No Módulo 5, nosso endpoint <code>POST /integracao/otp/request</code> gerou o código de 6 dígitos no Redis e respondeu <code>HTTP 202 Accepted</code> em menos de 15ms. Mas quem entrega efetivamente esse código no WhatsApp, SMS ou E-mail do cliente com retry e fallback caso o provedor externo oscile? E quem importa dezenas de milhares de avaliações externas aquecendo proativamente o cache do Redis usado pelo SSR da PDP (<strong>ADR 016</strong>)? Neste módulo, acoplamos o <strong>Celery 5 + RabbitMQ + Redis Result Backend + Flower</strong> ao projeto Django.</p>
</div>

---

<span class="anchor-h2" id="ecom6-mod6-1"></span>
## 1. Módulo 6.1 — Arquitetura de Filas e Message Brokers: Redis vs. RabbitMQ (`#ecom6-mod6-1`)

### Etapa 1 — Conceito Direto ao Ponto & Problema Real de E-commerce

#### Quando e Por Que Tirar Trabalho do Ciclo HTTP do Django?
Em um e-commerce de alta conversão, o ciclo HTTP síncrono (o tempo entre o navegador do cliente enviar a requisição e o Django devolver a resposta) deve permanecer abaixo de **$150\text{ ms}$ no percentil 95 ($p95$)**. Se você executar dentro da View do Django qualquer operação que dependa de terceiros instáveis ou de processamento em lote:
1. **Envio Síncrono de WhatsApp / SMS / E-mail no Login OTP:** Gateways de telefonia e mensageria frequentemente demoram de `2s` a `8s` para entregar uma mensagem. Se a View do Django ficar aguardando esse retorno, o usuário olha para um spinner travado e os workers do Gunicorn/Uvicorn esgotam rapidamente.
2. **Importação de Catálogo, Preços e Avaliações (Trustvox / Play Store):** Atualizar 10.000 avaliações e recalcular o resumo de estrelas para o SSR da PDP leva dezenas de segundos — impossível de rodar dentro de uma requisição web.
3. **Webhooks de Gateways de Pagamento (PIX / Cartão / Antifraude Braspag):** O gateway externo exige que seu endpoint de webhook responda `200 OK` em até `2s`, caso contrário ele considera falha e reenvia o webhook repetidamente.

#### Anatomia do Celery e o Trade-off Real: Redis vs. RabbitMQ
A arquitetura do Celery divide-se em **4 papéis independentes**:
- **Producer (API Django / Celery Beat):** Serializa o nome da task e seus argumentos primitivos em JSON e publica a mensagem no Broker.
- **Message Broker (RabbitMQ ou Redis):** Recebe as mensagens e as mantém enfileiradas de forma durável até que um worker as processe.
- **Worker (`celery worker`):** Processos consumidores que puxam mensagens das filas (`critical`, `batch`) e executam a lógica Python.
- **Result Backend (Redis):** Armazena os retornos das tasks e mantém os contadores atômicos necessários para coordenar barreiras de paralelismo do **Celery Canvas (`group` e `chord`)**.

**Qual a diferença prática entre usar Redis ou RabbitMQ como Broker em produção?**
- **RabbitMQ (`amqp://`):** É um Message Broker puro baseado no protocolo **AMQP 0-9-1**. Possui *Exchanges* (`direct`, `topic`, `fanout`), *Routing Keys*, confirmação real por canal TCP (`basic.ack` / `basic.nack`) e **Dead-Letter Queues (DLQ)** nativas. Se um container de worker sofrer crash (*OOMKilled*), o RabbitMQ percebe imediatamente o fechamento do socket TCP e devolve a mensagem para outro worker.
- **Redis (`redis://`):** É um banco em memória ultrarrápido que **emula filas** usando listas (`LPUSH` / `BRPOPLPUSH`) e um conjunto `unacked`. Como o Redis não tem confirmação vinculada à conexão TCP do worker, ele depende de um cronômetro chamado **`visibility_timeout`** (padrão `3600s` = 1 hora): se uma task demorar mais que o `visibility_timeout` para terminar, o Redis acha que o worker morreu e **entrega a mesma task para um segundo worker enquanto o primeiro ainda está rodando**!
- **Arquitetura Ideal no E-commerce LAB:** Usar **RabbitMQ como Message Broker** (garantindo roteamento AMQP, heartbeats TCP e Dead-Letter Exchange) e **Redis como Result Backend e Cache/Lock** (onde o Redis brilha pela velocidade de incrementos atômicos para o Celery `chord`). E, mesmo quando o Redis for usado como broker alternativo, configurar `visibility_timeout` sempre acima do `CELERY_TASK_TIME_LIMIT`.

---

### Etapa 2 — Código de Produção, Armadilhas & Tabela Comparativa

#### Exemplo de Produção: Configuração do Celery 5 com Exchanges, Filas (`critical`, `batch`, `dead_letter`) e Settings Seguros (`config/celery.py` e `config/settings.py`)

```python
# 1. ecommerce-lab/integracao-api/config/celery.py
import os
from celery import Celery
from kombu import Exchange, Queue

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

app = Celery("integracao_api")
app.config_from_object("django.conf:settings", namespace="CELERY")
app.autodiscover_tasks()

# Exchanges duráveis: roteamento principal + Dead-Letter Exchange (DLX) para falhas definitivas
main_exchange = Exchange("armazem.direct", type="direct", durable=True)
dlx_exchange = Exchange("armazem.dlx", type="direct", durable=True)

app.conf.task_queues = (
    # Fila CRITICAL: Exclusiva para operações onde o cliente humano está aguardando (OTP, PIX)
    Queue(
        "critical",
        exchange=main_exchange,
        routing_key="critical",
        durable=True,
        queue_arguments={
            "x-dead-letter-exchange": "armazem.dlx",
            "x-dead-letter-routing-key": "dead_letter",
        },
    ),
    # Fila BATCH: Exclusiva para cargas massivas em background (avaliações, catálogo, relatórios)
    Queue(
        "batch",
        exchange=main_exchange,
        routing_key="batch",
        durable=True,
        queue_arguments={
            "x-dead-letter-exchange": "armazem.dlx",
            "x-dead-letter-routing-key": "dead_letter",
        },
    ),
    # Fila DEAD_LETTER: Retém mensagens que falharam permanentemente para inspeção e replay seguro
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
# 2. ecommerce-lab/integracao-api/config/settings.py (Configuração Celery de Produção)
CELERY_BROKER_URL = env("CELERY_BROKER_URL", default="amqp://guest:guest@rabbitmq:5672//")
# Result Backend no Redis (DB 1 separado do DB 0 de Cache) — obrigatório para Celery Canvas `chord`
CELERY_RESULT_BACKEND = env("CELERY_RESULT_BACKEND", default="redis://redis:6379/1")
CELERY_RESULT_EXPIRES = 3600  # Expira metadados de tasks após 1h para não esgotar a RAM do Redis

# Segurança Estrita de Serialização: Proíbe pickle (evita Remote Code Execution)
CELERY_TASK_SERIALIZER = "json"
CELERY_RESULT_SERIALIZER = "json"
CELERY_ACCEPT_CONTENT = ["json"]

# Resiliência de Execução e Distribuição Justa entre Workers
CELERY_TASK_TRACK_STARTED = True
CELERY_TASK_ACKS_LATE = True
CELERY_TASK_REJECT_ON_WORKER_LOST = True
CELERY_WORKER_PREFETCH_MULTIPLIER = 1  # Impede que 1 worker acumule tasks na memória local
CELERY_TASK_SOFT_TIME_LIMIT = 240      # Lança SoftTimeLimitExceeded em 4 min para cleanup gracioso
CELERY_TASK_TIME_LIMIT = 300           # Hard kill (SIGKILL) em 5 min
CELERY_BROKER_CONNECTION_RETRY_ON_STARTUP = True

# Proteção obrigatória caso Redis seja utilizado como Broker: visibility_timeout > time_limit
CELERY_BROKER_TRANSPORT_OPTIONS = {
    "visibility_timeout": 7200,
}

CELERY_TASK_ROUTES = {
    "integracao.tasks.send_otp_multichannel_task": {"queue": "critical", "routing_key": "critical"},
    "integracao.tasks.import_single_product_reviews_task": {"queue": "batch", "routing_key": "batch"},
    "integracao.tasks.warm_pdp_reviews_cache_callback_task": {"queue": "batch", "routing_key": "batch"},
}
```

<div class="callout-alerta">
<p><strong>Armadilhas de Produção (Pitfalls) — Módulo 6.1:</strong></p>
<ul>
  <li><strong>Pitfall 1 — Duplicação Silenciosa de Tasks Longas por <code>visibility_timeout</code> no Redis:</strong> Quando o Redis é usado como Broker, se você tiver uma task de sincronização que demora 75 minutos e o <code>visibility_timeout</code> estiver no padrão de <code>3600s</code> (60 minutos), exatamente no minuto 60 o Redis reentrega a mensagem para outro worker enquanto o primeiro ainda está gravando no banco! Sempre garanta <code>visibility_timeout &gt; CELERY_TASK_TIME_LIMIT</code>.</li>
  <li><strong>Pitfall 2 — Aceitar serializador <code>pickle</code> (<code>CELERY_ACCEPT_CONTENT = ['pickle', 'json']</code>):</strong> O módulo <code>pickle</code> permite instanciar classes arbitrárias na desserialização. Se um atacante conseguir injetar um payload no Redis/RabbitMQ, ele ganha execução remota de comandos (RCE) em todos os workers. Use exclusivamente <code>["json"]</code>.</li>
  <li><strong>Pitfall 3 — Usar o Redis como Result Backend sem definir <code>CELERY_RESULT_EXPIRES</code>:</strong> A cada task finalizada, o Celery grava o resultado no Redis. Sem expiração explícita (ex.: <code>3600</code> segundos), o Redis acumula milhões de chaves <code>celery-task-meta-*</code> até atingir <code>maxmemory</code> e derrubar o cache da loja.</li>
</ul>
</div>

#### Tabela Comparativa: Redis vs. RabbitMQ na Arquitetura Celery

| Critério Técnico | Redis (`redis://`) | RabbitMQ (`amqp://`) | Papel Recomendado no E-commerce LAB |
| :--- | :--- | :--- | :--- |
| **Mecanismo de Fila e ACK** | Listas em memória + polling de `unacked` via `visibility_timeout` | Protocolo AMQP nativo com `basic.ack`/`basic.nack` por canal TCP | **RabbitMQ** como Message Broker principal das filas `critical` e `batch` |
| **Recuperação de Crash do Worker** | Aguarda o `visibility_timeout` expirar (pode levar minutos/horas) | **Imediata** assim que a conexão TCP/Heartbeat do worker cai | **RabbitMQ** garante reentrega rápida de tasks críticas de OTP |
| **Dead-Letter Queues (DLQ)** | Não suportado nativamente pelo broker | Nativo via `x-dead-letter-exchange` (`armazem.dlx`) | **RabbitMQ** isola mensagens problemáticas na fila `dead_letter` |
| **Coordenação de `chord` (Result Backend)** | **Ultrarrápida ($O(1)$)** usando contadores atômicos em RAM no Redis | Não é um armazenamento chave-valor para contadores de `chord` | **Redis** é obrigatório como `CELERY_RESULT_BACKEND` para usar `chord` |

---

### Etapa 3 — Entrega Contínua no Monorepo (`ecommerce-lab/`)

- **Diretório da Entrega:** `ecommerce-lab/integracao-api/config/celery.py`, `config/settings.py` e `ecommerce-lab/docker-compose.yml`.
- **O que construir:**
  1. Configurar a aplicação Celery em `config/celery.py` com serialização estrita em JSON, `acks_late=True`, `prefetch_multiplier=1` e declaração das filas `critical`, `batch` e `dead_letter`.
  2. Adicionar os containers de workers e o painel **Flower** (`porta 5555`) ao `docker-compose.yml`.

---

<span class="anchor-h2" id="ecom6-mod6-2"></span>
## 2. Módulo 6.2 — Design de Tasks Resilientes, Idempotência e `transaction.on_commit` (`#ecom6-mod6-2`)

### Etapa 1 — Conceito Direto ao Ponto & Problema Real de E-commerce

#### Os 4 Pilares de uma Task Resiliente em Produção
Em sistemas distribuídos reais, redes oscilam, containers sofrem restart durante deploys e provedores externos de WhatsApp/SMS retornam `HTTP 503`. Para que o envio de um código OTP ou o processamento de um pagamento nunca falhe silenciosamente nem duplique envios, toda task Celery deve seguir **4 regras arquiteturais**:

1. **Passar Apenas IDs Primitivos (Nunca Objetos ORM):**
   - Nunca faça `send_otp_task.delay(otp_transaction_obj)`. Além de não ser serializável em JSON puro, o objeto serializado representa o estado do banco *no passado* (no instante do enfileiramento). Se a transação for cancelada ou expirar 2 segundos depois, o worker que recebeu o objeto serializado trabalhará sobre dados obsoletos (*stale state*). Passe apenas `transaction_id: str` e busque o estado fresco no PostgreSQL dentro da task.
2. **Enfileirar Exclusivamente Após `transaction.on_commit`:**
   - Como vimos no Módulo 5.2, chamar `send_otp_task.delay(str(tx.id))` dentro de um bloco `with transaction.atomic():` envia a mensagem ao RabbitMQ/Redis **antes** do `COMMIT` da transação no PostgreSQL. Como o broker entrega a mensagem ao worker em `< 2ms`, o worker executa `OtpTransaction.objects.get(id=transaction_id)` antes da linha existir para outras conexões, quebrando com `DoesNotExist`!
   - Usar `transaction.on_commit(lambda: send_otp_task.delay(str(tx.id)))` garante que a mensagem só seja publicada no broker **depois** que o dado estiver 100% persistido no disco do PostgreSQL.
3. **Ativar `acks_late=True` + `reject_on_worker_lost=True` com Idempotência Estrita:**
   - Com `acks_late=True`, o worker só confirma (`ACK`) a remoção da mensagem da fila após terminar a execução. Se o container do worker morrer no meio da execução, o broker reentrega a mensagem para outro worker (**entrega *At-Least-Once***).
   - Para que uma reentrega nunca envie 2 códigos OTP diferentes ou cobre o cartão do cliente 2 vezes, a task deve ser **idempotente**: antes de agir, ela verifica sob lock (`select_for_update`) se `tx.status in ("SENT", "VALIDATED", "EXPIRED")` e envia uma **`Idempotency-Key`** determinística (`otp-send:{tx.id}:{channel}`) no header HTTP para o provedor externo.
4. **Retries com Backoff Exponencial e Fallback Automático Multicanal (`whatsapp` $\rightarrow$ `sms` $\rightarrow$ `email`):**
   - Se o provedor de **WhatsApp** der timeout ou retornar erro `5xx`, o cliente não pode ficar bloqueado sem conseguir entrar na loja! Na falha transitória, a task atualiza o canal ativo da transação para o próximo canal da cadeia de contingência (**WhatsApp $\rightarrow$ SMS $\rightarrow$ E-mail**) e agenda a retentativa com backoff exponencial.

---

### Etapa 2 — Código de Produção, Armadilhas & Tabela Comparativa

#### Exemplo de Produção: Task Crítica de OTP Multicanal Idempotente com Fallback e Disparo via `transaction.on_commit` (`integracao/tasks.py`)

```python
# ecommerce-lab/integracao-api/integracao/tasks.py
import logging
from celery import shared_task
from celery.exceptions import MaxRetriesExceededError, SoftTimeLimitExceeded
from django.core.cache import cache
from django.db import transaction
import httpx

from .models import OtpTransaction

logger = logging.getLogger("integracao.tasks")

# Cadeia oficial de contingência (Fallback Multicanal)
OTP_CHANNEL_FALLBACK_ORDER: dict[str, str | None] = {
    "whatsapp": "sms",
    "sms": "email",
    "email": None,
}


class TransientProviderError(Exception):
    """Exceção lançada quando o provedor de WhatsApp/SMS/E-mail retorna 5xx, 429 ou Timeout."""


def send_otp_to_external_gateway(
    channel: str,
    destination: str,
    code: str,
    idempotency_key: str,
) -> dict:
    """
    Dispara o código OTP no provedor externo enviando Idempotency-Key no cabeçalho HTTP.
    """
    try:
        with httpx.Client(timeout=httpx.Timeout(3.0, connect=1.0)) as client:
            response = client.post(
                f"https://messaging.armazem.internal/v1/channels/{channel}/send",
                headers={"Idempotency-Key": idempotency_key},
                json={"destination": destination, "code": code},
            )
    except (httpx.TimeoutException, httpx.NetworkError) as exc:
        raise TransientProviderError(f"Timeout ou erro de rede no provedor {channel}: {exc}") from exc

    if response.status_code in (408, 429, 500, 502, 503, 504):
        raise TransientProviderError(
            f"Provedor {channel} indisponível (HTTP {response.status_code})"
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
    Task da fila `critical`:
    - Recebe apenas o UUID/str da transação (`transaction_id`).
    - Verifica idempotência em transação curta (NÃO segura lock do Postgres durante o I/O HTTP!).
    - Em caso de timeout ou erro 5xx no canal primário (WhatsApp), faz fallback automático
      para SMS e depois E-mail com backoff exponencial.
    """
    redis_key = f"otp:code:v1:{transaction_id}"

    # Fase 1: Transação curta de leitura e guarda de idempotência (< 2ms no PostgreSQL)
    with transaction.atomic():
        try:
            tx = OtpTransaction.objects.select_for_update(of=("self",)).get(id=transaction_id)
        except OtpTransaction.DoesNotExist:
            logger.error("otp_task_tx_missing tx_id=%s", transaction_id)
            return {"status": "ABORTED_NOT_FOUND", "transaction_id": transaction_id}

        # GUARDA DE IDEMPOTÊNCIA: Se o broker reentregou uma task já concluída, sai imediatamente!
        if tx.status in ("SENT", "VALIDATED", "EXPIRED"):
            logger.info("otp_task_idempotent_skip tx_id=%s status=%s", transaction_id, tx.status)
            return {"status": "SKIPPED_IDEMPOTENT", "current_status": tx.status}

        otp_code = cache.get(redis_key)
        if not otp_code:
            tx.status = "EXPIRED"
            tx.save(update_fields=["status"])
            return {"status": "ABORTED_CODE_EXPIRED", "transaction_id": transaction_id}

        current_channel = tx.channel
        destination = tx.identifier

    # Fase 2: Chamada HTTP externa FORA do bloco transaction.atomic()!
    # Nunca segure um row lock ou conexão do PostgreSQL aberta enquanto aguarda rede externa!
    idempotency_key = f"otp:{transaction_id}:{current_channel}"

    try:
        send_otp_to_external_gateway(
            channel=current_channel,
            destination=destination,
            code=str(otp_code),
            idempotency_key=idempotency_key,
        )

        # Fase 3: Transação curta de confirmação (< 2ms)
        with transaction.atomic():
            tx = OtpTransaction.objects.select_for_update(of=("self",)).get(id=transaction_id)
            if tx.status == "PENDING":
                tx.status = "SENT"
                tx.save(update_fields=["status"])

        logger.info("otp_delivered tx_id=%s channel=%s", transaction_id, current_channel)
        return {"status": "SENT", "channel": current_channel, "transaction_id": transaction_id}

    except (TransientProviderError, SoftTimeLimitExceeded) as exc:
        fallback_channel = OTP_CHANNEL_FALLBACK_ORDER.get(current_channel)
        if fallback_channel is not None:
            OtpTransaction.objects.filter(id=transaction_id, status="PENDING").update(
                channel=fallback_channel
            )
            logger.warning(
                "otp_fallback_triggered tx_id=%s from=%s to=%s attempt=%d err=%s",
                transaction_id,
                current_channel,
                fallback_channel,
                self.request.retries + 1,
                exc,
            )

        backoff_seconds = 2 ** self.request.retries  # 1s, 2s, 4s
        try:
            raise self.retry(exc=exc, countdown=backoff_seconds)
        except MaxRetriesExceededError:
            OtpTransaction.objects.filter(id=transaction_id, status="PENDING").update(
                status="EXPIRED"
            )
            logger.error("otp_delivery_exhausted tx_id=%s", transaction_id)
            raise
```

```python
# Integração na camada de serviço do Django (integracao/services.py) usando transaction.on_commit:
def request_otp_async_workflow(identifier: str, channel: str) -> OtpTransaction:
    return generate_and_store_otp(
        identifier=identifier,
        channel=channel,
        # CRÍTICO: A task só é enviada ao RabbitMQ APÓS o commit da OtpTransaction no PostgreSQL!
        on_commit_callback=lambda tx_id, _code: send_otp_multichannel_task.delay(tx_id),
    )
```

<div class="callout-alerta">
<p><strong>Armadilhas de Produção (Pitfalls) — Módulo 6.2:</strong></p>
<ul>
  <li><strong>Pitfall 1 — Manter <code>with transaction.atomic():</code> e <code>select_for_update()</code> abertos durante a chamada HTTP externa dentro da Task:</strong> Se você abrir a transação no início da task e chamar <code>httpx.post()</code> dentro dela, cada timeout de 3 segundos no provedor de WhatsApp segurará uma conexão e um lock no PostgreSQL por 3 segundos inteiros, causando esgotamento do pool de banco. Separe sempre em: (1) transação rápida de leitura/guarda, (2) I/O de rede externo fora da transação, e (3) transação rápida de atualização de status.</li>
  <li><strong>Pitfall 2 — Disparar <code>.delay(tx.id)</code> antes do fim do bloco <code>transaction.atomic()</code> sem <code>transaction.on_commit</code>:</strong> É a condição de corrida mais comum entre Django e Celery. O worker na fila <code>critical</code> consome a mensagem em 1ms, antes do PostgreSQL finalizar o commit da view HTTP, resultando em <code>OtpTransaction.DoesNotExist</code> intermitente em produção.</li>
  <li><strong>Pitfall 3 — Ativar <code>acks_late=True</code> sem guarda de idempotência:</strong> Se o worker enviar o WhatsApp e sofrer crash 1ms antes de enviar o <code>ACK</code> ao RabbitMQ, a mensagem voltará para a fila. Sem a verificação <code>if tx.status in ("SENT", "VALIDATED"): return</code> e sem <code>Idempotency-Key</code>, o cliente receberá mensagens duplicadas.</li>
</ul>
</div>

#### Tabela Comparativa: Configurações de Resiliência de Tasks no Celery 5

| Parâmetro de `@shared_task` | Comportamento Padrão (Perigoso) | Configuração de Produção Recomendada | Qual Problema Real Resolve |
| :--- | :--- | :--- | :--- |
| **`acks_late`** | `False` (dá ACK antes de executar a task) | **`True`** (dá ACK somente após o término com sucesso) | Impede perda silenciosa de OTP/pedido se o worker sofrer restart ou deploy |
| **`reject_on_worker_lost`** | `False` | **`True`** (reenfileira se o processo worker morrer abruptamente) | Garante reentrega quando o processo filho sofre `SIGKILL` / *OOMKilled* |
| **`autoretry_for` / `self.retry`** | Sem retry automático | Exceções transitórias específicas (`TransientProviderError`) + backoff | Recupera falhas momentâneas de rede (502/503/504) e aciona fallback de canal |
| **`soft_time_limit` / `time_limit`** | Infinito (worker pode travar para sempre) | `soft_time_limit=15, time_limit=20` (para OTP) ou `240/300` (para batch) | Impede que conexões zumbis sequestrem processos workers indefinidamente |

---

### Etapa 3 — Entrega Contínua no Monorepo (`ecommerce-lab/integracao-api/`)

- **Diretório da Entrega:** `ecommerce-lab/integracao-api/integracao/tasks.py` e atualização de `integracao/services.py`.
- **O que construir:**
  1. Implementar `send_otp_multichannel_task` na fila `critical` com guarda de idempotência, retry exponencial e cadeia de fallback automático (`whatsapp` $\rightarrow$ `sms` $\rightarrow$ `email`).
  2. Conectar a View `POST /integracao/otp/request` ao disparo assíncrono via `transaction.on_commit`.

---

<span class="anchor-h2" id="ecom6-mod6-3"></span>
## 3. Módulo 6.3 — Roteamento de Filas (`critical` vs. `batch`), Celery Canvas (`chord`) e Flower (`#ecom6-mod6-3`)

### Etapa 1 — Conceito Direto ao Ponto & Problema Real de E-commerce

#### O Problema Real: "Head-of-Line Blocking" (Quando um Lote de Catálogo Derruba o Login da Loja)
Imagine o que acontece em um e-commerce que utiliza apenas a fila padrão (`celery`) para todas as tasks:
- Às 14:00, uma rotina de integração dispara a importação de avaliações e atualização de preços de **50.000 produtos** da loja, enfileirando 50.000 mensagens na fila única.
- Às 14:01, um cliente no checkout clica em *"Receber código OTP por WhatsApp"* para finalizar sua compra.
- A task de OTP entra na posição **50.001** da fila! Ela só será processada 25 minutos depois — quando o código OTP de 5 minutos já expirou no Redis e o cliente já desistiu da compra!

**A Solução Arquitetural: Isolamento Físico de Filas por Prioridade de Negócio (`critical` vs. `batch`)**
- **Fila `critical` (Workers dedicados `--queues=critical --concurrency=4`):** Processa exclusivamente tarefas curtas e urgentes onde um humano está aguardando na tela (envio de OTP, confirmação instantânea de PIX). Mesmo que existam 1 milhão de tarefas de catálogo rodando na loja, a fila `critical` continua com **zero fila de espera** e latência sub-100ms!
- **Fila `batch` (Workers dedicados `--queues=batch --concurrency=2 --prefetch-multiplier=1 -Ofair`):** Processa importações massivas de avaliações, sincronizações de ERP e geração de relatórios sem jamais competir por CPU ou threads com o login do cliente.

#### Orquestração Paralela com Celery Canvas (`chain`, `group` e `chord`) + Aquecimento Proativo do Cache SSR (ADR 016)
Para importar avaliações de centenas de produtos vindas de provedores externos (como Trustvox ou Play Store) e preparar o cache Redis usado pelo SSR da PDP (**ADR 016**), o Celery oferece três primitivas de composição (**Canvas**):
1. **`chain(t1.s(), t2.s())`:** Executa `t1` e passa seu resultado como primeiro argumento para `t2` em sequência.
2. **`group(t.s(pid) for pid in product_ids)`:** Dispara todas as tasks em paralelo entre os workers da fila `batch`.
3. **`chord(header_group, body_callback.s())` (Padrão *MapReduce* Distribuído):**
   - **Fase Map (`header_group`):** Executa em paralelo a importação e o `UPSERT` idempotente (`bulk_create(..., update_conflicts=True)`) das avaliações de cada produto no PostgreSQL;
   - **Barreira de Sincronização no Redis:** À medida que cada produto termina, o Redis Result Backend incrementa atomicamente o contador do `chord`;
   - **Fase Reduce (`body_callback`):** No exato instante em que o último produto do grupo termina, o Celery dispara automaticamente a task de callback `warm_pdp_reviews_cache_callback_task`, que recebe a lista de resultados, recalcula as médias e executa um `cache.set_many(...)` aquecendo o Redis para que o SSR da PDP encontre todas as páginas em **Cache Hit**!

---

### Etapa 2 — Código de Produção, Armadilhas & Tabela Comparativa

#### Exemplo de Produção: Pipeline `chord` de Importação Paralela de Avaliações com Upsert Idempotente e Aquecimento do Cache Redis (`integracao/workflows.py`)

```python
# ecommerce-lab/integracao-api/integracao/workflows.py
from datetime import datetime, timezone as dt_timezone
import logging
from celery import chord, group, shared_task
from django.core.cache import cache
from django.db import transaction

from .models import Product, ProductReview
from .selectors import fetch_product_reviews_summary_and_queryset
from .serializers import ProductReviewOutputSerializer
from .services import REVIEWS_CACHE_TTL_SEC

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
    # CRÍTICO: Em um chord, as tasks do header NUNCA podem ter ignore_result=True!
    ignore_result=False,
)
def import_single_product_reviews_task(
    self, product_external_id: str, external_reviews_payload: list[dict]
) -> dict:
    """
    Task de Header do Chord (Fase Map na fila `batch`):
    - Importa avaliações de 1 produto em paralelo.
    - Executa UPSERT nativo no PostgreSQL (`bulk_create(..., update_conflicts=True)`),
      garantindo 100% de idempotência caso a task rode 2 vezes pelo broker.
    """
    try:
        product = Product.objects.only("id", "external_id").get(external_id=product_external_id)
    except Product.DoesNotExist:
        # Retorna status controlado em vez de quebrar o chord inteiro por 1 produto ausente
        return {"product_id": product_external_id, "upserted": 0, "status": "SKIPPED_NOT_FOUND"}

    review_instances = [
        ProductReview(
            product_id=product.id,
            external_review_id=str(item["external_review_id"]),
            author_name=str(item.get("author_name") or "Cliente Armazém")[:120],
            rating=max(1, min(5, int(item.get("rating", 5)))),
            title=str(item.get("title") or "")[:160],
            comment=str(item.get("comment") or ""),
            is_approved=bool(item.get("is_approved", True)),
            created_at=item.get("created_at") or datetime.now(dt_timezone.utc),
        )
        for item in external_reviews_payload
        if item.get("external_review_id")
    ]

    if review_instances:
        with transaction.atomic():
            # PostgreSQL ON CONFLICT (external_review_id) DO UPDATE: zero duplicatas!
            ProductReview.objects.bulk_create(
                review_instances,
                update_conflicts=True,
                unique_fields=["external_review_id"],
                update_fields=["author_name", "rating", "title", "comment", "is_approved"],
            )

    return {
        "product_id": product_external_id,
        "upserted": len(review_instances),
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
    Task de Callback do Chord (Fase Reduce na fila `batch`):
    - Disparada automaticamente somente quando 100% das tasks paralelas do header terminam.
    - Calcula o resumo atualizado (Zero N+1) de cada produto sincronizado e aquece o Redis
      em lote via `cache.set_many` (MSET pipeline) conforme o ADR 016.
    """
    updated_product_ids = [
        item["product_id"]
        for item in (header_results or [])
        if isinstance(item, dict) and item.get("status") == "OK"
    ]

    warmed_cache_entries: dict[str, dict] = {}
    for ext_id in updated_product_ids:
        try:
            product, reviews_qs = fetch_product_reviews_summary_and_queryset(ext_id)
            page_1_reviews = list(reviews_qs[:10])
            serialized_page_1 = ProductReviewOutputSerializer(page_1_reviews, many=True).data

            cache_key = f"reviews:v1:{ext_id}:page:1"
            warmed_cache_entries[cache_key] = {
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
                "results": serialized_page_1,
            }
        except Product.DoesNotExist:
            continue

    if warmed_cache_entries:
        cache.set_many(warmed_cache_entries, timeout=REVIEWS_CACHE_TTL_SEC)

    total_reviews = sum(
        int(item.get("upserted", 0)) for item in (header_results or []) if isinstance(item, dict)
    )
    logger.info(
        "reviews_chord_cache_warmed products=%d reviews_upserted=%d",
        len(warmed_cache_entries),
        total_reviews,
    )
    return {
        "products_warmed": len(warmed_cache_entries),
        "total_reviews_upserted": total_reviews,
    }


def trigger_reviews_import_chord_workflow(reviews_by_product: dict[str, list[dict]]):
    """
    Monta e despacha o workflow Celery Canvas `chord(group(...), callback.s())`.
    """
    header_group = group(
        import_single_product_reviews_task.s(product_id, raw_list)
        for product_id, raw_list in reviews_by_product.items()
    )
    callback = warm_pdp_reviews_cache_callback_task.s()
    return chord(header_group)(callback)
```

<div class="callout-alerta">
<p><strong>Armadilhas de Produção (Pitfalls) — Módulo 6.3:</strong></p>
<ul>
  <li><strong>Pitfall 1 — Chamar <code>subtask.delay().get()</code> de forma síncrona dentro de outra Task (Deadlock do Pool de Workers):</strong> Se você tiver 2 processos workers na fila <code>batch</code> e 2 tasks pai chamarem <code>.get()</code> esperando por tasks filhas na mesma fila, os 2 únicos workers ficam bloqueados aguardando subtasks que nunca poderão ser consumidas — travando a fila para sempre! O Celery proíbe isso lançando <code>RuntimeError: Never call result.get() within a task!</code>. Use sempre <code>chain</code> ou <code>chord</code>.</li>
  <li><strong>Pitfall 2 — Deixar <code>ignore_result=True</code> nas tasks do header de um <code>chord</code>:</strong> A barreira de sincronização do <code>chord</code> funciona contando os resultados gravados no Redis Result Backend. Se qualquer task dentro do <code>group</code> do header tiver <code>ignore_result=True</code>, o contador nunca atinge 100% e o callback de aquecimento de cache <strong>jamais é executado</strong>.</li>
  <li><strong>Pitfall 3 — Deixar <code>worker_prefetch_multiplier=4</code> (padrão do Celery) em filas com tasks de duração variável:</strong> Com prefetch 4, um único worker puxa 4 importações pesadas de uma vez para sua memória local, enquanto outros workers do cluster ficam ociosos esperando trabalho. Em filas <code>batch</code>, configure sempre <code>--prefetch-multiplier=1 -Ofair</code>.</li>
</ul>
</div>

#### Tabela Comparativa: Primitivas de Workflow do Celery Canvas e Concorrência de Workers

| Primitiva / Configuração | Semântica de Execução | Dependência de Result Backend | Caso de Uso Real em `integracao-api/` |
| :--- | :--- | :--- | :--- |
| **`task.s()` vs. `task.si()`** | `.s()` recebe o retorno da task anterior no `chain`; `.si()` é imutável (ignora retorno anterior) | Não | Encadear passos que dependem (ou não) do output anterior |
| **`chain(t1.s(), t2.s())`** | Sequencial ($t_1 \rightarrow t_2$) | Não (o worker de $t_1$ publica $t_2$ direto no broker) | Baixar arquivo fiscal do ERP $\rightarrow$ Validar schema $\rightarrow$ Gravar no banco |
| **`group(t.s(x) for x in list)`** | **Paralelo** ($t_1 \parallel t_2 \parallel t_N$) sem callback final | Opcional (apenas se alguém consultar o `GroupResult`) | Disparar notificações push independentes para 500 clientes |
| **`chord(group(...), callback.s())`** | **MapReduce** (Paralelo no header + Barreira + Callback único no fim) | **Obrigatório (Redis Result Backend)** | Importar avaliações de 200 produtos em paralelo e aquecer o Redis no callback (**ADR 016**) |
| **Workers `prefork` vs. `gevent`** | `prefork` = múltiplos processos (CPU + I/O seguro); `gevent` = greenlets em 1 processo | Independente | `prefork` com `-c 4` na fila `critical` e `-c 2 --prefetch-multiplier=1` na fila `batch` |

---

### Etapa 3 — Entrega Contínua no Monorepo (`ecommerce-lab/`)

- **Diretório da Entrega:** `ecommerce-lab/integracao-api/integracao/workflows.py` e atualização do `ecommerce-lab/docker-compose.yml`.
- **O que construir:**
  1. Implementar o workflow `chord` (`import_single_product_reviews_task` + `warm_pdp_reviews_cache_callback_task`) na fila `batch`.
  2. Separar os serviços `celery-worker-critical`, `celery-worker-batch` e `flower` no `docker-compose.yml`.

---

<span class="anchor-h2" id="ecom6-lab"></span>
## 4. Projeto Prático 6: Pipeline Assíncrono de OTP Multicanal e Importação de Avaliações (`#ecom6-lab`)

### 4.1 Objetivo e Contexto de Engenharia
Integrar **Celery 5 + RabbitMQ + Redis Result Backend + Flower** ao Projeto 5 (Django/DRF), isolando fisicamente o processamento em duas filas dedicadas (`critical` e `batch`) e comprovando a resiliência, idempotência e aquecimento de cache por meio de testes automatizados.

### 4.2 Os 2 Requisitos Obrigatórios de Aceite (Definition of Done)
1. **Requisito 1 — Fila `critical` (Pipeline de OTP Multicanal Pós-Commit):** Ao solicitar um código OTP no endpoint `POST /integracao/otp/request`, publicar a task `send_otp_multichannel_task` somente após `transaction.on_commit`. A task deve enviar o código via provedor primário (**WhatsApp**) de forma idempotente e, em caso de timeout ou erro `5xx`, executar retry com backoff exponencial acionando fallback automático para **SMS** e **E-mail**.
2. **Requisito 2 — Fila `batch` (Pipeline `chord` de Importação de Avaliações + Cache Warming ADR 016):** Criar um workflow com Celery `chord` que processa em paralelo as avaliações de múltiplos produtos vindas de provedor externo (ex.: Trustvox / Play Store), atualiza o PostgreSQL de forma idempotente (`ON CONFLICT DO UPDATE`) e, no callback final, aquece o cache do Redis (`reviews:v1:<product_id>:page:1`) consumido pelo SSR da PDP.

### 4.3 Arquitetura de Serviços no `docker-compose.yml` e Arquivos do Projeto Prático 6

```yaml
# ecommerce-lab/docker-compose.yml (Adição dos Workers Isolados e Flower no Projeto Prático 6)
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

### 4.4 Suíte Completa de Testes Automatizados (`tests/test_projeto_pratico_06.py`)

```python
# ecommerce-lab/integracao-api/tests/test_projeto_pratico_06.py
from django.core.cache import cache
import pytest
from rest_framework.test import APIClient

from integracao.models import OtpTransaction, ProductReview
from integracao.tasks import TransientProviderError, send_otp_multichannel_task
from integracao.workflows import (
    import_single_product_reviews_task,
    warm_pdp_reviews_cache_callback_task,
)
from .test_projeto_pratico_05 import ProductFactory


@pytest.fixture(autouse=True)
def clean_redis():
    cache.clear()
    yield
    cache.clear()


@pytest.mark.django_db
def test_otp_critical_task_falls_back_from_whatsapp_to_sms_and_guarantees_idempotency(monkeypatch):
    """
    Valida o Requisito 1 do Projeto Prático 6:
    - 1ª execução no canal primário ('whatsapp') sofre erro 503 e muda canal para fallback ('sms').
    - 2ª execução (retry) envia com sucesso via 'sms' e marca transação como 'SENT'.
    - 3ª execução (simulando reentrega at-least-once do broker) é ignorada por idempotência!
    """
    tx = OtpTransaction.objects.create(
        identifier="86999887766",
        channel="whatsapp",
        status="PENDING",
    )
    cache.set(f"otp:code:v1:{tx.id}", "123456", timeout=300)

    provider_attempts: list[tuple[str, str]] = []

    def mock_external_gateway(channel: str, destination: str, code: str, idempotency_key: str):
        provider_attempts.append((channel, idempotency_key))
        if channel == "whatsapp":
            raise TransientProviderError("WhatsApp Gateway HTTP 503 Service Unavailable")
        return {"status": "delivered", "channel": channel}

    monkeypatch.setattr("integracao.tasks.send_otp_to_external_gateway", mock_external_gateway)

    # Tentativa 1: Falha no WhatsApp, aciona fallback para SMS e levanta Retry
    with pytest.raises(Exception):
        send_otp_multichannel_task.apply(args=[str(tx.id)], throw=True)

    tx.refresh_from_db()
    assert tx.channel == "sms"
    assert tx.status == "PENDING"

    # Tentativa 2 (Retry): Envia pelo canal de fallback 'sms' e grava status='SENT'
    result_retry = send_otp_multichannel_task.apply(args=[str(tx.id)]).get()
    assert result_retry["status"] == "SENT"
    assert result_retry["channel"] == "sms"

    tx.refresh_from_db()
    assert tx.status == "SENT"

    # Tentativa 3 (Reentrega duplicada at-least-once): Guarda de idempotência impede reenvio!
    result_duplicate = send_otp_multichannel_task.apply(args=[str(tx.id)]).get()
    assert result_duplicate["status"] == "SKIPPED_IDEMPOTENT"
    assert len(provider_attempts) == 2  # Nenhuma chamada extra foi feita ao gateway externo!


@pytest.mark.django_db
def test_batch_chord_workflow_upserts_reviews_idempotently_and_warms_pdp_cache(
    django_assert_num_queries,
):
    """
    Valida o Requisito 2 do Projeto Prático 6:
    - Processa avaliações de múltiplos produtos para a fila `batch`.
    - Garante idempotência (ON CONFLICT DO UPDATE) se o mesmo lote rodar duas vezes.
    - No callback final do chord, aquece o cache do Redis usado pelo SSR da PDP (ADR 016),
      fazendo com que a chamada GET /integracao/avaliacoes/<id> execute ZERO queries no PostgreSQL!
    """
    prod_tv = ProductFactory(external_id="prod-tv-50")
    prod_fogao = ProductFactory(external_id="prod-fogao-5b")

    tv_reviews_payload = [
        {"external_review_id": "tvx-01", "author_name": "Carlos", "rating": 5, "comment": "Imagem 4K perfeita"},
        {"external_review_id": "tvx-02", "author_name": "Fernanda", "rating": 4, "comment": "Som muito bom"},
    ]
    fogao_reviews_payload = [
        {"external_review_id": "tvx-03", "author_name": "Roberto", "rating": 5, "comment": "Chama forte e rápido"},
    ]

    # Fase Map: Executa header tasks (e repete prod_tv 2x para provar idempotência do upsert)
    res_tv_1 = import_single_product_reviews_task(prod_tv.external_id, tv_reviews_payload)
    res_tv_dup = import_single_product_reviews_task(prod_tv.external_id, tv_reviews_payload)
    res_fogao = import_single_product_reviews_task(prod_fogao.external_id, fogao_reviews_payload)

    assert ProductReview.objects.filter(product=prod_tv).count() == 2
    assert ProductReview.objects.filter(product=prod_fogao).count() == 1

    # Fase Reduce (Callback do Chord): Aquece o cache do Redis para todos os produtos do grupo
    callback_summary = warm_pdp_reviews_cache_callback_task([res_tv_dup, res_fogao])
    assert callback_summary["products_warmed"] == 2
    assert callback_summary["total_reviews_upserted"] == 3

    # Verifica que o endpoint GET /integracao/avaliacoes/prod-tv-50 responde em Cache Hit com 0 queries SQL!
    api_client = APIClient()
    with django_assert_num_queries(0):
        response = api_client.get(f"/integracao/avaliacoes/{prod_tv.external_id}")

    assert response.status_code == 200
    body = response.json()
    assert body["cache_hit"] is True
    assert body["average_rating"] == 4.5
    assert body["total_reviews"] == 2
```

<div class="callout-dica">
<p><strong>Checklist de Code Review do Projeto Prático 6:</strong></p>
<ol>
  <li><strong>Inspeção no Flower (<code>http://localhost:5555</code>):</strong> Suba os containers com <code>docker compose up -d</code> e verifique na aba <em>Workers</em> do Flower que <code>worker-critical</code> escuta exclusivamente a fila <code>critical</code> e <code>worker-batch</code> escuta exclusivamente a fila <code>batch</code>.</li>
  <li><strong>Teste de Isolamento de Filas:</strong> Enfileire 100 tasks na fila <code>batch</code> e, simultaneamente, dispare <code>POST /integracao/otp/request</code>. Confirme nos logs do <code>worker-critical</code> que o OTP é processado imediatamente sem esperar o término do lote da fila <code>batch</code>.</li>
  <li><strong>Prova de Idempotência e Cache Warming:</strong> Execute <code>pytest tests/test_projeto_pratico_06.py -v</code> e confirme que o callback do <code>chord</code> popula o Redis de forma que a leitura seguinte da PDP ocorre com <code>0</code> queries no PostgreSQL.</li>
</ol>
</div>

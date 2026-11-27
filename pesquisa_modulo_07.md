# Dossiê de Pesquisa Oficial — Módulo 7 (Trilha 7): Schedule — Tarefas Periódicas e Agendadas com Celery Beat, `django-celery-beat` e Distributed Lock no Redis

> **Escopo do Documento:** Pesquisa aprofundada de documentação oficial, assinaturas de API, arquitetura de agendamento distribuído, padrões de código de produção e armadilhas (*pitfalls*) para os **Módulos 7.1, 7.2, 7.3** e o **Projeto Prático 7 (Motor de Rotinas Agendadas do E-commerce — Celery Beat + `django-celery-beat` + Redis Distributed Lock)**.
> **Destinatário:** Antigravity Professor (insumo técnico para aula e construção contínua no monorepo `ecommerce-lab/integracao-api/` e `ecommerce-lab/docker-compose.yml`).

---

## 1. Referências de Documentação Oficial Validadas

| Tecnologia / Padrão | Tópico Oficial | URL de Referência |
| :--- | :--- | :--- |
| **Celery 5.4+ Docs** | Periodic Tasks (`beat_schedule`, `crontab`, `solar`, `expires`, Timezones) | `https://docs.celeryq.dev/en/stable/userguide/periodic-tasks.html` |
| **django-celery-beat** | `DatabaseScheduler`, `PeriodicTask`, `CrontabSchedule`, `IntervalSchedule` & Django Admin | `https://django-celery-beat.readthedocs.io/en/latest/` |
| **redis-py / django-redis** | Distributed Locks (`cache.lock`, Lua atomic release, `blocking=False`, `LockError`) | `https://redis.readthedocs.io/en/stable/lock.html` |
| **Redis Official Docs** | Distributed Locks Pattern & Atomic Token Verification | `https://redis.io/docs/latest/develop/use/patterns/distributed-locks/` |

---

## 2. Módulo 7.1 — Fundamentos de Agendamento Distribuído

### 2.1 Comparativo Arquitetural: `cron` do SO vs. `APScheduler` vs. `Celery Beat`

| Critério | `cron` do Sistema Operacional | `APScheduler` (In-Process) | `Celery Beat` + `django-celery-beat` |
| :--- | :--- | :--- | :--- |
| **Onde o Job Executa?** | Na própria máquina onde o daemon `crond` roda (acoplado a 1 host físico/VM) | Dentro do mesmo processo Python da aplicação web (ex.: dentro dos workers Gunicorn/Uvicorn) | **Separação total entre Agendador e Executor:** O Beat apenas publica uma mensagem pequena no Broker; qualquer Celery Worker do cluster executa |
| **Comportamento com Múltiplos Containers Web** | Se instalado dentro do container da API com 4 réplicas, roda 4 vezes simultaneamente | Se iniciado no `AppConfig.ready()` de 4 workers Gunicorn, **dispara 4 vezes a mesma tarefa** e consome CPU/RAM do processo que atende HTTP | O serviço `beat` roda em **1 container dedicado (`replicas: 1`)** com consumo mínimo de RAM (~45MB), enquanto os workers escalam horizontalmente |
| **Retentativas, Filas e Observabilidade** | Sem retry nativo, sem roteamento de fila e logs presos em `/var/log/syslog` | Sem persistência de fila externa caso o processo sofra crash no meio do job | Herda 100% do Celery: `autoretry_for`, `acks_late`, roteamento para fila `batch`, `expires` e visibilidade em tempo real no **Flower** e no **Django Admin** |

### 2.2 Como o Celery Beat Funciona Internamente e Por Que Deve Ser Singleton
1. O loop interno do **Celery Beat** acorda a cada `max_interval` segundos (ou no exato próximo `remaining_estimate` calculado das entradas do schedule), verifica quais tarefas venceram (`is_due()`) e executa `apply_async()` publicando o payload JSON no Broker (RabbitMQ/Redis).
2. **Por que nunca rodar 2 instâncias de `celery beat` ao mesmo tempo sem coordenação:**
   - Cada instância do Beat avalia o relógio independentemente. Se houver 2 containers `beat` ativos às `03:00:00`, **ambos** publicarão a mensagem da task na fila `batch` no mesmo milissegundo.
   - Dois Celery Workers diferentes pegarão as duas mensagens e executarão o mesmo job concorrentemente.
   - **Defesa em Profundidade (Defense-in-Depth):**
     - **Camada 1 (Infraestrutura):** Configurar o serviço `celery-beat` como instância única (`deploy.replicas: 1`) no `docker-compose.yml` / Kubernetes Deployment (com `strategy.type: Recreate` para não ter 2 pods durante rollout);
     - **Camada 2 (Aplicação — Módulo 7.3):** Proteger o corpo da task com um **Distributed Lock no Redis (`cache.lock`)** para que, mesmo se alguém disparar a task manualmente no Django Admin enquanto o job automático está rodando, a segunda execução aborte limpa e imediatamente.

---

## 3. Módulo 7.2 — Crontabs, Intervalos, Timezones e `django-celery-beat`

### 3.1 Fundamento Técnico: Agendamento Estático vs. Dinâmico (`DatabaseScheduler`) e Timezones (`America/Sao_Paulo` vs. `UTC`)
No varejo brasileiro (Armazém Paraíba), janelas de manutenção noturna (ex.: expirar cupons vencidos à meia-noite ou consolidar relatórios às `03:00` da madrugada) dependem estritamente do fuso horário comercial **`America/Sao_Paulo` (`UTC-3`)**:
- Se `CELERY_TIMEZONE` não estiver alinhado com `TIME_ZONE = "America/Sao_Paulo"`, um job configurado para `crontab(hour=3, minute=0)` rodará às `03:00 UTC` (**meia-noite `00:00` no Brasil**, bem no pico de encerramento de promoções noturnas!).
- Com `django-celery-beat` (`CELERY_BEAT_SCHEDULER = "django_celery_beat.schedulers:DatabaseScheduler"`):
  - As entradas definidas estaticamente em `CELERY_BEAT_SCHEDULE` no código servem como *seed/bootstrap* inicial;
  - As tabelas `django_celery_beat_periodictask`, `crontabschedule` e `intervalschedule` no PostgreSQL permitem que a operação **crie, pause (`enabled=False`), altere o crontab ou dispare via botão "Run Selected Tasks" direto pelo Django Admin sem precisar fazer rebuild de imagem Docker ou redeploy**.
  - Sempre que um registro `PeriodicTask` é salvo no Admin, um signal do `django-celery-beat` atualiza o timestamp na tabela singleton `PeriodicTasks`, fazendo o processo `beat` recarregar o cronograma do banco no ciclo seguinte (em `< 5 segundos`).

### 3.2 Código de Produção — Configuração de Timezones, `CELERY_BEAT_SCHEDULE` e Bootstrap Idempotente no Banco (`config/settings/base.py` e `integracao/schedules.py`)

```python
# integracao-api/config/settings/base.py (Seção Timezone & Celery Beat)
from celery.schedules import crontab

TIME_ZONE = "America/Sao_Paulo"
USE_TZ = True

# Alinhamento estrito entre Django e Celery Beat:
# Armazena timestamps internamente em UTC, mas interpreta os crontabs no fuso de São Paulo/Teresina (UTC-3)
CELERY_ENABLE_UTC = True
CELERY_TIMEZONE = "America/Sao_Paulo"
DJANGO_CELERY_BEAT_TZ_AWARE = True

# Usa o DatabaseScheduler do django-celery-beat para gestão dinâmica via Django Admin sem redeploy
CELERY_BEAT_SCHEDULER = "django_celery_beat.schedulers:DatabaseScheduler"
CELERY_BEAT_MAX_LOOP_INTERVAL = 5  # Verifica alterações feitas no Django Admin a cada 5 segundos

# Cronograma base (Bootstrap de código para os 2 Jobs do Projeto Prático 7)
CELERY_BEAT_SCHEDULE = {
    # Job 1: A cada 10 minutos — Sincroniza avaliações externas (App Store / Play Store) e termos mais buscados
    "job1-sync-store-reviews-and-popular-terms-10m": {
        "task": "integracao.periodic_tasks.sync_app_reviews_and_popular_search_terms_job",
        "schedule": crontab(minute="*/10"),
        "options": {
            "queue": "batch",
            "routing_key": "batch",
            "expires": 300,  # Expira em 5 min (300s) se a fila estiver represada
        },
    },
    # Job 2: Diário às 03:00 (America/Sao_Paulo) — Expira cupons, limpa OTPs/sessões órfãs e gera snapshot de políticas
    "job2-daily-cleanup-coupons-otp-transparency-03am": {
        "task": "integracao.periodic_tasks.daily_cleanup_and_transparency_snapshot_job",
        "schedule": crontab(hour=3, minute=0),
        "options": {
            "queue": "batch",
            "routing_key": "batch",
            "expires": 3600,  # Expira em 1h se os workers ficarem fora do ar na madrugada
        },
    },
}
```

```python
# integracao-api/integracao/schedules.py
import json
from django_celery_beat.models import CrontabSchedule, PeriodicTask, PeriodicTasks
from django.db import transaction


def register_or_update_dynamic_periodic_tasks() -> list[str]:
    """
    Utilitário idempotente (para command de deploy/migration) que garante que os jobs
    do Projeto Prático 7 estejam cadastrados no django-celery-beat para edição no Django Admin.
    """
    with transaction.atomic():
        every_10_min_cron, _ = CrontabSchedule.objects.get_or_create(
            minute="*/10",
            hour="*",
            day_of_week="*",
            day_of_month="*",
            month_of_year="*",
            timezone="America/Sao_Paulo",
        )

        daily_03am_cron, _ = CrontabSchedule.objects.get_or_create(
            minute="0",
            hour="3",
            day_of_week="*",
            day_of_month="*",
            month_of_year="*",
            timezone="America/Sao_Paulo",
        )

        task1, _ = PeriodicTask.objects.update_or_create(
            name="Job 1 (10 min): Sync App/Play Store Reviews & Popular Search Terms",
            defaults={
                "task": "integracao.periodic_tasks.sync_app_reviews_and_popular_search_terms_job",
                "crontab": every_10_min_cron,
                "queue": "batch",
                "expire_seconds": 300,
                "enabled": True,
                "kwargs": json.dumps({"source": "django_celery_beat"}),
            },
        )

        task2, _ = PeriodicTask.objects.update_or_create(
            name="Job 2 (Diário 03:00): Expirar Cupons, Limpar OTPs e Snapshot Transparência",
            defaults={
                "task": "integracao.periodic_tasks.daily_cleanup_and_transparency_snapshot_job",
                "crontab": daily_03am_cron,
                "queue": "batch",
                "expire_seconds": 3600,
                "enabled": True,
                "kwargs": json.dumps({"batch_delete_limit": 5000}),
            },
        )

        # Notifica o DatabaseScheduler do Celery Beat que a tabela foi atualizada
        PeriodicTasks.update_changed()

    return [task1.name, task2.name]
```

### 3.3 Armadilhas de Produção (Pitfalls) do Módulo 7.2
1. **Alterar `PeriodicTask` via `.update()` em QuerySet sem chamar `PeriodicTasks.update_changed()`:**
   - O `DatabaseScheduler` do `django-celery-beat` não faz query na tabela `PeriodicTask` inteira a cada segundo; ele olha apenas o campo `last_update` da tabela auxiliar `PeriodicTasks` (que é atualizado via Django Signal `post_save`). Como `QuerySet.update()` não dispara signals do Django, o Beat **não percebe a mudança** até ser reiniciado, a menos que você chame `PeriodicTasks.update_changed()`.
2. **Conflito `expire_seconds` vs. `expires` no `PeriodicTask`:**
   - No model `django_celery_beat.models.PeriodicTask`, o campo `expires` é um `DateTimeField` (data/hora fixa em que a task deixa de valer), enquanto **`expire_seconds`** é o `PositiveIntegerField` (TTL relativo em segundos para cada mensagem disparada, ex.: `300`). Para tasks recorrentes, configure sempre `expire_seconds=300`!

---

## 4. Módulo 7.3 & Projeto Prático 7 — Locks Distribuídos no Redis (`cache.lock`), `expires`, Heartbeats e Limpeza em Lote

### 4.1 Fundamento Técnico: O Problema das *Overlapping Tasks* e Como o Redis Lock Funciona
Considere o **Job 1**, agendado para rodar a cada **10 minutos** (`00:00`, `00:10`, `00:20`...).
- Se às `00:00` a API externa da Play Store / App Store estiver lenta e a execução do Job 1 demorar **14 minutos**, às `00:10` o Celery Beat publicará pontualmente a segunda execução do Job 1.
- Um segundo worker da fila `batch` pegará a mensagem das `00:10` e começará a rodar o mesmo código simultaneamente com a execução das `00:00` (*Overlapping Execution*), gerando condição de corrida no cache de termos buscados (`popular-search-terms`), contenção de locks no PostgreSQL e consumo dobrado de cota de API externa.

**Por que usar `cache.lock(name, timeout=...)` do `django-redis` / `redis-py` e NUNCA `cache.add()` + `cache.delete()` manual:**
1. **Aquisição Atômica (`SET key uuid_token NX PX milliseconds`):** O `cache.lock()` grava um **token UUID v4 exclusivo** daquele worker na chave do Redis somente se a chave não existir (`NX`), já com expiração automática (`PX`) caso o worker sofra crash físico (`SIGKILL`).
2. **Liberação Atômica Segura por Script Lua:** Ao sair do bloco `with`, o `lock.release()` executa um script Lua no Redis que compara se o valor atual da chave ainda é o `uuid_token` daquele worker antes de deletar (`DEL`). Isso impede que um Worker A atrasado (cujo lock expirou) apague acidentalmente o lock adquirido legitimamente pelo Worker B!
3. **Modo Não-Bloqueante (`lock.acquire(blocking=False)`):** Em tarefas periódicas, o segundo worker **não deve ficar esperando em fila** para rodar o mesmo job de sincronização logo depois do primeiro; se `acquired == False`, ele registra um log informativo (`SKIPPED_ALREADY_RUNNING`) e encerra em `1ms`.

### 4.2 Código de Produção — Context Manager de Distributed Lock + Heartbeat + Implementação Completa dos Jobs 1 e 2 do Projeto Prático 7 (`integracao/periodic_tasks.py`)

```python
# integracao-api/integracao/periodic_tasks.py
from contextlib import contextmanager
from datetime import timedelta
import logging
import time
from typing import Iterator

from celery import shared_task
from django.core.cache import cache
from django.db import models, transaction
from django.utils import timezone
from redis.exceptions import LockError

from .models import OtpTransaction, Product, ProductReview

logger = logging.getLogger("integracao.periodic_tasks")


@contextmanager
def distributed_periodic_job_guard(
    job_slug: str,
    lock_timeout_sec: int,
    heartbeat_ttl_sec: int = 3600,
) -> Iterator[bool]:
    """
    Protege uma task periódica do Celery Beat contra sobreposição (overlapping execution)
    usando Distributed Lock atômico no Redis (`cache.lock`) e grava telemetria de Heartbeat
    para monitoramento de saúde dos jobs agendados.
    """
    lock_key = f"lock:periodic_job:v1:{job_slug}"
    heartbeat_key = f"heartbeat:periodic_job:v1:{job_slug}"

    redis_lock = cache.lock(lock_key, timeout=lock_timeout_sec)
    acquired = redis_lock.acquire(blocking=False)
    start_ts = time.perf_counter()

    if not acquired:
        logger.warning("periodic_job_overlap_prevented job=%s lock_key=%s", job_slug, lock_key)
        yield False
        return

    try:
        cache.set(
            heartbeat_key,
            {
                "job": job_slug,
                "status": "RUNNING",
                "started_at": timezone.now().isoformat(),
            },
            timeout=heartbeat_ttl_sec,
        )
        yield True
    except Exception as exc:
        elapsed_ms = (time.perf_counter() - start_ts) * 1000.0
        cache.set(
            heartbeat_key,
            {
                "job": job_slug,
                "status": "FAILED",
                "error": str(exc),
                "elapsed_ms": round(elapsed_ms, 2),
                "finished_at": timezone.now().isoformat(),
            },
            timeout=heartbeat_ttl_sec,
        )
        raise
    else:
        elapsed_ms = (time.perf_counter() - start_ts) * 1000.0
        cache.set(
            heartbeat_key,
            {
                "job": job_slug,
                "status": "SUCCEEDED",
                "elapsed_ms": round(elapsed_ms, 2),
                "finished_at": timezone.now().isoformat(),
            },
            timeout=heartbeat_ttl_sec,
        )
    finally:
        try:
            redis_lock.release()
        except LockError:
            # Ocorre apenas se a task demorou mais que `lock_timeout_sec` e o TTL do lock já expirou no Redis
            logger.warning(
                "periodic_job_lock_already_expired_before_release job=%s timeout_sec=%d",
                job_slug,
                lock_timeout_sec,
            )


# ============================================================================
# PROJETO PRÁTICO 7 — JOB 1 (A cada 10 minutos, expires=300)
# Sincroniza avaliações da App Store / Play Store e termos mais buscados (popular-search-terms)
# ============================================================================
def fetch_external_app_store_and_search_analytics() -> dict:
    """
    Busca (ou simula em ambiente local) os termos mais buscados e o resumo de avaliações
    do aplicativo Armazém Paraíba na App Store e Google Play Store.
    """
    return {
        "popular_search_terms": [
            {"term": "geladeira frost free", "rank": 1, "searches_last_hour": 1840},
            {"term": "smart tv 50 4k", "rank": 2, "searches_last_hour": 1420},
            {"term": "ar condicionado inverter", "rank": 3, "searches_last_hour": 1190},
            {"term": "air fryer mondial", "rank": 4, "searches_last_hour": 980},
            {"term": "celular samsung galaxy", "rank": 5, "searches_last_hour": 860},
        ],
        "app_stores_rating": {
            "google_play": {"rating": 4.8, "reviews_count": 48520},
            "apple_app_store": {"rating": 4.7, "reviews_count": 19340},
            "updated_at": timezone.now().isoformat(),
        },
    }


@shared_task(
    bind=True,
    name="integracao.periodic_tasks.sync_app_reviews_and_popular_search_terms_job",
    queue="batch",
    acks_late=True,
    expires=300,  # Descarta automaticamente se ficar > 5 min na fila sem worker disponível
)
def sync_app_reviews_and_popular_search_terms_job(self, source: str = "beat") -> dict:
    """
    Job 1 (10 em 10 min):
    Protegido por lock distribuído no Redis (timeout=540s = 9 min) e política expires=300s.
    Atualiza atomicamente no Redis as chaves consumidas pelo Storefront OSF:
    - `seo:popular-search-terms:v1`
    - `store:app-ratings-summary:v1`
    """
    with distributed_periodic_job_guard(
        job_slug="sync_reviews_and_popular_terms",
        lock_timeout_sec=540,
    ) as acquired:
        if not acquired:
            return {"status": "SKIPPED_LOCKED", "job": "job1_10m"}

        payload = fetch_external_app_store_and_search_analytics()
        terms = payload["popular_search_terms"]
        app_ratings = payload["app_stores_rating"]

        cache.set_many(
            {
                "seo:popular-search-terms:v1": terms,
                "store:app-ratings-summary:v1": app_ratings,
            },
            timeout=1200,  # 20 minutos (2x o intervalo do job para nunca dar cache miss entre ciclos)
        )

        logger.info(
            "job1_sync_completed source=%s terms_count=%d",
            source,
            len(terms),
        )
        return {
            "status": "COMPLETED",
            "terms_synced": len(terms),
            "google_play_rating": app_ratings["google_play"]["rating"],
        }


# ============================================================================
# PROJETO PRÁTICO 7 — JOB 2 (Diário às 03:00 America/Sao_Paulo, expires=3600)
# Expira cupons vencidos, limpa OTPs antigos/sessões órfãs e gera snapshot de transparência/políticas
# ============================================================================
@shared_task(
    bind=True,
    name="integracao.periodic_tasks.daily_cleanup_and_transparency_snapshot_job",
    queue="batch",
    acks_late=True,
    expires=3600,
)
def daily_cleanup_and_transparency_snapshot_job(self, batch_delete_limit: int = 5000) -> dict:
    """
    Job 2 (Diário às 03:00 BRT):
    1. Marca transações OTP pendentes com mais de 15 minutos como EXPIRED e remove registros
       antigos (> 7 dias) em lotes controlados (`batch_delete_limit`) para não travar o PostgreSQL.
    2. Gera e publica no Redis o snapshot consolidado do relatório de transparência e políticas
       da loja (`compliance:transparency-snapshot:v1`) com TTL de 26 horas.
    """
    with distributed_periodic_job_guard(
        job_slug="daily_cleanup_03am",
        lock_timeout_sec=1800,
        heartbeat_ttl_sec=90000,  # 25 horas para monitorar job diário
    ) as acquired:
        if not acquired:
            return {"status": "SKIPPED_LOCKED", "job": "job2_daily_03am"}

        now = timezone.now()
        stale_pending_cutoff = now - timedelta(minutes=15)
        purge_history_cutoff = now - timedelta(days=7)

        # 1. Expira OTPs órfãos que ficaram em PENDING além do TTL
        expired_otp_count = OtpTransaction.objects.filter(
            status="PENDING",
            created_at__lt=stale_pending_cutoff,
        ).update(status="EXPIRED")

        # 2. Limpeza em lote limitado (Chunked Delete) para evitar Table Lock longo no PostgreSQL
        old_otp_ids = list(
            OtpTransaction.objects.filter(created_at__lt=purge_history_cutoff)
            .order_by("created_at")
            .values_list("id", flat=True)[:batch_delete_limit]
        )
        purged_otp_count = 0
        if old_otp_ids:
            purged_otp_count, _ = OtpTransaction.objects.filter(id__in=old_otp_ids).delete()

        # 3. Gera snapshot consolidado de transparência/políticas e métricas do catálogo
        active_products_count = Product.objects.filter(is_active=True).count()
        approved_reviews_count = ProductReview.objects.filter(is_approved=True).count()

        transparency_snapshot = {
            "generated_at": now.isoformat(),
            "timezone": "America/Sao_Paulo",
            "active_catalog_products": active_products_count,
            "verified_customer_reviews": approved_reviews_count,
            "policies_version": "2026.11",
            "lgpd_dpo_contact": "privacidade@armazemparaiba.com.br",
        }
        cache.set(
            "compliance:transparency-snapshot:v1",
            transparency_snapshot,
            timeout=93600,  # 26 horas (sobrevive até a próxima execução das 03:00 com margem de 2h)
        )

        logger.info(
            "job2_daily_maintenance_completed expired_otps=%d purged_otps=%d",
            expired_otp_count,
            purged_otp_count,
        )
        return {
            "status": "COMPLETED",
            "expired_otps": expired_otp_count,
            "purged_otps": purged_otp_count,
            "snapshot_generated": True,
        }
```

### 4.3 Serviço Dedicado `celery-beat` no `docker-compose.yml` (Instância Única)

```yaml
# Trecho do ecommerce-lab/docker-compose.yml para o Módulo 7 (Serviço dedicado `beat`)
  celery-beat:
    build:
      context: ./integracao-api
      target: runtime
    command: >
      celery -A config beat
      --scheduler django_celery_beat.schedulers:DatabaseScheduler
      --loglevel=INFO
      --pidfile=/tmp/celerybeat.pid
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
    deploy:
      replicas: 1
```

### 4.4 Suíte de Testes `pytest-django` para o Projeto Prático 7 (`tests/test_projeto_pratico_07.py`)

```python
# integracao-api/tests/test_projeto_pratico_07.py
from datetime import timedelta
from django.core.cache import cache
from django.utils import timezone
import pytest

from integracao.models import OtpTransaction
from integracao.periodic_tasks import (
    daily_cleanup_and_transparency_snapshot_job,
    distributed_periodic_job_guard,
    sync_app_reviews_and_popular_search_terms_job,
)
from integracao.schedules import register_or_update_dynamic_periodic_tasks


@pytest.fixture(autouse=True)
def clean_redis():
    cache.clear()
    yield
    cache.clear()


@pytest.mark.django_db
def test_job1_populates_popular_search_terms_and_prevents_overlapping_execution():
    # Simula uma instância do Job 1 já rodando com o lock adquirido no Redis
    with distributed_periodic_job_guard("sync_reviews_and_popular_terms", lock_timeout_sec=60) as outer_acquired:
        assert outer_acquired is True

        # Enquanto a 1ª execução está ativa, uma 2ª chamada concorrente é bloqueada imediatamente
        overlapping_result = sync_app_reviews_and_popular_search_terms_job()
        assert overlapping_result["status"] == "SKIPPED_LOCKED"

    # Após a 1ª execução liberar o lock no bloco finally, a próxima execução roda normalmente
    result = sync_app_reviews_and_popular_search_terms_job()
    assert result["status"] == "COMPLETED"
    assert result["terms_synced"] == 5

    # Verifica chaves aquecidas no Redis e o registro de Heartbeat
    cached_terms = cache.get("seo:popular-search-terms:v1")
    heartbeat = cache.get("heartbeat:periodic_job:v1:sync_reviews_and_popular_terms")
    assert cached_terms[0]["term"] == "geladeira frost free"
    assert heartbeat["status"] == "SUCCEEDED"


@pytest.mark.django_db
def test_job2_daily_03am_expires_stale_otps_purges_old_records_and_writes_transparency_snapshot():
    now = timezone.now()

    # 1. OTP pendente criado há 30 minutos (deve virar EXPIRED)
    stale_tx = OtpTransaction.objects.create(identifier="11122233344", channel="sms", status="PENDING")
    OtpTransaction.objects.filter(id=stale_tx.id).update(created_at=now - timedelta(minutes=30))

    # 2. OTP recente criado há 1 minuto (deve permanecer PENDING)
    fresh_tx = OtpTransaction.objects.create(identifier="55566677788", channel="whatsapp", status="PENDING")

    # 3. OTP histórico criado há 10 dias (deve ser expurgado do banco)
    ancient_tx = OtpTransaction.objects.create(identifier="99988877766", channel="email", status="VALIDATED")
    OtpTransaction.objects.filter(id=ancient_tx.id).update(created_at=now - timedelta(days=10))

    res = daily_cleanup_and_transparency_snapshot_job(batch_delete_limit=100)

    assert res["status"] == "COMPLETED"
    assert res["expired_otps"] == 1
    assert res["purged_otps"] == 1

    stale_tx.refresh_from_db()
    fresh_tx.refresh_from_db()
    assert stale_tx.status == "EXPIRED"
    assert fresh_tx.status == "PENDING"
    assert not OtpTransaction.objects.filter(id=ancient_tx.id).exists()

    snapshot = cache.get("compliance:transparency-snapshot:v1")
    assert snapshot is not None
    assert snapshot["timezone"] == "America/Sao_Paulo"


@pytest.mark.django_db
def test_dynamic_periodic_tasks_registration_in_django_celery_beat():
    names = register_or_update_dynamic_periodic_tasks()
    assert len(names) == 2
```

### 4.5 Armadilhas de Produção (Pitfalls) do Módulo 7.3
1. **Definir o TTL do cache populado pelo Job (`timeout`) igual ou menor que o intervalo do Job:**
   - Se o Job 1 roda a cada **10 minutos (`600s`)** e grava `seo:popular-search-terms:v1` com `timeout=600`, qualquer atraso de 2 segundos na fila deixará a loja sem cache no minuto `10:01` (*Cache Gap / Stampede*). **Regra de Produção:** O TTL do cache alimentado por job periódico deve ser pelo menos **2x o intervalo do job** (ex.: job a cada 10 min grava cache com TTL de 20 min; job diário de 24h grava cache com TTL de 26h).
2. **Fazer `Model.objects.filter(created_at__lt=cutoff).delete()` sem `LIMIT` em tabelas com milhões de linhas:**
   - Um `DELETE` monolítico de 2 milhões de linhas trava o WAL e os índices do PostgreSQL por vários minutos no job das `03:00`. Sempre busque os IDs em lotes (`values_list("id", flat=True)[:5000]`) e delete por lote (*Chunked Delete*).

---

## 5. Checklist de Revisão de Código (Code Review Gate para o Módulo 7)

1. **Instância Única do Scheduler:** O `celery-beat` roda em um serviço separado dos workers no `docker-compose.yml` com `replicas: 1` e `--scheduler django_celery_beat.schedulers:DatabaseScheduler`?
2. **Alinhamento de Timezone:** `TIME_ZONE = "America/Sao_Paulo"`, `CELERY_TIMEZONE = "America/Sao_Paulo"`, `CELERY_ENABLE_UTC = True` e `DJANGO_CELERY_BEAT_TZ_AWARE = True` estão configurados em conjunto?
3. **Lock Distribuído Não-Bloqueante:** Ambos os jobs periódicos usam `cache.lock(..., timeout=...).acquire(blocking=False)` garantindo liberação atômica no `finally` com tratamento de `LockError`?
4. **Proteção Contra Backlog (`expires`):** O Job 1 de 10 minutos declara `expires=300` (5 min) e o Job 2 diário declara `expires=3600` (1h) para evitar *queue flood* após manutenção de workers?
5. **Margem de Segurança no TTL do Cache e Chunked Delete:** Os caches aquecidos pelos jobs possuem TTL superior ao intervalo de agendamento ($2\times$ no Job 1 e $26\text{h}$ no Job 2) e o expurgo de registros antigos no banco usa limite de lote (`batch_delete_limit`)?

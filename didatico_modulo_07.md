# E-commerce LAB — Módulo 7 (Trilha 7): Schedule — Tarefas Periódicas e Agendadas (Celery Beat)

> **Referência de Formatação para o Antigravity Design:** Este documento segue a estrutura semântica da página Jihad (`modules/react-modulo-01.html`), contendo as âncoras oficiais (`#ecom7-mod7-1`, `#ecom7-mod7-2`, `#ecom7-mod7-3`, `#ecom7-lab`), blocos de callout (`callout-alerta`, `callout-dica`), tabelas comparativas e a metodologia pedagógica de 3 etapas do plano oficial.

<div class="callout-dica">
<p><strong>Contexto Arquitetural da Fase 4 (Trilha 7 — O Relógio Distribuído do E-commerce):</strong> No Módulo 6, construímos os workers do Celery que reagem a eventos disparados pelos clientes ou por webhooks. Porém, um grande e-commerce também possui rotinas autônomas que precisam rodar com precisão cirúrgica de relógio: atualizar a cada 10 minutos o ranking dos termos mais buscados (<code>popular-search-terms</code>) e as notas do aplicativo na App Store / Play Store, ou rodar todos os dias às 03:00 da madrugada a rotina que expira cupons promocionais vencidos, expurga códigos OTP antigos do banco e consolida o relatório de transparência e políticas no cache. Neste módulo, implementamos o <strong>Celery Beat + <code>django-celery-beat</code> + Distributed Locks no Redis</strong>.</p>
</div>

---

<span class="anchor-h2" id="ecom7-mod7-1"></span>
## 1. Módulo 7.1 — Fundamentos de Agendamento Distribuído: `cron` vs. `APScheduler` vs. `Celery Beat` (`#ecom7-mod7-1`)

### Etapa 1 — Conceito Direto ao Ponto & Problema Real de E-commerce

#### Por que `cron` do Sistema Operacional e `APScheduler` In-Process Quebram em Ambientes Containerizados?
Quando uma aplicação web roda em um único servidor VPS legado, adicionar uma linha no `/etc/crontab` parece simples. Mas em uma arquitetura moderna de containers (`Docker Compose` / `Kubernetes`) onde a API Django roda com múltiplas réplicas e múltiplos processos Gunicorn/Uvicorn, duas falhas clássicas ocorrem:

1. **O Desastre do `APScheduler` Dentro do Processo Web (`AppConfig.ready()`):**
   - Se você iniciar um agendador em memória dentro do processo do Django e o container `integracao-api` subir com `--workers 4` no Gunicorn (e 3 réplicas de container no cluster), você terá **$4 \times 3 = 12$ agendadores independentes rodando ao mesmo tempo**!
   - Às `03:00`, todos os 12 processos dispararão a mesma rotina de limpeza e sincronização simultaneamente, derrubando o PostgreSQL e consumindo a CPU dos processos que deveriam estar atendendo o checkout dos clientes.
2. **A Fragilidade do `cron` do Sistema Operacional:**
   - O daemon `crond` executa o comando na própria máquina local (sem distribuir carga entre workers), não possui política nativa de *retry* com backoff exponencial, não respeita roteamento de filas (`batch` vs. `critical`) e seus erros ficam perdidos em logs locais do container sem visibilidade no **Flower** ou no **Django Admin**.

#### Como o Celery Beat Funciona: Separação Estrita entre "Agendar" e "Executar"
O **Celery Beat** (`celery -A config beat`) resolve o agendamento distribuído aplicando o princípio de responsabilidade única:
- **O Celery Beat NÃO executa código de negócio nem acessa APIs externas!** Ele é apenas um processo ultraleve (~45MB de RAM) que mantém um loop de relógio, verifica quais tarefas venceram (`is_due()`) e **publica uma mensagem JSON na fila do Broker (RabbitMQ/Redis)**.
- Quem retira a mensagem da fila `batch` e executa o trabalho pesado são os **Celery Workers** (que podem escalar de 2 para 20 containers livremente).
- **A Regra de Ouro do Singleton (`replicas: 1`):** Enquanto você pode (e deve) ter dezenas de Celery Workers rodando em paralelo, você deve ter **apenas UMA instância ativa do `celery-beat`** no cluster (`deploy.replicas: 1`). Se dois containers `celery-beat` rodarem ao mesmo tempo sem coordenação, ambos publicarão a mesma mensagem no broker no mesmo segundo, duplicando a execução de todas as tarefas periódicas.

---

### Etapa 2 — Código de Produção, Armadilhas & Tabela Comparativa

#### Exemplo de Produção: Serviço `celery-beat` Isolado e Singleton no `docker-compose.yml`

```yaml
# ecommerce-lab/docker-compose.yml (Serviço dedicado celery-beat — Instância Única)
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
    # REGRA DE OURO: O Scheduler nunca deve escalar horizontalmente (>1 réplica) sem lock de líder!
    deploy:
      replicas: 1
```

<div class="callout-alerta">
<p><strong>Armadilhas de Produção (Pitfalls) — Módulo 7.1:</strong></p>
<ul>
  <li><strong>Pitfall 1 — Usar a flag embutida <code>celery worker -B</code> (<code>--beat</code> acoplado dentro do container do worker) em Produção:</strong> O comando <code>celery worker -B</code> embute um processo Beat dentro do container do Worker. No momento em que a equipe de DevOps escalar o serviço de workers com <code>docker compose up --scale celery-worker=4</code>, você passará a ter <strong>4 instâncias do Celery Beat publicando todas as tarefas agendadas quadruplicadas</strong>! Sempre separe <code>celery-worker</code> e <code>celery-beat</code> em serviços distintos no <code>docker-compose.yml</code>.</li>
  <li><strong>Pitfall 2 — Gravar o arquivo <code>celerybeat-schedule</code> ou <code>celerybeat.pid</code> dentro de diretório persistido na imagem ou volume compartilhado sem limpeza:</strong> Se o container do Beat sofrer crash e reiniciar encontrando um <code>celerybeat.pid</code> antigo em volume persistente, ele pode recusar a inicialização acusando <code>ERROR: Pidfile (/app/celerybeat.pid) already exists</code>. Aponte o <code>--pidfile</code> para <code>/tmp/celerybeat.pid</code> (efêmero por container) e use o <code>DatabaseScheduler</code> no PostgreSQL.</li>
</ul>
</div>

#### Tabela Comparativa: `cron` (SO) vs. `APScheduler` (In-Process) vs. `Celery Beat` + `django-celery-beat`

| Dimensão Arquitetural | `cron` do Sistema Operacional | `APScheduler` (Dentro do Processo Web) | `Celery Beat` + `django-celery-beat` |
| :--- | :--- | :--- | :--- |
| **Onde a Tarefa Roda?** | Na mesma VM onde o `crond` disparou | Dentro do worker Gunicorn/Uvicorn que atende HTTP | **Desacoplado:** Beat publica na fila; pool de Celery Workers executa |
| **Escalabilidade dos Workers** | Zero (preso a 1 máquina) | Escalar a API multiplica disparos duplicados do job | Workers escalam horizontalmente ($1..N$); Beat permanece em `replicas: 1` |
| **Gestão sem Redeploy** | Exige acesso SSH para editar `/etc/crontab` | Exige alterar código ou reiniciar processos web | **Tempo Real via Django Admin** (pausar, criar ou mudar horário em `< 5s`) |
| **Resiliência e Observabilidade** | Sem retry automático, sem filas, sem painel | Perde execução se o processo web reiniciar | Herda `autoretry_for`, `acks_late`, fila `batch`, `expires` e painel **Flower** |

---

### Etapa 3 — Entrega Contínua no Monorepo (`ecommerce-lab/`)

- **Diretório da Entrega:** `ecommerce-lab/docker-compose.yml`.
- **O que construir:**
  1. Adicionar o serviço dedicado `celery-beat` ao `docker-compose.yml` separado dos containers `celery-worker-critical` e `celery-worker-batch`, configurado com `replicas: 1` e `--pidfile=/tmp/celerybeat.pid`.

---

<span class="anchor-h2" id="ecom7-mod7-2"></span>
## 2. Módulo 7.2 — Crontabs, Timezones (`America/Sao_Paulo` vs. UTC) e `django-celery-beat` (`#ecom7-mod7-2`)

### Etapa 1 — Conceito Direto ao Ponto & Problema Real de E-commerce

#### O Problema Real: Cupons Expirando 3 Horas Antes do Fim da Promoção e Deploys Só Para Mudar um Horário
No varejo brasileiro, campanhas promocionais ("Oferta da Madrugada até `23:59`" ou "Manutenção Diária às `03:00`") operam sob o fuso horário comercial de Brasília/Teresina (**`America/Sao_Paulo` — `UTC-3`**). Dois problemas operacionais graves acontecem quando o agendamento é mal configurado:

1. **Desalinhamento de Timezone entre Django e Celery (`UTC` vs. `America/Sao_Paulo`):**
   - Servidores Linux e containers Docker rodam com relógio de sistema em `UTC`. Se o desenvolvedor configurar `crontab(hour=0, minute=0)` (meia-noite) para expirar os cupons do dia, mas esquecer de alinhar `CELERY_TIMEZONE = "America/Sao_Paulo"` com `TIME_ZONE = "America/Sao_Paulo"` e `DJANGO_CELERY_BEAT_TZ_AWARE = True`, o Celery Beat disparará a task à **`00:00 UTC` — que corresponde às `21:00` da noite no Brasil!**
   - Resultado: Em pleno horário nobre de compras das 21h às 23h59, todos os cupons promocionais da loja aparecem como "Expirados" para os clientes!
2. **Rigidez do `CELERY_BEAT_SCHEDULE` Estático em Horas de Crise:**
   - Quando o cronograma existe apenas hardcoded no arquivo `settings.py`, se a API externa de avaliações (ou o ERP) entrar em manutenção emergencial e você precisar pausar o job de 10 em 10 minutos (ou mudar para rodar a cada 30 minutos), seria necessário abrir um Pull Request, rodar o CI/CD, fazer build da imagem Docker e reiniciar os containers.
   - Com **`django-celery-beat` (`DatabaseScheduler`)**, o cronograma vive nas tabelas do PostgreSQL (`PeriodicTask`, `CrontabSchedule`, `IntervalSchedule`). Um engenheiro ou analista de operações pode acessar o **Django Admin**, desmarcar a flag `Enabled` para pausar um job ou alterar `*/10` para `*/30` e clicar em *Salvar*: o `DatabaseScheduler` detecta a alteração automaticamente em **menos de 5 segundos** sem nenhum redeploy!

---

### Etapa 2 — Código de Produção, Armadilhas & Tabela Comparativa

#### Exemplo de Produção: Configuração de Timezones, `CELERY_BEAT_SCHEDULE` e Registro Idempotente no `django-celery-beat` (`config/settings.py` e `integracao/schedules.py`)

```python
# 1. ecommerce-lab/integracao-api/config/settings.py (Timezones & Celery Beat)
from celery.schedules import crontab

# Fuso horário oficial da operação Armazém Paraíba
TIME_ZONE = "America/Sao_Paulo"
USE_TZ = True

# Alinhamento estrito: armazena datas em UTC no banco, mas avalia crontabs em America/Sao_Paulo (UTC-3)
CELERY_ENABLE_UTC = True
CELERY_TIMEZONE = "America/Sao_Paulo"
DJANGO_CELERY_BEAT_TZ_AWARE = True

# Ativa o agendador dinâmico gerenciado pelo banco de dados (Django Admin)
CELERY_BEAT_SCHEDULER = "django_celery_beat.schedulers:DatabaseScheduler"
CELERY_BEAT_MAX_LOOP_INTERVAL = 5  # Tempo máximo (5s) para o Beat perceber edições feitas no Django Admin

# Cronograma base (Bootstrap de código para os 2 Jobs oficiais do Projeto Prático 7)
CELERY_BEAT_SCHEDULE = {
    "job1-sync-reviews-and-popular-search-terms-every-10m": {
        "task": "integracao.periodic_tasks.sync_app_reviews_and_popular_search_terms_job",
        "schedule": crontab(minute="*/10"),
        "options": {
            "queue": "batch",
            "routing_key": "batch",
            "expires": 300,  # Se não for consumida em 5 min (300s), expira na fila!
        },
    },
    "job2-daily-cleanup-coupons-otp-transparency-03am": {
        "task": "integracao.periodic_tasks.daily_cleanup_and_transparency_snapshot_job",
        "schedule": crontab(hour=3, minute=0),
        "options": {
            "queue": "batch",
            "routing_key": "batch",
            "expires": 3600,  # Expira após 1h caso a fila batch esteja em manutenção na madrugada
        },
    },
}
```

```python
# 2. ecommerce-lab/integracao-api/integracao/schedules.py
import json
from django.db import transaction
from django_celery_beat.models import CrontabSchedule, PeriodicTask, PeriodicTasks


def seed_dynamic_periodic_tasks_in_db() -> list[str]:
    """
    Registra de forma idempotente (update_or_create) os Jobs do Projeto Prático 7
    nas tabelas do django-celery-beat para que possam ser gerenciados pelo Django Admin
    sem necessidade de redeploy.
    """
    with transaction.atomic():
        cron_every_10m, _ = CrontabSchedule.objects.get_or_create(
            minute="*/10",
            hour="*",
            day_of_week="*",
            day_of_month="*",
            month_of_year="*",
            timezone="America/Sao_Paulo",
        )

        cron_daily_03am, _ = CrontabSchedule.objects.get_or_create(
            minute="0",
            hour="3",
            day_of_week="*",
            day_of_month="*",
            month_of_year="*",
            timezone="America/Sao_Paulo",
        )

        job1, _ = PeriodicTask.objects.update_or_create(
            name="Job 1 (A cada 10 min): Sincronizar Reviews App/Play Store e Termos Mais Buscados",
            defaults={
                "task": "integracao.periodic_tasks.sync_app_reviews_and_popular_search_terms_job",
                "crontab": cron_every_10m,
                "queue": "batch",
                "expire_seconds": 300,
                "enabled": True,
                "kwargs": json.dumps({"triggered_by": "django_celery_beat"}),
            },
        )

        job2, _ = PeriodicTask.objects.update_or_create(
            name="Job 2 (Diário às 03:00): Expirar Cupons, Limpar OTPs e Snapshot de Transparência",
            defaults={
                "task": "integracao.periodic_tasks.daily_cleanup_and_transparency_snapshot_job",
                "crontab": cron_daily_03am,
                "queue": "batch",
                "expire_seconds": 3600,
                "enabled": True,
                "kwargs": json.dumps({"batch_delete_limit": 5000}),
            },
        )

        # CRÍTICO: Notifica a tabela sentinela PeriodicTasks para que o processo Beat
        # recarregue o cronograma imediatamente no próximo tick de 5 segundos!
        PeriodicTasks.update_changed()

    return [job1.name, job2.name]
```

<div class="callout-alerta">
<p><strong>Armadilhas de Produção (Pitfalls) — Módulo 7.2:</strong></p>
<ul>
  <li><strong>Pitfall 1 — Confundir os campos <code>expires</code> e <code>expire_seconds</code> no model <code>PeriodicTask</code> do <code>django-celery-beat</code>:</strong> Na tabela <code>PeriodicTask</code> do Django Admin, existem dois campos parecidos: <code>expires</code> (que é um <code>DateTimeField</code> fixo — ex.: <em>"pare de rodar esta task depois do dia 31/12/2026"</em>) e <code>expire_seconds</code> (que é um <code>PositiveIntegerField</code> relativo — ex.: <em>"cada mensagem publicada expira se ficar mais de 300 segundos na fila"</em>). Para políticas de TTL de fila em jobs recorrentes, preencha sempre <strong><code>expire_seconds=300</code></strong>!</li>
  <li><strong>Pitfall 2 — Alterar <code>PeriodicTask</code> via script/migration com <code>QuerySet.update()</code> sem chamar <code>PeriodicTasks.update_changed()</code>:</strong> O <code>DatabaseScheduler</code> só recarrega as tasks do banco quando o timestamp na tabela auxiliar <code>PeriodicTasks</code> muda. Como <code>QuerySet.update()</code> não dispara signals <code>post_save</code> do Django, o Celery Beat continuará rodando o horário antigo em memória até você chamar <code>PeriodicTasks.update_changed()</code>.</li>
  <li><strong>Pitfall 3 — Esquecer o campo <code>timezone="America/Sao_Paulo"</code> ao criar um <code>CrontabSchedule</code> no banco:</strong> No <code>django-celery-beat</code>, cada registro de <code>CrontabSchedule</code> possui sua própria coluna <code>timezone</code> (cujo padrão é <code>UTC</code> se não informada). Sempre explicite <code>timezone="America/Sao_Paulo"</code> no registro do crontab.</li>
</ul>
</div>

#### Tabela Comparativa: Tipos de Schedules no Celery Beat (`IntervalSchedule` vs. `CrontabSchedule` vs. `SolarSchedule`)

| Tipo de Agendamento | Exemplo de Sintaxe | Como Calcula a Próxima Execução | Caso de Uso Real no E-commerce LAB |
| :--- | :--- | :--- | :--- |
| **`CrontabSchedule` (`crontab`)** | `crontab(minute="*/10")` ou `crontab(hour=3, minute=0)` | Ancorado no **relógio de parede** (`00:00, 00:10, 00:20` ou `03:00 BRT` exatos) | **Job 1** (a cada 10 min cravados) e **Job 2** (manutenção diária às `03:00 America/Sao_Paulo`) |
| **`IntervalSchedule` (`schedule`)** | `schedule(timedelta(seconds=30))` | Relativo ao último disparo ($t_{\text{último}} + \Delta t$), pode sofrer *drift* ao longo do dia | Polling de curtíssimo prazo (ex.: checagem de fila interna a cada 30 segundos) |
| **`PeriodicTask` (`one_off=True`)** | Criado no Django Admin com `one_off=True` + `clocked` | Executa **uma única vez** na data/hora programada e desativa automaticamente (`enabled=False`) | Virada de preço ou ativação de banner agendado para a abertura exata da Black Friday |

---

### Etapa 3 — Entrega Contínua no Monorepo (`ecommerce-lab/integracao-api/`)

- **Diretório da Entrega:** `ecommerce-lab/integracao-api/config/settings.py` e `integracao/schedules.py`.
- **O que construir:**
  1. Configurar `django_celery_beat` em `INSTALLED_APPS`, alinhar `TIME_ZONE` e `CELERY_TIMEZONE` para `"America/Sao_Paulo"` e definir `CELERY_BEAT_SCHEDULER = "django_celery_beat.schedulers:DatabaseScheduler"`.
  2. Implementar `seed_dynamic_periodic_tasks_in_db()` cadastrando os Jobs 1 e 2 no PostgreSQL para gestão dinâmica via Django Admin sem redeploy.

---

<span class="anchor-h2" id="ecom7-mod7-3"></span>
## 3. Módulo 7.3 — Locks Distribuídos no Redis (`cache.lock`), `expires` e Limpeza em Lotes (`#ecom7-mod7-3`)

### Etapa 1 — Conceito Direto ao Ponto & Problema Real de E-commerce

#### O Problema Real 1: *Overlapping Tasks* (Quando uma Tarefa de 5 Minutos Demora 8 Minutos)
Imagine uma tarefa agendada para rodar a cada **5 minutos** (`10:00`, `10:05`, `10:10`).
- Às `10:00`, o Celery Beat publica a mensagem #1. O Worker A pega a mensagem #1 e começa a sincronizar dados com uma API externa que hoje está lenta, demorando **8 minutos** para responder.
- Às `10:05`, o Worker A **ainda está na metade da execução #1**. Porém, o Celery Beat não sabe (e não foi projetado para saber) se a execução anterior já terminou: o relógio bateu `10:05` e o Beat publica pontualmente a mensagem #2 na fila!
- O Worker B pega a mensagem #2 e começa a rodar a mesma rotina **em cima das mesmas linhas do banco e das mesmas chaves do cache que o Worker A ainda está alterando** (*Overlapping Execution*). Resultado: *Deadlocks* no PostgreSQL, corrupção de estado e efeito bola de neve que derruba todos os workers da fila `batch`.

#### Como o Distributed Lock no Redis (`cache.lock`) Impede a Sobreposição com Segurança Atômica
Para garantir que nunca existam duas execuções simultâneas do mesmo job periódico em todo o cluster, usamos o **Distributed Lock nativo do Redis (`cache.lock(lock_key, timeout=...)`)** em modo **não-bloqueante (`blocking=False`)**:
1. **Aquisição Atômica com Token Único (`SET lock_key <uuid_v4> NX PX <timeout_ms>`):** Quando o Worker A inicia o job, ele tenta criar a chave no Redis com a flag `NX` (*Only if Not Exists*), gravando como valor um **UUID aleatório exclusivo daquela execução** e definindo um TTL de segurança (`timeout`, ex.: `540s` para um job de 10 minutos) caso o container do Worker A sofra queda de energia ou `SIGKILL`.
2. **Rejeição Imediata de Sobreposição (`blocking=False`):** Se às `10:05` o Worker B tentar adquirir o mesmo lock enquanto o Worker A ainda está rodando, `lock.acquire(blocking=False)` retorna **`False` em menos de 1 milissegundo**! O Worker B registra um log claro (`SKIPPED_ALREADY_RUNNING`) e encerra limpa e instantaneamente sem esperar em fila.
3. **Liberação Segura via Script Lua (`lock.release()`):** Quando o Worker A termina no bloco `finally`, o `redis-py` executa um script Lua atômico no Redis que **verifica se o UUID gravado na chave ainda pertence ao Worker A antes de dar `DEL`**. Isso evita a falha catastrófica de locks caseiros (`cache.set` + `cache.delete`), onde um worker atrasado cujo lock expirou apaga por engano o lock que já pertence ao próximo worker!

#### O Problema Real 2: Tempestade de Backlog (*Queue Flood*) Após Manutenção e a Política `expires`
O que acontece se os containers de `celery-worker-batch` ficarem parados por **2 horas** durante uma manutenção no banco de dados, mas o container `celery-beat` continuar rodando?
- Um job agendado a cada 10 minutos será publicado **12 vezes** na fila durante essas 2 horas.
- Se as mensagens não tiverem data de validade, no segundo em que os workers voltarem ao ar eles executarão **12 sincronizações idênticas seguidas** à toa!
- Ao configurar **`expires=300` (5 minutos)** na task de 10 minutos, o Celery carimba um header de expiração na mensagem. Quando os workers voltarem após 2 horas, eles descartarão instantaneamente as 11 mensagens velhas em `< 1ms` e executarão apenas a janela atual!

---

### Etapa 2 — Código de Produção, Armadilhas & Tabela Comparativa

#### Exemplo de Produção: Context Manager `distributed_periodic_job_guard` com Redis Lock Atômico, Heartbeat e `expires` (`integracao/periodic_tasks.py`)

```python
# ecommerce-lab/integracao-api/integracao/periodic_tasks.py
from contextlib import contextmanager
from datetime import timedelta
import logging
import time
from typing import Iterator

from celery import shared_task
from django.core.cache import cache
from django.utils import timezone
from redis.exceptions import LockError

from .models import Coupon, OtpTransaction, Product, ProductReview

logger = logging.getLogger("integracao.periodic_tasks")


@contextmanager
def distributed_periodic_job_guard(
    job_name: str,
    lock_timeout_sec: int,
    heartbeat_ttl_sec: int = 3600,
) -> Iterator[bool]:
    """
    Context Manager de Produção para Jobs do Celery Beat:
    1. Adquire Distributed Lock não-bloqueante no Redis (`cache.lock(..., timeout=...).acquire(blocking=False)`).
    2. Se já houver outra instância do job rodando no cluster, cede `False` imediatamente (Zero Overlap).
    3. Registra Heartbeat de observabilidade (`RUNNING` -> `SUCCEEDED` / `FAILED`) no Redis para Healthchecks.
    4. Libera o lock de forma atômica (Script Lua por UUID token) no bloco `finally`, tratando `LockError`.
    """
    lock_key = f"lock:periodic:v1:{job_name}"
    heartbeat_key = f"heartbeat:periodic:v1:{job_name}"

    redis_lock = cache.lock(lock_key, timeout=lock_timeout_sec)
    acquired = redis_lock.acquire(blocking=False)
    start_ts = time.perf_counter()

    if not acquired:
        logger.warning("periodic_job_skipped_overlap job=%s lock_key=%s", job_name, lock_key)
        yield False
        return

    try:
        cache.set(
            heartbeat_key,
            {
                "job": job_name,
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
                "job": job_name,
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
                "job": job_name,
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
            # Caso a execução tenha ultrapassado `lock_timeout_sec`, o Redis já expirou a chave
            logger.warning(
                "periodic_job_lock_expired_before_release job=%s timeout_sec=%d",
                job_name,
                lock_timeout_sec,
            )
```

<div class="callout-alerta">
<p><strong>Armadilhas de Produção (Pitfalls) — Módulo 7.3:</strong></p>
<ul>
  <li><strong>Pitfall 1 — Implementar Lock caseiro com <code>cache.add(key, 1, timeout=300)</code> e <code>cache.delete(key)</code> no <code>finally</code>:</strong> Imagine que o Worker A adquire o lock com TTL de 300s, mas sofre um engasgo de rede e demora 310s. No segundo 301, o lock expira e o Worker B adquire legitimamente a chave <code>key</code>. No segundo 310, o Worker A finalmente termina e executa <code>cache.delete(key)</code> no seu bloco <code>finally</code> — <strong>apagando o lock que agora pertencia ao Worker B</strong> e permitindo que um Worker C entre junto com o Worker B! O <code>cache.lock()</code> oficial evita isso validando o token UUID via script Lua atômico antes de remover a chave.</li>
  <li><strong>Pitfall 2 — Configurar o TTL do Cache (<code>cache.set(..., timeout=X)</code>) igual ou menor ao intervalo do Job:</strong> Se um job roda a cada <strong>10 minutos (<code>600s</code>)</strong> para atualizar a chave <code>seo:popular-search-terms:v1</code> e define <code>timeout=600</code>, bastam 500ms de fila no minuto 10 para a chave expirar antes do novo valor ser gravado, causando <em>Cache Stampede</em> na Home! Regra: O TTL do cache alimentado por job periódico deve ser pelo menos <strong>2x o intervalo do job</strong> (ex.: job de 10 min grava cache com TTL de 20 min / <code>1200s</code>).</li>
  <li><strong>Pitfall 3 — Executar <code>DELETE FROM tabela WHERE created_at &lt; ...</code> sem limite de lote (<code>LIMIT</code>) no job da madrugada:</strong> Apagar 5 milhões de linhas antigas em um único <code>.delete()</code> do ORM trava o banco por minutos e incha o log transacional (WAL). Sempre selecione os IDs a remover em lotes controlados (ex.: <code>values_list('id', flat=True)[:5000]</code>) e delete por lote (<em>Chunked Delete</em>).</li>
</ul>
</div>

#### Tabela Comparativa: Mecanismos de Controle de Concorrência para Tarefas Agendadas

| Mecanismo | Protege contra Sobreposição (*Overlap*)? | Segurança em Crash do Worker (`SIGKILL`) | Segurança se o Job Demorar Mais que o TTL | Veredito para Produção |
| :--- | :--- | :--- | :--- | :--- |
| **Sem Lock (Apenas Crontab)** | **Não** (2 workers rodam o job juntos se atrasar) | N/A | Causa *Race Conditions* e *Deadlocks* no banco | **Inaceitável** em jobs de escrita/sincronização |
| **`cache.add(k, 1)` + `cache.delete(k)` manual** | Parcial | Sim (expira pelo TTL) | **Quebrado:** Worker A atrasado deleta o lock do Worker B! | **Proibido** (Anti-padrão clássico) |
| **`pg_try_advisory_lock` (PostgreSQL)** | Sim | Sim (libera quando a sessão TCP do Postgres cai) | Segura uma conexão ativa do PostgreSQL durante todo o job | Bom para jobs curtos 100% SQL, ruim para jobs que fazem HTTP externo |
| **`cache.lock()` (`redis-py` Lua Token + `expires`)** | **Sim (`blocking=False`)** | **Sim** (TTL automático `PX` no Redis) | **100% Seguro** (Lua só remove a chave se o UUID token bater) | **Padrão Oficial de Produção** |

---

### Etapa 3 — Entrega Contínua no Monorepo (`ecommerce-lab/integracao-api/`)

- **Diretório da Entrega:** `ecommerce-lab/integracao-api/integracao/periodic_tasks.py`.
- **O que construir:**
  1. Implementar o context manager `distributed_periodic_job_guard` encapsulando `cache.lock` com `blocking=False`, telemetria de Heartbeat e captura segura de `LockError`.
  2. Aplicar o guardião e a política `expires` nas rotinas periódicas da fila `batch`.

---

<span class="anchor-h2" id="ecom7-lab"></span>
## 4. Projeto Prático 7: Motor de Rotinas Agendadas do E-commerce (Celery Beat + Redis Lock) (`#ecom7-lab`)

### 4.1 Objetivo e Contexto de Engenharia
Adicionar e validar o motor completo de agendamento distribuído (`django-celery-beat` + Redis Distributed Lock + Heartbeats) no ecossistema Django + Celery de `ecommerce-lab/integracao-api/`.

### 4.2 Os 3 Requisitos Obrigatórios de Aceite (Definition of Done)
1. **Requisito 1 — Serviço Dedicado `celery-beat` no `docker-compose.yml`:** Configurar o `celery-beat` como um container independente de instância única (`replicas: 1`) utilizando `django_celery_beat.schedulers:DatabaseScheduler` e fuso horário `America/Sao_Paulo`.
2. **Requisito 2 — Job 1 (A cada 10 minutos com Lock no Redis e `expires=300`):** Sincronizar as avaliações da App Store / Play Store e o ranking de termos mais buscados (`popular-search-terms`), protegendo a execução contra sobreposição via `cache.lock` no Redis (`blocking=False`) e definindo expiração de fila `expires=300` (5 minutos).
3. **Requisito 3 — Job 2 (Diário às 03:00 `America/Sao_Paulo` com Limpeza em Lote e Snapshot):** Expirar cupons promocionais vencidos, marcar OTPs pendentes antigos como expirados, expurgar registros históricos de OTP/sessões órfãs em lotes controlados (*Chunked Delete*) e gerar no Redis o snapshot consolidado do relatório de transparência e políticas da loja (`compliance:transparency-snapshot:v1`).

### 4.3 Implementação Completa dos Modelos Auxiliares (`Coupon`), Jobs 1 e 2 (`periodic_tasks.py`) e Suíte de Testes (`test_projeto_pratico_07.py`)

```python
# 1. Adição do Model Coupon em ecommerce-lab/integracao-api/integracao/models.py
class Coupon(models.Model):
    code = models.CharField(max_length=40, unique=True, db_index=True)
    discount_percent = models.PositiveSmallIntegerField()
    valid_until = models.DateTimeField(db_index=True)
    status = models.CharField(max_length=20, default="ACTIVE")  # 'ACTIVE' | 'EXPIRED'

    class Meta:
        db_table = "integracao_coupon"
```

```python
# 2. Implementação Completa dos Jobs 1 e 2 em ecommerce-lab/integracao-api/integracao/periodic_tasks.py
from datetime import timedelta
from celery import shared_task
from django.core.cache import cache
from django.utils import timezone
from .models import Coupon, OtpTransaction, Product, ProductReview


def fetch_store_ratings_and_popular_terms_from_providers() -> dict:
    """
    Coleta os termos mais buscados (popular-search-terms) e o resumo de avaliações
    do app Armazém Paraíba na Google Play Store e Apple App Store.
    """
    return {
        "popular_search_terms": [
            {"term": "geladeira frost free", "rank": 1, "searches": 1840},
            {"term": "smart tv 50 4k", "rank": 2, "searches": 1420},
            {"term": "ar condicionado split inverter", "rank": 3, "searches": 1190},
            {"term": "air fryer 4l", "rank": 4, "searches": 980},
            {"term": "fogao 5 bocas mesa de vidro", "rank": 5, "searches": 875},
        ],
        "app_store_reviews": {
            "google_play": {"rating": 4.8, "total_reviews": 48520},
            "apple_app_store": {"rating": 4.7, "total_reviews": 19340},
            "synced_at": timezone.now().isoformat(),
        },
    }


@shared_task(
    bind=True,
    name="integracao.periodic_tasks.sync_app_reviews_and_popular_search_terms_job",
    queue="batch",
    acks_late=True,
    expires=300,  # Requisito 2: Expira em 300s (5 min) caso a fila batch esteja represada
)
def sync_app_reviews_and_popular_search_terms_job(self, triggered_by: str = "beat") -> dict:
    """
    PROJETO PRÁTICO 7 — JOB 1 (Crontab: */10 * * * *):
    - Protegido por Distributed Lock no Redis (`lock_timeout_sec=540`, ou seja, 9 minutos).
    - Popula `seo:popular-search-terms:v1` e `store:app-ratings-summary:v1` com TTL de 20 min (1200s = 2x o ciclo).
    """
    with distributed_periodic_job_guard(
        job_name="sync_reviews_and_popular_terms",
        lock_timeout_sec=540,
    ) as acquired:
        if not acquired:
            return {"status": "SKIPPED_LOCKED", "job": "job1_10m"}

        data = fetch_store_ratings_and_popular_terms_from_providers()
        terms = data["popular_search_terms"]
        app_reviews = data["app_store_reviews"]

        cache.set_many(
            {
                "seo:popular-search-terms:v1": terms,
                "store:app-ratings-summary:v1": app_reviews,
            },
            timeout=1200,  # 20 minutos (2x o intervalo de 10 min para eliminar Cache Gaps)
        )

        logger.info("job1_10m_completed triggered_by=%s terms=%d", triggered_by, len(terms))
        return {
            "status": "COMPLETED",
            "terms_count": len(terms),
            "google_play_rating": app_reviews["google_play"]["rating"],
        }


@shared_task(
    bind=True,
    name="integracao.periodic_tasks.daily_cleanup_and_transparency_snapshot_job",
    queue="batch",
    acks_late=True,
    expires=3600,  # Expira em 1h se não executada na janela da madrugada
)
def daily_cleanup_and_transparency_snapshot_job(self, batch_delete_limit: int = 5000) -> dict:
    """
    PROJETO PRÁTICO 7 — JOB 2 (Crontab: 0 3 * * * America/Sao_Paulo):
    1. Expira cupons ativos cuja data `valid_until` já passou (`status='EXPIRED'`).
    2. Expira transações OTP esquecidas em `PENDING` há mais de 15 minutos.
    3. Expurga do PostgreSQL registros históricos de OTP/sessões com mais de 7 dias usando Chunked Delete.
    4. Gera no Redis o snapshot consolidado do relatório de transparência e políticas (`TTL = 26h`).
    """
    with distributed_periodic_job_guard(
        job_name="daily_cleanup_03am",
        lock_timeout_sec=1800,
        heartbeat_ttl_sec=90000,
    ) as acquired:
        if not acquired:
            return {"status": "SKIPPED_LOCKED", "job": "job2_daily_03am"}

        now = timezone.now()
        otp_stale_cutoff = now - timedelta(minutes=15)
        otp_purge_cutoff = now - timedelta(days=7)

        # 1. Expirar cupons promocionais vencidos
        expired_coupons_count = Coupon.objects.filter(
            status="ACTIVE",
            valid_until__lt=now,
        ).update(status="EXPIRED")

        # 2. Expirar códigos OTP pendentes órfãos (> 15 min)
        expired_otps_count = OtpTransaction.objects.filter(
            status="PENDING",
            created_at__lt=otp_stale_cutoff,
        ).update(status="EXPIRED")

        # 3. Expurgar histórico antigo de OTPs (> 7 dias) em lote controlado (Chunked Delete)
        ids_to_purge = list(
            OtpTransaction.objects.filter(created_at__lt=otp_purge_cutoff)
            .order_by("created_at")
            .values_list("id", flat=True)[:batch_delete_limit]
        )
        purged_otps_count = 0
        if ids_to_purge:
            purged_otps_count, _ = OtpTransaction.objects.filter(id__in=ids_to_purge).delete()

        # 4. Consolidar snapshot do relatório de transparência e políticas no Redis
        transparency_report = {
            "generated_at": now.isoformat(),
            "timezone": "America/Sao_Paulo",
            "active_products_count": Product.objects.filter(is_active=True).count(),
            "approved_reviews_count": ProductReview.objects.filter(is_approved=True).count(),
            "active_coupons_count": Coupon.objects.filter(status="ACTIVE").count(),
            "policies_version": "2026.11-LGPD",
        }
        cache.set(
            "compliance:transparency-snapshot:v1",
            transparency_report,
            timeout=93600,  # 26 horas (cobre as 24h do dia + 2h de margem de segurança)
        )

        logger.info(
            "job2_03am_completed expired_coupons=%d expired_otps=%d purged_otps=%d",
            expired_coupons_count,
            expired_otps_count,
            purged_otps_count,
        )
        return {
            "status": "COMPLETED",
            "expired_coupons": expired_coupons_count,
            "expired_otps": expired_otps_count,
            "purged_otps": purged_otps_count,
            "snapshot_cached": True,
        }
```

```python
# 3. Suíte Completa de Testes em ecommerce-lab/integracao-api/tests/test_projeto_pratico_07.py
from datetime import timedelta
from django.core.cache import cache
from django.utils import timezone
import pytest

from integracao.models import Coupon, OtpTransaction
from integracao.periodic_tasks import (
    daily_cleanup_and_transparency_snapshot_job,
    distributed_periodic_job_guard,
    sync_app_reviews_and_popular_search_terms_job,
)
from integracao.schedules import seed_dynamic_periodic_tasks_in_db


@pytest.fixture(autouse=True)
def flush_redis():
    cache.clear()
    yield
    cache.clear()


@pytest.mark.django_db
def test_job1_10m_prevents_overlap_with_redis_lock_and_caches_popular_search_terms():
    """
    Valida o Requisito 2 do Projeto Prático 7:
    - Se uma execução anterior do Job 1 ainda detém o lock no Redis, a nova execução
      retorna imediatamente `SKIPPED_LOCKED` sem sobrepor processamento.
    - Quando o lock é liberado, o Job 1 sincroniza `popular-search-terms` e avaliações das lojas de apps,
      além de gravar o heartbeat de saúde no Redis.
    """
    with distributed_periodic_job_guard(
        job_name="sync_reviews_and_popular_terms",
        lock_timeout_sec=120,
    ) as first_acquired:
        assert first_acquired is True

        # Disparo concorrente enquanto o Worker 1 ainda está rodando:
        second_attempt = sync_app_reviews_and_popular_search_terms_job()
        assert second_attempt["status"] == "SKIPPED_LOCKED"

    # Após a saída do bloco `with` (lock liberado via script Lua no Redis), o job roda com sucesso:
    result = sync_app_reviews_and_popular_search_terms_job()
    assert result["status"] == "COMPLETED"
    assert result["terms_count"] == 5

    popular_terms = cache.get("seo:popular-search-terms:v1")
    app_ratings = cache.get("store:app-ratings-summary:v1")
    heartbeat = cache.get("heartbeat:periodic:v1:sync_reviews_and_popular_terms")

    assert popular_terms is not None and popular_terms[0]["term"] == "geladeira frost free"
    assert app_ratings["google_play"]["rating"] == 4.8
    assert heartbeat["status"] == "SUCCEEDED"


@pytest.mark.django_db
def test_job2_daily_03am_expires_coupons_cleans_otps_and_builds_transparency_snapshot():
    """
    Valida o Requisito 3 do Projeto Prático 7:
    - Expira cupons com `valid_until < now` e preserva cupons futuros.
    - Expira OTPs pendentes há mais de 15 min e expurga do banco OTPs com mais de 7 dias.
    - Gera o snapshot consolidado de transparência/políticas no cache Redis.
    """
    now = timezone.now()

    expired_coupon = Coupon.objects.create(
        code="BLACKFRIDAY10",
        discount_percent=10,
        valid_until=now - timedelta(hours=2),
        status="ACTIVE",
    )
    active_coupon = Coupon.objects.create(
        code="NATAL15",
        discount_percent=15,
        valid_until=now + timedelta(days=5),
        status="ACTIVE",
    )

    stale_otp = OtpTransaction.objects.create(identifier="11122233344", channel="sms", status="PENDING")
    OtpTransaction.objects.filter(id=stale_otp.id).update(created_at=now - timedelta(minutes=25))

    old_otp_to_purge = OtpTransaction.objects.create(
        identifier="99988877766", channel="whatsapp", status="VALIDATED"
    )
    OtpTransaction.objects.filter(id=old_otp_to_purge.id).update(created_at=now - timedelta(days=10))

    result = daily_cleanup_and_transparency_snapshot_job(batch_delete_limit=500)

    assert result["status"] == "COMPLETED"
    assert result["expired_coupons"] == 1
    assert result["expired_otps"] == 1
    assert result["purged_otps"] == 1

    expired_coupon.refresh_from_db()
    active_coupon.refresh_from_db()
    stale_otp.refresh_from_db()

    assert expired_coupon.status == "EXPIRED"
    assert active_coupon.status == "ACTIVE"
    assert stale_otp.status == "EXPIRED"
    assert not OtpTransaction.objects.filter(id=old_otp_to_purge.id).exists()

    snapshot = cache.get("compliance:transparency-snapshot:v1")
    assert snapshot is not None
    assert snapshot["active_coupons_count"] == 1
    assert snapshot["timezone"] == "America/Sao_Paulo"


@pytest.mark.django_db
def test_seed_dynamic_periodic_tasks_registers_jobs_in_django_celery_beat():
    task_names = seed_dynamic_periodic_tasks_in_db()
    assert len(task_names) == 2
```

<div class="callout-dica">
<p><strong>Checklist de Code Review do Projeto Prático 7 (Fechamento da Fase 4):</strong></p>
<ol>
  <li><strong>Auditoria de Singleton no Docker Compose:</strong> Verifique com <code>docker compose ps</code> que existe exatamente 1 container <code>celery-beat</code> rodando com <code>--scheduler django_celery_beat.schedulers:DatabaseScheduler</code>.</li>
  <li><strong>Teste de Lock Contra Disparo Duplo:</strong> Execute <code>pytest tests/test_projeto_pratico_07.py -v</code> e confirme que a tentativa concorrente dentro do bloco do <code>distributed_periodic_job_guard</code> retorna <code>SKIPPED_LOCKED</code> em menos de 2ms.</li>
  <li><strong>Inspeção no Django Admin:</strong> Acesse <code>/admin/django_celery_beat/periodictask/</code> e confirme que os Jobs 1 e 2 aparecem com <code>expire_seconds</code> configurados (`300` e `3600`) e crontabs associados ao timezone <code>America/Sao_Paulo</code>.</li>
</ol>
</div>

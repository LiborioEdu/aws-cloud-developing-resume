# Dossiê de Pesquisa Oficial — Módulo 4 (Trilha 4): Python Moderno & Ferramental de Engenharia (Docker, Tipagem, Concorrência e Testes)

> **Escopo do Documento:** Pesquisa aprofundada de documentação oficial, assinaturas de API, padrões de código de produção e armadilhas (*pitfalls*) para os **Módulos 4.1, 4.2, 4.3, 4.4** e o **Projeto Prático 4 (Cliente Integrador Resiliente de Catálogo e Frete — CLI + Pytest + Docker)**, iniciando a Fase 3 do back-end (`ecommerce-lab/integracao-api/`).
> **Destinatário:** Antigravity Professor (insumo técnico para aula e construção contínua do pacote `core_integracao/` em `ecommerce-lab/integracao-api/`).

---

## 1. Referências de Documentação Oficial Validadas

| Tecnologia / Padrão | Tópico Oficial | URL de Referência |
| :--- | :--- | :--- |
| **Python 3.12 Standard Library** | `dataclasses` (`frozen=True`, `slots=True`), `typing` (`Protocol`, `TypedDict`, `ParamSpec`) | `https://docs.python.org/3.12/library/dataclasses.html` e `https://docs.python.org/3.12/library/typing.html` |
| **Python 3.12 Standard Library** | `itertools` (`islice`, `batched`, `chain`), `collections` (`defaultdict`, `Counter`, `deque`), `contextlib`, `functools.wraps` | `https://docs.python.org/3.12/library/itertools.html` e `https://docs.python.org/3.12/library/contextlib.html` |
| **Pydantic v2** | Models, `ConfigDict`, `Field`, `@field_validator(mode='before')`, `@model_validator`, `Decimal` | `https://docs.pydantic.dev/latest/concepts/validators/` |
| **HTTPX** | `httpx.Client` / `httpx.AsyncClient`, Timeouts, Connection Pooling (`Limits`) & `MockTransport` | `https://www.python-httpx.org/advanced/timeouts/` e `https://www.python-httpx.org/advanced/transports/` |
| **Python `asyncio` & `concurrent.futures`** | Event Loop, `asyncio.wait`, `asyncio.wait_for`, `ThreadPoolExecutor`, `ProcessPoolExecutor` | `https://docs.python.org/3.12/library/asyncio-task.html` |
| **Pytest** | Fixtures, `@pytest.mark.parametrize`, `monkeypatch` | `https://docs.pytest.org/en/stable/how-to/parametrize.html` |
| **Docker & Docker Compose** | Multi-stage builds for Python wheels, non-root user & Service Healthchecks | `https://docs.docker.com/build/building/multi-stage/` |

---

## 2. Módulo 4.1 — Python Profissional e Estruturas de Dados

### 2.1 Fundamento Técnico e Por Que Existe no E-commerce
No back-end de integração (`integracao-api/`), o serviço Python processa lotes de dezenas de milhares de SKUs vindos do ERP, calcula regras de frete por faixa de CEP e consolida cotações de múltiplas transportadoras:
- **Generators (`yield`) e `itertools` (`islice`, `batched`):** Permitem processar catálogos de 100.000 produtos em *streaming* de memória constante $O(1)$, em vez de alocar listas gigantes na RAM.
- **`collections` (`defaultdict`, `Counter`, `deque`):**
  - `defaultdict(list)` agrupa SKUs por `product_id` ou faixas de CEP por UF em uma única passagem $O(N)$ sem `if key not in dict`;
  - `Counter` contabiliza distribuição de estrelas de avaliações (`1..5`) ou erros por transportadora;
  - `deque(maxlen=1000)` mantém janela deslizante de latências/telemetria com inserção e remoção $O(1)$ nas extremidades.
- **Imutabilidade com `@dataclass(frozen=True, slots=True)` e `NamedTuple`:**
  - Objetos de domínio como `FreightQuoteOption` ou `CatalogSkuSnapshot` representam fatos imutáveis (Value Objects). Com `frozen=True`, qualquer tentativa acidental de alterar o preço de uma cotação já calculada lança `FrozenInstanceError`. Com `slots=True` (Python 3.10+), o Python elimina o `__dict__` por instância, reduzindo o consumo de RAM em ~40–50% ao instanciar milhares de SKUs.
- **Context Managers (`contextlib.contextmanager`) e Decorators (`functools.wraps`):**
  - Isolam preocupações transversais (*cross-cutting concerns*): medição de tempo de execução, abertura/fechamento determinístico de sessões HTTP/arquivos e políticas de *retry* com *exponential backoff* + *jitter*.

### 2.2 Código de Produção — Modelos Imutáveis, Batching com Generators, Context Manager de Telemetria e Decorator de Retry (`core_integracao/domain.py`)

```python
# integracao-api/core_integracao/domain.py
from collections import Counter, defaultdict, deque
from contextlib import contextmanager
from dataclasses import dataclass, field
from decimal import Decimal, ROUND_HALF_UP
from functools import wraps
from itertools import islice
import logging
import random
import time
from typing import Callable, Iterable, Iterator, NamedTuple, ParamSpec, TypeVar

P = ParamSpec("P")
R = TypeVar("R")
T = TypeVar("T")

logger = logging.getLogger("core_integracao")


class CepRange(NamedTuple):
    """Faixa de CEP leve e imutável (tupla nomeada com baixíssimo overhead de memória)."""
    state_uf: str
    cep_start: str
    cep_end: str
    base_cost: Decimal
    base_days: int

    def contains(self, cep: str) -> bool:
        clean = "".join(ch for ch in cep if ch.isdigit())
        return len(clean) == 8 and self.cep_start <= clean <= self.cep_end


@dataclass(frozen=True, slots=True)
class CatalogSkuDomain:
    """Entidade imutável de SKU de catálogo com aritmética monetária exata em Decimal."""
    sku_id: str
    product_id: str
    name: str
    weight_kg: Decimal
    list_price: Decimal
    sale_price: Decimal
    stock_quantity: int

    @property
    def effective_price(self) -> Decimal:
        if Decimal("0.00") < self.sale_price < self.list_price:
            return self.sale_price.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        return self.list_price.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

    @property
    def is_available(self) -> bool:
        return self.stock_quantity > 0 and self.effective_price > Decimal("0.00")


@dataclass(frozen=True, slots=True)
class ShippingOptionDomain:
    """Value Object imutável retornado para uma opção de entrega calculada."""
    carrier_code: str
    service_name: str
    freight_value: Decimal
    delivery_days: int
    sku_id: str


def chunked_iterable(iterable: Iterable[T], chunk_size: int = 500) -> Iterator[tuple[T, ...]]:
    """
    Generator que fatia qualquer iterável em tuplas de tamanho `chunk_size`
    usando itertools.islice sem carregar a coleção inteira na memória RAM.
    """
    if chunk_size < 1:
        raise ValueError("chunk_size deve ser >= 1")
    iterator = iter(iterable)
    while batch := tuple(islice(iterator, chunk_size)):
        yield batch


def group_skus_by_product(skus: Iterable[CatalogSkuDomain]) -> dict[str, list[CatalogSkuDomain]]:
    """Agrupa SKUs disponíveis por product_id em O(N) usando collections.defaultdict."""
    grouped: dict[str, list[CatalogSkuDomain]] = defaultdict(list)
    for sku in skus:
        if sku.is_available:
            grouped[sku.product_id].append(sku)
    return dict(grouped)


@contextmanager
def integration_timer(operation_name: str, extra_tags: dict[str, str] | None = None) -> Iterator[dict[str, float]]:
    """
    Context Manager para medir latência de blocos críticos garantindo log mesmo em caso de exceção.
    """
    metrics = {"elapsed_ms": 0.0}
    start = time.perf_counter()
    status = "ok"
    try:
        yield metrics
    except Exception:
        status = "error"
        raise
    finally:
        elapsed_ms = (time.perf_counter() - start) * 1000.0
        metrics["elapsed_ms"] = round(elapsed_ms, 2)
        logger.info(
            "telemetry op=%s status=%s elapsed_ms=%.2f tags=%s",
            operation_name,
            status,
            elapsed_ms,
            extra_tags or {},
        )


def retry_with_backoff(
    max_attempts: int = 3,
    base_delay_sec: float = 0.15,
    max_delay_sec: float = 2.0,
    jitter: bool = True,
    retryable_exceptions: tuple[type[BaseException], ...] = (TimeoutError, ConnectionError),
    sleep_fn: Callable[[float], None] = time.sleep,
) -> Callable[[Callable[P, R]], Callable[P, R]]:
    """
    Decorator parametrizado de produção com functools.wraps, backoff exponencial e Full Jitter.
    Permite injetar `sleep_fn` nos testes Pytest para execução instantânea sem esperar relógio real.
    """
    if max_attempts < 1:
        raise ValueError("max_attempts deve ser >= 1")

    def decorator(func: Callable[P, R]) -> Callable[P, R]:
        @wraps(func)
        def wrapper(*args: P.args, **kwargs: P.kwargs) -> R:
            last_error: BaseException | None = None
            for attempt in range(1, max_attempts + 1):
                try:
                    with integration_timer(func.__name__, {"attempt": str(attempt)}):
                        return func(*args, **kwargs)
                except retryable_exceptions as exc:
                    last_error = exc
                    if attempt >= max_attempts:
                        logger.error(
                            "retry_exhausted fn=%s attempts=%d err=%s",
                            func.__name__,
                            attempt,
                            exc,
                        )
                        raise
                    raw_delay = min(max_delay_sec, base_delay_sec * (2 ** (attempt - 1)))
                    delay = random.uniform(raw_delay * 0.5, raw_delay) if jitter else raw_delay
                    logger.warning(
                        "retrying_call fn=%s attempt=%d/%d delay_sec=%.3f err=%s",
                        func.__name__,
                        attempt,
                        max_attempts,
                        delay,
                        exc,
                    )
                    sleep_fn(delay)
            assert last_error is not None
            raise last_error

        return wrapper

    return decorator
```

### 2.3 Armadilhas de Produção (Pitfalls) do Módulo 4.1
1. **Exaustão Silenciosa de Generators:**
   - Um generator (`(x for x in items)` ou função com `yield`) só pode ser iterado **uma única vez**. Na segunda tentativa (`for x in gen:`), ele está exaurido e o loop resulta em `0` iterações sem lançar erro! Se uma função precisar percorrer os dados duas vezes, receba `Sequence[T]` ou processe as duas métricas em uma única passagem.
2. **Esquecer `@functools.wraps(func)` ao criar Decorators:**
   - Sem `@wraps(func)`, a função decorada perde seu `__name__`, `__doc__` e `__annotations__` (passando a se chamar `"wrapper"`). Isso quebra logs de telemetria, geração de schemas OpenAPI no DRF/FastAPI e introspecção de tipos do Pydantic.
3. **Usar `itertools.groupby` sem ordenar os dados antes:**
   - `itertools.groupby(data, key=...)` só agrupa elementos **consecutivos** iguais (como o `uniq` do Unix). Se a lista não estiver ordenada pela mesma `key`, ele criará múltiplos grupos fragmentados para a mesma chave. Para agrupamento geral em memória, use sempre `collections.defaultdict(list)`.

---

## 3. Módulo 4.2 — Type Hints, Validação de Dados e Consumo HTTP

### 3.1 Fundamento Técnico: Sanitização de Payloads Sujos com Pydantic v2 + Clientes HTTP Resilientes
Ao integrar o e-commerce com APIs legadas de transportadoras (Correios, Jadlog, Braspress) e ERPs corporativos:
- **Payloads Sujos são a Regra:** Campos de valor de frete ou preço vêm como `"0.00"`, `""` (string vazia), `"   "`, `"null"`, `None` ou `"R$ 45,90"`; prazos vêm como `"5"` (string) ou `"0"`; nomes de serviço vêm nulos.
- **`typing.Protocol` (Structural Subtyping / Duck Typing Estático):** Permite definir a interface `CarrierClientProtocol` sem acoplar o código de domínio à implementação concreta (`httpx`, `requests` ou cliente fake de teste).
- **Resiliência HTTP (`httpx.Client` / `requests.Session`):**
  1. **Connection Pooling:** Reutilizar a mesma instância de `httpx.Client` mantém conexões TCP/TLS vivas (*Keep-Alive*), economizando ~100–200ms de handshake SSL a cada cotação de frete na PDP.
  2. **Timeouts Explícitos em 4 Fases (`connect`, `read`, `write`, `pool`):** Nunca usar `timeout=None`. Se uma transportadora congelar, o timeout de `read=1.5` aborta a espera rapidamente sem travar os workers da API.
  3. **Tratamento Diferenciado de Erros HTTP:** Erros `502 Bad Gateway`, `503 Service Unavailable`, `504 Gateway Timeout` e `429 Too Many Requests` são **falhas transitórias** (elegíveis para retry); já erros `400 Bad Request` ou `422 Unprocessable Entity` (ex.: CEP inexistente) são **erros definitivos de contrato** e **não devem sofrer retry**.

### 3.2 Código de Produção — Schemas Pydantic v2 Sanitizadores + Cliente HTTP Resiliente (`core_integracao/http_client.py`)

```python
# integracao-api/core_integracao/schemas.py
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
import re
from typing import Any, Protocol
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

CEP_DIGITS_RE = re.compile(r"\D+")


def parse_dirty_decimal(raw: Any, field_label: str = "valor") -> Decimal:
    """
    Normaliza strings sujas de ERP/Transportadoras ('0.00', '', 'null', None, 'R$ 1.234,56')
    para Decimal com 2 casas decimais.
    """
    if raw is None or isinstance(raw, bool):
        return Decimal("0.00")
    if isinstance(raw, Decimal):
        return raw.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    if isinstance(raw, (int, float)):
        return Decimal(str(raw)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    if isinstance(raw, str):
        cleaned = raw.strip()
        if not cleaned or cleaned.lower() in ("null", "none", "n/a", "-"):
            return Decimal("0.00")
        cleaned = cleaned.replace("R$", "").replace(" ", "")
        # Trata formato brasileiro '1.234,56' vs formato americano '1234.56'
        if "," in cleaned and "." in cleaned:
            cleaned = cleaned.replace(".", "").replace(",", ".")
        elif "," in cleaned:
            cleaned = cleaned.replace(",", ".")
        try:
            return Decimal(cleaned).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        except InvalidOperation as exc:
            raise ValueError(f"{field_label} monetário inválido: {raw!r}") from exc
    raise ValueError(f"Tipo inválido para {field_label}: {type(raw).__name__}")


class FreightQuoteRequestSchema(BaseModel):
    """Contrato de entrada validado antes de consultar transportadoras."""
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    cep: str
    sku_id: str = Field(min_length=1, max_length=64)
    quantity: int = Field(default=1, ge=1, le=999)
    unit_weight_kg: Decimal = Field(default=Decimal("1.00"), gt=Decimal("0.00"))
    unit_price: Decimal = Field(gt=Decimal("0.00"))

    @field_validator("cep", mode="before")
    @classmethod
    def sanitize_cep(cls, v: Any) -> str:
        if v is None:
            raise ValueError("CEP é obrigatório.")
        digits = CEP_DIGITS_RE.sub("", str(v))
        if len(digits) != 8 or digits == "00000000":
            raise ValueError(f"CEP inválido: {v!r}. Deve conter 8 dígitos numéricos.")
        return digits

    @field_validator("unit_weight_kg", "unit_price", mode="before")
    @classmethod
    def sanitize_decimals(cls, v: Any) -> Decimal:
        return parse_dirty_decimal(v)


class ExternalCarrierQuoteResponseSchema(BaseModel):
    """
    Contrato de saída que sanitiza respostas sujas vindas de APIs externas de transportadoras/ERP.
    Trata campos '0.00', strings vazias, nulos e normaliza flags de frete grátis.
    """
    model_config = ConfigDict(str_strip_whitespace=True, extra="ignore")

    carrier_code: str = Field(min_length=2)
    service_name: str = Field(default="Entrega Padrão")
    freight_value: Decimal = Field(default=Decimal("0.00"), ge=Decimal("0.00"))
    delivery_days: int = Field(ge=1, le=120)
    is_free_shipping: bool = False

    @field_validator("carrier_code", mode="before")
    @classmethod
    def normalize_carrier_code(cls, v: Any) -> str:
        if v is None or not str(v).strip():
            raise ValueError("carrier_code não pode ser vazio ou nulo.")
        return str(v).strip().upper()

    @field_validator("service_name", mode="before")
    @classmethod
    def fallback_dirty_service_name(cls, v: Any) -> str:
        if v is None:
            return "Entrega Padrão"
        cleaned = str(v).strip()
        if not cleaned or cleaned.lower() in ("null", "none"):
            return "Entrega Padrão"
        return cleaned

    @field_validator("freight_value", mode="before")
    @classmethod
    def sanitize_freight_value(cls, v: Any) -> Decimal:
        val = parse_dirty_decimal(v, "freight_value")
        if val < Decimal("0.00"):
            raise ValueError("freight_value não pode ser negativo.")
        return val

    @field_validator("delivery_days", mode="before")
    @classmethod
    def sanitize_delivery_days(cls, v: Any) -> int:
        if v is None or (isinstance(v, str) and not v.strip()):
            raise ValueError("delivery_days ausente no payload da transportadora.")
        try:
            days = int(str(v).strip())
        except ValueError as exc:
            raise ValueError(f"delivery_days inválido: {v!r}") from exc
        if days < 1:
            raise ValueError("delivery_days deve ser >= 1 dia útil.")
        return days

    @model_validator(mode="after")
    def sync_free_shipping_flag(self) -> "ExternalCarrierQuoteResponseSchema":
        if self.freight_value == Decimal("0.00"):
            self.is_free_shipping = True
        return self
```

```python
# integracao-api/core_integracao/http_client.py
from typing import Callable
import httpx
from .domain import retry_with_backoff
from .schemas import ExternalCarrierQuoteResponseSchema, FreightQuoteRequestSchema

TRANSIENT_HTTP_STATUS_CODES = {408, 429, 500, 502, 503, 504}


class TransientUpstreamError(ConnectionError):
    """Exceção lançada em timeouts ou erros HTTP 502/503/504 elegíveis para retry."""


class PermanentIntegrationError(RuntimeError):
    """Exceção lançada em erros 4xx (exceto 408/429) que NÃO devem sofrer retry."""


class ResilientCarrierHttpClient:
    """
    Cliente HTTP de produção com pool de conexões persistente, timeouts granulares
    e retry automático com backoff exponencial apenas para falhas transitórias.
    """

    def __init__(
        self,
        base_url: str,
        api_key: str = "",
        connect_timeout: float = 0.6,
        read_timeout: float = 1.5,
        max_connections: int = 50,
        max_keepalive: int = 20,
        transport: httpx.BaseTransport | None = None,
        sleep_fn: Callable[[float], None] | None = None,
    ) -> None:
        timeout_cfg = httpx.Timeout(
            timeout=read_timeout,
            connect=connect_timeout,
            read=read_timeout,
            write=1.0,
            pool=0.5,
        )
        limits_cfg = httpx.Limits(
            max_connections=max_connections,
            max_keepalive_connections=max_keepalive,
            keepalive_expiry=30.0,
        )
        headers = {
            "Accept": "application/json",
            "Content-Type": "application/json",
            "User-Agent": "ArmazemParaiba-IntegracaoAPI/1.0",
        }
        if api_key:
            headers["X-Api-Key"] = api_key

        self._client = httpx.Client(
            base_url=base_url,
            timeout=timeout_cfg,
            limits=limits_cfg,
            headers=headers,
            transport=transport,
        )
        self._sleep_fn = sleep_fn

    def quote_shipping(self, request_data: FreightQuoteRequestSchema) -> list[ExternalCarrierQuoteResponseSchema]:
        decorator = retry_with_backoff(
            max_attempts=3,
            base_delay_sec=0.15,
            jitter=False,
            retryable_exceptions=(TransientUpstreamError,),
            **({"sleep_fn": self._sleep_fn} if self._sleep_fn else {}),
        )
        return decorator(self._do_quote_request)(request_data)

    def _do_quote_request(self, request_data: FreightQuoteRequestSchema) -> list[ExternalCarrierQuoteResponseSchema]:
        try:
            response = self._client.post(
                "/v1/shipping/quotes",
                json={
                    "cep": request_data.cep,
                    "sku_id": request_data.sku_id,
                    "quantity": request_data.quantity,
                    "weight_kg": str(request_data.unit_weight_kg),
                    "price": str(request_data.unit_price),
                },
            )
        except (httpx.TimeoutException, httpx.NetworkError) as exc:
            raise TransientUpstreamError(f"Falha de rede/timeout ao consultar transportadora: {exc}") from exc

        if response.status_code in TRANSIENT_HTTP_STATUS_CODES:
            raise TransientUpstreamError(
                f"Transportadora indisponível temporariamente (HTTP {response.status_code})"
            )

        if response.status_code >= 400:
            raise PermanentIntegrationError(
                f"Rejeição definitiva da transportadora (HTTP {response.status_code}): {response.text}"
            )

        raw_json = response.json()
        raw_list = raw_json.get("quotes", raw_json) if isinstance(raw_json, dict) else raw_json
        if not isinstance(raw_list, list):
            raise PermanentIntegrationError("Formato de resposta inesperado: 'quotes' não é uma lista.")

        return [ExternalCarrierQuoteResponseSchema.model_validate(item) for item in raw_list]

    def close(self) -> None:
        self._client.close()

    def __enter__(self) -> "ResilientCarrierHttpClient":
        return self

    def __exit__(self, exc_type, exc_val, exc_tb) -> None:
        self.close()
```

### 3.3 Armadilhas de Produção (Pitfalls) do Módulo 4.2
1. **Fazer Retry em Erros `400 Bad Request` / `404 Not Found` / `ValidationError`:**
   - Se o cliente digitou um CEP inexistente e a transportadora retornou `HTTP 400`, tentar mais 3 vezes com backoff só multiplica a latência por 3x e desperdiça conexões do pool para receber o mesmo erro `400`. Apenas timeouts, `NetworkError` e códigos `408, 429, 500, 502, 503, 504` devem disparar retry.
2. **Usar `dict()` e `@validator` legados do Pydantic v1 no Pydantic v2:**
   - No Pydantic v2 (escrito em Rust via `pydantic-core`), `.dict()` foi substituído por `.model_dump()`, `.parse_obj()` por `.model_validate()` e `@validator(..., pre=True)` por `@field_validator(..., mode="before")`.

---

## 4. Módulo 4.3 — Concorrência e Assincronismo em Python

### 4.1 Matriz de Decisão: `threading` vs. `multiprocessing` vs. `asyncio`

| Modelo | Primitiva Principal | Impacto do GIL | Caso de Uso Real no E-commerce |
| :--- | :--- | :--- | :--- |
| **`asyncio`** | `async def`, `await`, `asyncio.wait`, `httpx.AsyncClient` | **Single-thread cooperativo** (o GIL não é gargalo porque o Event Loop cede controle durante o `await` de socket) | **Cotação paralela de frete na PDP** consultando 5 transportadoras simultaneamente com timeout global de `1.2s` e milhares de conexões SSE/WebSocket. |
| **`threading`** | `concurrent.futures.ThreadPoolExecutor` | As threads liberam o GIL durante syscalls de I/O de rede/disco, mas disputam o GIL em código Python e têm custo de memória de stack (~8MB por thread no Linux) | Paralelizar chamadas a SDKs síncronos legados (ex.: driver SOAP/XML antigo de ERP que não possui suporte `async`). |
| **`multiprocessing`** | `concurrent.futures.ProcessPoolExecutor` | **Contorna o GIL completamente** (1 interpretador Python e 1 GIL independente por processo de SO) | Cargas **CPU-bound** pesadas (redimensionamento/compressão de imagens de catálogo, geração de relatórios PDF grandes, criptografia em massa). |

### 4.2 Código de Produção — Cotação Paralela em Múltiplas Transportadoras com Timeout Global e Degradação Graciosa (`core_integracao/async_aggregator.py`)

Se a PDP consulta **4 transportadoras** (Correios, Jadlog, Total Express e Frota Própria Armazém Paraíba) e a API da Total Express está fora do ar demorando 15 segundos para responder:
- Se consultarmos em série: o cliente espera $0.2 + 0.3 + 15.0 + 0.1 = 15.6\text{ s}$ (abandono de carrinho!);
- Com `asyncio.wait(..., timeout=1.2)`: as 4 requisições disparam juntas no instante $t=0$. Em $t=0.3\text{ s}$, 3 transportadoras já responderam. Em $t=1.2\text{ s}$, o agregador cancela a task pendente da transportadora lenta e **retorna imediatamente as 3 opções válidas ordenadas pelo menor preço**!

```python
# integracao-api/core_integracao/async_aggregator.py
import asyncio
import logging
import httpx
from .schemas import ExternalCarrierQuoteResponseSchema, FreightQuoteRequestSchema

logger = logging.getLogger("core_integracao.async_aggregator")


async def _fetch_carrier_quotes_async(
    client: httpx.AsyncClient,
    carrier_name: str,
    endpoint_url: str,
    request_data: FreightQuoteRequestSchema,
) -> list[ExternalCarrierQuoteResponseSchema]:
    response = await client.post(
        endpoint_url,
        json={
            "cep": request_data.cep,
            "sku_id": request_data.sku_id,
            "quantity": request_data.quantity,
            "weight_kg": str(request_data.unit_weight_kg),
            "price": str(request_data.unit_price),
        },
    )
    response.raise_for_status()
    payload = response.json()
    raw_quotes = payload.get("quotes", payload) if isinstance(payload, dict) else payload
    return [ExternalCarrierQuoteResponseSchema.model_validate(item) for item in raw_quotes]


async def quote_multiple_carriers_with_global_timeout(
    carriers_endpoints: dict[str, str],
    request_data: FreightQuoteRequestSchema,
    global_timeout_sec: float = 1.2,
    transport: httpx.AsyncBaseTransport | None = None,
) -> list[ExternalCarrierQuoteResponseSchema]:
    """
    Dispara cotações em paralelo para todas as transportadoras configuradas,
    aplica um SLA rígido (`global_timeout_sec`), cancela as que excederem o tempo
    e consolida as opções válidas ordenadas por menor preço e menor prazo.
    """
    if not carriers_endpoints:
        return []

    async with httpx.AsyncClient(
        timeout=httpx.Timeout(global_timeout_sec),
        limits=httpx.Limits(max_connections=50, max_keepalive_connections=20),
        transport=transport,
    ) as client:
        task_to_carrier: dict[asyncio.Task, str] = {
            asyncio.create_task(
                _fetch_carrier_quotes_async(client, carrier_name, url, request_data),
                name=f"quote_{carrier_name}",
            ): carrier_name
            for carrier_name, url in carriers_endpoints.items()
        }

        done, pending = await asyncio.wait(
            task_to_carrier.keys(),
            timeout=global_timeout_sec,
            return_when=asyncio.ALL_COMPLETED,
        )

        # Cancela limpa e cooperativamente qualquer transportadora que estourou o SLA global
        for pending_task in pending:
            carrier_name = task_to_carrier[pending_task]
            logger.warning(
                "carrier_global_timeout_exceeded carrier=%s sla_sec=%.2f",
                carrier_name,
                global_timeout_sec,
            )
            pending_task.cancel()

        if pending:
            await asyncio.gather(*pending, return_exceptions=True)

        aggregated: list[ExternalCarrierQuoteResponseSchema] = []
        for finished_task in done:
            carrier_name = task_to_carrier[finished_task]
            if finished_task.cancelled():
                continue
            exc = finished_task.exception()
            if exc is not None:
                logger.warning("carrier_quote_failed carrier=%s err=%s", carrier_name, exc)
                continue
            aggregated.extend(finished_task.result())

        # Ordena determinísticamente: menor valor de frete primeiro; empate desempatado por menor prazo
        aggregated.sort(key=lambda q: (q.freight_value, q.delivery_days))
        return aggregated
```

### 4.3 Armadilhas de Produção (Pitfalls) do Módulo 4.3
1. **Não fazer `await asyncio.gather(*pending, return_exceptions=True)` após `pending_task.cancel()`:**
   - Em Python `asyncio`, chamar `task.cancel()` apenas agenda o lançamento de `CancelledError` na próxima iteração do Event Loop. Se você sair do bloco `async with httpx.AsyncClient() as client:` sem aguardar as tasks canceladas encerrarem, o cliente fecha o pool enquanto as tasks ainda estão limpando seus sockets, gerando warnings `Task was destroyed but it is pending!`.
2. **Criar `ProcessPoolExecutor` para fazer chamadas HTTP:**
   - Fazer fork de processos Python inteiros (~50MB cada) apenas para aguardar socket de rede é um desperdício massivo de CPU e RAM. Para rede (I/O-bound), use `asyncio` (ou `ThreadPoolExecutor` se a biblioteca for estritamente síncrona).

---

## 5. Módulo 4.4 & Projeto Prático 4 — Testes Offline com Pytest, Dockerfile Multi-Stage e Docker Compose

### 5.1 Suíte Completa Pytest 100% Offline (`tests/test_projeto_pratico_04.py`)
Utilizando `httpx.MockTransport`, `@pytest.mark.parametrize` e fixtures, testamos todos os fluxos exigidos pelo **Projeto Prático 4** (sucesso com sanitização de payloads sujos `"0.00"`/strings vazias/nulos, retry automático em HTTP 503 até recuperar, timeout de rede e falha de validação em payload inválido) **sem abrir nenhum socket real de rede**:

```python
# integracao-api/tests/test_projeto_pratico_04.py
import asyncio
from decimal import Decimal
import httpx
import pytest
from pydantic import ValidationError

from core_integracao.async_aggregator import quote_multiple_carriers_with_global_timeout
from core_integracao.http_client import (
    PermanentIntegrationError,
    ResilientCarrierHttpClient,
    TransientUpstreamError,
)
from core_integracao.schemas import (
    ExternalCarrierQuoteResponseSchema,
    FreightQuoteRequestSchema,
)


@pytest.fixture
def valid_quote_request() -> FreightQuoteRequestSchema:
    return FreightQuoteRequestSchema(
        cep="64.000-000",
        sku_id="SKU-GEL-110V",
        quantity=1,
        unit_weight_kg="42,5",
        unit_price="R$ 2.899,90",
    )


# 1. Testes parametrizados de sanitização Pydantic v2 para payloads sujos de ERP/Transportadoras
@pytest.mark.parametrize(
    "raw_freight,raw_service,expected_freight,expected_service,expected_free",
    [
        ("0.00", "", Decimal("0.00"), "Entrega Padrão", True),
        ("", None, Decimal("0.00"), "Entrega Padrão", True),
        (None, "   ", Decimal("0.00"), "Entrega Padrão", True),
        ("null", "null", Decimal("0.00"), "Entrega Padrão", True),
        ("R$ 49,90", "Expresso Armazém", Decimal("49.90"), "Expresso Armazém", False),
        (125.5, "Jadlog Package", Decimal("125.50"), "Jadlog Package", False),
    ],
)
def test_pydantic_sanitizes_dirty_carrier_payloads(
    raw_freight, raw_service, expected_freight, expected_service, expected_free
):
    model = ExternalCarrierQuoteResponseSchema.model_validate(
        {
            "carrier_code": " jadlog ",
            "service_name": raw_service,
            "freight_value": raw_freight,
            "delivery_days": "5",
        }
    )
    assert model.carrier_code == "JADLOG"
    assert model.freight_value == expected_freight
    assert model.service_name == expected_service
    assert model.is_free_shipping is expected_free
    assert model.delivery_days == 5


@pytest.mark.parametrize(
    "invalid_payload",
    [
        {"carrier_code": "", "freight_value": "10.00", "delivery_days": 3},
        {"carrier_code": "CORREIOS", "freight_value": "-5.00", "delivery_days": 3},
        {"carrier_code": "CORREIOS", "freight_value": "abc", "delivery_days": 3},
        {"carrier_code": "CORREIOS", "freight_value": "10.00", "delivery_days": 0},
    ],
)
def test_pydantic_rejects_corrupted_contract_payloads(invalid_payload):
    with pytest.raises(ValidationError):
        ExternalCarrierQuoteResponseSchema.model_validate(invalid_payload)


# 2. Teste de Retry com Backoff Exponencial (falha 503 nas 2 primeiras tentativas e sucesso na 3ª)
def test_http_client_retries_on_503_and_succeeds_on_third_attempt(valid_quote_request):
    call_count = 0
    recorded_sleeps: list[float] = []

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal call_count
        call_count += 1
        if call_count < 3:
            return httpx.Response(503, json={"detail": "Service Temporarily Unavailable"})
        return httpx.Response(
            200,
            json={
                "quotes": [
                    {
                        "carrier_code": "ARMAZEM_FROTA",
                        "service_name": "",
                        "freight_value": "0.00",
                        "delivery_days": 2,
                    }
                ]
            },
        )

    transport = httpx.MockTransport(handler)
    with ResilientCarrierHttpClient(
        base_url="https://carrier.internal",
        transport=transport,
        sleep_fn=recorded_sleeps.append,
    ) as client:
        quotes = client.quote_shipping(valid_quote_request)

    assert call_count == 3
    assert len(recorded_sleeps) == 2  # Backoff executado entre tentativa 1->2 e 2->3
    assert recorded_sleeps[1] > recorded_sleeps[0]
    assert len(quotes) == 1
    assert quotes[0].is_free_shipping is True
    assert quotes[0].service_name == "Entrega Padrão"


# 3. Teste de Timeout Exaurido e Erro 400 (Não deve fazer retry em erro 400!)
def test_http_client_does_not_retry_on_400_bad_request(valid_quote_request):
    call_count = 0

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal call_count
        call_count += 1
        return httpx.Response(400, json={"detail": "CEP fora da área de cobertura"})

    with ResilientCarrierHttpClient(
        base_url="https://carrier.internal",
        transport=httpx.MockTransport(handler),
        sleep_fn=lambda _: None,
    ) as client:
        with pytest.raises(PermanentIntegrationError):
            client.quote_shipping(valid_quote_request)

    assert call_count == 1  # Falha rápida: zero retries em HTTP 400!


def test_http_client_raises_after_exhausting_retries_on_timeout(valid_quote_request):
    call_count = 0

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal call_count
        call_count += 1
        raise httpx.ReadTimeout("Socket read timed out", request=request)

    with ResilientCarrierHttpClient(
        base_url="https://carrier.internal",
        transport=httpx.MockTransport(handler),
        sleep_fn=lambda _: None,
    ) as client:
        with pytest.raises(TransientUpstreamError):
            client.quote_shipping(valid_quote_request)

    assert call_count == 3


# 4. Teste de Cotação Paralela Asyncio com Timeout Global (descarta transportadora lenta e mantém as rápidas)
def test_async_aggregator_cancels_slow_carrier_and_returns_fast_ones(valid_quote_request):
    async def async_handler(request: httpx.Request) -> httpx.Response:
        if "slow-carrier" in str(request.url):
            await asyncio.sleep(5.0)  # Estoura o SLA global de 0.15s
            return httpx.Response(200, json={"quotes": []})
        if "jadlog" in str(request.url):
            return httpx.Response(
                200,
                json={"quotes": [{"carrier_code": "JADLOG", "freight_value": "39.90", "delivery_days": 4}]},
            )
        return httpx.Response(
            200,
            json={"quotes": [{"carrier_code": "FROTA_AP", "freight_value": "0.00", "delivery_days": 2}]},
        )

    endpoints = {
        "slow": "https://api.internal/slow-carrier",
        "jadlog": "https://api.internal/jadlog",
        "frota": "https://api.internal/frota",
    }

    results = asyncio.run(
        quote_multiple_carriers_with_global_timeout(
            carriers_endpoints=endpoints,
            request_data=valid_quote_request,
            global_timeout_sec=0.15,
            transport=httpx.MockTransport(async_handler),
        )
    )

    assert len(results) == 2
    assert results[0].carrier_code == "FROTA_AP"  # Ordenado pelo menor valor (0.00)
    assert results[1].carrier_code == "JADLOG"
```

### 5.2 `Dockerfile` Multi-Stage e `docker-compose.yml` de Produção do Monorepo (`ecommerce-lab/`)

```dockerfile
# ecommerce-lab/integracao-api/Dockerfile
# ============================================================================
# Stage 1: Builder — Compila dependências C/Rust (psycopg, pydantic-core) em wheels
# ============================================================================
FROM python:3.12-slim-bookworm AS builder

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /build

RUN apt-get update \
    && apt-get install -y --no-install-recommends build-essential libpq-dev \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip wheel --wheel-dir=/build/wheels -r requirements.txt

# ============================================================================
# Stage 2: Runtime — Imagem enxuta sem compiladores (gcc) e rodando como usuário não-root
# ============================================================================
FROM python:3.12-slim-bookworm AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONPATH=/app

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends libpq5 curl \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --system --gid 1001 appgroup \
    && useradd --system --uid 1001 --gid appgroup --no-create-home appuser

COPY --from=builder /build/wheels /wheels
RUN pip install --no-cache-dir --no-index --find-links=/wheels /wheels/* \
    && rm -rf /wheels

COPY --chown=appuser:appgroup . /app

USER appuser

EXPOSE 8000

CMD ["gunicorn", "config.asgi:application", "-k", "uvicorn.workers.UvicornWorker", "--bind", "0.0.0.0:8000", "--workers", "4", "--timeout", "30"]
```

```yaml
# ecommerce-lab/docker-compose.yml
services:
  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_DB: ecommerce_integracao
      POSTGRES_USER: armazem
      POSTGRES_PASSWORD: armazem_secret_dev
    ports:
      - "5432:5432"
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U armazem -d ecommerce_integracao"]
      interval: 5s
      timeout: 3s
      retries: 5

  redis:
    image: redis:7.2-alpine
    command: ["redis-server", "--appendonly", "yes", "--maxmemory", "256mb", "--maxmemory-policy", "allkeys-lru"]
    ports:
      - "6379:6379"
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 5s
      timeout: 3s
      retries: 5

  rabbitmq:
    image: rabbitmq:3.13-management-alpine
    ports:
      - "5672:5672"
      - "15672:15672"
    healthcheck:
      test: ["CMD", "rabbitmq-diagnostics", "-q", "ping"]
      interval: 10s
      timeout: 5s
      retries: 5

  integracao-api:
    build:
      context: ./integracao-api
      target: runtime
    env_file:
      - ./integracao-api/.env.example
    environment:
      DATABASE_URL: postgres://armazem:armazem_secret_dev@postgres:5432/ecommerce_integracao
      REDIS_URL: redis://redis:6379/0
      CELERY_BROKER_URL: amqp://guest:guest@rabbitmq:5672//
    ports:
      - "8000:8000"
    depends_on:
      postgres:
        condition: service_healthy
      redis:
        condition: service_healthy
      rabbitmq:
        condition: service_healthy

volumes:
  pgdata:
```

---

## 6. Checklist de Revisão de Código (Code Review Gate para o Módulo 4)

1. **Precisão Monetária e Imutabilidade:** Todos os modelos de domínio (`CatalogSkuDomain`, `ShippingOptionDomain`) usam `@dataclass(frozen=True, slots=True)` e `decimal.Decimal` (zero uso de `float` para valores financeiros)?
2. **Sanitização na Borda com Pydantic v2:** Os validadores `@field_validator(..., mode="before")` convertem `"0.00"`, `""`, `"null"`, `None` e `"R$ 49,90"` sem quebrar e rejeitam valores negativos ou prazos `<= 0`?
3. **Resiliência HTTP e Semântica de Retry:** O cliente reutiliza `httpx.Client` (Connection Pooling), define timeouts explícitos (`connect` e `read`) e faz retry com backoff exponencial **apenas** em falhas transitórias (timeouts/502/503/504), falhando imediatamente em `400 Bad Request`?
4. **Concorrência com SLA Global:** O agregador `asyncio` dispara todas as transportadoras em paralelo e cancela limpa e cooperativamente (`task.cancel()`) qualquer transportadora que ultrapasse o `global_timeout_sec`?
5. **Testes Offline e Imagem Multi-Stage:** A suíte `pytest` roda 100% offline com `httpx.MockTransport` e `sleep_fn` injetada, e o `Dockerfile` multi-stage remove compiladores (`build-essential`) da imagem final e executa sob usuário não-root (`appuser`)?

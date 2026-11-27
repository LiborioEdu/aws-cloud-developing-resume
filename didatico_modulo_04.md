# E-commerce LAB — Módulo 4 (Trilha 4): Python Moderno & Ferramental de Engenharia (Docker, Tipagem, Concorrência e Testes)

> **Referência de Formatação para o Antigravity Design:** Este documento segue a estrutura semântica da página Jihad (`modules/react-modulo-01.html`), contendo as âncoras oficiais (`#ecom4-mod4-1`, `#ecom4-mod4-2`, `#ecom4-mod4-3`, `#ecom4-mod4-4`, `#ecom4-lab`), blocos de callout (`callout-alerta`, `callout-dica`), tabelas comparativas e a metodologia pedagógica de 3 etapas do plano oficial.

<div class="callout-dica">
<p><strong>Contexto Arquitetural da Fase 3 (Início do Back-end <code>integracao-api/</code>):</strong> Após construirmos o Storefront em React 18, Redux-Saga, OSF e SSR nas Trilhas 1 a 3, iniciamos agora a construção do microsserviço de integração que responde às rotas <code>/integracao/*</code>. Antes de acoplar modelos ao framework web (Django/DRF na Trilha 5), um engenheiro sênior constrói o núcleo de domínio puro (<code>core_integracao/</code>): entidades financeiras imutáveis com <code>Decimal</code>, validadores de borda com <strong>Pydantic v2</strong>, clientes HTTP com pool de conexões e retry inteligente via <strong>HTTPX</strong>, agregação paralela de transportadoras com <strong>asyncio</strong> e testes 100% offline com <strong>Pytest</strong> empacotados em <strong>Docker Multi-Stage</strong>.</p>
</div>

---

<span class="anchor-h2" id="ecom4-mod4-1"></span>
## 1. Módulo 4.1 — Python Profissional e Estruturas de Dados (`#ecom4-mod4-1`)

### Etapa 1 — Conceito Direto ao Ponto & Problema Real de E-commerce

#### Por que Estruturas de Dados Nativas e Imutabilidade Importam no Back-end de Catálogo e Frete?
No serviço de integração (`integracao-api/`), rotinas de sincronização de catálogo e cálculo de frete lidam diariamente com centenas de milhares de registros vindos do ERP corporativo e de tabelas de transportadoras. Três problemas clássicos derrubam serviços Python mal projetados em produção:

1. **Explosão de Memória RAM ao Processar Catálogos Grandes:** Carregar 100.000 SKUs em listas intermediárias (`[transform(row) for row in rows]`) aloca centenas de megabytes de uma só vez. O uso de **Generators (`yield`)** combinados com **`itertools.islice`** permite fatiar fluxos de dados em micro-lotes (*chunks* de 500 ou 2.000 itens) mantendo o consumo de memória constante em $O(1)$.
2. **Erros de Arredondamento Financeiro com `float` e Mutação Acidental de Cotações:** Em ponto flutuante binário IEEE 754 (`float`), `0.1 + 0.2 == 0.30000000000000004` e `19.99 * 3` pode divergir em 1 centavo entre o cálculo do ERP, o valor exibido na PDP e a cobrança no gateway de pagamento. Além disso, objetos de domínio mutáveis permitem que um middleware ou função auxiliar altere acidentalmente o preço de um SKU em cache.
   - **A Solução de Produção:** Representar todo valor monetário e peso com **`decimal.Decimal`** (sempre instanciado a partir de `str`) e modelar entidades de valor (*Value Objects*) com **`@dataclass(frozen=True, slots=True)`** ou **`typing.NamedTuple`**. O parâmetro `frozen=True` garante imutabilidade estrita (lançando `FrozenInstanceError` em qualquer tentativa de mutação), enquanto `slots=True` (Python 3.10+) elimina o dicionário dinâmico `__dict__` de cada instância, reduzindo o consumo de RAM em **40% a 55%**.
3. **Código Repetitivo de Telemetria e Retentativas (Cross-Cutting Concerns):** Poluir dezenas de funções de negócio com blocos `try / except / time.sleep` e cálculos de `time.perf_counter()` dificulta a manutenção. Em Python profissional, isolamos medição de latência e limpeza de recursos em **Context Managers (`@contextlib.contextmanager`)** e encapsulamos políticas de *retry* em **Decorators parametrizados preservando metadados com `@functools.wraps`**.

---

### Etapa 2 — Código de Produção, Armadilhas & Tabela Comparativa

#### Exemplo de Produção: Value Objects Imutáveis (`frozen=True, slots=True`), Batching via `islice`, `defaultdict`, Context Manager de Telemetria e Decorator de Retry (`core_integracao/domain.py`)

```python
# ecommerce-lab/integracao-api/core_integracao/domain.py
from collections import Counter, defaultdict, deque
from contextlib import contextmanager
from dataclasses import dataclass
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

logger = logging.getLogger("core_integracao.domain")


class CepRangeRule(NamedTuple):
    """
    Tupla nomeada imutável e ultraleve para regras de faixa de CEP em memória.
    Ideal para tabelas de contingência com milhares de faixas regionais.
    """
    state_uf: str
    cep_start: str
    cep_end: str
    base_cost: Decimal
    base_days: int

    def matches(self, raw_cep: str) -> bool:
        clean = "".join(ch for ch in raw_cep if ch.isdigit())
        return len(clean) == 8 and self.cep_start <= clean <= self.cep_end


@dataclass(frozen=True, slots=True)
class CatalogSkuDomain:
    """
    Value Object imutável de SKU do catálogo.
    - frozen=True: impede mutação acidental após criação (thread-safe e hashable).
    - slots=True: elimina __dict__ por instância, economizando ~50% de RAM em lotes grandes.
    """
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
    """Resultado imutável e normalizado de uma opção de frete."""
    carrier_code: str
    service_name: str
    freight_value: Decimal
    delivery_days: int
    sku_id: str
    is_free_shipping: bool = False


def batched_stream(iterable: Iterable[T], batch_size: int = 500) -> Iterator[tuple[T, ...]]:
    """
    Generator que consome qualquer iterável em lotes de tamanho fixo (`batch_size`)
    usando itertools.islice, mantendo uso de memória RAM constante O(1).
    """
    if batch_size < 1:
        raise ValueError("batch_size deve ser maior ou igual a 1.")
    iterator = iter(iterable)
    while chunk := tuple(islice(iterator, batch_size)):
        yield chunk


def group_available_skus_by_product(
    skus: Iterable[CatalogSkuDomain],
) -> dict[str, list[CatalogSkuDomain]]:
    """
    Agrupa SKUs disponíveis por product_id em uma única passagem O(N) com defaultdict.
    """
    grouped: dict[str, list[CatalogSkuDomain]] = defaultdict(list)
    for sku in skus:
        if sku.is_available:
            grouped[sku.product_id].append(sku)
    return dict(grouped)


@contextmanager
def telemetry_span(operation: str, context_tags: dict[str, str] | None = None) -> Iterator[dict[str, float]]:
    """
    Context Manager que mede o tempo de execução com alta precisão (time.perf_counter)
    e garante emissão do log no bloco finally mesmo se ocorrer uma exceção.
    """
    span_data = {"elapsed_ms": 0.0}
    start_ts = time.perf_counter()
    outcome = "success"
    try:
        yield span_data
    except Exception:
        outcome = "error"
        raise
    finally:
        elapsed_ms = (time.perf_counter() - start_ts) * 1000.0
        span_data["elapsed_ms"] = round(elapsed_ms, 2)
        logger.info(
            "integration_span op=%s outcome=%s elapsed_ms=%.2f tags=%s",
            operation,
            outcome,
            elapsed_ms,
            context_tags or {},
        )


def retry_with_exponential_backoff(
    max_attempts: int = 3,
    base_delay_sec: float = 0.15,
    max_delay_sec: float = 2.0,
    jitter: bool = True,
    retry_on: tuple[type[BaseException], ...] = (TimeoutError, ConnectionError),
    sleep_fn: Callable[[float], None] = time.sleep,
) -> Callable[[Callable[P, R]], Callable[P, R]]:
    """
    Decorator parametrizado de produção:
    - Usa @functools.wraps(func) para preservar __name__, __doc__ e type hints.
    - Calcula backoff exponencial com jitter para evitar Thundering Herd na transportadora.
    - Permite injeção de `sleep_fn` para testes unitários instantâneos no Pytest.
    """
    if max_attempts < 1:
        raise ValueError("max_attempts deve ser >= 1.")

    def decorator(func: Callable[P, R]) -> Callable[P, R]:
        @wraps(func)
        def wrapper(*args: P.args, **kwargs: P.kwargs) -> R:
            last_exc: BaseException | None = None
            for attempt in range(1, max_attempts + 1):
                try:
                    with telemetry_span(func.__name__, {"attempt": str(attempt)}):
                        return func(*args, **kwargs)
                except retry_on as exc:
                    last_exc = exc
                    if attempt >= max_attempts:
                        logger.error(
                            "retry_exhausted fn=%s attempts=%d err=%s",
                            func.__name__,
                            attempt,
                            exc,
                        )
                        raise

                    exp_delay = min(max_delay_sec, base_delay_sec * (2 ** (attempt - 1)))
                    actual_delay = (
                        random.uniform(exp_delay * 0.5, exp_delay) if jitter else exp_delay
                    )
                    logger.warning(
                        "retry_scheduled fn=%s attempt=%d/%d wait_sec=%.3f err=%s",
                        func.__name__,
                        attempt,
                        max_attempts,
                        actual_delay,
                        exc,
                    )
                    sleep_fn(actual_delay)

            assert last_exc is not None
            raise last_exc

        return wrapper

    return decorator
```

<div class="callout-alerta">
<p><strong>Armadilhas de Produção (Pitfalls) — Módulo 4.1:</strong></p>
<ul>
  <li><strong>Pitfall 1 — Usar <code>float</code> para Preço ou Frete (<code>Decimal(29.90)</code> vs. <code>Decimal("29.90")</code>):</strong> Mesmo ao usar <code>Decimal</code>, nunca passe um <code>float</code> no construtor: <code>Decimal(29.90)</code> produz <code>Decimal('29.89999999999999857891452847979962825775146484375')</code>! Sempre converta a partir de <code>str</code>: <code>Decimal("29.90")</code>.</li>
  <li><strong>Pitfall 2 — Exaustão Silenciosa de Generators:</strong> Diferente de uma <code>list</code> ou <code>tuple</code>, um <code>Generator</code> / <code>Iterator</code> só pode ser percorrido <strong>uma única vez</strong>. Se você passar um generator para <code>total = sum(x.price for x in gen)</code> e na linha seguinte fizer <code>for x in gen:</code>, o segundo loop rodará <strong>zero vezes</strong> silenciosamente porque o iterador já chegou ao fim (<code>StopIteration</code>).</li>
  <li><strong>Pitfall 3 — Argumentos Padrão Mutáveis (<code>def aggregate_quotes(options: list = [])</code>) e Falta de <code>@functools.wraps</code>:</strong> Em Python, argumentos padrão são avaliados uma única vez quando o módulo é importado. Uma lista padrão mutável acumulará cotações de clientes anteriores na memória do worker! E um decorator sem <code>@wraps(func)</code> apaga o nome e a assinatura da função original, quebrando logs e introspecção de tipos.</li>
</ul>
</div>

#### Tabela Comparativa: Estruturas de Dados e Primitivas Python no Domínio de E-commerce

| Primitiva Python 3.12 | Pegada de Memória e Complexidade | Mutabilidade | Caso de Uso Real em `integracao-api/` |
| :--- | :--- | :--- | :--- |
| **`@dataclass(frozen=True, slots=True)`** | ~45% menor que classe padrão (`__slots__`), acesso $O(1)$ | **Imutável** (`FrozenInstanceError`) | Entidades de domínio (`CatalogSkuDomain`, `ShippingOptionDomain`) |
| **`typing.NamedTuple`** | Baseada em `tuple` C-level (mínimo overhead de RAM) | **Imutável** e indexável | Regras compactas em memória (`CepRangeRule`, coordenadas de loja) |
| **`Generator` (`yield`) + `itertools.islice`** | **$O(1)$ em RAM** (avaliação preguiçosa item a item / lote a lote) | Iterador de passagem única | Processamento e exportação de catálogos de 100.000 produtos sem OOM |
| **`collections.defaultdict(list)`** | Agrupamento hash table em **$O(N)$** | Mutável durante construção | Agrupar SKUs por `product_id` ou pedidos por `carrier_code` |
| **`collections.deque(maxlen=N)`** | Inserção/remoção $O(1)$ nas duas pontas com teto fixo de RAM | Mutável (Ring Buffer) | Janela deslizante das últimas $N$ latências de resposta de uma transportadora |

---

### Etapa 3 — Entrega Contínua no Monorepo (`ecommerce-lab/integracao-api/`)

- **Diretório da Entrega:** `ecommerce-lab/integracao-api/core_integracao/domain.py`.
- **O que construir:**
  1. Criar o pacote base `core_integracao/` com os modelos imutáveis `CatalogSkuDomain`, `ShippingOptionDomain` e `CepRangeRule` utilizando `Decimal`.
  2. Implementar o gerador de lotes `batched_stream`, o context manager `telemetry_span` e o decorator parametrizado `retry_with_exponential_backoff`.

---

<span class="anchor-h2" id="ecom4-mod4-2"></span>
## 2. Módulo 4.2 — Type Hints, Validação com Pydantic v2 e Consumo HTTP Resiliente (`#ecom4-mod4-2`)

### Etapa 1 — Conceito Direto ao Ponto & Problema Real de E-commerce

#### O Problema Real: Payloads Sujos de ERPs e Transportadoras + Esgotamento de Conexões HTTP
Quando o back-end de integração consulta APIs externas de transportadoras ou tabelas de legado do ERP, duas falhas ocorrem constantemente em produção:
1. **Inconsistência Crônica de Payloads ("Dados Sujos"):**
   - Uma transportadora retorna `"freight_value": "0.00"` ou `""` (string vazia) ou `"null"` ou `"R$ 49,90"` quando o frete é grátis ou promocional;
   - O campo `"service_name"` vem como `None` ou `"   "` (apenas espaços);
   - O prazo `"delivery_days"` vem como string `"05"` ou, em caso de erro interno da transportadora, vem como `0` ou `-1`.
   Se esse dicionário bruto for repassado diretamente para o Storefront ou salvo no cache Redis, a PDP quebrará ao tentar formatar o preço ou exibirá *"Entrega em -1 dias úteis"*.
2. **Travamento de Workers por Falta de Timeout e Sem Connection Pooling:**
   - Chamar `requests.post(url)` sem definir `timeout=` faz o Python aguardar indefinidamente caso o firewall da transportadora drope pacotes TCP; em poucos segundos, todas as threads do servidor ficam bloqueadas aguardando resposta.
   - Criar uma nova conexão HTTP a cada cotação (sem reutilizar `httpx.Client` ou `requests.Session`) força um novo handshake TCP + negociação TLS (~150ms extras por chamada) e esgota as portas efêmeras do container sob tráfego intenso.

#### A Solução com Pydantic v2 + `httpx.Client` Resiliente
- **Sanitização na Borda com Pydantic v2 (`@field_validator(mode="before")` e `@model_validator(mode="after")`):** Validamos e limpamos o payload no exato momento em que ele entra no sistema. Campos sujos como `"0.00"`, `""` ou `None` em valores monetários são convertidos com segurança para `Decimal("0.00")` (ativando `is_free_shipping = True`), nomes de serviço vazios assumem o fallback `"Entrega Padrão"`, e prazos inválidos (`<= 0`) são rejeitados imediatamente com `ValidationError`.
- **Semântica Estrita de Retry HTTP:** O cliente HTTP diferencia **erros transitórios** (Timeouts de socket, `502 Bad Gateway`, `503 Service Unavailable`, `504 Gateway Timeout`, `429 Too Many Requests` — que acionam o decorator de *retry com backoff*) de **erros permanentes de contrato** (`400 Bad Request`, `404 Not Found`, `422 Unprocessable Entity` — que falham imediatamente sem desperdiçar retentativas).

---

### Etapa 2 — Código de Produção, Armadilhas & Tabela Comparativa

#### Exemplo de Produção: Schemas Pydantic v2 Sanitizadores (`core_integracao/schemas.py`) e Cliente HTTP Resiliente (`core_integracao/http_client.py`)

```python
# 1. ecommerce-lab/integracao-api/core_integracao/schemas.py
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
import re
from typing import Any, Protocol
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

NON_DIGITS_RE = re.compile(r"\D+")


def sanitize_dirty_monetary(raw_value: Any, field_name: str = "valor") -> Decimal:
    """
    Converte payloads financeiros sujos ('0.00', '', '   ', 'null', None, 'R$ 1.249,90', 49.9)
    em Decimal exato com 2 casas decimais.
    """
    if raw_value is None or isinstance(raw_value, bool):
        return Decimal("0.00")
    if isinstance(raw_value, Decimal):
        return raw_value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    if isinstance(raw_value, (int, float)):
        return Decimal(str(raw_value)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    if isinstance(raw_value, str):
        cleaned = raw_value.strip()
        if not cleaned or cleaned.lower() in ("null", "none", "n/a", "-"):
            return Decimal("0.00")
        cleaned = cleaned.replace("R$", "").replace(" ", "")
        # Suporta formato pt-BR ('1.234,56') e formato US ('1234.56')
        if "," in cleaned and "." in cleaned:
            cleaned = cleaned.replace(".", "").replace(",", ".")
        elif "," in cleaned:
            cleaned = cleaned.replace(",", ".")
        try:
            return Decimal(cleaned).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        except InvalidOperation as exc:
            raise ValueError(f"Valor monetário inválido para {field_name}: {raw_value!r}") from exc
    raise ValueError(f"Tipo não suportado para {field_name}: {type(raw_value).__name__}")


class FreightQuoteRequestSchema(BaseModel):
    """Contrato estrito de entrada para solicitação de cálculo de frete."""
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    cep: str
    sku_id: str = Field(min_length=1, max_length=64)
    quantity: int = Field(default=1, ge=1, le=999)
    unit_weight_kg: Decimal = Field(default=Decimal("1.00"), gt=Decimal("0.00"))
    unit_price: Decimal = Field(gt=Decimal("0.00"))

    @field_validator("cep", mode="before")
    @classmethod
    def validate_and_clean_cep(cls, v: Any) -> str:
        if v is None:
            raise ValueError("CEP é obrigatório.")
        digits = NON_DIGITS_RE.sub("", str(v))
        if len(digits) != 8 or digits == "00000000":
            raise ValueError(f"CEP inválido: {v!r}. Informe 8 dígitos numéricos válidos.")
        return digits

    @field_validator("unit_weight_kg", "unit_price", mode="before")
    @classmethod
    def clean_decimals(cls, v: Any) -> Decimal:
        return sanitize_dirty_monetary(v)


class ExternalCarrierQuoteResponseSchema(BaseModel):
    """
    Contrato de saída que sanitiza payloads sujos retornados por transportadoras e ERP.
    """
    model_config = ConfigDict(str_strip_whitespace=True, extra="ignore")

    carrier_code: str = Field(min_length=2)
    service_name: str = Field(default="Entrega Padrão")
    freight_value: Decimal = Field(default=Decimal("0.00"), ge=Decimal("0.00"))
    delivery_days: int = Field(ge=1, le=120)
    is_free_shipping: bool = False

    @field_validator("carrier_code", mode="before")
    @classmethod
    def clean_carrier_code(cls, v: Any) -> str:
        if v is None or not str(v).strip():
            raise ValueError("carrier_code não pode ser vazio.")
        return str(v).strip().upper()

    @field_validator("service_name", mode="before")
    @classmethod
    def clean_service_name(cls, v: Any) -> str:
        if v is None:
            return "Entrega Padrão"
        text = str(v).strip()
        if not text or text.lower() in ("null", "none"):
            return "Entrega Padrão"
        return text

    @field_validator("freight_value", mode="before")
    @classmethod
    def clean_freight_value(cls, v: Any) -> Decimal:
        val = sanitize_dirty_monetary(v, "freight_value")
        if val < Decimal("0.00"):
            raise ValueError("freight_value não pode ser negativo.")
        return val

    @field_validator("delivery_days", mode="before")
    @classmethod
    def clean_delivery_days(cls, v: Any) -> int:
        if v is None or (isinstance(v, str) and not v.strip()):
            raise ValueError("delivery_days ausente.")
        try:
            days = int(str(v).strip())
        except ValueError as exc:
            raise ValueError(f"Prazo de entrega inválido: {v!r}") from exc
        if days < 1:
            raise ValueError("delivery_days deve ser >= 1 dia útil.")
        return days

    @model_validator(mode="after")
    def compute_free_shipping_flag(self) -> "ExternalCarrierQuoteResponseSchema":
        if self.freight_value == Decimal("0.00"):
            self.is_free_shipping = True
        return self


class CarrierClientProtocol(Protocol):
    """Protocolo (Structural Subtyping) para desacoplar o domínio do driver HTTP."""
    def quote_shipping(
        self, request_data: FreightQuoteRequestSchema
    ) -> list[ExternalCarrierQuoteResponseSchema]:
        ...
```

```python
# 2. ecommerce-lab/integracao-api/core_integracao/http_client.py
from typing import Callable
import httpx
from .domain import retry_with_exponential_backoff
from .schemas import ExternalCarrierQuoteResponseSchema, FreightQuoteRequestSchema

RETRYABLE_STATUS_CODES = {408, 429, 500, 502, 503, 504}


class TransientCarrierError(ConnectionError):
    """Erro transitório de rede ou HTTP 502/503/504/429 elegível para retry."""


class PermanentCarrierError(RuntimeError):
    """Erro definitivo de contrato (HTTP 400/401/404/422) que NÃO deve sofrer retry."""


class ResilientCarrierHttpClient:
    """
    Cliente HTTP de produção baseado em httpx.Client:
    - Mantém Connection Pool persistente (Keep-Alive) para evitar handshakes TCP/TLS repetidos.
    - Aplica timeouts explícitos de conexão (0.6s) e leitura (1.5s).
    - Executa retry com backoff exponencial somente em falhas transitórias.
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
        self._client = httpx.Client(
            base_url=base_url,
            timeout=httpx.Timeout(
                timeout=read_timeout,
                connect=connect_timeout,
                read=read_timeout,
                write=1.0,
                pool=0.5,
            ),
            limits=httpx.Limits(
                max_connections=max_connections,
                max_keepalive_connections=max_keepalive,
                keepalive_expiry=30.0,
            ),
            headers={
                "Accept": "application/json",
                "Content-Type": "application/json",
                "User-Agent": "ArmazemParaiba-IntegracaoAPI/1.0",
                **({"X-Api-Key": api_key} if api_key else {}),
            },
            transport=transport,
        )
        self._sleep_fn = sleep_fn

    def quote_shipping(
        self, request_data: FreightQuoteRequestSchema
    ) -> list[ExternalCarrierQuoteResponseSchema]:
        retry_decorator = retry_with_exponential_backoff(
            max_attempts=3,
            base_delay_sec=0.15,
            jitter=False,
            retry_on=(TransientCarrierError,),
            **({"sleep_fn": self._sleep_fn} if self._sleep_fn else {}),
        )
        return retry_decorator(self._execute_http_post)(request_data)

    def _execute_http_post(
        self, request_data: FreightQuoteRequestSchema
    ) -> list[ExternalCarrierQuoteResponseSchema]:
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
            raise TransientCarrierError(f"Timeout ou erro de rede na transportadora: {exc}") from exc

        if response.status_code in RETRYABLE_STATUS_CODES:
            raise TransientCarrierError(
                f"Falha transitória HTTP {response.status_code} na transportadora."
            )

        if response.status_code >= 400:
            raise PermanentCarrierError(
                f"Erro definitivo HTTP {response.status_code}: {response.text}"
            )

        payload = response.json()
        raw_quotes = payload.get("quotes", payload) if isinstance(payload, dict) else payload
        if not isinstance(raw_quotes, list):
            raise PermanentCarrierError("Payload inválido: campo 'quotes' não é uma lista.")

        return [ExternalCarrierQuoteResponseSchema.model_validate(item) for item in raw_quotes]

    def close(self) -> None:
        self._client.close()

    def __enter__(self) -> "ResilientCarrierHttpClient":
        return self

    def __exit__(self, exc_type, exc_val, exc_tb) -> None:
        self.close()
```

<div class="callout-alerta">
<p><strong>Armadilhas de Produção (Pitfalls) — Módulo 4.2:</strong></p>
<ul>
  <li><strong>Pitfall 1 — Instanciar <code>httpx.Client()</code> ou chamar <code>httpx.post()</code> / <code>requests.post()</code> solto dentro da função de requisição:</strong> Cada chamada top-level cria e destrói um pool de conexões do zero, desperdiçando ~150ms em novo handshake TCP + TLS e podendo causar exaustão de sockets (<code>Cannot assign requested address</code>) em picos de Black Friday. Mantenha o cliente instanciado com pool compartilhado ou gerenciado por ciclo de vida.</li>
  <li><strong>Pitfall 2 — Aplicar Retry indiscriminado em qualquer <code>Exception</code> ou em <code>HTTP 400 / 404 / 422</code>:</strong> Erros 4xx (exceto 408 e 429) indicam que o payload enviado foi rejeitado pela regra de negócio da transportadora. Repetir a mesma chamada 3 vezes só triplica o tempo de resposta da PDP para devolver o mesmo erro!</li>
  <li><strong>Pitfall 3 — Misturar sintaxe depreciada do Pydantic v1 no Pydantic v2:</strong> No Pydantic v2 (motor em Rust), use sempre <code>model_config = ConfigDict(...)</code> em vez de <code>class Config:</code>, <code>@field_validator(..., mode="before")</code> em vez de <code>@validator(..., pre=True)</code>, <code>Model.model_validate(data)</code> em vez de <code>Model.parse_obj(data)</code> e <code>model.model_dump()</code> em vez de <code>model.dict()</code>.</li>
</ul>
</div>

#### Tabela Comparativa: Tratamento de Respostas e Falhas no Cliente Integrador HTTP

| Cenário / Código HTTP | Classificação Arquitetural | Ação do Cliente (`ResilientCarrierHttpClient`) | Impacto para o Usuário na PDP |
| :--- | :--- | :--- | :--- |
| **HTTP `200 OK` com `"freight_value": "0.00"` e `"service_name": ""`** | Sucesso com Payload Sujo | Sanitiza no Pydantic v2 para `Decimal("0.00")`, `is_free_shipping=True` e `"Entrega Padrão"` | Exibe opção de **Frete Grátis** limpa e formatada |
| **HTTP `502`, `503`, `504`, `429` ou `ReadTimeout`** | **Falha Transitória (`TransientCarrierError`)** | Aciona retry automático (até 3x) com backoff exponencial (`0.15s` $\rightarrow$ `0.30s`) | Recupera a cotação de forma transparente se a rede oscilar |
| **HTTP `400 Bad Request` / `422 Unprocessable`** | **Falha Definitiva (`PermanentCarrierError`)** | **Zero Retries** (aborta na 1ª tentativa e registra log de contrato) | Resposta rápida sem travar o worker com retentativas inúteis |
| **HTTP `200 OK` com `"delivery_days": 0` ou `freight_value: "-10"`** | Violação de Invariante de Domínio | Lança `pydantic.ValidationError` na borda antes de poluir o cache Redis | Impede que prazos impossíveis ou preços negativos cheguem à vitrine |

---

### Etapa 3 — Entrega Contínua no Monorepo (`ecommerce-lab/integracao-api/`)

- **Diretório da Entrega:** `ecommerce-lab/integracao-api/core_integracao/schemas.py` e `core_integracao/http_client.py`.
- **O que construir:**
  1. Implementar os schemas `FreightQuoteRequestSchema` e `ExternalCarrierQuoteResponseSchema` no Pydantic v2 tratando `"0.00"`, strings vazias, nulos e valores em formato `"R$ 49,90"`.
  2. Implementar o `ResilientCarrierHttpClient` com `httpx.Client`, pool de conexões, timeouts de conexão/leitura e retry restrito a `TransientCarrierError`.

---

<span class="anchor-h2" id="ecom4-mod4-3"></span>
## 3. Módulo 4.3 — Concorrência e Assincronismo em Python: `threading` vs. `multiprocessing` vs. `asyncio` (`#ecom4-mod4-3`)

### Etapa 1 — Conceito Direto ao Ponto & Problema Real de E-commerce

#### O Problema Real: O Efeito "Fila Indiana" ao Consultar 4 Transportadoras na PDP
Quando o cliente digita seu CEP na PDP do Armazém Paraíba, o serviço de integração precisa consultar **4 provedores distintos** para montar o cardápio de entrega:
1. Frota Própria Armazém Paraíba / Retirada em Loja;
2. Correios (SEDEX / PAC);
3. Transportadora Rodoviária A (ex.: Jadlog);
4. Transportadora de Carga Pesada B (ex.: Braspress — para Geladeiras e Fogões).

Se o back-end consultar essas 4 APIs **sequencialmente (de forma síncrona)** e a Transportadora B estiver passando por instabilidade (demorando `4.0s` para dar timeout), o tempo total de resposta da PDP será a **soma das latências**:
$$T_{\text{total}} = 0.15\text{s} + 0.25\text{s} + 0.30\text{s} + 4.00\text{s} = 4.70\text{ segundos!}$$
Pior: se uma única transportadora falhar e lançar uma exceção não isolada, o cliente recebe erro 500 e não vê nem mesmo a opção de Frota Própria que respondeu em `150ms`!

#### Escolhendo o Modelo Certo de Concorrência em Python (`threading` vs. `multiprocessing` vs. `asyncio`)
Para paralelizar trabalho em Python, é indispensável compreender o papel do **GIL (Global Interpreter Lock)** e a natureza da carga:
- **`asyncio` (`async` / `await`, Event Loop Cooperativo Single-Thread):** É o padrão ouro para **alta concorrência I/O-bound** (chamadas HTTP para múltiplas transportadoras, queries assíncronas, Redis, Server-Sent Events e WebSockets). Uma única thread do sistema operacional gerencia milhares de tasks concorrentes com custo de memória irrisório (~2KB por task) e controle cirúrgico de cancelamento (`asyncio.wait` com `timeout` global).
- **`threading` (`ThreadPoolExecutor`):** Útil quando somos obrigados a chamar bibliotecas de I/O síncronas legadas (ex.: um cliente SOAP antigo ou SDK sem suporte `async`). As threads do SO liberam o GIL durante operações de socket de rede, mas consomem muito mais memória (~8MB de stack por thread) e não possuem cancelamento cooperativo nativo como o `asyncio`.
- **`multiprocessing` (`ProcessPoolExecutor`):** Cria processos independentes do sistema operacional, cada um com seu próprio interpretador Python e seu próprio GIL. É a escolha obrigatória para cargas **CPU-bound** (processamento pesado de imagens de catálogo, geração de relatórios criptografados ou parsing massivo em CPU), mas nunca deve ser usado para simples chamadas HTTP de rede devido ao alto custo de IPC (serialização `pickle` entre processos) e memória RAM.

---

### Etapa 2 — Código de Produção, Armadilhas & Tabela Comparativa

#### Exemplo de Produção: Cotação Paralela em Múltiplas Transportadoras com Timeout Global e Degradação Graciosa (`core_integracao/async_aggregator.py`)

```python
# ecommerce-lab/integracao-api/core_integracao/async_aggregator.py
import asyncio
import logging
import httpx
from .schemas import ExternalCarrierQuoteResponseSchema, FreightQuoteRequestSchema

logger = logging.getLogger("core_integracao.async_aggregator")


async def _fetch_single_carrier_async(
    client: httpx.AsyncClient,
    carrier_id: str,
    endpoint_url: str,
    request_data: FreightQuoteRequestSchema,
) -> list[ExternalCarrierQuoteResponseSchema]:
    """Consulta uma única transportadora de forma assíncrona e valida o retorno via Pydantic v2."""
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
    data = response.json()
    raw_list = data.get("quotes", data) if isinstance(data, dict) else data
    return [ExternalCarrierQuoteResponseSchema.model_validate(item) for item in raw_list]


async def quote_carriers_parallel_with_sla(
    carrier_endpoints: dict[str, str],
    request_data: FreightQuoteRequestSchema,
    global_timeout_sec: float = 1.2,
    transport: httpx.AsyncBaseTransport | None = None,
) -> list[ExternalCarrierQuoteResponseSchema]:
    """
    Orquestrador Assíncrono de Frete para a PDP:
    1. Dispara cotações para todas as transportadoras em paralelo no instante t=0.
    2. Impõe um SLA máximo global (`global_timeout_sec`, ex.: 1.2s).
    3. Cancela limpa e cooperativamente qualquer transportadora que estourar o SLA,
       preservando e retornando as respostas das transportadoras rápidas (Graceful Degradation).
    4. Ordena o resultado final determinísticamente por (menor valor, menor prazo).
    """
    if not carrier_endpoints:
        return []

    async with httpx.AsyncClient(
        timeout=httpx.Timeout(global_timeout_sec),
        limits=httpx.Limits(max_connections=50, max_keepalive_connections=20),
        transport=transport,
    ) as client:
        tasks_map: dict[asyncio.Task, str] = {
            asyncio.create_task(
                _fetch_single_carrier_async(client, carrier_id, url, request_data),
                name=f"carrier_quote_{carrier_id}",
            ): carrier_id
            for carrier_id, url in carrier_endpoints.items()
        }

        # Aguarda todas terminarem OU o relógio atingir global_timeout_sec
        done, pending = await asyncio.wait(
            tasks_map.keys(),
            timeout=global_timeout_sec,
            return_when=asyncio.ALL_COMPLETED,
        )

        # Cancela todas as tasks que estouraram o timeout global
        for slow_task in pending:
            carrier_id = tasks_map[slow_task]
            logger.warning(
                "carrier_sla_timeout_cancelled carrier=%s timeout_sec=%.2f",
                carrier_id,
                global_timeout_sec,
            )
            slow_task.cancel()

        # CRÍTICO: Aguardar a conclusão do cancelamento antes de fechar o AsyncClient
        if pending:
            await asyncio.gather(*pending, return_exceptions=True)

        valid_options: list[ExternalCarrierQuoteResponseSchema] = []
        for completed_task in done:
            carrier_id = tasks_map[completed_task]
            if completed_task.cancelled():
                continue
            exc = completed_task.exception()
            if exc is not None:
                logger.warning("carrier_quote_error_isolated carrier=%s err=%s", carrier_id, exc)
                continue
            valid_options.extend(completed_task.result())

        # Ordena por menor preço de frete e, em caso de empate, por menor prazo em dias
        valid_options.sort(key=lambda opt: (opt.freight_value, opt.delivery_days))
        return valid_options
```

<div class="callout-alerta">
<p><strong>Armadilhas de Produção (Pitfalls) — Módulo 4.3:</strong></p>
<ul>
  <li><strong>Pitfall 1 — Chamar código bloqueante síncrono (<code>time.sleep()</code> ou <code>requests.post()</code>) dentro de uma função <code>async def</code>:</strong> O Event Loop do <code>asyncio</code> roda em uma única thread. Se qualquer corrotina chamar <code>time.sleep(2)</code> ou <code>requests.post()</code> em vez de <code>await asyncio.sleep(2)</code> e <code>await async_client.post()</code>, o Event Loop inteiro congela e <strong>nenhuma outra requisição concorrente avança</strong> durante aqueles 2 segundos!</li>
  <li><strong>Pitfall 2 — Usar <code>asyncio.gather(*tasks)</code> puro sem isolamento de timeout por task:</strong> Se você envolver <code>await asyncio.wait_for(asyncio.gather(*tasks), timeout=1.2)</code> e apenas 1 das 4 transportadoras demorar 1.3s, o <code>wait_for</code> cancela o <code>gather</code> inteiro e <strong>joga fora as respostas das 3 transportadoras que já haviam respondido em 200ms</strong>! Use <code>asyncio.wait(tasks, timeout=global_timeout_sec)</code> para separar o conjunto <code>done</code> (aproveitado) do conjunto <code>pending</code> (cancelado).</li>
  <li><strong>Pitfall 3 — Esquecer de drenar tasks canceladas (<code>await asyncio.gather(*pending, return_exceptions=True)</code>) antes de sair do bloco <code>async with httpx.AsyncClient()</code>:</strong> Chamar <code>task.cancel()</code> apenas agenda a injeção de <code>CancelledError</code>. Se o bloco <code>async with</code> fechar o pool de conexões antes de o Event Loop processar o encerramento das tasks canceladas, ocorrem vazamentos de recursos e warnings de runtime.</li>
</ul>
</div>

#### Tabela Comparativa: `asyncio` vs. `threading` vs. `multiprocessing` em Python 3.12

| Critério Arquitetural | `asyncio` (`async` / `await`) | `threading` (`ThreadPoolExecutor`) | `multiprocessing` (`ProcessPoolExecutor`) |
| :--- | :--- | :--- | :--- |
| **Tipo de Carga Ideal** | **I/O-Bound de Alta Concorrência** (HTTP, Redis, SSE, WebSockets) | **I/O-Bound Legado / Síncrono** (drivers sem suporte `async`) | **CPU-Bound Pesado** (cálculo intensivo, compressão, imagens) |
| **Relação com o GIL** | Single-thread cooperativo (cede a CPU em todo `await`) | Compartilha 1 GIL (libera o GIL apenas em syscalls C de I/O) | **Contorna o GIL** (1 processo e 1 GIL independente por core) |
| **Overhead de Memória por Unidade** | **Ultraleve** (~2 KB por `Task` / corrotina) | Médio (~8 MB de stack virtual por Thread do SO) | **Alto** (~30 MB a 80 MB por processo Python clonado) |
| **Cancelamento de Tarefas Lentas** | **Nativo e Imediato** (`task.cancel()` + `asyncio.wait`) | Difícil (uma thread bloqueada em syscall não pode ser morta com segurança) | Pesado (`process.terminate()` mata o processo worker inteiro) |
| **Aplicação no E-commerce LAB** | Cotação paralela de transportadoras com SLA de `1.2s` e endpoints SSE/Channels | Wrapper para bibliotecas síncronas antigas via `asyncio.to_thread` | Processamento pesado em lote fora do ciclo HTTP |

---

### Etapa 3 — Entrega Contínua no Monorepo (`ecommerce-lab/integracao-api/`)

- **Diretório da Entrega:** `ecommerce-lab/integracao-api/core_integracao/async_aggregator.py`.
- **O que construir:**
  1. Implementar o agregador assíncrono `quote_carriers_parallel_with_sla` utilizando `httpx.AsyncClient` e `asyncio.wait`.
  2. Garantir degradação graciosa: se uma transportadora estourar o timeout global de `1.2s` ou retornar erro 500, ela é cancelada/isolada e o agregador retorna as demais transportadoras ordenadas por menor preço e prazo.

---

<span class="anchor-h2" id="ecom4-mod4-4"></span>
## 4. Módulo 4.4 — Testes com Pytest e Ambiente com Docker Compose (`#ecom4-mod4-4`)

### Etapa 1 — Conceito Direto ao Ponto & Problema Real de E-commerce

#### Por que Testes de Integração Nunca Devem Bater na Rede Real durante o CI/CD?
Um erro grave em projetos de back-end é escrever testes automatizados que fazem chamadas reais para o ambiente de homologação dos Correios ou do ERP:
- Quando o servidor de homologação da transportadora cai, o pipeline de deploy do e-commerce trava;
- Testar 3 tentativas de *retry* com `time.sleep()` real faz cada teste demorar vários segundos;
- É impossível reproduzir de forma determinística um erro `HTTP 503` nas duas primeiras chamadas seguido de `HTTP 200` na terceira chamada batendo em uma API externa real.

Com **Pytest** (`@pytest.mark.parametrize`, `fixtures`) aliado ao **`httpx.MockTransport`** e à injeção de `sleep_fn`:
- Simulamos respostas HTTP `200`, `400`, `503` e `ReadTimeout` **100% em memória (offline)**;
- Validamos dezenas de variações de payloads sujos em menos de **20 milissegundos**.

#### Empacotamento Profissional: `Dockerfile` Multi-Stage e `docker-compose.yml` com Healthchecks
Para rodar `integracao-api/` em produção e no ambiente local do monorepo `ecommerce-lab/`:
1. **Build Multi-Stage (`builder` $\rightarrow$ `runtime`):** Bibliotecas como `psycopg` e `pydantic-core` podem exigir compiladores C (`gcc`, `build-essential`, `libpq-dev`). Em um `Dockerfile` de estágio único, esses compiladores ficam esquecidos na imagem final, inflando o container em +400MB e ampliando a superfície de ataque. Com **Multi-Stage**, compilamos os pacotes `.whl` (wheels) no estágio `builder` e copiamos apenas os binários prontos para uma imagem `python:3.12-slim` limpa, executando sob um **usuário de sistema não-root (`appuser`)**.
2. **Orquestração com `healthcheck` no `docker-compose.yml`:** Usar apenas `depends_on: [postgres, redis]` no Docker Compose **não espera o banco estar pronto para aceitar conexões TCP** (apenas espera o container iniciar). Configurar `healthcheck` (`pg_isready`, `redis-cli ping`, `rabbitmq-diagnostics ping`) com `condition: service_healthy` garante que a API e os workers só subam quando a infraestrutura estiver 100% operacional.

---

### Etapa 2 — Código de Produção, Armadilhas & Tabela Comparativa

#### Exemplo de Produção: `Dockerfile` Multi-Stage e `docker-compose.yml` do Monorepo `ecommerce-lab/`

```dockerfile
# ecommerce-lab/integracao-api/Dockerfile
# ============================================================================
# Stage 1: Builder — Compila wheels isoladas com gcc e headers do PostgreSQL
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
# Stage 2: Runtime — Imagem enxuta, sem compiladores e rodando como não-root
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

<div class="callout-alerta">
<p><strong>Armadilhas de Produção (Pitfalls) — Módulo 4.4:</strong></p>
<ul>
  <li><strong>Pitfall 1 — Esquecer <code>PYTHONUNBUFFERED=1</code> no <code>Dockerfile</code>:</strong> Por padrão, o Python faz buffer da saída padrão (<code>stdout</code>/<code>stderr</code>) quando não está conectado a um terminal interativo (TTY). Se o worker sofrer um crash ou <em>OOMKilled</em>, as últimas linhas de log com a causa do erro ficam presas no buffer em memória e nunca aparecem no <code>docker logs</code> ou no CloudWatch/Datadog!</li>
  <li><strong>Pitfall 2 — Rodar o processo Python como <code>root</code> dentro do container:</strong> Se houver qualquer vulnerabilidade de execução remota ou leitura de arquivos na aplicação, um processo rodando como <code>UID 0 (root)</code> tem permissão total sobre o filesystem do container. Sempre crie e ative um usuário de sistema restrito (<code>USER appuser</code>).</li>
  <li><strong>Pitfall 3 — Usar <code>depends_on</code> simples sem <code>condition: service_healthy</code> no Docker Compose:</strong> O Docker considera o container <code>postgres</code> "iniciado" assim que o binário do Postgres dá boot, mas o banco ainda leva 1 a 3 segundos executando scripts de init antes de aceitar conexões na porta 5432. Sem <code>service_healthy</code>, a aplicação Python falha no boot com <code>Connection refused</code>.</li>
</ul>
</div>

#### Tabela Comparativa: `Dockerfile` Ingênuo (Single-Stage) vs. `Dockerfile` Profissional (Multi-Stage)

| Aspecto de Engenharia | `Dockerfile` Ingênuo (`FROM python:3.12` único) | `Dockerfile` Multi-Stage (`builder` + `runtime` `slim`) |
| :--- | :--- | :--- |
| **Tamanho Final da Imagem** | ~950 MB a 1.2 GB (inclui `gcc`, `g++`, headers C e cache do pip) | **~160 MB a 210 MB** (apenas binários runtime essenciais e wheels) |
| **Superfície de Ataque (Segurança)** | **Alta:** Roda como `root` e contém compiladores que facilitam exploits | **Mínima:** Sem compiladores no runtime e isolado sob `USER appuser` (UID 1001) |
| **Tempo de Pull / Deploy no Cluster** | Lento (transfere ~1 GB por nó a cada escalonamento de pods/workers) | **Ultrarrápido** (camadas enxutas e cache eficiente de wheels) |
| **Visibilidade de Logs em Crash** | Frequentemente perde logs sem `PYTHONUNBUFFERED=1` | Streaming imediato de `stdout`/`stderr` com `PYTHONUNBUFFERED=1` |

---

### Etapa 3 — Entrega Contínua no Monorepo (`ecommerce-lab/`)

- **Diretório da Entrega:** `ecommerce-lab/integracao-api/Dockerfile`, `ecommerce-lab/docker-compose.yml` e `ecommerce-lab/integracao-api/tests/`.
- **O que construir:**
  1. Configurar o `Dockerfile` multi-stage da `integracao-api/` e o `docker-compose.yml` na raiz do monorepo orquestrando App + PostgreSQL 16 + Redis 7.2 + RabbitMQ 3.13 com healthchecks.
  2. Escrever a suíte Pytest 100% offline cobrindo sanitização Pydantic v2, retries com backoff exponencial, timeouts e agregação assíncrona.

---

<span class="anchor-h2" id="ecom4-lab"></span>
## 5. Projeto Prático 4: Cliente Integrador Resiliente de Catálogo e Frete (CLI + Pytest) (`#ecom4-lab`)

### 5.1 Objetivo e Contexto de Engenharia
Construir, testar e containerizar o pacote Python **`core_integracao/`** dentro de `ecommerce-lab/integracao-api/`, responsável por consumir APIs externas de transportadoras e ERP, sanitizar payloads sujos na borda com **Pydantic v2**, executar retentativas resilientes com **HTTPX + Decorator de Backoff Exponencial**, agregar múltiplas transportadoras em paralelo com **asyncio** e comprovar **100% dos cenários em uma suíte Pytest offline**.

### 5.2 Os 3 Requisitos Obrigatórios de Aceite (Definition of Done)
1. **Requisito 1 — Validação e Sanitização de Payloads com Pydantic v2:** Validar contratos de entrada (`FreightQuoteRequestSchema`) e de saída (`ExternalCarrierQuoteResponseSchema`), tratando de forma resiliente campos sujos como `"0.00"`, strings vazias `""`, espaços `"   "`, `"null"` ou `None`, convertendo valores monetários para `Decimal` exato e rejeitando prazos inválidos (`<= 0`) ou preços negativos.
2. **Requisito 2 — Cliente HTTP com Timeout, Pool de Conexões e Retry Seletivo:** Implementar `ResilientCarrierHttpClient` reutilizando `httpx.Client` (Connection Pooling), timeouts explícitos e decorator de retry com backoff exponencial que **repete apenas falhas transitórias** (Timeouts e HTTP `502/503/504/429`) e **aborta imediatamente em erros 4xx** (`400 Bad Request`).
3. **Requisito 3 — Cobertura 100% Offline com Pytest + CLI Executável:** Cobrir todos os fluxos de sucesso, payload sujo, payload inválido, timeout, erro 400 e cotação paralela `asyncio` usando `pytest` + `httpx.MockTransport` (zero chamadas à rede real durante o teste).

### 5.3 Arquitetura de Arquivos do Projeto Prático 4 no Monorepo

```text
ecommerce-lab/
├── docker-compose.yml                          # Stack completa: Postgres 16, Redis 7.2, RabbitMQ 3.13 e integracao-api
└── integracao-api/
    ├── Dockerfile                              # Build multi-stage (builder -> runtime slim com usuário não-root)
    ├── requirements.txt                        # pydantic>=2.7, httpx>=0.27, pytest>=8.2, pytest-cov
    ├── core_integracao/
    │   ├── __init__.py
    │   ├── domain.py                           # Dataclasses imutáveis (frozen=True, slots=True), telemetry_span e retry decorator
    │   ├── schemas.py                          # Schemas Pydantic v2 sanitizadores de payloads sujos de ERP/Transportadoras
    │   ├── http_client.py                      # ResilientCarrierHttpClient com pool de conexões e retry seletivo
    │   ├── async_aggregator.py                 # Cotação paralela em múltiplas transportadoras com SLA global (asyncio.wait)
    │   └── cli.py                              # Interface de Linha de Comando (CLI) para simulação e diagnóstico de cotações
    └── tests/
        └── test_projeto_pratico_04.py          # Suíte Pytest 100% offline com @pytest.mark.parametrize e httpx.MockTransport
```

### 5.4 Implementação Completa da CLI (`cli.py`) e da Suíte Pytest (`test_projeto_pratico_04.py`)

```python
# 1. ecommerce-lab/integracao-api/core_integracao/cli.py
import argparse
import asyncio
import json
import sys
import httpx
from .async_aggregator import quote_carriers_parallel_with_sla
from .schemas import FreightQuoteRequestSchema


def build_demo_mock_transport() -> httpx.AsyncBaseTransport:
    """
    Transporte simulado para execução local da CLI demonstrando:
    - Frota Própria retornando payload sujo ("0.00" e service_name vazio) -> sanitizado para Frete Grátis
    - Jadlog retornando preço em formato brasileiro "R$ 39,90" -> sanitizado para Decimal("39.90")
    - Transportadora Lenta demorando 3.0s -> cancelada pelo SLA global de 1.2s!
    """
    async def _handler(request: httpx.Request) -> httpx.Response:
        url = str(request.url)
        if "frota-armazem" in url:
            await asyncio.sleep(0.08)
            return httpx.Response(
                200,
                json={
                    "quotes": [
                        {
                            "carrier_code": " frota_ap ",
                            "service_name": "   ",
                            "freight_value": "0.00",
                            "delivery_days": "1",
                        }
                    ]
                },
            )
        if "jadlog" in url:
            await asyncio.sleep(0.18)
            return httpx.Response(
                200,
                json={
                    "quotes": [
                        {
                            "carrier_code": "jadlog",
                            "service_name": "Jadlog Package",
                            "freight_value": "R$ 39,90",
                            "delivery_days": 4,
                        }
                    ]
                },
            )
        # Transportadora com lentidão severa (estoura o SLA de 1.2s)
        await asyncio.sleep(3.0)
        return httpx.Response(200, json={"quotes": []})

    return httpx.MockTransport(_handler)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="core-integracao-cli",
        description="CLI do Cliente Integrador Resiliente de Catálogo e Frete (Projeto Prático 4)",
    )
    parser.add_argument("--cep", required=True, help="CEP de destino (ex.: 64000-000)")
    parser.add_argument("--sku", required=True, help="ID do SKU (ex.: SKU-GEL-110V)")
    parser.add_argument("--price", default="2899.90", help="Preço unitário do SKU")
    parser.add_argument("--weight", default="45.0", help="Peso unitário em kg")
    parser.add_argument("--sla", type=float, default=1.2, help="Timeout global em segundos")
    args = parser.parse_args(argv)

    request_schema = FreightQuoteRequestSchema(
        cep=args.cep,
        sku_id=args.sku,
        quantity=1,
        unit_weight_kg=args.weight,
        unit_price=args.price,
    )

    carrier_endpoints = {
        "frota_ap": "https://carriers.armazem.internal/frota-armazem",
        "jadlog": "https://carriers.armazem.internal/jadlog",
        "slow_carrier": "https://carriers.armazem.internal/slow-carrier",
    }

    quotes = asyncio.run(
        quote_carriers_parallel_with_sla(
            carrier_endpoints=carrier_endpoints,
            request_data=request_schema,
            global_timeout_sec=args.sla,
            transport=build_demo_mock_transport(),
        )
    )

    output = {
        "cep": request_schema.cep,
        "sku_id": request_schema.sku_id,
        "options_count": len(quotes),
        "opcoes": [
            {
                "carrier_code": q.carrier_code,
                "service_name": q.service_name,
                "freight_value": str(q.freight_value),
                "delivery_days": q.delivery_days,
                "is_free_shipping": q.is_free_shipping,
            }
            for q in quotes
        ],
    }
    print(json.dumps(output, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
```

```python
# 2. ecommerce-lab/integracao-api/tests/test_projeto_pratico_04.py
import asyncio
from decimal import Decimal
import httpx
import pytest
from pydantic import ValidationError

from core_integracao.async_aggregator import quote_carriers_parallel_with_sla
from core_integracao.http_client import (
    PermanentCarrierError,
    ResilientCarrierHttpClient,
    TransientCarrierError,
)
from core_integracao.schemas import (
    ExternalCarrierQuoteResponseSchema,
    FreightQuoteRequestSchema,
)


@pytest.fixture
def sample_quote_request() -> FreightQuoteRequestSchema:
    return FreightQuoteRequestSchema(
        cep="64.000-000",
        sku_id="SKU-GEL-110V",
        quantity=1,
        unit_weight_kg="42,5",
        unit_price="R$ 2.899,90",
    )


# ============================================================================
# 1. Testes Parametrizados de Sanitização Pydantic v2 (Payloads Sujos)
# ============================================================================
@pytest.mark.parametrize(
    "raw_freight,raw_service,expected_decimal,expected_service,expected_free",
    [
        ("0.00", "", Decimal("0.00"), "Entrega Padrão", True),
        ("", None, Decimal("0.00"), "Entrega Padrão", True),
        (None, "   ", Decimal("0.00"), "Entrega Padrão", True),
        ("null", "null", Decimal("0.00"), "Entrega Padrão", True),
        ("R$ 49,90", "Expresso Armazém", Decimal("49.90"), "Expresso Armazém", False),
        (125.5, "Jadlog Package", Decimal("125.50"), "Jadlog Package", False),
    ],
)
def test_pydantic_sanitizes_dirty_carrier_responses(
    raw_freight, raw_service, expected_decimal, expected_service, expected_free
):
    parsed = ExternalCarrierQuoteResponseSchema.model_validate(
        {
            "carrier_code": " jadlog ",
            "service_name": raw_service,
            "freight_value": raw_freight,
            "delivery_days": "5",
        }
    )
    assert parsed.carrier_code == "JADLOG"
    assert parsed.freight_value == expected_decimal
    assert parsed.service_name == expected_service
    assert parsed.is_free_shipping is expected_free
    assert parsed.delivery_days == 5


@pytest.mark.parametrize(
    "corrupted_payload",
    [
        {"carrier_code": "", "freight_value": "10.00", "delivery_days": 3},
        {"carrier_code": "CORREIOS", "freight_value": "-5.00", "delivery_days": 3},
        {"carrier_code": "CORREIOS", "freight_value": "preco_invalido", "delivery_days": 3},
        {"carrier_code": "CORREIOS", "freight_value": "10.00", "delivery_days": 0},
        {"carrier_code": "CORREIOS", "freight_value": "10.00", "delivery_days": -2},
    ],
)
def test_pydantic_rejects_invalid_carrier_contracts(corrupted_payload):
    with pytest.raises(ValidationError):
        ExternalCarrierQuoteResponseSchema.model_validate(corrupted_payload)


# ============================================================================
# 2. Testes Offline de Resiliência HTTP, Retry com Backoff e Timeout
# ============================================================================
def test_client_retries_on_503_and_recovers_on_third_attempt(sample_quote_request):
    attempts = 0
    backoff_delays: list[float] = []

    def mock_handler(request: httpx.Request) -> httpx.Response:
        nonlocal attempts
        attempts += 1
        if attempts < 3:
            return httpx.Response(503, json={"detail": "Gateway Temporarily Unavailable"})
        return httpx.Response(
            200,
            json={
                "quotes": [
                    {
                        "carrier_code": "ARMAZEM_FROTA",
                        "service_name": None,
                        "freight_value": "0.00",
                        "delivery_days": 2,
                    }
                ]
            },
        )

    with ResilientCarrierHttpClient(
        base_url="https://carrier.internal",
        transport=httpx.MockTransport(mock_handler),
        sleep_fn=backoff_delays.append,
    ) as client:
        quotes = client.quote_shipping(sample_quote_request)

    assert attempts == 3
    assert backoff_delays == [0.15, 0.30]  # Backoff exponencial exato: 0.15 * 2^0, 0.15 * 2^1
    assert len(quotes) == 1
    assert quotes[0].is_free_shipping is True
    assert quotes[0].service_name == "Entrega Padrão"


def test_client_fails_fast_without_retry_on_http_400(sample_quote_request):
    attempts = 0

    def mock_handler(request: httpx.Request) -> httpx.Response:
        nonlocal attempts
        attempts += 1
        return httpx.Response(400, json={"detail": "CEP fora da zona de atendimento"})

    with ResilientCarrierHttpClient(
        base_url="https://carrier.internal",
        transport=httpx.MockTransport(mock_handler),
        sleep_fn=lambda _: None,
    ) as client:
        with pytest.raises(PermanentCarrierError):
            client.quote_shipping(sample_quote_request)

    assert attempts == 1  # Zero retentativas para erro 400!


def test_client_exhausts_retries_on_persistent_read_timeout(sample_quote_request):
    attempts = 0

    def mock_handler(request: httpx.Request) -> httpx.Response:
        nonlocal attempts
        attempts += 1
        raise httpx.ReadTimeout("Read timed out waiting for carrier", request=request)

    with ResilientCarrierHttpClient(
        base_url="https://carrier.internal",
        transport=httpx.MockTransport(mock_handler),
        sleep_fn=lambda _: None,
    ) as client:
        with pytest.raises(TransientCarrierError):
            client.quote_shipping(sample_quote_request)

    assert attempts == 3


# ============================================================================
# 3. Teste de Concorrência Asyncio com Cancelamento por Timeout Global
# ============================================================================
def test_async_aggregator_cancels_timed_out_carrier_and_sorts_valid_quotes(sample_quote_request):
    async def mock_async_handler(request: httpx.Request) -> httpx.Response:
        url = str(request.url)
        if "slow" in url:
            await asyncio.sleep(5.0)
            return httpx.Response(200, json={"quotes": []})
        if "jadlog" in url:
            return httpx.Response(
                200,
                json={"quotes": [{"carrier_code": "JADLOG", "freight_value": "39.90", "delivery_days": 4}]},
            )
        return httpx.Response(
            200,
            json={"quotes": [{"carrier_code": "FROTA_AP", "freight_value": "", "delivery_days": 2}]},
        )

    endpoints = {
        "slow": "https://carriers.internal/slow",
        "jadlog": "https://carriers.internal/jadlog",
        "frota": "https://carriers.internal/frota",
    }

    quotes = asyncio.run(
        quote_carriers_parallel_with_sla(
            carrier_endpoints=endpoints,
            request_data=sample_quote_request,
            global_timeout_sec=0.15,
            transport=httpx.MockTransport(mock_async_handler),
        )
    )

    assert len(quotes) == 2
    assert quotes[0].carrier_code == "FROTA_AP"
    assert quotes[0].freight_value == Decimal("0.00")
    assert quotes[1].carrier_code == "JADLOG"
    assert quotes[1].freight_value == Decimal("39.90")
```

<div class="callout-dica">
<p><strong>Checklist de Code Review do Projeto Prático 4:</strong></p>
<ol>
  <li><strong>Execução Offline Instantânea:</strong> Desconecte a rede (ou rode com <code>pytest --disable-socket</code>) e execute <code>pytest tests/test_projeto_pratico_04.py -v</code>. Todos os testes devem passar em menos de <code>150ms</code> sem acessar a internet.</li>
  <li><strong>Teste da CLI:</strong> Execute <code>python -m core_integracao.cli --cep 64000-000 --sku SKU-GEL-110V</code> e confirme que a transportadora lenta (<code>3.0s</code>) é descartada pelo SLA de <code>1.2s</code> e que as opções rápidas retornam higienizadas e ordenadas por menor preço.</li>
  <li><strong>Inspeção da Imagem Docker:</strong> Faça o build do estágio runtime (<code>docker compose build integracao-api</code>) e execute <code>docker compose run --rm integracao-api id</code> confirmando que o usuário ativo é <code>uid=1001(appuser)</code> e não <code>root</code>.</li>
</ol>
</div>

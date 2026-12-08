# Marchando

**TPV y comandero para bares y restaurantes**: sala, barra, cocina, reservas, cobro y cierre de caja sobre el plano real del local, sincronizados en tiempo real entre todos los dispositivos.

**[Demo en vivo →](https://marchando.borjavilla.dev/demo)** · sala y cocina lado a lado; el restaurante sigue funcionando solo aunque nadie lo toque.

![Sala y cocina sincronizadas en la página /demo](docs/screenshots/demo.gif)

| Sala (tablet) | Cocina (KDS) |
|---|---|
| ![Sala](docs/screenshots/sala.png) | ![Cocina](docs/screenshots/cocina.png) |
| **Caja y cierre Z** | **Editor de plano** |
| ![Caja](docs/screenshots/caja.png) | ![Plano](docs/screenshots/plano.png) |

<img src="docs/screenshots/comandero.png" alt="Comandero en el móvil" width="260" align="right">

## Qué hace

- **Sala**: abrir mesa con comensales, tomar comanda, extras y alergias por línea, notas a cocina, mover, dividir o unir cuentas, anular o invitar con motivo.
- **Tiempos de servicio**: bebidas y primeros salen al momento; segundos y postres quedan *en espera* hasta que el camarero pulsa **Marchar segundos**, como en una cocina de verdad.
- **Cocina y barra (KDS)**: cada estación ve solo lo suyo, con tiempos desde que se marchó cada plato y aviso sonoro. Cuando un plato llega al pase, la mesa se ilumina en sala.
- **Cobro**: por artículos, a partes iguales o por importe, en efectivo o con un **datáfono simulado** (aprobación, rechazo, código de autorización en el ticket). Una mesa pagada no se libera hasta que sale el último plato.
- **Reservas**: agenda por días, asignación de mesa y "sentar" que abre la cuenta con los comensales de la reserva.
- **Caja**: ventas del turno por hora, familia y producto, IVA, invitaciones y anulaciones, y **cierre Z** con su informe.
- **Comandero móvil**: en el teléfono, las tres columnas pasan a pestañas para tomar nota en la mesa.
- **Editor de plano**: mesas, paredes, puertas, columnas y barra sobre una cuadrícula a escala, con el estado de cada mesa en directo.

<br clear="right">

## Cómo está hecho

```mermaid
flowchart LR
  subgraph Navegador
    UI[React + Zustand] -->|comando| Q[Cola de pendientes]
    Q -->|proyección optimista| UI
  end
  Q -->|POST /api/commands| API
  subgraph Servidor["API · Node 24 + Express"]
    API[Validación zod + permisos] --> R[Reducer de dominio]
    SIM[Simulador de servicio] --> R
    R -->|transacción + revisión| DB[(PostgreSQL)]
    R -->|command:applied| WS[Socket.IO]
  end
  WS -->|revisión N+1| Q
  D[[src/domain<br/>código compartido]] -.-> R
  D -.-> Q
```

**Un único modelo de dominio, ejecutado en los dos lados.** Toda la lógica de negocio vive en [`src/domain`](src/domain): un *reducer* puro `applyCommand(estado, comando, contexto)` sin dependencias de React ni de Node. El navegador lo usa para responder al instante y el servidor para decidir la verdad; el servidor ejecuta TypeScript directamente con el *type stripping* de Node 24, sin paso de compilación.

**Comandos, no instantáneas.** Cada acción (añadir producto, marchar segundos, cobrar…) es un comando validado con zod. El servidor lo aplica en una transacción con `SELECT … FOR UPDATE`, sube la revisión, lo registra en auditoría y lo difunde. Los clientes aplican los comandos ajenos sobre su estado confirmado y reproducen encima los suyos pendientes. Si detectan un salto de revisión, o al reconectar, piden el estado completo. Así dos camareros pueden trabajar en la misma mesa sin pisarse, cosa que el antiguo "último en guardar gana" no permitía.

**Idempotencia.** Cada comando lleva un id generado en el cliente; si una respuesta se pierde y el cliente reintenta, el servidor devuelve la revisión original en lugar de aplicarlo dos veces.

**Reglas que no se pueden saltar desde la interfaz.** El servidor comprueba los permisos por rol (cocina solo mueve comandas y stock; caja y plano, solo gerencia) y las reglas de negocio: no cobrar de más, no bajar de lo que ya está en cocina, no cerrar una mesa con platos en marcha, no borrar del plano una mesa ocupada. Un conflicto devuelve un 409 con el motivo, que el cliente muestra.

**Estado derivado, nunca guardado.** "Libre / ocupada / reservada" se calcula a partir de cuentas abiertas y reservas próximas, así que no puede desincronizarse.

**Una demo que se cuida sola.** Un simulador puro (`planSimulation`) decide qué harían clientes, camareros y cocina en cada momento y lo emite como comandos normales, sujetos a las mismas reglas. La cocina simulada se retira en cuanto alguien entra como cocinero. El servicio de ejemplo se reconstruye cada mañana, o bajo demanda con **Reiniciar demo**, reproduciendo comandos reales para que los datos iniciales sean coherentes.

## Calidad

| | |
|---|---|
| Tests unitarios | 85 tests con Vitest sobre dinero, tiempos, reglas de cierre, reservas, informes, simulador y reconciliación del cliente; cobertura >90 % de líneas en dominio, sincronización y servidor |
| Integración | La API real contra PostgreSQL en memoria (PGlite vía protocolo de red): idempotencia, permisos, revisiones sin huecos con peticiones concurrentes, *rate limiting* y reinicio diario |
| E2E | Playwright: una mesa de principio a fin con dos navegadores (sala pide, cocina cocina, sala cobra con datáfono y la mesa se libera sola) |
| CI | GitHub Actions: lint (oxlint), tipos (app y servidor), tests con umbral de cobertura, build y E2E |

## Ejecutar en local

Requisitos: Node.js 24 y pnpm.

```bash
pnpm install
pnpm dev:api   # API + PostgreSQL en memoria (PGlite), con el servicio simulado
pnpm dev       # http://localhost:5173
```

```bash
pnpm test           # unitarios e integración
pnpm test:coverage
pnpm test:e2e       # levanta su propia pila en otros puertos
```

Con Docker (Nginx + API + PostgreSQL 17): copia `.env.example` a `.env`, cambia los secretos y ejecuta `docker compose up -d --build`; la app queda en `http://localhost:8083`.

## Estructura

```
src/domain      reglas de negocio puras: comandos, reducer, dinero, informes, simulador, datos demo
src/sync        cliente de sincronización: cola optimista, reconciliación, avisos
src/components  sala (service/), cocina, reservas, caja, editor de plano (carga diferida con Konva)
server          Express + Socket.IO + PostgreSQL: auth, comandos, auditoría, simulación
e2e             pruebas de extremo a extremo con Playwright
```

**Fuera de alcance a propósito**: facturación legal (VeriFactu/TicketBAI), pagos e impresoras reales, reservas online y gestión de personal. Es un proyecto de portfolio centrado en el flujo de servicio y en la sincronización.

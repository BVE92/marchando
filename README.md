# Marchando

Sistema operativo visual para bares y restaurantes. Combina plano real del local, servicio de mesas, comandas, cocina, reservas, cobros e inventario en una interfaz compartida.

## Prototipo actual

- Plano 2D responsive con cuadrícula.
- Mesas redondas, ovaladas, cuadradas y rectangulares.
- Redimensionado libre por ancho y alto mediante ocho tiradores, sin proporciones forzadas.
- Conversión automática entre círculo y óvalo, y entre cuadrado y rectángulo.
- Arrastrar, redimensionar y rotar mesas y elementos estructurales.
- Edición de nombre, forma, capacidad y estado.
- Múltiples espacios independientes para salón, terraza o plantas.
- Paredes, puertas, columnas y barras editables.
- Perímetro de sala redimensionable con medidas y superficie reales.
- Distribución de sillas adaptada a mesas circulares y rectangulares.
- Conversión entre formas con reajuste automático de dimensiones.
- Contornos libres con esquinas arrastrables y cálculo de superficie poligonal.
- Plantillas rectangulares, en L, en U, trapezoidales y con esquina recortada.
- Vértices eliminables mediante doble clic y contornos escalables por medidas.
- Puertas y ventanas como elementos estructurales independientes.
- Capas independientes y bloqueables para mobiliario, estructura y zonas no transitables.
- Guías inteligentes de alineación y avisos de separación mínima.
- Uniones temporales de mesas separadas del diseño original.
- Duplicado y eliminación de elementos.
- Historial para deshacer y rehacer.
- Persistencia automática en el navegador.
- Servicio de mesas, comandas sucesivas y estaciones de barra y cocina.
- Cobro por artículos, por importe o a partes iguales.
- Anulaciones, invitaciones, traslados, unión de cuentas y ticket imprimible.
- Autenticación con perfiles de gerencia, sala y cocina.
- Estado persistente en PostgreSQL y sincronización multiusuario mediante WebSockets.
- Registro de auditoría vinculado a cada usuario.

## Tecnología

- React 19 y TypeScript.
- Vite.
- Konva y react-konva para el editor 2D.
- Zustand para estado e historial local.
- Express, PostgreSQL y Socket.IO para API, persistencia y tiempo real.
- JWT y bcrypt para sesiones y credenciales.
- Lucide para iconografía.

## Desarrollo local

Requisitos: Node.js 24 LTS, pnpm y Docker.

```bash
pnpm install
docker compose up -d --build
```

La aplicación queda disponible en `http://localhost:8083`. La demo pública permite acceder con un clic como Gerencia, Sala o Cocina; el endpoint privado con contraseña se conserva para entornos que lo necesiten y toma sus credenciales de las variables definidas en `.env`.

Desarrollo del frontend y la API por separado:

```bash
pnpm dev
pnpm dev:api
```

Antes del primer arranque, copia `.env.example` como `.env` y sustituye todas las credenciales.

## Arquitectura

- `web`: React servido por Nginx; también actúa como proxy de API y WebSockets.
- `api`: servicio Node/Express con autenticación, sincronización y auditoría.
- `db`: PostgreSQL con volumen persistente.

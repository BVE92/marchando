# SalaGrid

Editor visual de espacios para bares y restaurantes. El objetivo es permitir que cada local reproduzca su distribución real, coloque mesas libremente y gestione su capacidad y estado desde una interfaz clara.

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

## Tecnología

- React 19 y TypeScript.
- Vite.
- Konva y react-konva para el editor 2D.
- Zustand para estado e historial local.
- Lucide para iconografía.

## Desarrollo local

Requisitos: Node.js 24 LTS y pnpm. Para la futura API se utilizará JDK 21.

```bash
pnpm install
pnpm dev
```

Compilación de producción:

```bash
pnpm build
pnpm preview
```

## Próximas fases

1. Zoom, desplazamiento y selección múltiple.
2. Calibración sobre un plano o fotografía importados.
3. Modo servicio con ocupación, reservas y tiempos de mesa.
4. API Spring Boot y PostgreSQL.
5. Autenticación, sincronización en tiempo real y despliegue con Docker.

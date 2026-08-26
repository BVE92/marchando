# MesaReal

Editor visual de espacios para bares y restaurantes. El objetivo es permitir que cada local reproduzca su distribución real, coloque mesas libremente y gestione su capacidad y estado desde una interfaz clara.

## Prototipo actual

- Plano 2D responsive con cuadrícula.
- Mesas redondas, cuadradas y rectangulares.
- Arrastrar, redimensionar y rotar mesas.
- Edición de nombre, forma, capacidad y estado.
- Múltiples espacios independientes para salón, terraza o plantas.
- Paredes, puertas, columnas y barras editables.
- Perímetro de sala redimensionable con medidas y superficie reales.
- Distribución de sillas adaptada a mesas circulares y rectangulares.
- Conversión entre formas con reajuste automático de dimensiones.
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

1. Zoom, desplazamiento, reglas y guías inteligentes de alineación.
2. Contornos irregulares y calibración sobre un plano o fotografía importados.
3. Modo servicio con ocupación, reservas y unión temporal de mesas.
4. API Spring Boot y PostgreSQL.
5. Autenticación, sincronización en tiempo real y despliegue con Docker.

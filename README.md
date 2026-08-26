# MesaReal

Editor visual de espacios para bares y restaurantes. El objetivo es permitir que cada local reproduzca su distribución real, coloque mesas libremente y gestione su capacidad y estado desde una interfaz clara.

## Prototipo actual

- Plano 2D responsive con cuadrícula.
- Mesas redondas, cuadradas y rectangulares.
- Arrastrar, redimensionar y rotar mesas.
- Edición de nombre, forma, capacidad y estado.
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

Requisitos: Node.js 22 LTS y pnpm.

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

1. Editor de paredes, puertas, columnas y barra.
2. Múltiples espacios y escala real.
3. Modo servicio con ocupación y reservas.
4. API Spring Boot y PostgreSQL.
5. Autenticación, sincronización en tiempo real y despliegue con Docker.

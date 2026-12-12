# PrevIA · frontend

Panel web de abastecimiento y mantenimiento de una refinería: recomendaciones de compra, materiales, simulaciones, órdenes, proveedores, planes de mantenimiento, movimientos de bodega y un asistente con evidencia.

React 18, TypeScript, Vite, React Router, TanStack Query y Recharts. Las pruebas usan Vitest y Testing Library.

## Puesta en marcha

Requiere Node 22.

```sh
npm install
npm run dev
```

Abre `http://localhost:5173`. El servidor de desarrollo reenvía `/api/v1` a `http://127.0.0.1:8088`, que es el servicio de datos (Core).

## Modo demo

La pantalla de entrada permite elegir un rol de ejemplo (ADIN, Ingeniería, Compras, Bodega, Mantenimiento, Gerencia, Auditoría y Administración). Con un rol de ejemplo la aplicación **no necesita el Core**: usa datos de ejemplo, marcados como «Modo demo» en la barra superior y aislados en los archivos `demo.ts` de cada módulo.

En desarrollo y en modo demo aparece un selector flotante para cambiar el conjunto de datos (Demo, Peor caso, Vacío, Uno, 1.000), útil para revisar estados límite.

## Comandos

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Revisa los tipos y genera `dist/` |
| `npm run preview` | Sirve la compilación |
| `npx vitest run` | Ejecuta las pruebas una vez (`npm test` queda en modo vigilancia) |

## Estructura

- `src/app`: layout, rutas y proveedores.
- `src/features/<módulo>`: una carpeta por pantalla (componentes, hooks, estilos y datos demo).
- `src/shared`: cliente de API, componentes, formateadores y tipos comunes.
- `tests/unit`: pruebas de cada módulo.

## Despliegue

El `Dockerfile` compila la aplicación y la sirve con nginx. Esa imagen no reenvía `/api/v1`: quien despliegue debe enrutarlo al Core.

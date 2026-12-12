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

## Acceso real con Core

Desde la carpeta de Core ejecuta `docker compose up -d --build postgres api worker analytics nginx`. Comprueba [disponibilidad](http://localhost:8088/readyz) y [Swagger UI](http://localhost:8088/docs/). Para crear usuarios y cargar el Excel, sigue el apartado 2 del README de Core. La sesión usa el usuario y la contraseña asignados con `provision-user`. El menú se adapta a los permisos de la respuesta de Core.

Abre [PrevIA](http://localhost:5173/login) y pulsa **Iniciar sesión**. Los ocho botones de rol abren datos de demostración. Al recargar, la aplicación recupera el perfil con `GET /api/v1/me`. Al salir, revoca la sesión y limpia la caché. El navegador gestiona la cookie HttpOnly. El CSRF se mantiene en memoria. No copies claves de Analytics, Gemini o PostgreSQL a Vite.

Para apuntar a otra instalación local define `CORE_PROXY_TARGET=http://127.0.0.1:8088` en `.env.local` y reinicia Vite. El servidor conserva el Host del navegador. No hace falta configurar CORS en el entorno local.

### Recorrido de prueba

1. Con ADIN, abre Recomendaciones y pulsa **Ejecutar análisis**. Se envía el catálogo del reto de hasta 100 materiales con horizonte de 12 meses, 50 iteraciones y semilla 42. En Simulaciones consulta el último trabajo de tu usuario.
2. Abre MAT-018 y pregunta en el asistente «¿Cuál es el stock de MAT-018?». La evidencia remite al material. En la pestaña Red puedes consultar `provider` de la respuesta de `/assistant/chat`.
3. En una importación nueva, MAT-018 sugiere 5 unidades. Valida con ENGINEERING si se requiere. Aprueba con ADIN y autoriza el tope por unidad con MANAGER. Cambia de usuario con **Salir**.
4. Desde el detalle, PROCUREMENT emite la orden para PV-10 con un identificador único y precio dentro del presupuesto. En Órdenes puede actualizar la fecha o reportar un retraso. Revisa alertas y tareas al final de Inicio.
5. En Abastecimiento, WAREHOUSE recibe la orden. Al recibir 2 unidades, comprueba 2 físicas y 3 en tránsito. Recibe las 3 restantes y verifica 5 y 0. En Mantenimiento, MAINTENANCE crea planes y administra reservas. WAREHOUSE puede consumirlas.
6. En Materiales, ADMIN puede cargar el libro con el token de importación que entrega el responsable de Core. Ese token se introduce únicamente al realizar la carga.

Las rutas y transformaciones están en [el adaptador de Core](src/shared/api/README.md).

## Modo demo

La pantalla de entrada permite elegir un rol de ejemplo (ADIN, Ingeniería, Compras, Bodega, Mantenimiento, Gerencia, Auditoría y Administración). Con un rol de ejemplo la aplicación **no necesita el Core**: usa datos de ejemplo, aislados en los archivos `demo.ts` de cada módulo.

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

### Validación en navegador

`npm run build` y `node tests/integration/core.mjs` ejecutan el recorrido con Playwright. La prueba escribe en la base y parte del Excel original recién importado. Usa una instancia desechable de Core, worker y PostgreSQL con un usuario por cada rol cuyo identificador sea el rol en minúsculas. Inyecta una contraseña temporal común mediante `CORE_TEST_PASSWORD`. Define `CORE_TEST_DISPOSABLE=yes`, `CORE_PROXY_TARGET=http://127.0.0.1:18083` y, si usas Edge, `CORE_BROWSER=msedge`. La consulta al proveedor del chat es optativa con `CORE_TEST_CHAT=yes`.

### Publicación en Vercel

Compila con `npm run build` y sirve `dist`. El proxy de desarrollo no forma parte de esa carpeta. Antes de publicar, actualiza Core a la misma versión, verifica su disponibilidad y configura un proxy HTTPS de mismo origen para `/api/v1/*` antes del fallback de React Router a `/index.html`. Configura `AUTH_WEB_ORIGIN` en Core con el origen exacto de la web y usa cookie segura. No publiques la ruta interna de Analytics. Comprueba login, recarga y logout sobre el dominio definitivo.

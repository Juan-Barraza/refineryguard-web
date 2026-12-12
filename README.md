# PrevIA · frontend

Panel web de abastecimiento y mantenimiento de una refinería: recomendaciones de compra, materiales, simulaciones, órdenes, proveedores, planes de mantenimiento, movimientos de bodega y un asistente con evidencia.

React 18, TypeScript, Vite, React Router, TanStack Query y Recharts. Las pruebas usan Vitest y Testing Library.

## Repositorios

- Backend Go, PostgreSQL y despliegue AWS. [refineryguard-core](https://github.com/Juan-Barraza/refineryguard-core)
- Servicio privado de predicción y chat. [refineryguard-analytics](https://github.com/Juan-Barraza/refineryguard-analytics)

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

### Conectar el frontend local al Core de AWS

Desde la carpeta del frontend, con Node 22 y las dependencias instaladas, ejecuta

```sh
npm run dev:aws
```

Abre [PrevIA con AWS](http://127.0.0.1:5174/login). Para el backend local usa `npm run dev` y [PrevIA local](http://localhost:5173/login). El entorno AWS escucha solo en 127.0.0.1 y usa el puerto fijo 5174. Si el puerto está ocupado, detén la instancia anterior. Sal de cualquier sesión demo antes de probar el login de Core.

**El entorno de AWS escribe en la base compartida del hackatón.** El balanceador actual usa HTTP. La conexión desde Vite a AWS viaja sin cifrar. Utiliza únicamente datos sintéticos y cuentas desechables. Evita contraseñas reutilizadas, tokens de importación y datos privados hasta habilitar HTTPS.

- El destino predeterminado está en [config/aws.json](config/aws.json). Comprueba [la disponibilidad del Core](http://refineryguard-1296187175.us-east-1.elb.amazonaws.com/readyz). Si cambia el balanceador, configura `CORE_AWS_ORIGIN` en `.env.aws.local` con el origen completo sin barra final y reinicia Vite. Este modo ignora `CORE_PROXY_TARGET`.
- El navegador accede a `/api/v1/` en el propio frontend. Vite traduce el origen local exacto al del balanceador y mantiene la cookie de AWS separada como `rg_aws_session`. Core valida la sesión, el rol y el token CSRF. Analytics sigue siendo privado.
- Para comprobar la integración sin escribir datos, ejecuta `npm run test:aws`. Verifica el aislamiento de cookies con un servidor temporal y prueba las rutas protegidas a través de Vite. Una consulta sin sesión debe devolver 401. El login vacío debe devolver 422. Un 403 de origen o un 405 de ruta indican un problema de integración.
- Para probar la compilación con el mismo proxy, detén el servidor de desarrollo de AWS y ejecuta `npm run build` y `npm run preview:aws`. El proxy solo está disponible en Vite. Consulta la sección de Vercel antes de publicar.

### Cuentas del hackatón

Estas son las cuentas que prepara el [script de usuarios demo de Core](https://github.com/Juan-Barraza/refineryguard-core/blob/main/scripts/demo-ecs.ps1).

| Rol | Usuario |
| --- | --- |
| Administración (`ADMIN`) | `admin` |
| Planeación (`ADIN`) | `adin` |
| Ingeniería (`ENGINEERING`) | `ingenieria` |
| Compras (`PROCUREMENT`) | `compras` |
| Bodega (`WAREHOUSE`) | `bodega` |
| Mantenimiento (`MAINTENANCE`) | `mantenimiento` |
| Gerencia (`MANAGER`) | `gerente` |
| Auditoría (`AUDITOR`) | `auditor` |

**Contraseña pública de la demo para todos los roles** · `DemoCore2026`

En AWS usa estos datos con **Iniciar sesión**. Para replicar el acceso en local, asigna la misma contraseña al aprovisionar las cuentas de prueba. El script conserva las claves de usuarios existentes.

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

Importa el repositorio web con la raíz en la carpeta que contiene `vercel.json` y `package.json`. Incluye `config/aws.json` en el despliegue porque Vite lo importa al compilar. Vercel ejecuta `npm run build` y sirve `dist`.

La primera regla de `vercel.json` reenvía `/api/v1/*` a Core. La segunda permite abrir rutas de React directamente. Si cambia el balanceador, actualiza también `config/aws.json`. El tramo Vercel–ALB usa HTTP sin cifrar, por lo que esta configuración es solo para la demo con datos ficticios.

En Terraform de Core, configura `web_origin` con el origen HTTPS exacto de producción de Vercel, sin barra final ni ruta. Revisa el plan y aplica el cambio para que Core acepte el origen en login y escrituras. Las URL temporales de preview tienen un origen distinto.

En el dominio publicado, comprueba que `/api/v1/me` sin sesión devuelve 401 en JSON. Inicia sesión, abre un detalle de material, recarga la página y cierra sesión.

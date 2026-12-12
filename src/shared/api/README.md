# Integración con Core

La única base del navegador es `/api/v1`. El contrato versionado vive en `core_backend/contracts/v1/core.openapi.yaml` y se puede consultar en [Swagger local](http://localhost:8088/docs/).

| Módulo | Responsabilidad |
| --- | --- |
| client.ts, auth/session.tsx | Login, perfil, logout, 204, errores, CSRF, idempotencia y paginación de 100 filas |
| catalog.ts | Materiales, detalle, tablero, recomendaciones, permisos de lectura, filtros y paginación de pantalla |
| operations.ts | Proveedores, órdenes, planes, reservas, movimientos y cálculo de la vista previa |
| insights.ts | Jobs, indicadores de simulaciones y referencias del asistente |
| features/operations/CoreActions.tsx | Alertas, tareas, decisiones posteriores a ADIN, emisión, eventos de OC, reservas, planes e importación |
| hooks de cada módulo | Consultas, mutaciones, caché e invalidación. La sesión demo mantiene los ejemplos separados |

Los filtros y resúmenes que Core no devuelve se construyen sobre las páginas completas del conjunto del reto. En el mapa se usa la prioridad de la última propuesta activa. En su ausencia se clasifica el saldo disponible cero sin posición como crítico, el cero con tránsito como alto, la posición hasta PP como media y el resto como baja. Esta regla de presentación es independiente de la probabilidad de faltante de Analytics.

El OTIF considera las órdenes recibidas completas antes de la promesa original o ese mismo día en los seis meses del corte. Los planes muestran reservas activas y las órdenes vinculadas que llegan a tiempo. El tablero de órdenes distingue emisión y recepción pendiente según estado y fecha. Core no informa las fases intermedias de fabricación y transporte.

La comparación usa medianas por material de referencia y optimizada cuando existen ambas. Se promedia el servicio y se suman los demás indicadores. Las bandas mensuales no se deducen de los percentiles del horizonte. Core genera las propuestas en el job. El chat envía hasta 16 códigos y referencias, y Core reconstruye la evidencia. El motor mostrado proviene de la respuesta.

Las opciones de contingencia simulada, adjuntos sin contrato y deshacer de la demo no escriben datos en Core. En la sesión real, las fechas y retrasos se registran como eventos de Compras y las recepciones se envían por línea de OC con la versión e idempotencia correspondientes.

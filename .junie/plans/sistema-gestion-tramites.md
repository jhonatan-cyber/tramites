---
sessionId: session-261205-121541-1qhu
---

# Requirements

### Overview & Goals
Crear un sistema de gestión y seguimiento de trámites para una sola entidad. Los solicitantes podrán iniciar y consultar solicitudes; el personal podrá administrarlas desde la web o la app móvil; cada expediente conservará una hoja de ruta auditable desde su recepción hasta su cierre.

### Scope
**Incluye:**
- Usuarios, roles y permisos para solicitantes, operadores y administradores de una única entidad.
- Registro y atención de expedientes con adjuntos, etapas, asignaciones, plazos y eventos de seguimiento.
- Portal web para solicitantes y consola interna web para personal y administración.
- Aplicación móvil multiplataforma con React Native y Expo, con funciones adaptadas a solicitantes y personal.
- Flujos iniciales predefinidos y configuración autorizada de tipos de trámite, etapas y responsables.
- Avisos por correo y bandeja de notificaciones dentro del sistema, además de paneles e informes operativos.

**Fuera del alcance inicial:** pagos en línea, firma digital, notificaciones push nativas e integraciones externas específicas.

### Functional Requirements
- La API debe autorizar cada operación por identidad, rol y permiso; solicitantes solo acceden a sus expedientes y el personal a las funciones permitidas.
- Un expediente registra solicitante, tipo de trámite, estado, responsable, fechas relevantes y adjuntos sujetos a permisos.
- Cada cambio de estado, asignación u observación genera un evento de historial con actor, fecha y valores relevantes; la hoja de ruta se presenta en orden cronológico.
- Solicitantes pueden iniciar trámites, aportar documentos cuando corresponda y consultar estado, solicitudes de información y hoja de ruta desde web o móvil.
- Personal autorizado puede buscar y gestionar expedientes, asignar responsables y avanzar etapas desde la consola web o la app móvil.
- Administradores autorizados pueden configurar tipos y etapas; los cambios de configuración no deben modificar retroactivamente el flujo de expedientes ya iniciados.
- El sistema detecta plazos próximos o vencidos, notifica a los destinatarios correspondientes y presenta métricas de volumen, estado y tiempos de atención.

# Technical Design

### Current Implementation
El monorepo Bun contiene la API NestJS, el portal Astro para solicitantes, una aplicación Astro independiente para administración y la app Expo. Ambas aplicaciones web consumen la API REST compartida y tienen configuraciones, rutas y sesiones separadas.

### Key Decisions
- **Arquitectura:** monolito modular NestJS con API REST compartida; los clientes no duplican reglas de negocio ni autorización.
- **Organización y acceso:** una sola entidad, sin multi-tenancy ni `organismo_id`; autorización centralizada por identidad, rol y permiso, con solicitantes limitados a sus propios expedientes.
- **Stack propuesto:** Astro y TypeScript en aplicaciones separadas para el portal público (`apps/web`) y administración (`apps/admin`); React Native, Expo y TypeScript para móvil; NestJS y TypeScript para backend; PostgreSQL para datos relacionales. Astro admite islas Vue, Svelte o React, pero se usará un framework interactivo solo cuando una necesidad concreta lo justifique.
- **Gestor de paquetes:** Bun con workspaces para instalar dependencias y ejecutar scripts de las aplicaciones.
- **Integraciones:** documentos mediante una interfaz de almacenamiento, con proveedor por decidir al implementar; avisos por correo y bandeja interna. Las notificaciones push quedan fuera del alcance inicial.
- **Estabilidad del proceso:** las versiones o configuraciones de flujo aplicadas a expedientes activos deben conservarse para que una edición administrativa afecte solo a trámites nuevos, salvo una migración explícita.

### Proposed Changes
Separar el backend en módulos de identidad y acceso, expedientes, configuración de flujos, documentos, notificaciones y reportes. El portal público, la administración web y la app Expo serán clientes independientes de la API REST compartida; la administración tendrá su propio workspace y origen, y el backend validará permisos en todas las operaciones y aplicará las reglas de transición del flujo.

PostgreSQL guardará usuarios, roles, tipos y versiones de trámite, expedientes, asignaciones, plazos, notificaciones y eventos de auditoría. Los adjuntos se guardarán detrás de una interfaz que permita sustituir el proveedor sin cambiar las reglas del dominio. Los cambios de estado y asignación se persistirán junto con su evento de historial. Una tarea programada detectará vencimientos y emitirá notificaciones deduplicadas; el correo y la bandeja interna expondrán los avisos en los clientes autorizados.

### Architecture Diagram
```mermaid
graph LR
U[Solicitantes] --> W[Astro portal público]
P[Personal] --> A[Astro administración]
U --> M[Expo app]
W --> API[NestJS API REST]
A --> API
M --> API
API --> I[Identidad y permisos]
API --> T[Expedientes y flujos]
API --> D[Documentos]
API --> N[Avisos y reportes]
I --> DB[(PostgreSQL)]
T --> DB
N --> DB
D --> S[(Almacenamiento)]
N --> E[Correo]
```

# Testing

### Validation Approach
- Pruebas unitarias para transiciones, permisos, asignaciones, versiones de flujo y cálculo de plazos.
- Pruebas de integración para API, persistencia, adjuntos, historial y notificaciones.
- Pruebas de autorización para acceso a expedientes propios frente a ajenos y para operaciones restringidas por rol.
- Recorridos funcionales desde web y móvil para solicitantes y personal, incluyendo errores y estados vacíos relevantes.

### Key Scenarios
- Un solicitante presenta una solicitud, aporta un adjunto y consulta su estado y hoja de ruta; no puede acceder a expedientes ajenos.
- Un operador autorizado cambia responsable o etapa desde web o móvil y el historial conserva actor, fecha y valores anteriores/nuevos.
- La modificación de una plantilla no altera el flujo de expedientes ya iniciados.
- Un plazo próximo o vencido genera un aviso visible en la bandeja y, cuando corresponda, un correo sin duplicados.
- Un usuario sin permisos no puede leer ni modificar expedientes mediante la API, aunque invoque directamente una operación.
- Los informes respetan filtros y permisos, y sus totales corresponden a los expedientes visibles para el usuario.

# Delivery Steps

### ✓ Step 1: Establecer aplicaciones, API e identidad
La base de Astro, Expo y NestJS permite iniciar sesión y aplicar permisos centralizados para una única entidad.

- Crear un monorepo con Bun workspaces para los clientes Astro/TypeScript y React Native/Expo/TypeScript, y el backend NestJS/TypeScript como monolito modular.
- Definir usuarios, roles y permisos en PostgreSQL, sin partición multi-tenant.
- Implementar autenticación y autorización en la API; crear navegación inicial por rol en web y móvil.
- Añadir pruebas de API para acceso permitido y denegado según identidad, rol y propiedad del expediente.

### ✓ Step 2: Implementar expedientes, flujos y trazabilidad
La API tramita expedientes con etapas configurables y una hoja de ruta auditable.

- Implementar tipos de trámite predefinidos y la configuración autorizada de etapas, transiciones y responsables.
- Asociar a cada expediente la versión de flujo que le corresponde para preservar trámites en curso ante cambios posteriores.
- Añadir creación, asignación, cambios de estado, observaciones, solicitudes de información y cierre.
- Persistir actor, fecha y valores relevantes de cada movimiento; validar acceso a expedientes y adjuntos.
- Añadir pruebas de transiciones válidas e inválidas, historial inmutable, permisos y comportamiento de versiones.

### ✓ Step 3: Separar el portal público y la administración web
El portal de solicitantes y la consola administrativa se entregan como aplicaciones Astro separadas, con rutas y sesiones independientes sobre la API compartida.

- Mantener en `apps/web` el portal responsive de acceso, registro, inicio y seguimiento de solicitudes para solicitantes.
- Mantener en `apps/admin` una aplicación Astro independiente con acceso del personal, búsqueda y gestión de expedientes, configuración, usuarios e informes.
- Conectar ambas aplicaciones a la API REST y aplicar autorización en el backend; conservar redirecciones de compatibilidad hacia la consola separada.
- Validar los builds web y administración, y los recorridos con permisos y acceso a expedientes.

### ✓ Step 4: Entregar la app móvil para solicitantes y personal
La app Expo ofrece las operaciones móviles prioritarias de ambos perfiles usando la API compartida.

- Implementar navegación autenticada y vistas móviles según el rol.
- Permitir a solicitantes iniciar trámites, aportar documentos y consultar estado, hoja de ruta y avisos.
- Permitir al personal consultar expedientes, asignar responsables y avanzar etapas según sus permisos.
- Validar contratos REST compartidos, carga de adjuntos y rechazo de operaciones no autorizadas desde la app.

### ✓ Step 5: Añadir avisos y control de plazos
Los plazos y cambios relevantes generan avisos persistentes, visibles en los clientes y enviados por correo según corresponda.

- Definir plazos por tipo de trámite o etapa y persistir fechas objetivo.
- Implementar una tarea programada para detectar vencimientos próximos y atrasados.
- Registrar avisos en una bandeja interna y enviar correo; evitar duplicados y conservar el aviso ante fallos de entrega.
- Validar destinatarios, vencimientos, preferencias de notificación y visualización autorizada en web y móvil.

### ✓ Step 6: Completar configuración administrativa e informes
Los administradores autorizados configuran la operación y consultan métricas consistentes con los datos que pueden ver.

- Añadir herramientas para gestionar usuarios, roles, tipos de trámite, etapas y plazos desde la consola web.
- Añadir paneles e informes de volumen, estado, tiempos de atención y vencimientos.
- Aplicar autorización y filtros de permisos a vistas y exportaciones.
- Validar cambios de configuración, límites de acceso y exactitud de las métricas.
# BetaQR - Sistema de Registro y Monitoreo de Impresoras 3D

Plataforma web responsive *Mobile-First* y PWA para la gestión, registro de uso mediante códigos QR y monitoreo en tiempo real del laboratorio de prototipado 3D.

> **Institución:** Universidad de Los Lagos - Departamento de Ciencias de la Ingeniería  
> **Carrera:** Ingeniería Civil en Informática  
> **Versión:** 0.2.0-Beta

---

## Tabla de Contenidos
1. [Descripción General](#descripción-general)
2. [Estado Actual del Proyecto](#estado-actual-del-proyecto)
3. [Arquitectura y Stack Tecnológico](#arquitectura-y-stack-tecnológico)
4. [Módulos del Sistema](#módulos-del-sistema)
5. [Rutas de la Aplicación](#rutas-de-la-aplicación)
6. [Estructura del Proyecto](#estructura-del-proyecto)
7. [Modelo de Datos (Firebase Firestore)](#modelo-de-datos-firebase-firestore)
8. [Flujo de Funcionamiento y Seguridad QR](#flujo-de-funcionamiento-y-seguridad-qr)
9. [Instalación y Puesta en Marcha](#instalación-y-puesta-en-marcha)
10. [Configuración Inicial en Firebase](#configuración-inicial-en-firebase)
11. [Reglas de Seguridad](#reglas-de-seguridad)
12. [Despliegue (Deploy)](#despliegue-deploy)
13. [Documentación y Flujo de Trabajo con Git](#documentación-y-flujo-de-trabajo-con-git)
14. [Requerimientos del Sistema (Trazabilidad)](#requerimientos-del-sistema-trazabilidad)
15. [Créditos](#créditos)

---

## Descripción General

**BetaQR** es una solución ligera diseñada para optimizar el flujo de trabajo en talleres y laboratorios universitarios de fabricación digital. Elimina las planillas manuales de papel y los inicios de sesión engorrosos, permitiendo que un estudiante inicie su sesión de impresión en menos de 10 segundos escaneando un código QR pegado físicamente en la máquina.

Paralelamente, el encargado del laboratorio cuenta con un **Dashboard en tiempo real** que muestra el estado de cada impresora con cronómetros de uso sincronizados, permite gestionar los equipos e imprimir sus códigos QR, y consultar y exportar el historial de sesiones.

---

## Estado Actual del Proyecto

| Área | Estado |
|---|---|
| Vista del estudiante (QR → formulario → cronómetro → STOP) | ✅ Funcional |
| Registro de duración de cada sesión con hora del servidor (RF05) | ✅ Funcional |
| Login de administrador con Firebase Auth y ruta protegida | ✅ Funcional |
| Dashboard en tiempo real con resumen de estados | ✅ Funcional |
| Creación, edición, eliminación y liberación forzada de impresoras | ✅ Funcional |
| Códigos QR imprimibles y regeneración del token | ✅ Funcional |
| Historial de sesiones con búsqueda, filtro por estado y exportación a Excel | ✅ Funcional |
| Filtros por fecha e impresora, exportación CSV y métricas | ⏳ En curso (fase 3) |
| Reglas de seguridad de Firestore con pruebas automáticas | ✅ Funcional |
| Configuración PWA (manifest, íconos, instalación) | ⏳ Pendiente (fase 4) |
| Despliegue a Firebase Hosting | ⏳ Pendiente (fase 5) |

El detalle de cada fase está en el [ROADMAP](docs/ROADMAP.md).

---

## Arquitectura y Stack Tecnológico

El proyecto sigue una arquitectura *Serverless* reactiva, priorizando tiempos de carga inferiores a 2 segundos en redes móviles (4G/Wi-Fi universitario):

* **Frontend:** [React 19](https://react.dev/) + [Vite 8](https://vitejs.dev/)
* **Enrutamiento:** [React Router 7](https://reactrouter.com/)
* **Estilos y UI:** [Tailwind CSS 4](https://tailwindcss.com/) (plugin `@tailwindcss/vite`) + [Lucide React](https://lucide.dev/) (iconografía)
* **Backend as a Service (BaaS):** [Firebase Firestore](https://firebase.google.com/docs/firestore) con listeners en tiempo real (`onSnapshot`) y transacciones (`runTransaction`)
* **Autenticación (solo Admin):** [Firebase Authentication](https://firebase.google.com/docs/auth) con correo y contraseña
* **Códigos QR:** [qrcode.react](https://github.com/zpao/qrcode.react)
* **Exportación de reportes:** [SheetJS (xlsx)](https://docs.sheetjs.com/)
* **Hosting & CDN (planificado):** [Firebase Hosting](https://firebase.google.com/docs/hosting), con HTTPS obligatorio para cámara y PWA

---

## Módulos del Sistema

### 1. Módulo Estudiante (Mobile-First)
* **Acceso por QR:** cada impresora tiene su propia URL (`/impresora/:printerId?token=...`).
* **Validación de token:** si la impresora tiene `securityToken` y el token de la URL no coincide, se muestra "Acceso no autorizado".
* **Formulario simple:** nombre y apellido, más la carrera desde un desplegable precargado (`src/config/careers.js`). El nombre no puede estar vacío y se guarda sin espacios sobrantes.
* **Inicio de sesión de impresión:** en una sola transacción crea el registro en `print_sessions` y marca la impresora como `Ocupado`, ambos con la hora del servidor. Si otra persona la tomó un instante antes, el estudiante ve un aviso.
* **Sesión activa:** cronómetro en vivo `HH:MM:SS` (hook `useLiveTimer`) y botón **STOP**.
* **Finalización:** libera la impresora y guarda la duración (`durationSeconds`, `durationFormatted`) calculada con la hora de inicio y término del servidor.
* **Impresora no disponible:** si el encargado la marca como `No disponible`, el estudiante no puede iniciar sesión.

### 2. Módulo Administrador
El dashboard tiene dos pestañas.

**Monitoreo en Vivo**
* **Login protegido:** `/admin` redirige a `/login` si no hay usuario autenticado; incluye cierre de sesión.
* **Resumen de estados:** contadores de impresoras disponibles, en uso y no disponibles.
* **Tarjetas de impresora** con estado en tiempo real:
  * 🟢 **Disponible:** lista para un nuevo escaneo.
  * 🟠 **En uso:** muestra estudiante, carrera, hora de inicio y cronómetro en vivo.
  * 🔴 **No disponible:** fuera de servicio o en mantención.
* **Agregar impresora:** el ID (`printer_01`, `printer_02`, ...) y el token de seguridad se generan automáticamente.
* **Editar impresora:** nombre, modelo y estado operativo manual.
* **Código QR:** muestra el QR de la impresora, permite copiar el enlace, imprimir la etiqueta y regenerar el token (invalida los QR impresos anteriormente).
* **Eliminar impresora:** con modal de confirmación.
* **Liberación forzada (Kill-Switch):** cierra la sesión activa con estado `LIBERACION_FORZADA` cuando el estudiante olvidó presionar STOP.

**Historial de Sesiones**
* Tabla en tiempo real de todas las sesiones, de la más reciente a la más antigua.
* Búsqueda por estudiante, impresora o carrera, y filtro por estado.
* Exportación a Excel (.xlsx) de las sesiones filtradas.

---

## Rutas de la Aplicación

| Ruta | Vista | Acceso |
|---|---|---|
| `/` | Redirige a `/admin` | — |
| `/impresora/:printerId` | Vista del estudiante (`StudentScanView`) | Pública, vía QR |
| `/login` | Login del administrador (`AdminLogin`) | Pública |
| `/admin` | Dashboard (`AdminDashboard`): monitoreo e historial | Requiere autenticación |
| `*` | Página 404 (`NotFound`) | Pública |

---

## Estructura del Proyecto

```text
BetaQR/
├── docs/
│   ├── GUIA-GIT.md                  # Guía de trabajo con Git
│   └── ROADMAP.md                   # Hoja de ruta del desarrollo
├── public/
│   ├── favicon.svg
│   └── icons.svg
├── src/
│   ├── assets/                      # Imágenes
│   ├── components/
│   │   └── admin/
│   │       ├── ConfirmModal.jsx     # Modal genérico de confirmación
│   │       ├── EditPrinterModal.jsx # (Sin uso, se eliminará en la fase 2)
│   │       ├── PrinterCard.jsx      # Tarjeta de impresora con estado reactivo
│   │       ├── PrinterFormModal.jsx # Creación y edición de impresoras
│   │       ├── PrinterQrModal.jsx   # Código QR imprimible y regeneración del token
│   │       └── SessionsHistory.jsx  # Historial de sesiones con filtros y exportación
│   ├── config/
│   │   ├── careers.js               # Listado oficial de carreras
│   │   ├── firebase.js              # Inicialización de Firebase (Firestore y Auth)
│   │   └── status.js                # Valores oficiales de estado (impresoras y sesiones)
│   ├── context/
│   │   └── AuthContext.jsx          # Contexto de autenticación del administrador
│   ├── hooks/
│   │   ├── useLiveTimer.js          # Cronómetro HH:MM:SS a partir de un startTime
│   │   └── usePrinters.js           # Listener en tiempo real de la colección 'printers'
│   ├── pages/
│   │   ├── AdminDashboard.jsx       # Panel del encargado (monitoreo e historial)
│   │   ├── AdminLogin.jsx           # Inicio de sesión administrativo
│   │   ├── NotFound.jsx             # Rutas inexistentes
│   │   └── StudentScanView.jsx      # Vista del estudiante (móvil)
│   ├── services/
│   │   ├── printerService.js        # Impresoras y sesiones: crear, iniciar, detener, editar, eliminar, tokens
│   │   └── sessionService.js        # Consulta del historial de sesiones
│   ├── utils/
│   │   └── exportSessions.js        # Exportación del historial a Excel y CSV
│   ├── App.jsx                      # Rutas y protección de /admin
│   ├── App.css
│   ├── index.css                    # Estilos globales y Tailwind CSS
│   └── main.jsx                     # Punto de entrada
├── tests/
│   └── firestore.rules.test.js      # Pruebas de las reglas de seguridad
├── .env.example                     # Plantilla de variables de entorno
├── .firebaserc                      # Proyecto de Firebase por defecto (betaqr-dev)
├── eslint.config.js
├── firebase.json                    # Configuración de Firebase CLI y emulador
├── firestore.indexes.json           # Índices compuestos de Firestore
├── firestore.rules                  # Reglas de seguridad de Firestore
├── index.html
├── package.json
└── vite.config.js
```

---

## Modelo de Datos (Firebase Firestore)

El sistema usa dos colecciones de datos, más la colección `admins`, que define quién puede usar el panel (ver [Reglas de Seguridad](#reglas-de-seguridad)). Firestore las crea automáticamente con la primera escritura. Los valores de estado están centralizados en `src/config/status.js`: en el código se usan siempre esas constantes, nunca el texto escrito a mano.

### Colección: `printers`
Identificador de documento: `printer_01`, `printer_02`, etc. Se genera al crear la impresora desde el panel y coincide con el `:printerId` del QR.

```json
{
  "name": "Bambu Lab A1 Mini #01",
  "model": "Bambu Lab A1 Mini",
  "status": "Disponible",
  "securityToken": "a8f9e2b1c4d3e5f6",
  "currentSession": {
    "sessionId": "<id del documento en print_sessions>",
    "studentName": "Juan Pérez",
    "career": "Ingeniería Civil en Informática",
    "startTime": "<Timestamp del servidor>"
  },
  "createdAt": "<Timestamp del servidor>",
  "updatedAt": "<Timestamp del servidor>"
}
```

| Campo | Notas |
|---|---|
| `name` | **Obligatorio.** El dashboard ordena por este campo y Firestore omite los documentos que no lo tienen. |
| `status` | `"Disponible"` · `"Ocupado"` · `"No disponible"` (constantes `PRINTER_STATUS`) |
| `securityToken` | 16 caracteres generados automáticamente. La URL del QR debe incluir `?token=` con el mismo valor. |
| `currentSession` | Solo existe mientras hay una impresión en curso. |

### Colección: `print_sessions` (historial)
Identificador de documento: autogenerado por Firestore.

```json
{
  "printerId": "printer_01",
  "printerName": "Bambu Lab A1 Mini #01",
  "studentName": "Juan Pérez",
  "career": "Ingeniería Civil en Informática",
  "startTime": "<Timestamp del servidor>",
  "endTime": "<Timestamp del servidor>",
  "durationSeconds": 6330,
  "durationFormatted": "01:45:30",
  "status": "FINALIZADO",
  "stoppedBy": "ESTUDIANTE",
  "createdAt": "<Timestamp del servidor>",
  "updatedAt": "<Timestamp del servidor>"
}
```

| Campo | Valores |
|---|---|
| `status` | `"EN_CURSO"` · `"FINALIZADO"` · `"LIBERACION_FORZADA"` (constantes `SESSION_STATUS`) |
| `stoppedBy` | `null` mientras está en curso · `"ESTUDIANTE"` · `"ADMINISTRADOR"` (constantes `STOPPED_BY`) |
| `durationSeconds` / `durationFormatted` | `0` / `"00:00:00"` mientras está en curso; se calculan al cerrar la sesión con `startTime` y `endTime` del servidor. |

---

## Flujo de Funcionamiento y Seguridad QR

```
 [ Código QR en Impresora ]
            │
            ▼ (Escaneo con la cámara del móvil)
 [ URL: /impresora/printer_01?token=a8f9e2b1c4d3e5f6 ]
            │
            ├─► ¿La impresora existe?            No ──► [ Error: impresora no encontrada ]
            ├─► ¿El token coincide?              No ──► [ Acceso no autorizado ]
            ├─► ¿Estado "No disponible"?         Sí ──► [ Aviso: equipo fuera de servicio ]
            ▼
 [ Formulario: Nombre + Carrera ]
            │
            ▼ (Clic "Iniciar Impresión" → transacción)
   ├── ¿Sigue disponible?  No ──► [ Aviso: otra persona la acaba de tomar ]
   ├── Crea documento en 'print_sessions' (status: EN_CURSO)
   └── Actualiza 'printers/printer_01' (status: Ocupado, currentSession: {...})
            │
            ▼
 [ Sesión activa: Cronómetro + Botón STOP ]
            │
            ▼ (STOP del estudiante o liberación forzada del admin → transacción)
   ├── Actualiza 'print_sessions' (endTime, FINALIZADO o LIBERACION_FORZADA)
   ├── Libera 'printers/printer_01' (status: Disponible, sin currentSession)
   └── Calcula y guarda la duración (durationSeconds / durationFormatted)
```

> ⚠️ La validación del token ocurre en el cliente, y cualquiera que conozca el ID de una impresora puede leer su `securityToken`. Sirve para evitar usos casuales a distancia, pero no es una protección fuerte. Ver la fase 4 del [ROADMAP](docs/ROADMAP.md).

---

## Instalación y Puesta en Marcha

### Prerrequisitos
* Node.js **20.19 o superior** (requerido por Vite 8)
* Cuenta en Google Firebase (plan Spark gratuito)
* Recomendado: guardar el proyecto **fuera de OneDrive, Dropbox o Google Drive**, porque bloquean archivos de Git al sincronizar (ver la [Guía Git](docs/GUIA-GIT.md))

### 1. Clonar el repositorio
```bash
git clone https://github.com/Vikktor93/BetaQR
cd BetaQR
```

### 2. Instalar dependencias
```bash
npm install
```

### 3. Configurar variables de entorno
Crea un archivo `.env` en la raíz tomando como base `.env.example`. Los valores del proyecto de desarrollo compartido (`betaqr-dev`) se entregan por un canal privado, nunca por el repositorio.

```env
VITE_FIREBASE_API_KEY="tu_api_key"
VITE_FIREBASE_AUTH_DOMAIN="tu_proyecto.firebaseapp.com"
VITE_FIREBASE_PROJECT_ID="tu_proyecto_id"
VITE_FIREBASE_STORAGE_BUCKET="tu_proyecto.appspot.com"
VITE_FIREBASE_MESSAGING_SENDER_ID="tu_sender_id"
VITE_FIREBASE_APP_ID="tu_app_id"
```

### 4. Ejecutar en entorno local
```bash
npm run dev
```
La aplicación estará disponible en `http://localhost:5173`.

### Scripts disponibles
| Comando | Descripción |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Compilación para producción en `dist/` |
| `npm run preview` | Previsualiza la compilación de producción |
| `npm run lint` | Revisión de código con ESLint |
| `npm run test:rules` | Pruebas de las reglas de Firestore con el emulador |

---

## Configuración Inicial en Firebase

Solo es necesaria para crear un proyecto nuevo. El equipo trabaja con el proyecto compartido `betaqr-dev`.

1. Crea un proyecto en [Firebase Console](https://console.firebase.google.com/) y registra una app web para obtener las credenciales del `.env`.
2. Habilita **Cloud Firestore** en la ubicación `southamerica-east1 (São Paulo)`.
3. En **Authentication → Método de acceso**, habilita **Correo electrónico/contraseña**.
4. En **Authentication → Usuarios**, crea manualmente la cuenta del encargado del laboratorio (no hay pantalla de registro) y regístrala como administrador (ver [Reglas de Seguridad](#reglas-de-seguridad)).
5. Publica las reglas de seguridad.
6. Inicia la app, entra a `/admin` y crea las impresoras con **Agregar impresora**. El ID y el token se generan automáticamente.
7. Desde el botón de QR de cada tarjeta, imprime la etiqueta y pégala en la impresora. Los QR definitivos deben generarse desde el dominio de producción, porque el enlace usa el dominio desde el que se abre el panel.

---

## Reglas de Seguridad

Las reglas están en [`firestore.rules`](firestore.rules) y permiten exactamente las operaciones que hace `src/services/printerService.js`, nada más:

| Quién | Puede |
|---|---|
| Estudiante (sin login) | Leer una impresora o una sesión por su ID, ocupar una impresora disponible, liberarla con STOP y guardar la duración real de su sesión. Las horas deben ser del servidor y la duración debe coincidir con `endTime − startTime`. |
| Usuario autenticado que no está en `admins` | Lo mismo que un estudiante; no puede usar el panel. |
| Administrador (`admins/{uid}`) | Listar, crear, editar y eliminar impresoras; regenerar tokens; ver el historial; hacer liberaciones forzadas. |

### Agregar un administrador

1. En **Authentication → Usuarios**, crea el usuario (o usa uno existente) y copia su **UID**.
2. En **Firestore**, en la colección `admins`, crea un documento cuyo **ID sea ese UID**, con un campo `email` como referencia.

Los documentos de `admins` solo se pueden crear desde la consola; la aplicación no puede modificarlos.

### Probar las reglas localmente

Requisitos: Firebase CLI (`npm install -g firebase-tools`) y **Java 21 o superior**.

```bash
npm run test:rules
```

El comando levanta el emulador de Firestore, ejecuta las pruebas de `tests/firestore.rules.test.js` y lo apaga. No toca la base de datos real.

### Publicar las reglas

```bash
firebase login
firebase use --add            # elegir el proyecto (betaqr-dev) con el alias "default"
firebase deploy --only firestore
```

> ⚠️ Antes de publicar, crea tu documento en `admins`. Si no, el panel dejará de mostrar las impresoras y el historial.

---

## Despliegue (Deploy)

### Firebase Hosting (planificado, fase 5)
```bash
npm install -g firebase-tools
firebase login
firebase init hosting        # carpeta pública: dist · app de una sola página: Sí
npm run build
firebase deploy
```

---

## Documentación y Flujo de Trabajo con Git

* [**ROADMAP**](docs/ROADMAP.md): fases del proyecto, tareas terminadas y pendientes.
* [**Guía de Trabajo con Git**](docs/GUIA-GIT.md): ramas, commits atómicos, revisión e integración con Pull Requests.

Resumen del flujo:

* `main`: rama estable, siempre debe compilar. Nadie programa directamente en ella.
* Cada colaborador trabaja en su propia rama (`fase-2`, `VicenteGarin`).
* Los cambios se integran a `main` mediante Pull Request con *"Create a merge commit"*, después de revisarlos y probarlos.
* Después de cada integración, cada persona trae `main` a su rama con `git pull origin main`.

---

## Requerimientos del Sistema (Trazabilidad)

| Código | Tipo | Nombre | Estado |
|---|---|---|---|
| **RF01** | Funcional | Escaneo Único por Impresora (QR por máquina) | ✅ Implementado |
| **RF02** | Funcional | Registro Mínimo de Usuario (Nombre + Desplegable Carrera) | ✅ Implementado |
| **RF03** | Funcional | Captura Automática de Timestamp de Inicio | ✅ Implementado |
| **RF04** | Funcional | Botón de Término "STOP" y Cronómetro en Vivo | ✅ Implementado |
| **RF05** | Funcional | Cierre y Registro de Fin con Cálculo de Duración | ✅ Implementado |
| **RF06** | Funcional | Dashboard Web de Estado en Vivo (Cards por estado) | ✅ Implementado |
| **RF07** | Funcional | Visualización de Uso en Tiempo Real (Datos + Tiempo HH:MM:SS) | ✅ Implementado |
| **RF08** | Funcional | Histórico y Exportación Consolidada a Excel/CSV | ⏳ En Curso (falta CSV, filtros por fecha y métricas) |
| **RF09** | Funcional | Finalización Forzada (Kill-Switch para Encargado) | ✅ Implementado |
| **RNF01**| No Funcional | Usabilidad Móvil *Mobile-First* (< 2 segundos de carga) | ⏳ En Curso |
| **RNF02**| No Funcional | Mínimo Esfuerzo de Ingreso (< 10 segundos flujo total) | ⏳ En Curso |
| **RNF03**| No Funcional | Arquitectura Web Liviana y Serverless | ✅ Implementado |
| **RNF04**| No Funcional | Actualización Dinámica sin recarga (Firestore Snapshots) | ✅ Implementado |
| **RNF05**| No Funcional | Validación de Tokens de Seguridad en QR | ⏳ En Curso (falta reforzar con reglas) |
| **RNF06**| No Funcional | Integridad de Datos y Privacidad Institucional | ⏳ En Curso (transacciones y hora del servidor listas; faltan reglas y aviso de privacidad) |

---

## Créditos

* **Docente Responsable:** Víctor Saldivia Vera (`victor.saldivia@ulagos.cl`)
* **Desarrollador Principal:** Víctor Saldivia Vera (`victor.saldivia@ulagos.cl`)
* **Co-Desarrollador:** Vicente Garin Pereda (`vicentemartin.garin@alumnos.ulagos.cl`)
* **Unidad Académica:** Departamento de Ciencias de la Ingeniería - Ingeniería Civil en Informática
* **Institución:** Universidad de Los Lagos, Sede Chiloé.

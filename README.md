# Planning semanal

Planificador semanal que funciona en el ordenador y en el móvil, y se sincroniza entre dispositivos.

- **Tareas por día** (lunes a domingo): añadir, marcar como hechas, editar, eliminar y mover a otro día (arrastrando en el ordenador o desde el menú de la tarea).
- **Tareas que se repiten**: al editar una tarea, elige en «Repetir cada semana» los días en que debe aparecer. Se muestran con el símbolo ↻.
- **Objetivos y notas** de la semana. El círculo naranja de un objetivo lo marca como «empezado pero no acabado».
- **Navegar entre semanas**: botones ‹ Hoy ›, flechas del teclado en el ordenador o deslizando el dedo en el móvil.
- **Pasar pendientes a la semana siguiente**: mueve lo que no se ha hecho y lo marca con la etiqueta «Pendiente».
- **Deshacer** al eliminar o al pasar pendientes.
- **Barra de progreso** de la semana y **modo claro u oscuro** (en Ajustes).
- **Funciona sin conexión**, se abre al instante y se puede instalar como app en el móvil.

No hay que compilar nada: son archivos HTML, CSS y JavaScript que GitHub Pages sirve tal cual.

## 1. Publicarla con GitHub Pages

1. En GitHub, abre el repositorio → **Settings** → **Pages**.
2. En *Build and deployment* elige **Source: Deploy from a branch**.
3. Elige la rama donde está el código (por ejemplo `main`) y la carpeta **`/ (root)`** → **Save**.
4. En uno o dos minutos la app estará en:
   `https://secundariaxdx-dot.github.io/Planning_semanal/`

## 2. Activar la sincronización (una vez en cada dispositivo)

Los datos se guardan en un **Gist secreto** de tu cuenta de GitHub, que la app crea sola.

1. Abre la app y pulsa el botón de ajustes (la rueda, arriba a la derecha).
2. Pulsa **«Crea un token de GitHub»**. Se abre GitHub con el permiso `gist` ya marcado. Ponle la caducidad que quieras y genera el token.
3. Copia el token, pégalo en la app y pulsa **Conectar**.
4. Repite los pasos 1 a 3 en el móvil (puedes usar el mismo token).

La app sincroniza al hacer cambios, al volver a ella y cada 45 segundos mientras está abierta. El punto de color sobre la rueda indica el estado (verde: sincronizado; amarillo: sin conexión; rojo: error), y un aviso aparece cuando se pierde o se recupera la conexión.

Si dos dispositivos cambian cosas distintas a la vez, se conservan los dos cambios. Si cambian **la misma** tarea, gana el cambio más reciente.

### Instalarla en el móvil

- **iPhone (Safari):** botón Compartir → *Añadir a pantalla de inicio*.
- **Android (Chrome):** menú ⋮ → *Instalar aplicación* / *Añadir a pantalla de inicio*.

Cuando hay una versión nueva de la app, aparece el aviso «Hay una versión nueva» con el botón **Recargar**.

## 3. Conectar Google Calendar (opcional)

La app puede mostrar los eventos de tu Google Calendar principal dentro de cada día de la agenda y crearlos, editarlos y borrarlos desde aquí. Los eventos viven solo en Google (no se copian al Gist), así que no se duplican.

**Lo haces una sola vez** (lleva unos 10 minutos). En la app: ruedecita → Ajustes → *Google Calendar* → «Cómo conseguir el Client ID». Los pasos son:

1. Crea un proyecto en <https://console.cloud.google.com/projectcreate> (por ejemplo «Planning semanal»).
2. Activa la **API de Google Calendar** en ese proyecto.
3. En *Google Auth Platform* configura la pantalla de consentimiento: público **Externo**, tu correo, y añade tu correo como **usuario de prueba**. En *Acceso a los datos* añade el permiso `.../auth/calendar.events`.
4. Crea un **cliente OAuth de tipo «Aplicación web»** con el origen de JavaScript autorizado `https://secundariaxdx-dot.github.io` (sin barra final ni ruta).
5. Copia el **ID de cliente** (`...apps.googleusercontent.com`), pégalo en Ajustes y pulsa **Conectar con Google**. Google avisará de que la app no está verificada: es la tuya, pulsa «Configuración avanzada» → «Ir a Planning semanal».

Cosas que conviene saber:

- **Cada hora** Google caduca el permiso (no hay servidor que lo renueve). Cuando pase, el botón junto a «Agenda» pone **Reconectar Google**; un clic y listo. Tus datos no se pierden.
- **Cambios hechos en Google:** la app los recoge al abrir la semana, al volver a la pestaña y cada minuto. Pulsar el botón «Google Calendar» fuerza la actualización.
- **Sin conexión** se ven los últimos eventos descargados, pero no se pueden crear ni editar hasta recuperar la conexión.
- **Eventos que se repiten:** al editar o borrar uno, el cambio afecta solo a esa repetición.
- **Todo el día y horas:** los eventos de día completo salen arriba, en color sólido; los demás con su hora, en tu zona horaria. Los eventos de varios días aparecen en cada día.
- **Desconectar** (Ajustes → Desconectar Google) revoca el permiso y borra la copia local; tus eventos de Google no se tocan.
- Solo se usa el calendario principal.

## Modo examen

El botón **🎓 Modo examen** (arriba) cambia la pantalla a un panel de estudio. Otro clic vuelve al planning.

- **Calendario** de las próximas 6 semanas con los días de examen en el color de su asignatura. Pulsa un día libre para añadir un examen esa fecha.
- **Exámenes** con su cuenta atrás (rojo si quedan menos de 2 semanas).
- **Temporizador** de estudio (25 min + 5 de descanso, o 50 + 10). Cuenta las sesiones del día.
- **Asignaturas**: crea una por examen (o pulsa «Crear asignaturas» y se crean solas a partir de tus exámenes). Añade sus temas y tareas uno a uno o **pega la lista entera** del temario. Hay dos tipos (se cambian pulsando el tema):
  - **Estudiar y repasar** (círculo): pendiente ○ → estudiado ◐ → repasado ●. Cuenta dos pasos.
  - **Una sola vez** (casilla): hecha o no, para cosas como «Hacer examen 2024» o «Entregar práctica». Cuenta un paso. La app lo adivina al escribirlo («Hacer…», «Entregar…», «Examen 2024»…).
  La tarjeta muestra el porcentaje y el ritmo que necesitas para llegar («Para llegar: 1,5 al día» = 1,5 pasos al día).
- **Plan de hoy**: la app sugiere qué hacer hoy según lo que te queda y lo cerca que está cada examen. Puedes **marcar** (✓), **quitar** (✕) o **añadir** cualquier tema con el desplegable; en cuanto lo tocas pasa a ser **tu plan del día** (se guarda, se sincroniza y no cambia solo; lo hecho queda tachado). «↺ Sugerir» vuelve a la sugerencia.
- **Hoy** y **Objetivos de la semana**: los mismos de tu planning, para no tener que cambiar de pantalla.

### Apuntes

En cada asignatura, **📎 Añadir archivos** abre los archivos de tu ordenador (también puedes arrastrarlos encima de la tarjeta). Si no has activado Google Drive, se guardan **solo en ese dispositivo** (marcados «Solo aquí»); cuando actives Drive, el botón **Pasar a Drive** los sube y quita la copia local.

#### Apuntes en Google Drive

Cada asignatura puede guardar sus apuntes (PDF, fotos, documentos…). Se suben a **tu Google Drive**, a la carpeta «Planning semanal · Apuntes», con una subcarpeta por asignatura, así que están en todos tus dispositivos y también se ven desde Drive. Puedes arrastrar varios archivos a la vez encima de la tarjeta de la asignatura. Borrar un apunte lo manda a la papelera de Drive (recuperable 30 días).

Para activarlo (una vez), además de lo del calendario:

1. En Google Cloud, activa la **API de Google Drive**: <https://console.cloud.google.com/apis/library/drive.googleapis.com>.
2. En *Google Auth Platform → Acceso a los datos*, añade el permiso `.../auth/drive.file`.
3. En la app, pulsa **Conectar Drive** en cualquier asignatura (o en Ajustes) y **elige la cuenta**. Puede ser distinta a la del calendario, por ejemplo la de la universidad.
4. Si usas otra cuenta (p. ej. la de la uni), añádela antes como **usuario de prueba** en *Google Auth Platform → Público*.

Calendario y Drive tienen inicios de sesión independientes: desconectar uno no afecta al otro. En Ajustes → *Apuntes en Google Drive* puedes ver con qué cuenta está y cambiarla. Algunas universidades no dejan usar su cuenta en apps propias (verás «Acceso bloqueado» o «Esta app está bloqueada»); en ese caso usa tu cuenta personal para los apuntes.

El permiso `drive.file` solo deja a la app ver los archivos que ella misma sube; no puede ver ni tocar el resto de tu Drive. Los archivos que metas a mano en esa carpeta desde Drive no aparecerán en la app: súbelos desde la app.

## Notas con formato

El apartado **Notas** funciona como las notas de Apple. La barra de arriba tiene: **T** título, **B** negrita, *I* cursiva, ~~S~~ tachado, **•≡** lista, **☑** lista de tareas (pulsa la casilla y el elemento se tacha) y **▸ Desplegable** (una sección que se pliega pulsando su flecha; la ✕ de su título la elimina). Atajos al empezar una línea: `- ` crea una lista, `[] ` una lista de tareas y `# ` un título. Las notas antiguas (solo texto) se conservan tal cual.

## Cómo funcionan algunas cosas

- **Asignatura o color en los objetivos.** Pulsa un objetivo y elige una asignatura (las del 🎓 Modo examen: toma su color y su nombre) o solo un color. Se conserva al pasar pendientes a la semana siguiente.
- **Ordenar objetivos.** Arrastra un objetivo con el ratón y suéltalo encima o debajo de otro (la línea azul indica dónde caerá). Con el teclado: selecciona el objetivo y pulsa Alt + ↑ / ↓.
- **Tareas repetidas.** Los cambios de días valen desde la semana que estás viendo; las semanas anteriores no cambian. «Quitar esta semana» la quita solo de esa semana. Para dejar de repetirla, desmarca todos los días. Las tareas repetidas no se pasan como pendientes, porque vuelven a aparecer solas.
- **Pasar pendientes.** Las tareas y los objetivos sin hacer se *mueven* a la semana siguiente (dejan de estar en la actual). Los objetivos empezados siguen en naranja.
- **Limpieza.** Las marcas internas de elementos borrados se eliminan a los 60 días, para que el archivo no crezca sin límite.

## Privacidad y seguridad

- **Permisos mínimos.** Calendario: `calendar.events` (solo eventos). Drive: `drive.file` (solo los archivos que sube la propia app; no ve el resto de tu Drive). La app nunca ve tus contraseñas: el inicio de sesión lo hace Google en su propia ventana.
- **Sin secretos en el código.** El repositorio es público, pero no contiene el Client ID ni ningún token. Los permisos de Google duran 1 hora y se guardan solo en tu navegador.
- **Política de seguridad (CSP).** La página solo puede cargar su propio código y el inicio de sesión de Google, y solo puede enviar datos a Google y a GitHub. Si algo malicioso se colara (p. ej. en el título de un evento), no podría ejecutarse ni mandar tus datos a otro sitio.
- **Todo lo que llega de fuera se muestra como texto** (eventos, nombres de archivo, notas sincronizadas): no se interpreta como código. Las notas con formato pasan por un filtro que solo admite negrita, listas, etc.
- **Archivos «Solo aquí».** Los PDF, imágenes, texto, audio y vídeo se abren en una pestaña; cualquier otro tipo (HTML, SVG…) se descarga en vez de abrirse, porque podría ejecutar código.
- **Protección contra «clickjacking».** La app no funciona metida dentro de otra web.
- **Revisa de vez en cuando** las apps con acceso a tus cuentas: <https://myaccount.google.com/permissions> (Google) y <https://github.com/settings/tokens> (GitHub). Desde ahí puedes quitar el acceso al instante.


- El Client ID y el permiso temporal de Google (1 hora) se guardan solo en el navegador de cada dispositivo. El permiso permite ver y editar eventos de tu calendario.
- El token se guarda solo en el navegador de cada dispositivo y únicamente da acceso a tus gists.
- Un gist «secreto» no aparece en tu perfil ni en buscadores, pero **cualquiera que tenga su enlace puede leerlo**. No guardes en la app nada muy sensible.
- Si pierdes un dispositivo, borra el token en <https://github.com/settings/tokens>.
- El botón **Exportar** (en Ajustes) descarga una copia de seguridad de todos los datos en formato JSON.

## Archivos

| Archivo | Para qué sirve |
| --- | --- |
| `index.html` | Estructura de la página |
| `styles.css` | Estilos (modo claro y oscuro, adaptado al móvil) |
| `app.js` | Interfaz y lógica de la app |
| `store.js` | Modelo de datos, tareas repetidas y fusión de cambios entre dispositivos |
| `sync.js` | Sincronización con GitHub Gist |
| `notes.js` | Editor de notas con formato |
| `study.js` | Modo examen |
| `localfiles.js` | Apuntes guardados solo en este dispositivo |
| `gdrive.js` | Apuntes en Google Drive |
| `gcal.js` | Conexión con Google Calendar (inicio de sesión, leer, crear, editar y borrar eventos) |
| `theme.js` | Tema claro/oscuro y protección contra clickjacking |
| `sw.js`, `manifest.webmanifest`, `icons/` | Uso sin conexión e instalación como app |

// Modo examen: un panel para la época de exámenes.
//
//  · Izquierda: calendario del mes con los exámenes marcados, lista de próximos
//    exámenes con cuenta atrás y un temporizador de estudio (pomodoro).
//  · Centro: asignaturas, cada una con sus temas (pendiente → estudiado → repasado),
//    su progreso, el ritmo necesario para llegar al examen y sus apuntes en Drive.
//  · Derecha: plan sugerido para hoy, tareas y eventos de hoy y objetivos de la semana.

const STATUS = ['Pendiente', 'Estudiado', 'Repasado'];
const ACTION = { study: 'Estudiar', review: 'Repasar', do: 'Hacer' };

// Tipo de cada tema: 'two' = estudiar y luego repasar (dos pasos) · 'one' = tarea de una vez (hecha o no).
const isOne = (t) => t.kind === 'one';
const stepsOf = (t) => (isOne(t) ? 1 : 2);
const doneStepsOf = (t) => (isOne(t) ? (t.status === 2 ? 1 : 0) : t.status);
const statusLabel = (t) => (isOne(t) ? (t.status === 2 ? 'Hecho' : 'Pendiente') : STATUS[t.status]);
const nextStatus = (t) => (isOne(t) ? (t.status === 2 ? 0 : 2) : (t.status + 1) % 3);
/** Lo siguiente que toca con ese tema (o null si ya está terminado). */
const nextAction = (t) => (t.status === 2 ? null : isOne(t) ? 'do' : t.status === 0 ? 'study' : 'review');
/** Adivina si algo es una tarea de una vez («Hacer examen 2024», «Entregar práctica»…). */
const ONE_TIME = /^(hacer|entregar|enviar|resolver|completar|terminar|acabar|corregir|imprimir|pedir|preguntar|ir|mirar|ver|leer|buscar|preparar|subir|descargar|revisar|repasar|simulacro|entrega|pr[aá]ctica|ejercicios?|problemas?|test|cuestionario|quiz)\b|\b(ex[aá]men(es)?|simulacro|modelo|parcial|convocatoria)\b.*\b(19|20)\d{2}\b|\b(19|20)\d{2}\b.*\bex[aá]men/i;
export const guessKind = (text) => (ONE_TIME.test(text.trim()) ? 'one' : 'two');
export const SUBJECT_COLORS = ['#2f6fdf', '#1f9d8f', '#e8790c', '#c93a7a', '#7a5af8', '#2e9d5b', '#d9534f', '#a07a12'];
const TIMER_KEY = 'planning-semanal:timer';

const fmtShort = new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });
const fmtDayMonth = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' });
const fmtMonth = new Intl.DateTimeFormat('es-ES', { month: 'short' });
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const fmtNum = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 });
const fmtSize = (b) => (b >= 1048576 ? `${fmtNum.format(b / 1048576)} MB` : b >= 1024 ? `${Math.round(b / 1024)} KB` : b ? `${b} B` : '');

/**
 * @param {object} ctx funciones y datos de la app (ver app.js)
 */
export function createStudy(ctx) {
  const { $, el, plural, keyOf, dateOfKey, addDays, gcal, drive, toast } = ctx;
  const S = () => ctx.getState();

  let calShift = 0; // semanas que se ha movido el calendario respecto a la actual

  // ---------------------------------------------------------------- datos

  const liveSubjects = () => Object.values(S().subjects).filter((x) => !x.deleted)
    .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
  const topicsOf = (sid) => Object.values(S().topics).filter((t) => !t.deleted && t.subjectId === sid)
    .sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1));
  const examOf = (s) => {
    const x = s.examId && S().exams[s.examId];
    return x && !x.deleted ? x : null;
  };
  const subjectOfExam = (examId) => liveSubjects().find((s) => s.examId === examId) || null;
  const tone = (n) => (n < 0 ? 'past' : n < 14 ? 'soon' : 'far');

  /** Progreso: cada tema cuenta 2 pasos (estudiar + repasar) y cada tarea de una vez, 1. */
  function progressOf(topics) {
    const total = topics.reduce((a, t) => a + stepsOf(t), 0);
    const done = topics.reduce((a, t) => a + doneStepsOf(t), 0);
    return {
      pct: total ? Math.round((done / total) * 100) : 0,
      units: total - done,
      pending: topics.filter((t) => !isOne(t) && t.status === 0).length,
      studied: topics.filter((t) => !isOne(t) && t.status === 1).length,
      reviewed: topics.filter((t) => !isOne(t) && t.status === 2).length,
      tasks: topics.filter(isOne).length,
      tasksDone: topics.filter((t) => isOne(t) && t.status === 2).length,
    };
  }

  // ---------------------------------------------------------------- cambios

  function addSubject({ name, color, examId }) {
    const id = ctx.uid();
    const last = liveSubjects().at(-1);
    S().subjects[id] = { id, name, color, examId, order: last ? last.order + 1 : 0, updatedAt: ctx.stamp() };
    return id;
  }

  function updateSubject(id, patch) {
    const s = S().subjects[id];
    if (!s) return;
    Object.assign(s, patch, { updatedAt: ctx.stamp(s.updatedAt) });
  }

  function addTopics(sid, texts) {
    let last = topicsOf(sid).at(-1);
    let order = last ? last.order + 1 : 0;
    for (const text of texts) {
      const id = ctx.uid();
      S().topics[id] = { id, subjectId: sid, text, status: 0, order: order++, updatedAt: ctx.stamp(), ...(guessKind(text) === 'one' ? { kind: 'one' } : {}) };
    }
  }

  function updateTopic(id, patch) {
    const t = S().topics[id];
    if (!t) return;
    Object.assign(t, patch, { updatedAt: ctx.stamp(t.updatedAt) });
  }

  /** Quita viñetas y números del principio de una línea pegada («1. », «- », «• »). */
  const cleanLine = (l) => l.replace(/^\s*(?:[-*•·▪◦]|\d+[.)-]|[a-z][.)])\s+/i, '').trim();

  // ---------------------------------------------------------------- pantalla

  function render() {
    const root = $('#study');
    root.replaceChildren(
      el('div', { class: 'study-col study-left' }, calendarCard(), examsCard(), timerCard()),
      el('div', { class: 'study-col study-center' }, subjectsSection()),
      el('div', { class: 'study-col study-right' }, planCard(), todayCard(), goalsCard()),
    );
    refreshTimer();
  }

  // ---------- calendario

  /** Calendario de 6 semanas a partir de la actual: cubre de un vistazo toda la época de exámenes. */
  function calendarCard() {
    const now = new Date();
    const thisMonday = addDays(new Date(now.getFullYear(), now.getMonth(), now.getDate()), -((now.getDay() + 6) % 7));
    const start = addDays(thisMonday, calShift * 7);
    const rows = 6;
    const end = addDays(start, rows * 7 - 1);
    const todayKey = keyOf(now);

    const byDate = new Map();
    for (const x of ctx.liveExams()) {
      if (!byDate.has(x.date)) byDate.set(x.date, []);
      byDate.get(x.date).push(x);
    }

    const cells = [];
    for (let i = 0; i < rows * 7; i++) {
      const d = addDays(start, i);
      const k = keyOf(d);
      const exams = byDate.get(k) || [];
      const s = exams.length ? subjectOfExam(exams[0].id) : null;
      const n = ctx.daysUntil(k);
      const cls = ['cal-day'];
      if (d.getDate() === 1) cls.push('first');
      if (k === todayKey) cls.push('today');
      if (k < todayKey) cls.push('past');
      if (exams.length) cls.push('has-exam', tone(n));
      cells.push(el('button', {
        type: 'button', class: cls.join(' '),
        style: s ? `--c:${s.color}` : null,
        title: exams.length ? exams.map((x) => x.text).join(' · ') : (k >= todayKey ? 'Añadir un examen este día' : ''),
        'aria-label': `${d.getDate()}${exams.length ? ': ' + exams.map((x) => x.text).join(', ') : ''}`,
        onclick: () => {
          if (exams.length) ctx.openExamDialog(exams[0].id);
          else if (k >= todayKey) { ctx.openExamDialog(null); $('#examDate').value = k; }
        },
      }, d.getDate() === 1 ? el('span', { class: 'cal-month' }, fmtMonth.format(d).replace('.', '')) : null,
      String(d.getDate()), exams.length > 1 ? el('span', { class: 'cal-more' }, `+${exams.length - 1}`) : null));
    }

    const go = (delta) => { calShift = delta ? calShift + delta : 0; render(); };
    return el('section', { class: 'card study-card cal-card' },
      el('header', { class: 'cal-head' },
        el('button', { type: 'button', class: 'cal-nav', 'aria-label': 'Semanas anteriores', onclick: () => go(-4) }, '‹'),
        el('button', { type: 'button', class: 'cal-title', title: calShift ? 'Volver a esta semana' : '', onclick: () => go(0) },
          `${fmtDayMonth.format(start)} – ${fmtDayMonth.format(end)}`.replace(/\./g, '')),
        el('button', { type: 'button', class: 'cal-nav', 'aria-label': 'Semanas siguientes', onclick: () => go(4) }, '›')),
      el('div', { class: 'cal-grid cal-dow', 'aria-hidden': 'true' }, ['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((x) => el('span', {}, x))),
      el('div', { class: 'cal-grid' }, cells));
  }

  // ---------- próximos exámenes

  function examsCard() {
    const all = ctx.liveExams();
    const upcoming = all.filter((x) => ctx.daysUntil(x.date) >= 0);
    const done = all.length - upcoming.length;
    const rows = upcoming.map((x, i) => {
      const n = ctx.daysUntil(x.date);
      const s = subjectOfExam(x.id);
      return el('li', { class: `ex-row ${tone(n)}${i === 0 ? ' next' : ''}` },
        el('button', { type: 'button', class: 'ex-btn', onclick: () => ctx.openExamDialog(x.id), title: 'Editar examen' },
          el('span', { class: 'dot', style: `--c:${s ? s.color : 'var(--muted)'}` }),
          el('span', { class: 'ex-main' },
            el('span', { class: 'ex-name' }, x.text),
            el('span', { class: 'ex-date' }, fmtShort.format(dateOfKey(x.date)))),
          el('span', { class: 'ex-days' }, n === 0 ? 'Hoy' : n === 1 ? '1 día' : `${n} días`)));
    });
    return el('section', { class: 'card study-card exams-card' },
      el('header', { class: 'card-head' },
        el('h2', {}, 'Exámenes'),
        el('button', { type: 'button', class: 'add-btn small', 'aria-label': 'Añadir examen', title: 'Añadir examen', onclick: () => ctx.openExamDialog(null) }, '+')),
      rows.length ? el('ul', { class: 'ex-list' }, rows)
        : el('p', { class: 'empty' }, all.length ? '¡No te quedan exámenes!' : 'Añade tus exámenes con el +.'),
      done ? el('p', { class: 'muted-note' }, `${plural(done, 'examen hecho', 'exámenes hechos')} ✓`) : null);
  }

  // ---------- asignaturas

  function subjectsSection() {
    const subjects = liveSubjects();
    const unlinked = ctx.liveExams().filter((x) => ctx.daysUntil(x.date) >= 0 && !subjectOfExam(x.id));
    return el('section', { class: 'subjects-wrap' },
      el('header', { class: 'section-head' },
        el('h2', {}, 'Asignaturas'),
        el('span', { class: 'spacer' }),
        drive.status === 'on' ? el('a', {
          class: 'link-btn', href: drive.withAccount('https://drive.google.com/drive/search?q=' + encodeURIComponent('Planning semanal · Apuntes')),
          target: '_blank', rel: 'noopener', title: `Abrir la carpeta de apuntes en Google Drive${drive.email ? ` (${drive.email})` : ''}`,
        }, drive.email ? `Drive: ${drive.email} ↗` : 'Abrir Drive ↗') : null,
        el('button', { type: 'button', class: 'pill-btn small', onclick: () => openSubjectDialog(null) }, '+ Asignatura')),
      unlinked.length ? el('div', { class: 'banner' },
        el('span', {}, `Tienes ${plural(unlinked.length, 'examen', 'exámenes')} sin asignatura.`),
        el('button', {
          type: 'button', class: 'btn primary small', onclick: () => {
            let i = liveSubjects().length;
            for (const x of unlinked) {
              const name = x.text.replace(/^\s*examen(?:\s+(?:de|del|final))*\s+/i, '').trim() || x.text;
              addSubject({ name: name.charAt(0).toUpperCase() + name.slice(1), color: SUBJECT_COLORS[i++ % SUBJECT_COLORS.length], examId: x.id });
            }
            ctx.commit();
            toast(`${plural(unlinked.length, 'asignatura creada', 'asignaturas creadas')}. Añade ahora sus temas.`);
          },
        }, 'Crear asignaturas')) : null,
      subjects.length ? el('div', { class: 'subjects' }, subjects.map(subjectCard))
        : el('div', { class: 'study-empty' },
          el('p', {}, 'Crea una asignatura por examen y apunta sus temas.'),
          el('p', { class: 'muted-note' }, 'La app calculará cuánto llevas, a qué ritmo vas y qué toca estudiar hoy.')));
  }

  function subjectCard(s) {
    const exam = examOf(s);
    const n = exam ? ctx.daysUntil(exam.date) : null;
    const topics = topicsOf(s.id);
    const p = progressOf(topics);

    let pace = '';
    let paceCls = '';
    if (!topics.length) pace = 'Añade los temas para ver tu progreso.';
    else if (!exam) pace = 'Vincula el examen (✎) para saber qué ritmo llevar.';
    else if (n < 0) pace = 'Examen hecho ✓';
    else if (!p.units) { pace = '¡Todo listo! 🎉'; paceCls = 'good'; }
    else if (n === 0) { pace = 'El examen es hoy. ¡Mucho ánimo!'; paceCls = 'warn'; }
    else {
      const rate = p.units / n;
      pace = `Para llegar: ${fmtNum.format(rate)} al día`;
      paceCls = rate > 2.5 ? 'warn' : rate <= 1 ? 'good' : '';
    }

    const addInput = el('input', {
      id: `topic-add-${s.id}`, placeholder: 'Añadir tema o tarea… (puedes pegar una lista)', 'aria-label': `Añadir tema o tarea a ${s.name}`,
      enterkeyhint: 'done', autocomplete: 'off',
    });
    addInput.addEventListener('paste', (e) => {
      const text = e.clipboardData.getData('text/plain');
      if (!/\n/.test(text)) return;
      e.preventDefault();
      const lines = text.split(/\r?\n/).map(cleanLine).filter(Boolean);
      if (!lines.length) return;
      addTopics(s.id, lines);
      ctx.focusAfter(addInput.id);
      ctx.commit();
      toast(`${plural(lines.length, 'tema añadido', 'temas añadidos')} a ${s.name}.`);
    });

    const card = el('article', { class: 'subject', style: `--c:${s.color}`, dataset: { id: s.id } },
      el('header', { class: 'subject-head' },
        el('div', { class: 'subject-title' },
          el('h3', {}, s.name),
          el('p', { class: 'subject-exam' }, exam
            ? [cap(fmtShort.format(dateOfKey(exam.date))), ' · ', el('span', { class: `chip ${tone(n)}` }, n < 0 ? 'Hecho' : n === 0 ? 'Hoy' : `${n} ${n === 1 ? 'día' : 'días'}`)]
            : 'Sin examen vinculado')),
        el('button', { type: 'button', class: 'icon-mini', title: 'Editar asignatura', 'aria-label': `Editar ${s.name}`, onclick: () => openSubjectDialog(s.id) }, '✎')),
      el('div', { class: 'subject-progress' },
        el('div', { class: 'bar', role: 'progressbar', 'aria-valuenow': p.pct, 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-label': `Progreso de ${s.name}` },
          el('span', { style: `width:${p.pct}%` })),
        el('span', { class: 'pct' }, `${p.pct}%`)),
      topics.length ? el('p', { class: 'subject-stats' },
        topics.length > p.tasks ? [
          el('span', { class: 'st st0' }, `${p.pending} pendientes`),
          el('span', { class: 'st st1' }, `${p.studied} estudiados`),
          el('span', { class: 'st st2' }, `${p.reviewed} repasados`)] : null,
        p.tasks ? el('span', { class: 'st sttask' }, `${p.tasksDone}/${p.tasks} ${p.tasks === 1 ? 'tarea hecha' : 'tareas hechas'}`) : null) : null,
      el('p', { class: `subject-pace ${paceCls}`, title: 'Cada tema cuenta dos pasos (estudiarlo y repasarlo) y cada tarea de una vez, uno. Esto es cuántos pasos al día necesitas hasta el examen.' }, pace),
      topics.length ? el('ul', { class: 'topics' }, topics.map(topicRow)) : null,
      el('form', {
        class: 'add-form', autocomplete: 'off',
        onsubmit: (e) => {
          e.preventDefault();
          const text = addInput.value.trim();
          if (!text) return;
          addTopics(s.id, [text]);
          addInput.value = '';
          ctx.focusAfter(addInput.id);
          ctx.commit();
        },
      }, addInput, el('button', { class: 'add-btn', 'aria-label': 'Añadir tema' }, '+')),
      filesBlock(s));

    // Arrastrar archivos encima de la tarjeta para subirlos.
    card.addEventListener('dragover', (e) => {
      if (![...e.dataTransfer.types].includes('Files')) return;
      e.preventDefault();
      card.classList.add('drop');
    });
    card.addEventListener('dragleave', (e) => { if (!card.contains(e.relatedTarget)) card.classList.remove('drop'); });
    card.addEventListener('drop', (e) => {
      if (!e.dataTransfer.files.length) return;
      e.preventDefault();
      card.classList.remove('drop');
      upload(e.dataTransfer.files, s);
    });
    return card;
  }

  function topicRow(t) {
    const next = statusLabel({ ...t, status: nextStatus(t) }).toLowerCase();
    return el('li', { class: `topic st${t.status}${isOne(t) ? ' one' : ''}` },
      el('button', {
        type: 'button', class: 'topic-st', title: `${statusLabel(t)} · pulsa para marcar como ${next}`,
        'aria-label': `${t.text}: ${statusLabel(t)}. Pulsa para marcar como ${next}`,
        onclick: () => { updateTopic(t.id, { status: nextStatus(t) }); ctx.commit(); },
      }),
      el('button', {
        type: 'button', class: 'topic-text',
        title: isOne(t) ? 'Tarea de una vez · pulsa para editar o cambiar el tipo' : 'Tema (estudiar y repasar) · pulsa para editar o cambiar el tipo',
        onclick: () => openTopicDialog(t.id),
      }, t.text),
      el('span', { class: 'topic-label' }, statusLabel(t)));
  }

  // ---------- apuntes

  function filesBlock(s) {
    const st = drive.status;
    const files = drive.filesOf(s.id);
    const locals = ctx.local.filesOf(s.id);
    const uploads = drive.uploads.filter((u) => u.subjectId === s.id);
    const total = files.length + locals.length;

    // Botón principal: siempre abre los archivos del ordenador.
    const addBtn = el('button', {
      type: 'button', class: 'btn small files-add', onclick: () => pickFiles(s),
      title: st === 'on' ? 'Elegir archivos de tu ordenador y guardarlos en tu Google Drive' : 'Elegir archivos de tu ordenador (se guardan en este dispositivo)',
    }, '📎 Añadir archivos');

    let driveLink = null;
    if (st === 'off') {
      driveLink = el('button', { type: 'button', class: 'link-btn', onclick: ctx.openSettings, title: 'Para tener los apuntes en todos tus dispositivos' }, 'Conectar Google');
    } else if (st === 'ask') {
      driveLink = el('button', {
        type: 'button', class: 'link-btn', title: 'Elige la cuenta de Google (puede ser la de la universidad) para tener los apuntes en todos tus dispositivos',
        onclick: async () => {
          try { await drive.enable(); toast(`Drive conectado${drive.email ? ` con ${drive.email}` : ''}.`); } catch (e) { toast(e.message, { duration: 9000 }); }
        },
      }, 'Conectar Drive');
    } else if (drive.needsAuth) {
      driveLink = el('button', {
        type: 'button', class: 'link-btn', title: 'La sesión de Drive caducó',
        onclick: async () => { try { await drive.reconnect(); } catch (e) { toast(e.message, { duration: 8000 }); } },
      }, 'Reconectar Drive');
    } else if (locals.length) {
      driveLink = el('button', {
        type: 'button', class: 'link-btn', title: 'Subir a Google Drive los archivos guardados solo en este dispositivo',
        onclick: () => moveToDrive(s),
      }, `Pasar a Drive (${locals.length})`);
    }

    const folder = files.find((f) => f.folder)?.folder;
    let hint = null;
    if (!total && !uploads.length) {
      hint = st === 'on' ? 'Arrastra aquí tus PDF, fotos o documentos, o pulsa «Añadir archivos». Se guardan en tu Google Drive.'
        : 'Arrastra aquí tus archivos o pulsa «Añadir archivos». Se guardarán en este dispositivo; activa Google Drive para tenerlos en todos.';
    } else if (locals.length && st !== 'on') {
      hint = 'Los marcados «Solo aquí» están solo en este dispositivo. Activa Google Drive para tenerlos en todos.';
    }

    return el('div', { class: 'files' },
      el('div', { class: 'files-head' },
        el('span', { class: 'files-title' }, `Apuntes${total ? ` (${total})` : ''}`),
        folder ? el('a', { class: 'link-btn', href: drive.withAccount(`https://drive.google.com/drive/folders/${folder}`), target: '_blank', rel: 'noopener' }, 'Carpeta ↗') : null,
        el('span', { class: 'spacer' }),
        driveLink,
        addBtn),
      total || uploads.length ? el('ul', { class: 'file-list' },
        files.map((f) => el('li', { class: 'file' },
          el('a', { class: 'file-link', href: drive.withAccount(f.link), target: '_blank', rel: 'noopener', title: `Abrir ${f.name} en Google Drive` },
            el('span', { class: 'file-ext' }, extOf(f)),
            el('span', { class: 'file-name' }, f.name)),
          el('span', { class: 'file-size' }, fmtSize(f.size)),
          el('button', {
            type: 'button', class: 'icon-mini', title: 'Mover a la papelera de Drive', 'aria-label': `Eliminar ${f.name}`,
            onclick: async () => {
              if (!confirm(`¿Mover «${f.name}» a la papelera de Google Drive? Podrás recuperarlo durante 30 días desde Drive.`)) return;
              try { await drive.trash(f, s.id); toast('Apunte movido a la papelera de Drive.'); } catch (e) { toast(e.message, { duration: 8000 }); }
            },
          }, '✕'))),
        locals.map((f) => el('li', { class: 'file local' },
          el('button', {
            type: 'button', class: 'file-link', title: `Abrir ${f.name}`,
            onclick: () => ctx.local.open(f.id).catch((e) => toast(e.message)),
          },
            el('span', { class: 'file-ext' }, extOf(f)),
            el('span', { class: 'file-name' }, f.name),
            el('span', { class: 'local-tag', title: 'Guardado solo en este dispositivo' }, 'Solo aquí')),
          el('span', { class: 'file-size' }, fmtSize(f.size)),
          el('button', {
            type: 'button', class: 'icon-mini', title: 'Eliminar de este dispositivo', 'aria-label': `Eliminar ${f.name}`,
            onclick: async () => {
              if (!confirm(`¿Eliminar «${f.name}» de este dispositivo? No se puede deshacer.`)) return;
              try { await ctx.local.remove(f.id, s.id); toast('Apunte eliminado.'); } catch { toast('No se pudo eliminar.'); }
            },
          }, '✕'))),
        uploads.map((u) => el('li', { class: 'file uploading', dataset: { upload: u.id } },
          el('span', { class: 'file-name' }, `Subiendo ${u.name}…`),
          el('span', { class: 'up-bar' }, el('span', { style: `width:${u.pct}%` }))))) : null,
      hint ? el('p', { class: 'drop-hint' }, hint) : null);
  }

  /** Sube a Drive los apuntes guardados solo en este dispositivo y, si sale bien, borra la copia local. */
  async function moveToDrive(s) {
    const locals = [...ctx.local.filesOf(s.id)];
    let ok = 0;
    for (const f of locals) {
      try {
        const rec = await ctx.local.get(f.id);
        if (!rec) continue;
        // Se lee el contenido entero antes de subirlo (algunos navegadores no envían bien un archivo guardado en IndexedDB).
        const file = new File([await rec.blob.arrayBuffer()], rec.name, { type: rec.mimeType });
        await drive.uploadMany([file], s);
        await ctx.local.remove(f.id, s.id);
        ok++;
      } catch (e) {
        toast(`Se pasaron ${ok} de ${locals.length}. ${e.message}`, { duration: 9000 });
        return;
      }
    }
    toast(`${plural(ok, 'apunte pasado', 'apuntes pasados')} a Google Drive.`);
  }

  function extOf(f) {
    if (f.mimeType === 'application/pdf') return 'PDF';
    if (f.mimeType.startsWith('image/')) return 'IMG';
    if (f.mimeType.startsWith('video/')) return 'VID';
    if (f.mimeType.startsWith('audio/')) return 'AUD';
    if (f.mimeType.startsWith('application/vnd.google-apps')) return 'G';
    const m = /\.([a-z0-9]{1,4})$/i.exec(f.name);
    return m ? m[1].toUpperCase() : 'DOC';
  }

  let pickTarget = null;
  function pickFiles(s) {
    pickTarget = s;
    const input = $('#driveFileInput');
    input.value = '';
    input.click();
  }
  $('#driveFileInput').addEventListener('change', (e) => {
    if (pickTarget && e.target.files.length) upload(e.target.files, pickTarget);
  });

  async function upload(files, s) {
    if (drive.status !== 'on') { // sin Drive: se guardan en este dispositivo
      try {
        const n = await ctx.local.add(files, s.id);
        toast(`${plural(n, 'apunte guardado', 'apuntes guardados')} en este dispositivo.`);
      } catch (e) { toast(e.message, { duration: 9000 }); }
      return;
    }
    try {
      const n = await drive.uploadMany(files, s);
      toast(`${plural(n, 'apunte subido', 'apuntes subidos')} a Google Drive.`);
    } catch (e) {
      toast(e.total > 1 ? `Se subieron ${e.uploaded} de ${e.total}. ${e.message}` : e.message, { duration: 9000 });
    }
  }

  // ---------- plan de hoy

  const examDays = (subject) => {
    const exam = examOf(subject);
    return exam ? ctx.daysUntil(exam.date) : null;
  };

  /** Qué conviene estudiar hoy: lo más urgente (trabajo pendiente / días que quedan). */
  function suggestions() {
    const out = [];
    for (const s of liveSubjects()) {
      const n = examDays(s);
      if (n == null || n < 0) continue;
      const topics = topicsOf(s.id);
      const { units } = progressOf(topics);
      if (!units) continue;
      const days = Math.max(n, 1);
      const quota = Math.min(3, Math.ceil(units / days));
      // Primero lo que no se ha empezado (en orden), luego lo que falta repasar.
      const next = [...topics.filter((t) => t.status === 0), ...topics.filter((t) => !isOne(t) && t.status === 1)].slice(0, quota);
      for (const t of next) out.push({ s, t, a: nextAction(t), urgency: units / days });
    }
    return out.sort((x, y) => y.urgency - x.urgency).slice(0, 8);
  }

  // ---------- plan de hoy (sugerido o el tuyo)
  //
  // Mientras no lo tocas, el plan es la sugerencia de la app y se recalcula sola.
  // En cuanto marcas, quitas o añades algo, se convierte en «tu plan» de ese día:
  // se guarda (y se sincroniza) y ya no cambia solo. Lo hecho se queda tachado.

  const today = () => keyOf(new Date());
  const isDone = (t, a) => (a === 'study' ? t.status >= 1 : t.status === 2);

  /** Elementos del plan de hoy: [{ s, t, a }] y si es el tuyo o el sugerido. */
  function currentPlan() {
    const p = S().plans[today()];
    if (!p || p.auto) return { custom: false, items: suggestions() };
    const items = [];
    for (const it of p.items) {
      const t = S().topics[it.t];
      const s = t && !t.deleted ? S().subjects[t.subjectId] : null;
      if (!s || s.deleted) continue;
      // Si el tema cambió de tipo, la acción se adapta.
      const a = isOne(t) ? 'do' : it.a === 'do' ? (t.status >= 1 ? 'review' : 'study') : it.a;
      items.push({ s, t, a });
    }
    return { custom: true, items };
  }

  function savePlan(items) {
    const prev = S().plans[today()];
    S().plans[today()] = { items: items.map(({ t, a }) => ({ t: t.id, a })), updatedAt: ctx.stamp(prev?.updatedAt) };
  }

  /** Convierte la sugerencia en tu plan (antes de cualquier cambio). */
  const myPlan = () => currentPlan().items;

  function togglePlanItem({ t, a }) {
    const items = myPlan();
    if (isDone(t, a)) updateTopic(t.id, { status: a === 'review' ? 1 : 0 }); // deshacer
    else updateTopic(t.id, { status: a === 'study' ? Math.max(1, t.status) : 2 });
    savePlan(items);
    ctx.commit();
  }

  function removePlanItem(item) {
    savePlan(myPlan().filter((x) => !(x.t.id === item.t.id && x.a === item.a)));
    ctx.commit();
  }

  function addPlanItem(topicId) {
    const t = S().topics[topicId];
    const a = t && nextAction(t);
    if (!a) return;
    const items = myPlan();
    if (items.some((x) => x.t.id === t.id && x.a === a)) return;
    items.push({ s: S().subjects[t.subjectId], t, a });
    savePlan(items);
    ctx.commit();
  }

  function resetPlan() {
    const prev = S().plans[today()];
    S().plans[today()] = { items: [], auto: true, updatedAt: ctx.stamp(prev?.updatedAt) };
    ctx.commit();
    toast('Vuelves a ver el plan que sugiere la app.');
  }

  /** Desplegable para añadir al plan cualquier tema o tarea pendiente. */
  function planPicker(items) {
    const inPlan = new Set(items.map((x) => `${x.t.id}:${x.a}`));
    const subjects = liveSubjects()
      .map((s) => ({ s, n: examDays(s) }))
      .sort((x, y) => (x.n == null || x.n < 0 ? 1e9 : x.n) - (y.n == null || y.n < 0 ? 1e9 : y.n));
    const groups = [];
    for (const { s } of subjects) {
      const options = topicsOf(s.id).filter((t) => nextAction(t) && !inPlan.has(`${t.id}:${nextAction(t)}`))
        .map((t) => el('option', { value: t.id }, `${ACTION[nextAction(t)]} · ${t.text}`));
      if (options.length) groups.push(el('optgroup', { label: s.name }, options));
    }
    if (!groups.length) return null;
    const sel = el('select', {
      class: 'plan-add', 'aria-label': 'Añadir un tema o tarea al plan de hoy',
      onchange: (e) => { if (e.target.value) addPlanItem(e.target.value); },
    }, el('option', { value: '' }, '+ Añadir al plan de hoy…'), groups);
    return sel;
  }

  function planCard() {
    const { custom, items } = currentPlan();
    const done = items.filter(({ t, a }) => isDone(t, a)).length;
    const hasSubjects = liveSubjects().length > 0;
    const sub = (s) => {
      const n = examDays(s);
      return `${s.name}${n == null || n < 0 ? '' : ` · ${n === 0 ? 'examen hoy' : n === 1 ? 'examen mañana' : `examen en ${n} días`}`}`;
    };
    return el('section', { class: 'card study-card plan-card' },
      el('header', { class: 'card-head' },
        el('h2', {}, 'Plan de hoy'),
        custom
          ? el('span', { class: 'plan-meta' },
            items.length ? el('span', { class: 'count' }, `${done}/${items.length}`) : null,
            el('button', { type: 'button', class: 'link-btn small', title: 'Descartar tus cambios y volver al plan que sugiere la app', onclick: resetPlan }, '↺ Sugerir'))
          : el('span', { class: 'count', title: 'Sugerencia según lo que te queda y los días hasta cada examen' }, items.length ? 'sugerido' : '')),
      items.length ? el('ul', { class: 'plan' }, items.map((item) => {
        const { s, t, a } = item;
        const ok = isDone(t, a);
        return el('li', { class: `plan-row${ok ? ' done' : ''}`, style: `--c:${s.color}` },
          el('button', {
            type: 'button', class: 'plan-done', 'aria-pressed': String(ok),
            title: ok ? 'Hecho · pulsa para desmarcar' : a === 'study' ? 'Marcar como estudiado' : a === 'review' ? 'Marcar como repasado' : 'Marcar como hecho',
            'aria-label': `${ok ? 'Desmarcar' : 'Marcar como hecho'}: ${ACTION[a]} ${t.text}`,
            onclick: () => togglePlanItem(item),
          }, '✓'),
          el('span', { class: 'plan-main' },
            el('span', { class: 'plan-topic' }, el('span', { class: `plan-act a-${a}` }, ACTION[a]), ' ', t.text),
            el('span', { class: 'plan-sub' }, sub(s))),
          el('button', {
            type: 'button', class: 'icon-mini', title: 'Quitar del plan de hoy', 'aria-label': `Quitar del plan: ${t.text}`,
            onclick: () => removePlanItem(item),
          }, '✕'));
      }))
        : el('p', { class: 'empty' }, custom ? 'Tu plan de hoy está vacío. Añade algo abajo o pulsa «↺ Sugerir».'
          : hasSubjects ? 'Nada urgente: añade temas o vincula los exámenes a sus asignaturas.'
            : 'Crea tus asignaturas y sus temas: aquí verás qué toca estudiar cada día.'),
      hasSubjects ? planPicker(items) : null,
      !custom && items.length ? el('p', { class: 'muted-note' }, 'Es una sugerencia: márcalo (✓), quita (✕) o añade lo que quieras y pasará a ser tu plan de hoy.') : null);
  }

  // ---------- hoy

  function todayCard() {
    const today = new Date();
    const todayKey = keyOf(today);
    const day = (today.getDay() + 6) % 7;
    const tasks = ctx.dayTasks(ctx.thisWeekKey(), day);
    const events = gcal.connected ? gcal.eventsOn(todayKey) : [];
    const input = el('input', { id: 'study-add-task', placeholder: 'Añadir tarea para hoy…', 'aria-label': 'Añadir tarea para hoy', enterkeyhint: 'done', autocomplete: 'off' });
    return el('section', { class: 'card study-card today-card' },
      el('header', { class: 'card-head' },
        el('h2', {}, 'Hoy'),
        el('span', { class: 'count' }, cap(ctx.fmtLongDay(today)))),
      events.length ? el('ul', { class: 'events' }, events.map((e) => ctx.eventRow(e, todayKey))) : null,
      tasks.length ? el('ul', { class: 'items' }, tasks.map((t) => ctx.itemRow('tasks', t)))
        : el('p', { class: 'empty' }, events.length ? 'Sin tareas para hoy.' : 'Sin tareas ni eventos hoy.'),
      el('form', {
        class: 'add-form', autocomplete: 'off',
        onsubmit: (e) => {
          e.preventDefault();
          const text = input.value.trim();
          if (!text) return;
          ctx.addTask(day, text, ctx.thisWeekKey());
          input.value = '';
          ctx.focusAfter(input.id);
          ctx.commit();
        },
      }, input, el('button', { class: 'add-btn', 'aria-label': 'Añadir tarea' }, '+')));
  }

  function goalsCard() {
    const goals = ctx.goalsOf(ctx.thisWeekKey());
    const input = el('input', { id: 'study-add-goal', placeholder: 'Añadir objetivo…', 'aria-label': 'Añadir objetivo de la semana', enterkeyhint: 'done', autocomplete: 'off' });
    return el('section', { class: 'card study-card goals-card' },
      el('header', { class: 'card-head' },
        el('h2', {}, 'Objetivos de la semana'),
        el('span', { class: 'count' }, goals.length ? `${goals.filter((g) => g.done).length}/${goals.length}` : '')),
      goals.length ? (() => { const ul = el('ul', { class: 'items' }, goals.map((g) => ctx.itemRow('goals', g))); ctx.attachGoalDrop(ul); return ul; })() : el('p', { class: 'empty' }, 'Sin objetivos todavía.'),
      el('form', {
        class: 'add-form', autocomplete: 'off',
        onsubmit: (e) => {
          e.preventDefault();
          const text = input.value.trim();
          if (!text) return;
          ctx.addGoal(text, ctx.thisWeekKey());
          input.value = '';
          ctx.focusAfter(input.id);
          ctx.commit();
        },
      }, input, el('button', { class: 'add-btn', 'aria-label': 'Añadir objetivo' }, '+')));
  }

  // ---------------------------------------------------------------- temporizador (pomodoro)

  const PRESETS = { 25: 5, 50: 10 };
  let timer = loadTimer();
  let ticker = null;

  function loadTimer() {
    let t = null;
    try { t = JSON.parse(localStorage.getItem(TIMER_KEY)); } catch { /* nada */ }
    const today = keyOf(new Date());
    t = t && typeof t === 'object' ? t : {};
    const focus = PRESETS[t.focus] ? t.focus : 25;
    return {
      focus,
      mode: t.mode === 'break' ? 'break' : 'focus',
      endsAt: Number(t.endsAt) || 0,
      left: Number(t.left) || focus * 60,
      date: today,
      count: t.date === today ? Number(t.count) || 0 : 0,
    };
  }
  const saveTimer = () => { try { localStorage.setItem(TIMER_KEY, JSON.stringify(timer)); } catch { /* ignorar */ } };
  const length = (mode) => (mode === 'focus' ? timer.focus : PRESETS[timer.focus]) * 60;
  const remaining = () => (timer.endsAt ? Math.max(0, Math.round((timer.endsAt - Date.now()) / 1000)) : timer.left);
  const mmss = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  function timerCard() {
    const running = !!timer.endsAt;
    return el('section', { class: `card study-card timer-card ${timer.mode}` },
      el('header', { class: 'card-head' },
        el('h2', {}, 'Temporizador'),
        el('span', { class: 'count', title: 'Sesiones de estudio completadas hoy' }, timer.count ? `🍅 ${timer.count} hoy` : '')),
      el('div', { class: 'timer-body' },
        el('div', { class: 'timer-main' },
          el('span', { class: 'timer-mode' }, timer.mode === 'focus' ? 'Estudio' : 'Descanso'),
          el('span', { class: 'timer-time', id: 'timerTime' }, mmss(remaining()))),
        el('div', { class: 'timer-actions' },
          el('button', { type: 'button', class: 'btn primary small', onclick: running ? pause : start }, running ? 'Pausa' : remaining() < length(timer.mode) ? 'Seguir' : 'Empezar'),
          el('button', { type: 'button', class: 'btn small', title: 'Reiniciar', 'aria-label': 'Reiniciar', onclick: reset }, '↺'))),
      el('div', { class: 'segmented timer-presets', role: 'group', 'aria-label': 'Duración de cada sesión de estudio (con su descanso)' },
        Object.keys(PRESETS).map((f) => el('button', {
          type: 'button', 'aria-pressed': String(timer.focus === Number(f)),
          onclick: () => { timer.focus = Number(f); timer.mode = 'focus'; timer.endsAt = 0; timer.left = length('focus'); saveTimer(); render(); },
        }, `${f} min`))));
  }

  function start() { timer.endsAt = Date.now() + remaining() * 1000; saveTimer(); render(); }
  function pause() { timer.left = remaining(); timer.endsAt = 0; saveTimer(); render(); }
  function reset() { timer.endsAt = 0; timer.mode = 'focus'; timer.left = length('focus'); saveTimer(); render(); }

  function finish() {
    const wasFocus = timer.mode === 'focus';
    if (wasFocus) timer.count++;
    timer.mode = wasFocus ? 'break' : 'focus';
    timer.endsAt = 0;
    timer.left = length(timer.mode);
    saveTimer();
    beep();
    toast(wasFocus ? '¡Sesión de estudio terminada! Tómate un descanso.' : 'Descanso terminado. ¡A por la siguiente!', { duration: 10000 });
    render();
  }

  function refreshTimer() {
    clearInterval(ticker);
    ticker = null;
    if (!timer.endsAt) { document.title = 'Planning semanal'; return; }
    const tick = () => {
      const s = remaining();
      const node = document.getElementById('timerTime');
      if (node) node.textContent = mmss(s);
      document.title = `${mmss(s)} · ${timer.mode === 'focus' ? 'Estudio' : 'Descanso'}`;
      if (s <= 0) finish();
    };
    tick();
    if (timer.endsAt) ticker = setInterval(tick, 500);
  }

  function beep() {
    try {
      const ac = new (window.AudioContext || window.webkitAudioContext)();
      [0, 0.35, 0.7].forEach((at) => {
        const o = ac.createOscillator();
        const g = ac.createGain();
        o.frequency.value = 880;
        g.gain.setValueAtTime(0.15, ac.currentTime + at);
        g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + at + 0.3);
        o.connect(g).connect(ac.destination);
        o.start(ac.currentTime + at);
        o.stop(ac.currentTime + at + 0.3);
      });
    } catch { /* sin sonido */ }
  }

  // ---------------------------------------------------------------- diálogos

  const subjectDialog = $('#subjectDialog');
  let editingSubject = null;
  let pickedColor = SUBJECT_COLORS[0];

  function openSubjectDialog(id) {
    const s = id ? S().subjects[id] : null;
    editingSubject = id;
    pickedColor = s ? s.color : SUBJECT_COLORS[liveSubjects().length % SUBJECT_COLORS.length];
    $('#subjectDialogTitle').textContent = s ? 'Editar asignatura' : 'Nueva asignatura';
    $('#subjectName').value = s ? s.name : '';
    $('#subjectDelete').hidden = !s;
    const paint = () => $('#subjectColors').replaceChildren(...SUBJECT_COLORS.map((c) => el('button', {
      type: 'button', class: 'swatch', style: `--c:${c}`, 'aria-label': `Color ${c}`, 'aria-pressed': String(c === pickedColor),
      onclick: () => { pickedColor = c; paint(); },
    })));
    paint();
    const sel = $('#subjectExam');
    sel.replaceChildren(
      el('option', { value: '' }, 'Sin examen'),
      ...ctx.liveExams().map((x) => {
        const other = subjectOfExam(x.id);
        return el('option', { value: x.id }, `${x.text} · ${fmtShort.format(dateOfKey(x.date))}${other && other.id !== id ? ` (ya en ${other.name})` : ''}`);
      }));
    sel.value = s?.examId && S().exams[s.examId] ? s.examId : '';
    subjectDialog.showModal();
    if (matchMedia('(pointer: fine)').matches) $('#subjectName').focus();
  }

  $('#subjectName').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); if ($('#subjectForm').reportValidity()) subjectDialog.close('save'); }
  });

  subjectDialog.addEventListener('close', () => {
    const action = subjectDialog.returnValue;
    subjectDialog.returnValue = '';
    const id = editingSubject;
    editingSubject = null;
    const name = $('#subjectName').value.trim();
    const examId = $('#subjectExam').value || null;
    if (action === 'delete' && id) {
      const s = S().subjects[id];
      const n = topicsOf(id).length;
      if (!confirm(`¿Eliminar «${s.name}»${n ? ` y sus ${n} temas` : ''}? Los apuntes de Drive no se borran.`)) return;
      updateSubject(id, { deleted: true, name: '' });
      for (const t of topicsOf(id)) updateTopic(t.id, { deleted: true, text: '' });
      ctx.commit();
      toast('Asignatura eliminada.');
    } else if (action === 'save' && name) {
      if (id) updateSubject(id, { name, color: pickedColor, examId });
      else addSubject({ name, color: pickedColor, examId });
      ctx.commit();
    } else ctx.renderIfPending();
  });

  const topicDialog = $('#topicDialog');
  let editingTopic = null;
  let pickedStatus = 0;
  let pickedKind = 'two';

  const KINDS = [
    ['two', 'Estudiar y repasar', 'Un tema del temario: primero lo estudias y luego lo repasas (dos pasos).'],
    ['one', 'Una sola vez', 'Una tarea que se hace y ya está, como «Hacer examen 2024» o «Entregar práctica».'],
  ];

  function openTopicDialog(id) {
    const t = S().topics[id];
    if (!t || t.deleted) return;
    editingTopic = id;
    pickedStatus = t.status;
    pickedKind = isOne(t) ? 'one' : 'two';
    $('#topicText').value = t.text;
    const paint = () => {
      $('#topicKind').style.gridTemplateColumns = 'repeat(2, 1fr)';
      $('#topicKind').replaceChildren(...KINDS.map(([k, label]) => el('button', {
        type: 'button', 'aria-pressed': String(k === pickedKind),
        onclick: () => {
          pickedKind = k;
          if (k === 'one' && pickedStatus === 1) pickedStatus = 0; // «estudiado» no existe en una tarea de una vez
          paint();
        },
      }, label)));
      $('#topicKindHint').textContent = KINDS.find(([k]) => k === pickedKind)[2];
      const options = pickedKind === 'one' ? [[0, 'Pendiente'], [2, 'Hecho']] : STATUS.map((label, i) => [i, label]);
      $('#topicStatus').style.gridTemplateColumns = `repeat(${options.length}, 1fr)`;
      $('#topicStatus').replaceChildren(...options.map(([i, label]) => el('button', {
        type: 'button', 'aria-pressed': String(i === pickedStatus), onclick: () => { pickedStatus = i; paint(); },
      }, label)));
    };
    paint();
    topicDialog.showModal();
    if (matchMedia('(pointer: fine)').matches) $('#topicText').focus();
  }

  $('#topicText').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if ($('#topicForm').reportValidity()) topicDialog.close('save'); }
  });

  topicDialog.addEventListener('close', () => {
    const action = topicDialog.returnValue;
    topicDialog.returnValue = '';
    const id = editingTopic;
    editingTopic = null;
    const text = $('#topicText').value.trim();
    if (!id) return;
    if (action === 'delete') { updateTopic(id, { deleted: true, text: '' }); ctx.commit(); toast('Tema eliminado.'); }
    else if (action === 'save' && text) {
      const t = S().topics[id];
      if (pickedKind === 'one') updateTopic(id, { text, status: pickedStatus, kind: 'one' });
      else { delete t.kind; updateTopic(id, { text, status: pickedStatus }); }
      ctx.commit();
    }
    else ctx.renderIfPending();
  });

  return { render, refreshTimer };
}

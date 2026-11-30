/* ================================================================
   CAPA DE DATOS EN LA NUBE (Supabase)
   ----------------------------------------------------------------
   La aplicación trabaja en memoria con un objeto `db` con la forma:
     { users, certs, grados, comp, notifs, activity, logros,
       avisos, acuses, config }
   Este módulo:
   - carga ese objeto desde las tablas de Supabase según el rol,
   - sincroniza los cambios comparando el estado anterior con el
     nuevo (altas → insert, cambios → update, bajas → delete),
   - guarda y lee archivos en Supabase Storage,
   - llama a la función Edge que extrae datos con Gemini.
   Las filas marcadas con `_publico: true` son de solo lectura
   (vienen de vistas públicas para el ranking) y nunca se envían.
   ================================================================ */

import { supabase } from "./supabase";

const CONFIG_DEFECTO = {
  cicloActual: "2025-2026",
  ciclos: ["2025-2026"],
  metaAnual: 80,
  metasPorDocente: {},
  rankingPublico: true,
  semVerde: 100,
  semAmarillo: 60,
  perfilObligatorio: false,
};

/* ---------- utilidades internas ---------- */

/* Añade a `lista` (ya con el detalle propio o completo, según el rol)
   los registros públicos de las demás personas que aún no estén
   presentes, para que cálculos como el ranking general den el mismo
   resultado sin importar quién los consulte. Nunca sobrescribe un
   registro que ya se tenía con más detalle. */
function completarConPublico(lista, filasPublicas) {
  const yaEstan = new Set(lista.map((r) => r.id));
  for (const r of filasPublicas || []) {
    if (r.data && !yaEstan.has(r.data.id)) lista.push(r.data);
  }
}

const aplanarPerfil = (p) => ({
  id: p.id,
  email: p.email,
  rol: p.rol,
  activo: p.activo,
  ...(p.data || {}),
});

// El acuse vive en columnas reales (no en jsonb) porque el servidor es
// quien fija el usuario y la fecha; aquí solo se traduce a camelCase.
const aplanarAcuse = (a) => ({
  id: a.id, avisoId: a.aviso_id, usuarioId: a.usuario_id, fecha: a.fecha_enterado,
});

const filaPerfil = (u) => {
  // "tratamiento" (Lic., Mtra., Dr.…) lo calcula el servidor: nunca se guarda
  const { id, email, rol, activo, _publico, tratamiento, ...data } = u;
  return { id, email, activo, data };
};

// tabla destino y transformación objeto → fila, por colección
const MAPA = {
  certs:  { tabla: "certs",  fila: (r) => ({ id: r.id, docente_id: r.docenteId, estado: r.estado, data: r }) },
  grados: { tabla: "grados", fila: (r) => ({ id: r.id, docente_id: r.docenteId, estado: r.estado, data: r }) },
  comp:   { tabla: "comp",   fila: (r) => ({ id: r.id, docente_id: r.docenteId, estado: r.estado, data: r }) },
  notifs: { tabla: "notifs", fila: (r) => ({ id: r.id, user_id: r.userId, leida: !!r.leida, data: r }) },
  activity: { tabla: "activity", fila: (r) => ({ id: r.id, data: r }) },
  logros: { tabla: "logros", fila: (r) => ({ id: r.id, docente_id: r.docenteId, clave: r.clave, data: r }) },
  avisos: { tabla: "avisos", fila: (r) => ({ id: r.id, estado: r.estado, data: r }) },
  programas: { tabla: "programas", fila: (r) => ({ id: r.id, data: r }) },
  calendarios: { tabla: "calendarios", fila: (r) => ({ id: r.id, data: r }) },
  asignaciones: { tabla: "asignaciones", fila: (r) => ({ id: r.id, docente_id: r.docenteId || null, data: r }) },
  entregas: { tabla: "entregas", fila: (r) => ({ id: r.id, docente_id: r.docenteId, estado: r.estado || "entregada", data: r }) },
  // `acuses` se omite a propósito: nunca se escribe desde el estado local.
  // El acuse se crea con marcarEnterado(), que deja que el servidor fije
  // el usuario (auth.uid()) y la fecha (now()).
};

const lanzar = (error, contexto) => {
  if (error) throw new Error(`${contexto}: ${error.message}`);
};

/* ---------- lectura completa de una tabla ----------
   Supabase entrega como máximo 1000 filas por consulta, y lo hace sin
   avisar: simplemente devuelve menos. Si una tabla pasara de ese
   número, faltarían entregas, constancias o acuses y los rankings y
   porcentajes saldrían mal sin que nada lo indicara.

   Por eso se pide por tandas hasta que una tanda venga incompleta,
   que es la señal de que ya no hay más. Devuelve { data, error } con
   la misma forma que una consulta normal. */
const TAM_TANDA = 1000;

async function todasLasFilas(tabla, columnas, afinar) {
  let inicio = 0;
  let acumulado = [];
  for (;;) {
    let consulta = supabase.from(tabla).select(columnas).range(inicio, inicio + TAM_TANDA - 1);
    if (afinar) consulta = afinar(consulta);
    const { data, error } = await consulta;
    if (error) return { data: null, error };
    acumulado = acumulado.concat(data || []);
    if (!data || data.length < TAM_TANDA) return { data: acumulado, error: null };
    inicio += TAM_TANDA;
  }
}

/* ---------- carga completa según rol ---------- */

export async function cargarTodo(uid) {
  const { data: perfilFila, error: e0 } = await supabase
    .from("perfiles").select("*").eq("id", uid).single();
  lanzar(e0, "No se pudo leer tu perfil");
  const yo = aplanarPerfil(perfilFila);
  /* Roles con acceso amplio: administración y jefes de departamento.
     Se enumeran de forma explícita para que un rol nuevo no herede por
     accidente permisos de lectura que no le corresponden. El personal
     administrativo y Recursos Humanos cargan por la vía del docente,
     que solo expone los datos públicos del resto. */
  const ROLES_STAFF = ["admin", "jefe_formacion", "jefe_academico",
                       "administrativo", "coord_tutorias"];
  const esStaff = ROLES_STAFF.includes(yo.rol);

  const { data: cfgFila, error: e1 } = await supabase
    .from("config").select("data").eq("id", 1).maybeSingle();
  lanzar(e1, "No se pudo leer la configuración");
  const config = { ...CONFIG_DEFECTO, ...(cfgFila?.data || {}) };

  const db = { users: [], certs: [], grados: [], comp: [], notifs: [],
               activity: [], logros: [], avisos: [], acuses: [],
               programas: [], asignaciones: [], entregas: [], calendarios: [], config };

  if (esStaff) {
    const [pf, ce, gr, co, no, ac, lo, av, aq, pr, asg, en, cal, asgPub, enPub, trat] = await Promise.all([
      todasLasFilas("perfiles", "*"),
      todasLasFilas("certs", "data"),
      todasLasFilas("grados", "data"),
      todasLasFilas("comp", "data"),
      todasLasFilas("notifs", "data"),
      todasLasFilas("activity", "data"),
      todasLasFilas("logros", "data"),
      todasLasFilas("avisos", "data"),
      todasLasFilas("acuses", "id, aviso_id, usuario_id, fecha_enterado"),
      todasLasFilas("programas", "data"),
      todasLasFilas("asignaciones", "data"),
      todasLasFilas("entregas", "data"),
      todasLasFilas("calendarios", "data"),
      todasLasFilas("asignaciones_ranking", "*"),
      todasLasFilas("entregas_ranking", "*"),
      todasLasFilas("publico_docentes", "id, tratamiento"),
    ]);
    for (const r of [pf, ce, gr, co, no, ac, lo, av, aq, pr, asg, en, cal, asgPub, enPub]) lanzar(r.error, "No se pudieron cargar los datos");
    // Tratamiento (Lic., Ing., Mtra., Dr.…) calculado en el servidor a partir de los títulos validados.
    // Si la consulta fallara, los nombres simplemente salen sin tratamiento.
    const tratDe = new Map((trat.error ? [] : trat.data).map((t) => [t.id, t.tratamiento]));
    db.users = pf.data.map((p) => ({ ...aplanarPerfil(p), tratamiento: tratDe.get(p.id) || null }));
    db.certs = ce.data.map((r) => r.data);
    db.grados = gr.data.map((r) => r.data);
    db.comp = co.data.map((r) => r.data);
    db.notifs = no.data.map((r) => r.data);
    db.activity = ac.data.map((r) => r.data);
    db.logros = lo.data.map((r) => r.data);
    db.avisos = av.data.map((r) => r.data);
    db.acuses = aq.data.map(aplanarAcuse);
    db.programas = pr.data.map((r) => r.data);
    db.asignaciones = asg.data.map((r) => r.data);
    db.entregas = en.data.map((r) => r.data);
    db.calendarios = cal.data.map((r) => r.data);
    /* Solo el administrador y el jefe académico ven el detalle completo
       de las asignaciones y entregas de todos por las reglas de
       seguridad; el resto del personal (jefe de formación, control
       escolar) solo veía las propias. Estas dos vistas públicas —sin
       el nombre de archivo de cada entrega, que sigue siendo privado—
       completan lo que falte, para que el ranking general salga igual
       para cualquier persona que lo consulte. */
    completarConPublico(db.asignaciones, asgPub.data);
    completarConPublico(db.entregas, enPub.data);
  } else {
    const [pub, horas, ce, gr, co, no, lo, av, aq, pr, asg, en, cal, asgPub, enPub] = await Promise.all([
      todasLasFilas("publico_docentes", "*"),
      todasLasFilas("publico_horas", "*"),
      todasLasFilas("certs", "data", (q) => q.eq("docente_id", uid)),
      todasLasFilas("grados", "data", (q) => q.eq("docente_id", uid)),
      todasLasFilas("comp", "data", (q) => q.eq("docente_id", uid)),
      todasLasFilas("notifs", "data", (q) => q.eq("user_id", uid)),
      todasLasFilas("logros", "data", (q) => q.eq("docente_id", uid)),
      todasLasFilas("avisos", "data", (q) => q.eq("estado", "published")),
      todasLasFilas("acuses", "id, aviso_id, usuario_id, fecha_enterado", (q) => q.eq("usuario_id", uid)),
      todasLasFilas("programas", "data"),
      todasLasFilas("asignaciones", "data", (q) => q.eq("docente_id", uid)),
      todasLasFilas("entregas", "data", (q) => q.eq("docente_id", uid)),
      todasLasFilas("calendarios", "data"),
      todasLasFilas("asignaciones_ranking", "*"),
      todasLasFilas("entregas_ranking", "*"),
    ]);
    for (const r of [pub, horas, ce, gr, co, no, lo, av, aq, pr, asg, en, cal, asgPub, enPub]) lanzar(r.error, "No se pudieron cargar los datos");
    db.users = pub.data.map((p) =>
      p.id === uid ? { ...yo, tratamiento: p.tratamiento || null }
        : { id: p.id, nombre: p.nombre || "Docente", rol: p.rol, activo: p.activo, tratamiento: p.tratamiento || null, _publico: true }
    );
    if (!db.users.some((u) => u.id === uid)) db.users.push(yo);
    db.certs = ce.data.map((r) => r.data);
    // Horas validadas de los demás docentes, como registros sintéticos de
    // solo lectura para que el ranking y el podio funcionen igual que
    // para el administrador, sin exponer el detalle de sus constancias.
    for (const h of horas.data) {
      if (h.docente_id === uid) continue;
      db.certs.push({
        id: `pub_${h.docente_id}_${h.ciclo}`,
        _publico: true,
        docenteId: h.docente_id,
        ciclo: h.ciclo,
        estado: "validada",
        datos: { horas: Number(h.horas) || 0 },
        historial: [],
      });
    }
    db.grados = gr.data.map((r) => r.data);
    db.comp = co.data.map((r) => r.data);
    db.notifs = no.data.map((r) => r.data);
    db.logros = lo.data.map((r) => r.data);
    db.avisos = av.data.map((r) => r.data);
    db.acuses = aq.data.map(aplanarAcuse);
    db.programas = pr.data.map((r) => r.data);
    db.asignaciones = asg.data.map((r) => r.data);
    db.entregas = en.data.map((r) => r.data);
    db.calendarios = cal.data.map((r) => r.data);
    // Igual que para el personal: completa con los datos públicos de
    // las demás personas, sin exponer el archivo que cada quien subió.
    completarConPublico(db.asignaciones, asgPub.data);
    completarConPublico(db.entregas, enPub.data);
  }

  // orden estable: lo más reciente primero donde aplica
  db.notifs.sort((a, b) => (b.fecha || "").localeCompare(a.fecha || ""));
  db.activity.sort((a, b) => (b.fecha || "").localeCompare(a.fecha || ""));
  db.avisos.sort((a, b) => (b.fechaPublicacion || b.creadoEn || "").localeCompare(a.fechaPublicacion || a.creadoEn || ""));
  return db;
}

/* ---------- sincronización por diferencias ---------- */

export async function sincronizar(prev, next) {
  const tareas = [];

  for (const col of Object.keys(MAPA)) {
    const { tabla, fila } = MAPA[col];
    const antes = new Map((prev?.[col] || []).filter((r) => !r._publico).map((r) => [r.id, r]));
    const despues = new Map((next?.[col] || []).filter((r) => !r._publico).map((r) => [r.id, r]));

    const upserts = [];
    for (const [id, r] of despues) {
      const p = antes.get(id);
      if (!p || JSON.stringify(p) !== JSON.stringify(r)) upserts.push(fila(r));
    }
    const bajas = [...antes.keys()].filter((id) => !despues.has(id));

    /* Las entregas se escriben y borran directamente desde la pantalla,
       no por este mecanismo. Excluirlas aquí evita que una diferencia
       momentánea entre lo que hay en memoria y lo guardado provoque un
       borrado no deseado del trabajo de un docente. */
    if (col === "entregas") continue;

    if (upserts.length) tareas.push(supabase.from(tabla).upsert(upserts).then((r) => lanzar(r.error, `Guardando ${tabla}`)));
    if (bajas.length) tareas.push(supabase.from(tabla).delete().in("id", bajas).then((r) => lanzar(r.error, `Eliminando en ${tabla}`)));
  }

  // perfiles: solo actualizaciones (las altas se hacen por función Edge)
  const antesU = new Map((prev?.users || []).filter((u) => !u._publico).map((u) => [u.id, u]));
  for (const u of (next?.users || []).filter((u) => !u._publico)) {
    const p = antesU.get(u.id);
    if (p && JSON.stringify(p) !== JSON.stringify(u)) {
      const f = filaPerfil(u);
      tareas.push(
        supabase.from("perfiles").update({ email: f.email, activo: f.activo, data: f.data }).eq("id", f.id)
          .then((r) => lanzar(r.error, "Guardando perfil"))
      );
    }
  }

  if (JSON.stringify(prev?.config) !== JSON.stringify(next?.config)) {
    tareas.push(supabase.from("config").upsert({ id: 1, data: next.config }).then((r) => lanzar(r.error, "Guardando configuración")));
  }

  await Promise.all(tareas);
}

/* ---------- archivos (Supabase Storage) ---------- */

const BUCKET = "archivos";
export const MAX_FILE_B64 = 10_000_000; // ~10 MB en base64 (~7.5 MB reales)

/* Corta una operación que se quede colgada, para que la interfaz no
   se quede esperando para siempre cuando la red no responde. */
function conTiempoLimite(promesa, ms, mensaje) {
  return Promise.race([
    promesa,
    new Promise((_, rechazar) => setTimeout(() => rechazar(new Error(mensaje)), ms)),
  ]);
}

/* Convierte texto base64 a bytes reales, para poder subir el archivo
   en su formato original en vez de como texto. */
function base64ABytes(base64) {
  const crudo = atob(base64);
  const bytes = new Uint8Array(crudo.length);
  for (let i = 0; i < crudo.length; i++) bytes[i] = crudo.charCodeAt(i);
  return bytes;
}

const bytesABase64 = (bytes) => {
  let s = "";
  const trozo = 8192; // por partes, para no saturar la memoria
  for (let i = 0; i < bytes.length; i += trozo) {
    s += String.fromCharCode(...bytes.subarray(i, i + trozo));
  }
  return btoa(s);
};

/* Sube el archivo con una petición HTTP directa en lugar de usar la
   librería. La causa del ERR_HTTP2_PROTOCOL_ERROR es la conexión HTTP/2
   que la librería reutiliza: cuando esa conexión se corta a media
   transferencia, la subida falla sin dar detalle. Al hacer la petición
   por separado, el navegador abre una conexión propia para el archivo,
   que es lo que resuelve el problema en la práctica. */
async function subirDirecto(id, blob, mime) {
  const base = import.meta.env.VITE_SUPABASE_URL;
  const { data: s } = await supabase.auth.getSession();
  const token = s?.session?.access_token;
  if (!token) return { error: "Tu sesión expiró. Vuelve a iniciar sesión." };

  const r = await fetch(`${base}/storage/v1/object/${BUCKET}/${encodeURIComponent(id)}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
      "Content-Type": mime || "application/octet-stream",
      "x-upsert": "true",
      "cache-control": "3600",
    },
    body: blob,
  });

  if (r.ok) return { error: null };
  let detalle = `El servidor respondió ${r.status}.`;
  try {
    const j = await r.json();
    if (j?.message) detalle = j.message;
    else if (j?.error) detalle = j.error;
  } catch { /* la respuesta no traía detalle */ }
  return { error: detalle };
}

/* Comprueba si un archivo ya está en el almacenamiento.
   Hace falta porque la conexión puede cortarse DESPUÉS de que el
   servidor guardó el archivo pero antes de que la respuesta llegue de
   vuelta: sin esta comprobación, una subida exitosa se tomaba por
   fallida y el registro nunca se creaba. */
async function archivoExiste(id) {
  try {
    const { data, error } = await supabase.storage.from(BUCKET).list("", {
      limit: 1,
      search: id,
    });
    if (error || !data) return false;
    return data.some((f) => f.name === id);
  } catch {
    return false;
  }
}

export async function guardarArchivo(id, base64, mime, nombre) {
  if (!base64) return { guardado: false, error: "El archivo llegó vacío." };
  if (base64.length > MAX_FILE_B64) {
    return { guardado: false, error: "El archivo supera el límite de ~7.5 MB." };
  }

  /* El archivo se envía en binario, tal como es. Antes viajaba
     codificado como texto, cerca de un 33% más pesado. */
  const bytes = base64ABytes(base64);
  const blob = new Blob([bytes], { type: mime || "application/octet-stream" });

  const guardarNombre = async () => {
    try {
      await subirDirecto(
        `${id}.meta`,
        new Blob([JSON.stringify({ mime, nombre })], { type: "application/json" }),
        "application/json",
      );
    } catch { /* si falla, se usa el nombre del registro */ }
  };

  let ultimoError = "";
  for (let intento = 1; intento <= 3; intento++) {
    try {
      const { error } = await conTiempoLimite(
        subirDirecto(id, blob, mime),
        120000,
        "La subida tardó demasiado. Revisa tu conexión e inténtalo de nuevo.",
      );
      if (!error) {
        await guardarNombre();
        return { guardado: true };
      }
      ultimoError = error;
    } catch (e) {
      ultimoError = e.message || "No se pudo contactar al almacenamiento.";
    }

    /* Antes de reintentar, se comprueba si el archivo llegó de todos
       modos: es lo que ocurre cuando la conexión se corta justo después
       de que el servidor lo guardó. */
    if (await archivoExiste(id)) {
      await guardarNombre();
      return { guardado: true };
    }

    // Espera creciente: la mayoría de estos cortes son momentáneos.
    if (intento < 3) await new Promise((r) => setTimeout(r, intento * 1500));
  }
  return { guardado: false, error: ultimoError };
}

export async function leerArchivo(id) {
  // Formato nuevo: el archivo en binario, con su nombre en un archivo
  // aparte. Se intenta primero porque es el que se usa desde ahora.
  try {
    const { data, error } = await supabase.storage.from(BUCKET).download(id);
    if (!error && data) {
      let mime = data.type || "application/octet-stream";
      let nombre = "";
      try {
        const m = await supabase.storage.from(BUCKET).download(`${id}.meta`);
        if (m.data) {
          const info = JSON.parse(await m.data.text());
          mime = info.mime || mime;
          nombre = info.nombre || "";
        }
      } catch { /* sin metadatos: se usa el tipo del propio archivo */ }
      const bytes = new Uint8Array(await data.arrayBuffer());
      return { base64: bytesABase64(bytes), mime, nombre };
    }
  } catch { /* se intenta con el formato anterior */ }

  // Formato anterior: todo dentro de un JSON. Se conserva para que los
  // documentos subidos antes de este cambio sigan abriéndose.
  try {
    const { data, error } = await supabase.storage.from(BUCKET).download(`${id}.json`);
    if (error || !data) return null;
    return JSON.parse(await data.text());
  } catch {
    return null;
  }
}

export async function eliminarArchivo(id) {
  // Se borran las tres variantes posibles: el binario nuevo, su archivo
  // de nombre, y el formato anterior en JSON.
  try { await supabase.storage.from(BUCKET).remove([id, `${id}.meta`, `${id}.json`]); }
  catch { /* sin efecto */ }
}

/* ---------- extracción con IA (función Edge → Gemini) ---------- */

async function detalleError(error, generico) {
  // Las funciones Edge devuelven { error: "mensaje" } en el cuerpo;
  // supabase-js lo deja en error.context (un Response).
  try {
    const j = await error.context.json();
    if (j?.error) return j.error;
  } catch { /* sin cuerpo legible */ }
  return error.message || generico;
}

export async function extraerConIA({ base64, mime, tipo, rubro }) {
  const { data, error } = await supabase.functions.invoke("extraer", {
    body: { base64, mime, tipo, rubro },
  });
  if (error) throw new Error(await detalleError(error, "Error del servicio de IA"));
  if (data?.error) throw new Error(data.error);
  return data;
}

/* ---------- acuse de enterado ----------
   El cliente solo envía el id del aviso. El usuario y la fecha los pone el
   servidor (columnas con DEFAULT auth.uid() y now()), y la restricción
   UNIQUE(aviso_id, usuario_id) impide duplicados. Aunque alguien alterara
   la petición, la política RLS rechaza cualquier acuse a nombre de otro. */

/* Guarda una entrega (planeación, plan de trabajo, informe o captura)
   escribiendo DIRECTAMENTE en la tabla, sin pasar por la sincronización
   en bloque. Se hace así porque en el guardado por lotes la fila se
   perdía sin dejar rastro ni mensaje de error. Aquí cualquier problema
   se devuelve tal cual para poder mostrarlo. */
export async function guardarEntrega(entrega) {
  const { data, error } = await supabase
    .from("entregas")
    .insert({
      id: entrega.id,
      docente_id: entrega.docenteId,
      estado: entrega.estado || "entregada",
      data: entrega,
    })
    .select();

  if (error) return { ok: false, error: error.message || "No se pudo registrar la entrega." };
  if (!data || !data.length) {
    return { ok: false, error: "La entrega no quedó registrada. Vuelve a intentarlo." };
  }
  return { ok: true };
}

/* Borra una entrega directamente, por el mismo motivo. */
export async function borrarEntrega(id) {
  const { error } = await supabase.from("entregas").delete().eq("id", id);
  return error ? { ok: false, error: error.message } : { ok: true };
}

export async function marcarEnterado(avisoId) {
  const { data, error } = await supabase
    .from("acuses").insert({ aviso_id: avisoId }).select().single();
  if (error) {
    if (error.code === "23505") { // ya existía: no es un fallo real
      const { data: prev } = await supabase
        .from("acuses").select("id, aviso_id, usuario_id, fecha_enterado")
        .eq("aviso_id", avisoId).maybeSingle();
      if (prev) return aplanarAcuse(prev);
    }
    throw new Error(error.message);
  }
  return aplanarAcuse(data);
}

/* ---------- administración de cuentas (función Edge) ---------- */

async function llamarAdmin(body) {
  const { data, error } = await supabase.functions.invoke("admin-docentes", { body });
  if (error) throw new Error(await detalleError(error, "Error en la función de administración"));
  if (data?.error) throw new Error(data.error);
  return data;
}

/* Deja constancia de que la persona entró al portal. Si falla, no se
   interrumpe el inicio de sesión: es un dato de bitácora, no crítico. */
export async function registrarAcceso(uid) {
  try {
    const ua = navigator.userAgent || "";
    const dispositivo = /Android/i.test(ua) ? "Android"
      : /iPhone|iPad|iPod/i.test(ua) ? "iPhone o iPad"
      : /Windows/i.test(ua) ? "Windows"
      : /Mac/i.test(ua) ? "Mac" : "Otro";
    await supabase.from("accesos").insert({ usuario_id: uid, dispositivo });
  } catch { /* sin conexión o tabla no creada aún */ }
}

export const crearDocente = ({ email, password, nombre, area, asignaturas, rol }) =>
  llamarAdmin({ accion: "crear", email, password, nombre, area, asignaturas, rol });

export const restablecerPassword = ({ id, password }) =>
  llamarAdmin({ accion: "reset_pass", id, password });

export const cambiarEmailDocente = ({ id, email }) =>
  llamarAdmin({ accion: "cambiar_email", id, email });

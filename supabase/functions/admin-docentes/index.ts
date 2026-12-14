// ================================================================
// Función Edge "admin-docentes" · Gestión de cuentas
// Crea cuentas de docentes, restablece contraseñas y cambia correos.
// Solo puede usarla un usuario cuyo perfil sea 'admin' y esté activo.
// Usa la SERVICE_ROLE_KEY, que Supabase inyecta automáticamente como
// variable de entorno en las funciones Edge.
//
// Contraseñas: mínimo 10 caracteres, con letras y números. Toda cuenta
// creada o con contraseña restablecida queda marcada con
// user_metadata.debe_cambiar_pass = true: el portal le pide elegir una
// contraseña propia la primera vez que entra.
// ================================================================

import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const PASS_MIN = 10;
function problemaPass(p: unknown): string {
  const t = String(p || "");
  if (t.length < PASS_MIN) return `La contraseña debe tener al menos ${PASS_MIN} caracteres.`;
  if (!/[A-Za-zÁÉÍÓÚÑáéíóúñ]/.test(t) || !/\d/.test(t)) return "La contraseña debe combinar letras y números.";
  if (["docente123", "1234567890", "0123456789", "contraseña", "contrasena", "password12", "cbta291cbta", "qwertyuiop"]
    .includes(t.toLowerCase()) || /^(.)\1+$/.test(t)) return "Esa contraseña es demasiado fácil de adivinar.";
  return "";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

  try {
    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // Identificar a quien llama y verificar que sea administrador activo
    const token = (req.headers.get("Authorization") || "").replace("Bearer ", "");
    const { data: quien, error: eTok } = await admin.auth.getUser(token);
    if (eTok || !quien?.user) {
      return Response.json({ error: "Sesión no válida." }, { status: 401, headers: CORS });
    }
    const { data: perfil } = await admin
      .from("perfiles").select("rol, activo").eq("id", quien.user.id).single();
    if (!perfil || perfil.rol !== "admin" || !perfil.activo) {
      return Response.json({ error: "Solo la administración puede realizar esta acción." }, { status: 403, headers: CORS });
    }

    const cuerpo = await req.json();
    const accion = cuerpo.accion;

    if (accion === "crear") {
      const { email, password, nombre, area, asignaturas, rol } = cuerpo;
      if (!email || !password || !nombre) {
        return Response.json({ error: "Faltan datos: nombre, correo y contraseña inicial." }, { status: 400, headers: CORS });
      }
      const prob = problemaPass(password);
      if (prob) return Response.json({ error: prob }, { status: 400, headers: CORS });
      // Roles que la administración puede crear desde la aplicación.
      // Si llega un rol que NO esté en esta lista, la cuenta se crea
      // como docente sin avisar. Por eso, al agregar un rol nuevo al
      // portal hay que agregarlo TAMBIÉN aquí, y permitirlo en la
      // restricción perfiles_rol_check de la base de datos.
      const ROLES_PERMITIDOS = [
        "docente",
        "jefe_formacion",
        "jefe_academico",
        "administrativo",
        "coord_tutorias",
        "jefe_rh",                  // Jefatura de Recursos Humanos
        "personal_administrativo",  // Personal administrativo del plantel
        "coord_baetam",             // Coordinación BAETAM (asistencia aparte)
        "jefe_vinculacion",         // Jefatura de Vinculación (servicio social)
      ];
      const rolFinal = ROLES_PERMITIDOS.includes(rol) ? rol : "docente";
      const { data, error } = await admin.auth.admin.createUser({
        email, password, email_confirm: true, user_metadata: { nombre, debe_cambiar_pass: true },
      });
      if (error) return Response.json({ error: error.message }, { status: 400, headers: CORS });

      // El trigger de la base ya creó el perfil; completamos rol y datos
      const { error: eRol } = await admin.from("perfiles").update({
        rol: rolFinal,
        data: { nombre, area: area || "", asignaturas: asignaturas || "" },
      }).eq("id", data.user.id);

      // Si el rol no se pudo guardar, la cuenta quedaría como docente
      // sin que nadie se entere. Mejor avisarlo de inmediato.
      if (eRol) {
        return Response.json({
          error: `La cuenta se creó, pero no se pudo asignar el rol "${rolFinal}": ${eRol.message}`,
          id: data.user.id,
        }, { status: 400, headers: CORS });
      }

      return Response.json({ id: data.user.id, rol: rolFinal }, { headers: CORS });
    }

    if (accion === "reset_pass") {
      const { id, password } = cuerpo;
      if (!id) return Response.json({ error: "Faltan datos." }, { status: 400, headers: CORS });
      const prob = problemaPass(password);
      if (prob) return Response.json({ error: prob }, { status: 400, headers: CORS });
      // Conservar los demás datos de la cuenta y marcar el cambio obligatorio
      const { data: actual } = await admin.auth.admin.getUserById(id);
      const meta = { ...(actual?.user?.user_metadata || {}), debe_cambiar_pass: true };
      const { error } = await admin.auth.admin.updateUserById(id, { password, user_metadata: meta });
      if (error) return Response.json({ error: error.message }, { status: 400, headers: CORS });
      return Response.json({ ok: true }, { headers: CORS });
    }

    if (accion === "cambiar_email") {
      const { id, email } = cuerpo;
      if (!id || !email) return Response.json({ error: "Faltan datos." }, { status: 400, headers: CORS });
      const { error } = await admin.auth.admin.updateUserById(id, { email, email_confirm: true });
      if (error) return Response.json({ error: error.message }, { status: 400, headers: CORS });
      await admin.from("perfiles").update({ email }).eq("id", id);
      return Response.json({ ok: true }, { headers: CORS });
    }

    return Response.json({ error: "Acción no reconocida." }, { status: 400, headers: CORS });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500, headers: CORS });
  }
});

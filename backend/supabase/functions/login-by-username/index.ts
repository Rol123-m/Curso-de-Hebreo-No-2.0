import { createClient } from "npm:@supabase/supabase-js@2.95.3";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" },
  });
}

const usernamePattern = /^[a-z0-9]+(?:[._][a-z0-9]+){0,4}$/;

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Método no permitido." }, 405);

  try {
    const body = await req.json();
    const username = String(body?.username ?? "").trim().toLowerCase();
    const password = body?.password;

    // Acceso exclusivamente por nombre de usuario, nunca por correo.
    if (!username || username.includes("@") || !usernamePattern.test(username) ||
        typeof password !== "string" || password.length === 0) {
      return json({ error: "Escribe tu nombre de usuario y contraseña válidos." }, 400);
    }

    const url = Deno.env.get("SUPABASE_URL") ?? "";
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
    if (!url || !serviceKey || !anonKey) {
      console.error("username-login: configuración segura incompleta.");
      return json({ error: "El servicio de acceso no está configurado." }, 500);
    }

    const admin = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: profile, error: lookupError } = await admin
      .from("profiles")
      .select("id,email,role,account_status,is_active")
      .eq("username", username)
      .maybeSingle();

    if (lookupError) throw lookupError;
    if (!profile || !profile.is_active || profile.account_status !== "active" ||
        !["direccion", "profesor", "estudiante"].includes(profile.role) || !profile.email) {
      return json({ error: "Credenciales no válidas." }, 401);
    }

    const client = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await client.auth.signInWithPassword({
      email: profile.email,
      password,
    });

    if (error || !data.session) {
      return json({ error: "Credenciales no válidas." }, 401);
    }

    return json({ session: data.session });
  } catch (error) {
    console.error("username-login:", error);
    return json({ error: "No se pudo iniciar sesión." }, 500);
  }
});

import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

// Lets the super admin set a new password for another staff account.
Deno.serve(async (request) => {
  if (request.method === "OPTIONS")
    return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST")
    return Response.json(
      { error: "Method not allowed" },
      { status: 405, headers: corsHeaders },
    );

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const authorization = request.headers.get("Authorization");
  if (!url || !anonKey || !serviceRoleKey || !authorization) {
    return Response.json(
      { error: "Missing server configuration or authorization" },
      { status: 401, headers: corsHeaders },
    );
  }

  const tokenMatch = authorization.match(/^Bearer\s+(.+)$/i);
  if (!tokenMatch) {
    return Response.json(
      { error: "Authentication required" },
      { status: 401, headers: corsHeaders },
    );
  }
  const authClient = createClient(url, anonKey, {
    auth: { persistSession: false },
  });
  const {
    data: { user },
    error: authError,
  } = await authClient.auth.getUser(tokenMatch[1]);
  if (authError || !user)
    return Response.json(
      { error: "Authentication required" },
      { status: 401, headers: corsHeaders },
    );

  const adminClient = createClient(url, serviceRoleKey, {
    auth: { persistSession: false },
  });
  const { data: actor, error: actorError } = await adminClient
    .from("profiles")
    .select("role, is_active")
    .eq("id", user.id)
    .maybeSingle();
  if (actorError || actor?.role !== "super_admin" || !actor.is_active) {
    return Response.json(
      { error: "Super-admin access required" },
      { status: 403, headers: corsHeaders },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "Invalid request body" },
      { status: 400, headers: corsHeaders },
    );
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return Response.json(
      { error: "Invalid request body" },
      { status: 400, headers: corsHeaders },
    );
  }
  const input = body as Record<string, unknown>;
  const userId = typeof input.userId === "string" ? input.userId : "";
  const password = typeof input.password === "string" ? input.password : "";
  if (!userId || password.length < 11 || password.length > 128) {
    return Response.json(
      { error: "Enter a new password with at least 11 characters." },
      { status: 400, headers: corsHeaders },
    );
  }
  if (userId === user.id) {
    return Response.json(
      { error: "Change your own password from your account page." },
      { status: 400, headers: corsHeaders },
    );
  }

  // Only staff accounts are managed here; guests reset their own password.
  const { data: target, error: targetError } = await adminClient
    .from("profiles")
    .select("role")
    .eq("id", userId)
    .maybeSingle();
  if (
    targetError ||
    !target ||
    (target.role !== "admin" && target.role !== "super_admin")
  ) {
    return Response.json(
      { error: "Staff account not found." },
      { status: 404, headers: corsHeaders },
    );
  }

  const { error: updateError } = await adminClient.auth.admin.updateUserById(
    userId,
    { password },
  );
  if (updateError) {
    return Response.json(
      { error: "The password could not be updated. Try a different one." },
      { status: 400, headers: corsHeaders },
    );
  }

  return Response.json({ ok: true }, { status: 200, headers: corsHeaders });
});

// CARRY: user management, owner only (v2). A new user's role is a template: his permissions are filled from it,
// then the owner can change them one by one in the app. Every call re-checks that the caller is an owner.
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const ROLES = ['owner', 'manager', 'accountant', 'supervisor', 'viewer'];
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const MIN_PW = 'الباسورد لازم يبقى 8 حروف أو أرقام على الأقل.';
const LAST_OWNER = 'لازم يفضل صاحب مصنع واحد على الأقل.';

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: who, error: whoErr } = await admin.auth.getUser(jwt);
  if (whoErr || !who?.user) return json({ error: 'لازم تسجّل دخول الأول.' }, 401);
  const { data: me } = await admin.from('user_roles').select('role').eq('user_id', who.user.id).maybeSingle();
  if (me?.role !== 'owner') return json({ error: 'إدارة المستخدمين والصلاحيات لصاحب المصنع بس.' }, 403);

  let body: Record<string, unknown> = {};
  try { body = await req.json(); } catch { /* empty body */ }
  const action = String(body.action ?? '');
  const owners = async () => (await admin.from('user_roles').select('user_id').eq('role', 'owner')).data?.map((r) => r.user_id) ?? [];
  // role row + its template (owner: no rows, he bypasses)
  const setRole = async (id: string, role: string) => {
    const { error } = await admin.from('user_roles').upsert({ user_id: id, role, read_only: role === 'viewer' }, { onConflict: 'user_id' });
    if (error) throw error;
    if (role === 'owner') {
      const { error: dErr } = await admin.from('user_permissions').delete().eq('user_id', id);
      if (dErr) throw dErr;
    } else {
      const { error: tErr } = await admin.rpc('apply_template', { p_user: id, p_role: role });
      if (tErr) throw tErr;
    }
  };

  try {
    if (action === 'list') {
      const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 500 });
      if (error) throw error;
      const { data: roles } = await admin.from('user_roles').select('user_id, role, read_only');
      const rm = new Map((roles ?? []).map((r) => [r.user_id, r]));
      const users = data.users.map((u) => ({
        id: u.id, email: u.email, role: rm.get(u.id)?.role ?? null, read_only: rm.get(u.id)?.read_only ?? false,
        created_at: u.created_at, last_sign_in_at: u.last_sign_in_at ?? null, me: u.id === who.user.id,
      }));
      return json({ users, myRole: 'owner' });
    }

    if (action === 'create') {
      const email = String(body.email ?? '').trim().toLowerCase();
      const password = String(body.password ?? '');
      const role = String(body.role ?? '');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: 'الإيميل مش مكتوب صح.' }, 400);
      if (password.length < 8) return json({ error: MIN_PW }, 400);
      if (!ROLES.includes(role)) return json({ error: 'اختار الدور.' }, 400);
      const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
      if (error) {
        if (/already|registered|exists/i.test(error.message)) return json({ error: 'الإيميل ده عنده حساب قبل كده.' }, 409);
        throw error;
      }
      try { await setRole(data.user.id, role); } catch (e) { await admin.auth.admin.deleteUser(data.user.id); throw e; }
      return json({ ok: true, id: data.user.id });
    }

    const id = String(body.id ?? '');
    if (!id) return json({ error: 'المستخدم مش محدد.' }, 400);

    if (action === 'set_role') {
      const role = body.role === null || body.role === '' ? null : String(body.role);
      if (role !== null && !ROLES.includes(role)) return json({ error: 'دور مش معروف.' }, 400);
      const o = await owners();
      if (o.includes(id) && role !== 'owner' && o.length <= 1) return json({ error: LAST_OWNER }, 400);
      if (role === null) {
        const { error } = await admin.from('user_roles').delete().eq('user_id', id);
        if (error) throw error;
        await admin.from('user_permissions').delete().eq('user_id', id);
      } else {
        await setRole(id, role);
      }
      return json({ ok: true });
    }

    if (action === 'set_password') {
      const password = String(body.password ?? '');
      if (password.length < 8) return json({ error: MIN_PW }, 400);
      const { error } = await admin.auth.admin.updateUserById(id, { password });
      if (error) throw error;
      return json({ ok: true });
    }

    if (action === 'delete') {
      if (id === who.user.id) return json({ error: 'مينفعش تمسح حسابك إنت.' }, 400);
      const o = await owners();
      if (o.includes(id) && o.length <= 1) return json({ error: LAST_OWNER }, 400);
      const { error } = await admin.auth.admin.deleteUser(id);
      if (error) throw error;
      return json({ ok: true });
    }

    return json({ error: 'طلب مش معروف.' }, 400);
  } catch (e) {
    const m = (e as Error).message ?? String(e);
    return json({ error: /صاحب مصنع/.test(m) ? LAST_OWNER : m }, 500);
  }
});

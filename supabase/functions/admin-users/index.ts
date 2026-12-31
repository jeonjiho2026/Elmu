// 사이트 관리자 전용 계정 관리: 목록, 추가, 아이디 변경, 비밀번호 변경, 삭제.
// 호출한 사람의 로그인 토큰을 직접 확인하고, staff.is_admin 인 경우에만 처리합니다.
import { createClient } from 'jsr:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const reply = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const DOMAIN = '@elmu.invalid';
const ID_RULE = /^[a-z0-9][a-z0-9._-]{2,19}$/;
const ID_ERROR = '아이디는 영문·숫자 3~20자로 정해 주세요.';
const PASSWORD_ERROR = '비밀번호는 8자 이상 72자 이하로 정해 주세요.';
const goodPassword = (p: string) => p.length >= 8 && p.length <= 72;
const duplicated = (message: string) => /already|registered|exists|duplicate/i.test(message);

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply(405, { error: 'POST 요청만 받습니다.' });

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // 1) 로그인 확인  2) 관리자 확인
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const who = await admin.auth.getUser(token);
  if (who.error || !who.data.user) return reply(401, { error: '다시 로그인해 주세요.' });
  const me = who.data.user.id;
  const role = await admin.from('staff').select('is_admin').eq('user_id', me).maybeSingle();
  if (role.error) return reply(500, { error: '권한을 확인하지 못했습니다.' });
  if (!role.data?.is_admin) return reply(403, { error: '관리자만 사용할 수 있습니다.' });

  let input: { action?: unknown; userId?: unknown; id?: unknown; password?: unknown };
  try {
    input = await req.json();
  } catch {
    return reply(400, { error: '요청 형식이 잘못되었습니다.' });
  }
  const action = String(input.action ?? '');
  const userId = String(input.userId ?? '');
  const id = String(input.id ?? '').trim().toLowerCase();
  const password = String(input.password ?? '');

  if (action === 'list') {
    const users = [];
    for (let page = 1; ; page += 1) {
      const res = await admin.auth.admin.listUsers({ page, perPage: 1000 });
      if (res.error) return reply(500, { error: res.error.message });
      users.push(...res.data.users);
      if (res.data.users.length < 1000) break;
    }
    const staff = await admin.from('staff').select('user_id, is_admin');
    if (staff.error) return reply(500, { error: staff.error.message });
    const roles = new Map(staff.data.map((s) => [s.user_id, s.is_admin ? 'admin' : 'staff']));
    return reply(200, {
      users: users
        .map((u) => ({
          userId: u.id, email: u.email, role: roles.get(u.id) ?? 'none',
          createdAt: u.created_at, lastSignInAt: u.last_sign_in_at ?? null,
        }))
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    });
  }

  if (action === 'create') {
    if (!ID_RULE.test(id)) return reply(400, { error: ID_ERROR });
    if (!goodPassword(password)) return reply(400, { error: PASSWORD_ERROR });
    const created = await admin.auth.admin.createUser({ email: id + DOMAIN, password, email_confirm: true });
    if (created.error) {
      return reply(400, { error: duplicated(created.error.message) ? '이미 있는 아이디입니다.' : created.error.message });
    }
    const added = await admin.from('staff').insert({ user_id: created.data.user.id, email: id + DOMAIN });
    if (added.error) {
      await admin.auth.admin.deleteUser(created.data.user.id);
      return reply(500, { error: '계정을 등록하지 못했습니다.' });
    }
    return reply(200, { ok: true });
  }

  if (!userId) return reply(400, { error: '대상 계정이 없습니다.' });

  if (action === 'rename') {
    if (!ID_RULE.test(id)) return reply(400, { error: ID_ERROR });
    const res = await admin.auth.admin.updateUserById(userId, { email: id + DOMAIN, email_confirm: true });
    if (res.error) {
      return reply(400, { error: duplicated(res.error.message) ? '이미 있는 아이디입니다.' : res.error.message });
    }
    await admin.from('staff').update({ email: id + DOMAIN }).eq('user_id', userId);
    return reply(200, { ok: true });
  }

  if (action === 'password') {
    if (userId === me) return reply(400, { error: '내 비밀번호는 설정 화면에서 바꿔 주세요.' });
    if (!goodPassword(password)) return reply(400, { error: PASSWORD_ERROR });
    const res = await admin.auth.admin.updateUserById(userId, { password });
    if (res.error) return reply(400, { error: res.error.message });
    const revoked = await admin.rpc('admin_revoke_sessions', { p_user: userId });
    if (revoked.error) return reply(500, { error: '비밀번호는 바꿨지만 기존 로그인을 끊지 못했습니다.' });
    return reply(200, { ok: true });
  }

  if (action === 'delete') {
    if (userId === me) return reply(400, { error: '지금 로그인한 관리자 계정은 삭제할 수 없습니다.' });
    const res = await admin.auth.admin.deleteUser(userId);
    if (res.error) return reply(400, { error: res.error.message });
    return reply(200, { ok: true });
  }

  return reply(400, { error: '알 수 없는 요청입니다.' });
});

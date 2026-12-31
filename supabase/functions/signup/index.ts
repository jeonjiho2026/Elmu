// 접속 코드를 아는 사람만 직원 계정을 만들 수 있게 합니다. (아이디 + 비밀번호)
// Supabase 로그인은 이메일 형식이 필요해서, 아이디 뒤에 실제로 없는 도메인(.invalid)을 붙입니다.
// 로그인 전에 호출하므로 verify_jwt 는 끄고, 접속 코드로 직접 확인합니다.
import { createClient } from 'jsr:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const reply = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply(405, { error: 'POST 요청만 받습니다.' });

  let input: { id?: unknown; password?: unknown; code?: unknown };
  try {
    input = await req.json();
  } catch {
    return reply(400, { error: '요청 형식이 잘못되었습니다.' });
  }
  const id = String(input.id ?? '').trim().toLowerCase();
  const email = `${id}@elmu.invalid`;
  const password = String(input.password ?? '');
  const code = String(input.code ?? '').trim();
  if (!/^[a-z0-9][a-z0-9._-]{2,19}$/.test(id)) return reply(400, { error: '아이디는 영문·숫자 3~20자로 정해 주세요.' });
  if (password.length < 8 || password.length > 72) return reply(400, { error: '비밀번호는 8자 이상 72자 이하로 정해 주세요.' });

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const check = await admin.rpc('verify_access_code', { p_code: code });
  if (check.error) return reply(500, { error: '접속 코드를 확인하지 못했습니다. 잠시 후 다시 시도하세요.' });
  if (check.data !== true) return reply(403, { error: '접속 코드가 맞지 않습니다.' });

  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error) {
    const exists = /already|registered|exists/i.test(created.error.message);
    return reply(exists ? 409 : 400, {
      error: exists ? '이미 있는 아이디입니다. 다른 아이디를 쓰거나 로그인해 주세요.' : created.error.message,
    });
  }
  const added = await admin.from('staff').insert({ user_id: created.data.user.id, email });
  if (added.error) {
    await admin.auth.admin.deleteUser(created.data.user.id);
    return reply(500, { error: '계정을 등록하지 못했습니다. 다시 시도하세요.' });
  }
  return reply(200, { ok: true });
});

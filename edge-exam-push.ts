import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const J = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

async function getKey(name: string) {
  const { data } = await sb.from("push_keys").select("value").eq("name", name).maybeSingle();
  return data ? data.value as string : null;
}
async function vapid() {
  let pub = await getKey("vapid_public"), priv = await getKey("vapid_private");
  if (!pub || !priv) {
    const k = webpush.generateVAPIDKeys();
    await sb.from("push_keys").upsert([{ name: "vapid_public", value: k.publicKey }, { name: "vapid_private", value: k.privateKey }]);
    pub = k.publicKey; priv = k.privateKey;
  }
  webpush.setVapidDetails("https://mansoura-hub-app.github.io/nursing/", pub, priv);
  return pub;
}
async function sendAll(subs: any[], payload: unknown) {
  let sent = 0, gone = 0; const failed: number[] = [];
  await Promise.all(subs.map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), { TTL: 3600, urgency: "high" });
      sent++;
    } catch (e: any) {
      const sc = e && e.statusCode;
      if (sc === 404 || sc === 410) { gone++; await sb.from("push_subs").delete().eq("id", s.id); }
      else failed.push(sc || 0);
    }
  }));
  return { sent, gone, failed };
}
const D = 24 * 36e5;
const KINDS: [string, number, string][] = [["d7", 7 * D, "بعد 7 أيام"], ["d4", 4 * D, "بعد 4 أيام"], ["d2", 2 * D, "بعد يومين"], ["d1", 24 * 36e5, "بعد يوم"], ["h3", 3 * 36e5, "بعد 3 ساعات"], ["h1", 36e5, "بعد ساعة"]];
const WINDOW = 35 * 6e4;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return J({ error: "method" }, 405);
  let body: any = {}; try { body = await req.json(); } catch (_) {}
  const mode = body.mode;
  try {
    const pub = await vapid();
    if (mode === "pubkey") return J({ key: pub });
    if (mode === "test") {
      const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
      const { data: u } = await sb.auth.getUser(token);
      if (!u || !u.user) return J({ error: "auth" }, 401);
      const { data: p } = await sb.from("profiles").select("role").eq("id", u.user.id).maybeSingle();
      if (!p || p.role !== "admin") return J({ error: "owner only" }, 403);
      const { data: subs } = await sb.from("push_subs").select("*").eq("user_id", u.user.id);
      if (!subs || !subs.length) return J({ ok: false, error: "no subscription for this account", sent: 0 });
      const r = await sendAll(subs, { title: "تجربة الإشعارات ✅", body: "لو وصلتك الرسالة دي يبقى الإشعارات شغالة.", tag: "test" });
      return J({ ok: r.sent > 0, ...r });
    }
    if (mode === "cron") {
      const secret = await getKey("cron_secret");
      if (!secret || req.headers.get("x-cron-secret") !== secret) return J({ error: "auth" }, 401);
      const now = Date.now();
      const { data: courses } = await sb.from("courses").select("id,name,year,exam_at").gt("exam_at", new Date(now).toISOString()).lt("exam_at", new Date(now + 7 * 24 * 36e5 + 36e5).toISOString());
      const out: unknown[] = [];
      for (const c of courses || []) {
        const ms = new Date(c.exam_at).getTime() - now;
        for (const [kind, lead, txt] of KINDS) {
          if (!(ms <= lead && lead - ms < WINDOW)) continue;
          const { error } = await sb.from("push_sent").insert({ course_id: c.id, kind, exam_at: c.exam_at });
          if (error) continue; // already sent for this exam time
          const { data: subs } = await sb.from("push_subs").select("id,endpoint,p256dh,auth,profiles!inner(year,role,approved)");
          const mine = (subs || []).filter((s: any) => {
            const p = s.profiles; const staff = p.role === "admin" || p.role === "comanager";
            if (!staff && p.approved === false) return false;
            return staff || !c.year || !p.year || p.year === c.year;
          });
          const time = new Date(c.exam_at).toLocaleTimeString("ar-EG", { timeZone: "Africa/Cairo", hour: "numeric", minute: "2-digit", hour12: true });
          const r = await sendAll(mine, { title: "امتحان " + c.name, body: txt + "، الساعة " + time, tag: "exam-" + c.id + "-" + kind, url: "./" });
          out.push({ course: c.id, kind, ...r });
        }
      }
      return J({ ok: true, checked: (courses || []).length, out });
    }
    return J({ error: "mode" }, 400);
  } catch (e) {
    return J({ error: String(e && (e as Error).message || e) }, 500);
  }
});

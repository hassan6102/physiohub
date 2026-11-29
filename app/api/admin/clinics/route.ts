import { adminDb } from "@/lib/firebase/admin";
import { errorResponse, json, requireAdmin } from "@/lib/server/http";
import { clinicStats, currentSubscription, loadSubscriptions, ser, statusOf, subscriptionState } from "@/lib/server/platform";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Read-only list of every clinic with counts only (no patient names or medical data). */
export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    const db = adminDb();
    const snap = await db.collection("clinics").limit(300).get();
    const rows = await Promise.all(
      snap.docs.map(async (d) => {
        const c = d.data();
        const [stats, subs] = await Promise.all([clinicStats(db, d.id), loadSubscriptions(db, d.id)]);
        const cur = currentSubscription(subs);
        const st = subscriptionState(cur);
        return ser({
          id: d.id,
          name: c.name ?? "",
          phone: c.phone ?? "",
          email: c.email ?? "",
          status: statusOf(c),
          statusIsDefault: !c.status,
          createdAt: c.createdAt ?? null,
          patients: stats.patients,
          sessions: stats.sessions,
          appointments: stats.appointments,
          doctorsCount: stats.doctors.length,
          managers: stats.managers.map((m) => ({ uid: m.uid, fullName: m.fullName, email: m.email })),
          subscription: cur ? { id: cur.id, planName: cur.planName, startsAt: cur.startsAt, endsAt: cur.endsAt, state: st.state, daysLeft: st.daysLeft } : null,
        });
      })
    );
    rows.sort((a, b) => String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? "")));
    return json({ clinics: rows });
  } catch (e) {
    return errorResponse(e);
  }
}

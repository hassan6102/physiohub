import { adminDb } from "@/lib/firebase/admin";
import { errorResponse, json, requireAdmin } from "@/lib/server/http";
import { clinicStats, currentSubscription, loadSubscriptions, statusOf, subscriptionState } from "@/lib/server/platform";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SOON_DAYS = 14;

/**
 * Totals and alerts for the platform owner. Alerts are information only: nothing here changes a clinic.
 * Data that does not exist in the product (staff, branches, clinic revenue/expenses) is not invented.
 */
export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    const db = adminDb();
    const [clinicsSnap, users, payments] = await Promise.all([
      db.collection("clinics").get(),
      db.collection("users").get(),
      db.collection("payments").where("status", "==", "confirmed").get(),
    ]);
    // Per-clinic counts (a collection-group count would also include the legacy doctors/{uid}/... copies).
    const totals = { patients: 0, sessions: 0, appointments: 0 };

    const byStatus: Record<string, number> = {};
    const alerts: { clinicId: string; clinicName: string; kind: "expired" | "ending_soon" | "pending_payment" | "no_subscription"; detail: string }[] = [];
    await Promise.all(
      clinicsSnap.docs.map(async (d) => {
        const c = d.data();
        const status = statusOf(c);
        byStatus[status] = (byStatus[status] ?? 0) + 1;
        const [subs, stats] = await Promise.all([loadSubscriptions(db, d.id), clinicStats(db, d.id)]);
        totals.patients += stats.patients;
        totals.sessions += stats.sessions;
        totals.appointments += stats.appointments;
        const st = subscriptionState(currentSubscription(subs));
        const name = (c.name as string) ?? "";
        if (status === "pending_payment") alerts.push({ clinicId: d.id, clinicName: name, kind: "pending_payment", detail: "بانتظار الدفع والمراجعة" });
        if (st.state === "expired") alerts.push({ clinicId: d.id, clinicName: name, kind: "expired", detail: `انتهى الاشتراك منذ ${Math.abs(st.daysLeft ?? 0)} يوم` });
        else if (st.state === "active" && (st.daysLeft ?? 99) <= SOON_DAYS) alerts.push({ clinicId: d.id, clinicName: name, kind: "ending_soon", detail: `ينتهي خلال ${st.daysLeft} يوم` });
        else if (st.state === "none" && status === "active") alerts.push({ clinicId: d.id, clinicName: name, kind: "no_subscription", detail: "لا يوجد اشتراك مسجّل" });
      })
    );

    const revenue: Record<string, number> = {};
    const monthly: Record<string, Record<string, number>> = {};
    for (const p of payments.docs) {
      const x = p.data();
      const cur = (x.currency as string) ?? "EGP";
      revenue[cur] = (revenue[cur] ?? 0) + (x.amount as number);
      const m = x.paidAt.toDate().toISOString().slice(0, 7);
      monthly[m] ??= {};
      monthly[m][cur] = (monthly[m][cur] ?? 0) + (x.amount as number);
    }

    // clinics registered per month (growth)
    const growth: Record<string, number> = {};
    clinicsSnap.docs.forEach((d) => {
      const t = d.data().createdAt;
      if (t?.toDate) {
        const m = t.toDate().toISOString().slice(0, 7);
        growth[m] = (growth[m] ?? 0) + 1;
      }
    });

    const roles = users.docs.reduce<Record<string, number>>((acc, u) => {
      const r = (u.data().role as string) ?? "none";
      acc[r] = (acc[r] ?? 0) + 1;
      return acc;
    }, {});

    return json({
      clinics: clinicsSnap.size,
      byStatus,
      managers: roles.manager ?? 0,
      doctors: roles.doctor ?? 0,
      ...totals,
      revenue,
      monthly,
      growth,
      alerts: alerts.sort((a, b) => a.clinicName.localeCompare(b.clinicName)),
    });
  } catch (e) {
    return errorResponse(e);
  }
}

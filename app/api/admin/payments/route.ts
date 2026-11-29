import { adminDb } from "@/lib/firebase/admin";
import { errorResponse, json, requireAdmin } from "@/lib/server/http";
import { ser } from "@/lib/server/platform";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** All payments with the clinic name, plus confirmed revenue per month and currency. */
export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    const db = adminDb();
    const [pay, clinics] = await Promise.all([db.collection("payments").orderBy("paidAt", "desc").limit(2000).get(), db.collection("clinics").get()]);
    const names = new Map(clinics.docs.map((c) => [c.id, (c.data().name as string) ?? ""]));
    const payments = pay.docs.map((d) => ser({ id: d.id, ...d.data(), clinicName: names.get(d.data().clinicId) ?? "(عيادة محذوفة)" }));
    const monthly: Record<string, Record<string, number>> = {};
    const total: Record<string, number> = {};
    for (const p of payments as unknown as Array<{ status: string; paidAt: string; amount: number; currency: string }>) {
      if (p.status !== "confirmed") continue;
      const m = String(p.paidAt).slice(0, 7);
      monthly[m] ??= {};
      monthly[m][p.currency] = (monthly[m][p.currency] ?? 0) + p.amount;
      total[p.currency] = (total[p.currency] ?? 0) + p.amount;
    }
    return json({ payments, monthly, total });
  } catch (e) {
    return errorResponse(e);
  }
}

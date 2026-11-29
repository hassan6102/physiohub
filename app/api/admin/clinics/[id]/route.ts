import { z } from "zod";
import { FieldValue, Timestamp, type QueryDocumentSnapshot } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";
import { errorResponse, HttpError, json, requireAdmin } from "@/lib/server/http";
import { CLINIC_STATUSES, clinicStats, currentSubscription, loadSubscriptions, platformAudit, requireClinic, ser, statusOf, subscriptionState } from "@/lib/server/platform";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin(req);
    const { id } = await params;
    const db = adminDb();
    const snap = await requireClinic(db, id);
    const c = snap.data()!;
    const [stats, subs, payments, audit] = await Promise.all([
      clinicStats(db, id),
      loadSubscriptions(db, id),
      db.collection("payments").where("clinicId", "==", id).get(),
      db.collection("platformAudit").where("clinicId", "==", id).get(),
    ]);
    const cur = currentSubscription(subs);
    const st = subscriptionState(cur);
    // newest first, using the real Timestamps (before they are converted to strings)
    const ms = (v: unknown) => (v instanceof Timestamp ? v.toMillis() : 0);
    type Row = { id: string; at?: unknown; paidAt?: unknown };
    const byDate = (a: Row, b: Row) => ms(b.at ?? b.paidAt) - ms(a.at ?? a.paidAt);
    const rows = (docs: QueryDocumentSnapshot[]) => docs.map((d) => ({ id: d.id, ...d.data() }) as Row);
    return json(
      ser({
        clinic: { id, name: c.name ?? "", phone: c.phone ?? "", email: c.email ?? "", address: c.address ?? "", logoUrl: c.logoUrl ?? "", status: statusOf(c), statusIsDefault: !c.status, createdAt: c.createdAt ?? null },
        stats: { patients: stats.patients, sessions: stats.sessions, appointments: stats.appointments },
        managers: stats.managers,
        doctors: stats.doctors,
        subscriptionState: st,
        currentSubscriptionId: cur?.id ?? null,
        subscriptions: subs,
        payments: rows(payments.docs).sort(byDate),
        audit: rows(audit.docs).sort(byDate).slice(0, 100),
      })
    );
  } catch (e) {
    return errorResponse(e);
  }
}

const patchSchema = z.object({
  /** administrative data */
  name: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().max(40).optional(),
  email: z.string().trim().max(120).optional(),
  address: z.string().trim().max(300).optional(),
  /** manual status decision; reason required */
  status: z.enum(CLINIC_STATUSES).optional(),
  reason: z.string().trim().max(500).optional(),
});

/**
 * Manual decisions by the platform admin. The status is an administrative label recorded with who/when/why.
 * It does NOT block or change the clinic's access: no claims, rules or sessions are touched here.
 */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireAdmin(req);
    const { id } = await params;
    const parsed = patchSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new HttpError(400, "بيانات غير صحيحة.");
    const { status, reason, ...data } = parsed.data;
    const db = adminDb();
    const snap = await requireClinic(db, id);
    const before = snap.data()!;
    const update: Record<string, unknown> = {};
    for (const k of ["name", "phone", "email", "address"] as const) if (data[k] !== undefined && data[k] !== before[k]) update[k] = data[k];

    if (status && status !== statusOf(before)) {
      if (!reason || reason.length < 3) throw new HttpError(400, "اكتب سبب تغيير الحالة.");
      update.status = status;
      update.statusUpdatedAt = FieldValue.serverTimestamp();
      update.statusUpdatedBy = admin.uid;
    }
    if (Object.keys(update).length === 0) return json({ ok: true, unchanged: true });

    await snap.ref.update(update);
    if (update.status) {
      await platformAudit(db, admin, { action: "clinic.status", clinicId: id, entity: "clinic", entityId: id, summary: `الحالة: ${statusOf(before)} ← ${status}`, reason });
    }
    const edited = Object.keys(update).filter((k) => ["name", "phone", "email", "address"].includes(k));
    if (edited.length) await platformAudit(db, admin, { action: "clinic.update", clinicId: id, entity: "clinic", entityId: id, summary: `تعديل بيانات العيادة: ${edited.join("، ")}`, reason: reason ?? "" });
    return json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}

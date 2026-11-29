import { z } from "zod";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";
import { errorResponse, HttpError, json, requireAdmin } from "@/lib/server/http";
import { parseDay, platformAudit } from "@/lib/server/platform";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  startsAt: z.string().min(8).max(40).optional(),
  endsAt: z.string().min(8).max(40).optional(),
  /** true = cancel this record (kept in history) */
  cancel: z.boolean().optional(),
  reason: z.string().trim().min(3).max(500),
});

/** Manual edit of dates or cancellation of a recorded subscription. A reason is mandatory and audited. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string; sid: string }> }) {
  try {
    const admin = await requireAdmin(req);
    const { id, sid } = await params;
    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new HttpError(400, "اكتب السبب (3 أحرف على الأقل) وبيانات صحيحة.");
    const db = adminDb();
    const ref = db.doc(`clinicSubscriptions/${sid}`);
    const snap = await ref.get();
    if (!snap.exists || snap.data()!.clinicId !== id) throw new HttpError(404, "الاشتراك غير موجود لهذه العيادة.");
    const cur = snap.data()!;
    const update: Record<string, unknown> = { updatedAt: FieldValue.serverTimestamp() };
    let summary = "";
    if (parsed.data.cancel) {
      update.cancelledAt = FieldValue.serverTimestamp();
      summary = "إلغاء سجل الاشتراك";
    } else {
      const s = parsed.data.startsAt ? parseDay(parsed.data.startsAt, "البداية") : (cur.startsAt as Timestamp).toDate();
      const e = parsed.data.endsAt ? parseDay(parsed.data.endsAt, "النهاية") : (cur.endsAt as Timestamp).toDate();
      if (e.getTime() <= s.getTime()) throw new HttpError(400, "تاريخ النهاية يجب أن يكون بعد البداية.");
      update.startsAt = Timestamp.fromDate(s);
      update.endsAt = Timestamp.fromDate(e);
      summary = `تعديل التواريخ إلى ${s.toISOString().slice(0, 10)} → ${e.toISOString().slice(0, 10)}`;
    }
    await ref.update(update);
    await platformAudit(db, admin, { action: parsed.data.cancel ? "subscription.cancel" : "subscription.update", clinicId: id, entity: "subscription", entityId: sid, summary, reason: parsed.data.reason });
    return json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}

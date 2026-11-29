import { z } from "zod";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";
import { errorResponse, HttpError, json, requireAdmin } from "@/lib/server/http";
import { parseDay, platformAudit, requireClinic } from "@/lib/server/platform";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  planId: z.string().trim().min(1).max(128),
  startsAt: z.string().min(8).max(40),
  /** the admin decides the end date; if omitted it is start + the plan's duration */
  endsAt: z.string().min(8).max(40).optional(),
  note: z.string().trim().max(500).default(""),
});

/** Records a subscription the admin decided on. No automatic renewal, activation or access change. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireAdmin(req);
    const { id } = await params;
    const parsed = bodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new HttpError(400, "بيانات الاشتراك غير صحيحة.");
    const db = adminDb();
    await requireClinic(db, id);
    const planSnap = await db.doc(`platformPlans/${parsed.data.planId}`).get();
    if (!planSnap.exists) throw new HttpError(404, "الباقة غير موجودة.");
    const plan = planSnap.data()!;
    const startsAt = parseDay(parsed.data.startsAt, "البداية");
    const endsAt = parsed.data.endsAt ? parseDay(parsed.data.endsAt, "النهاية") : new Date(startsAt.getTime() + (plan.durationDays as number) * 86_400_000);
    if (endsAt.getTime() <= startsAt.getTime()) throw new HttpError(400, "تاريخ النهاية يجب أن يكون بعد البداية.");

    const ref = await db.collection("clinicSubscriptions").add({
      clinicId: id,
      planId: planSnap.id,
      // snapshot: later edits of the plan do not rewrite history
      planName: plan.name,
      period: plan.period,
      price: plan.price,
      currency: plan.currency,
      maxDoctors: plan.maxDoctors ?? null,
      startsAt: Timestamp.fromDate(startsAt),
      endsAt: Timestamp.fromDate(endsAt),
      note: parsed.data.note,
      cancelledAt: null,
      createdBy: admin.uid,
      createdAt: FieldValue.serverTimestamp(),
    });
    await platformAudit(db, admin, { action: "subscription.create", clinicId: id, entity: "subscription", entityId: ref.id, summary: `تسجيل اشتراك ${plan.name} من ${parsed.data.startsAt} إلى ${endsAt.toISOString().slice(0, 10)}`, reason: parsed.data.note });
    return json({ id: ref.id }, 201);
  } catch (e) {
    return errorResponse(e);
  }
}

import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";
import { errorResponse, HttpError, json, requireAdmin } from "@/lib/server/http";
import { planSchema, platformAudit } from "@/lib/server/platform";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Editing a plan never changes existing subscriptions: they keep the snapshot taken when they were recorded. */
export async function PATCH(req: Request, { params }: { params: Promise<{ pid: string }> }) {
  try {
    const admin = await requireAdmin(req);
    const { pid } = await params;
    const parsed = planSchema.partial().safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new HttpError(400, "بيانات الباقة غير صحيحة.");
    const db = adminDb();
    const ref = db.doc(`platformPlans/${pid}`);
    if (!(await ref.get()).exists) throw new HttpError(404, "الباقة غير موجودة.");
    await ref.update({ ...parsed.data, updatedAt: FieldValue.serverTimestamp() });
    await platformAudit(db, admin, { action: "plan.update", entity: "plan", entityId: pid, summary: `تعديل الباقة: ${Object.keys(parsed.data).join("، ")}` });
    return json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}

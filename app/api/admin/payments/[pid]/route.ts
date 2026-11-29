import { z } from "zod";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";
import { errorResponse, HttpError, json, requireAdmin } from "@/lib/server/http";
import { platformAudit } from "@/lib/server/platform";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({ status: z.enum(["confirmed", "void"]), reason: z.string().trim().min(3).max(500) });

/** Confirm a pending payment or void one. Payments are never edited or deleted: history stays intact. */
export async function PATCH(req: Request, { params }: { params: Promise<{ pid: string }> }) {
  try {
    const admin = await requireAdmin(req);
    const { pid } = await params;
    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new HttpError(400, "اكتب السبب (3 أحرف على الأقل).");
    const db = adminDb();
    const ref = db.doc(`payments/${pid}`);
    const snap = await ref.get();
    if (!snap.exists) throw new HttpError(404, "الدفعة غير موجودة.");
    const cur = snap.data()!;
    if (cur.status === parsed.data.status) return json({ ok: true, unchanged: true });
    if (cur.status === "void") throw new HttpError(409, "الدفعة الملغاة لا يمكن إعادة تأكيدها. سجّل دفعة جديدة.");
    await ref.update({ status: parsed.data.status, statusReason: parsed.data.reason, statusBy: admin.uid, statusAt: FieldValue.serverTimestamp() });
    await platformAudit(db, admin, {
      action: parsed.data.status === "void" ? "payment.void" : "payment.confirm",
      clinicId: cur.clinicId,
      entity: "payment",
      entityId: pid,
      summary: `${parsed.data.status === "void" ? "إلغاء" : "تأكيد"} دفعة ${cur.amount} ${cur.currency}`,
      reason: parsed.data.reason,
    });
    return json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}

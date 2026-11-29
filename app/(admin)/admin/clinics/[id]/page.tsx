"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Select, Textarea, TextInput } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page-header";
import { ErrorState, ListSkeleton } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import { useLoad } from "@/hooks/use-load";
import { formatDate, formatDateTime, toInputDate } from "@/lib/utils/date";
import { friendlyError } from "@/lib/utils/errors";
import {
  CLINIC_STATUS_LABEL,
  CLINIC_STATUS_TONE,
  SUB_STATE_LABEL,
  addPayment,
  addSubscription,
  editSubscription,
  getClinicDetail,
  getPlans,
  money,
  setPaymentStatus,
  toDate,
  updateClinicAdmin,
  type ClinicStatus,
  type Payment,
  type Subscription,
} from "@/services/platform.service";

const PAY_LABEL = { pending: "غير مؤكدة", confirmed: "مؤكدة", void: "ملغاة" } as const;
const PAY_TONE = { pending: "warning", confirmed: "success", void: "neutral" } as const;

function Card({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="card p-4 sm:p-5">
      <div className="mb-3 flex items-center justify-between gap-2"><h2 className="font-bold text-primary">{title}</h2>{action}</div>
      {children}
    </section>
  );
}

/** Asks for a mandatory reason; used for every status change, cancellation and void. */
function ReasonModal({ open, title, confirmLabel, danger, onClose, onSubmit, children }: { open: boolean; title: string; confirmLabel: string; danger?: boolean; onClose: () => void; onSubmit: (reason: string) => Promise<void>; children?: React.ReactNode }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) setReason(""); }, [open]);
  return (
    <Modal open={open} onClose={onClose} title={title} footer={<><Button variant="outline" onClick={onClose}>إلغاء</Button><Button variant={danger ? "danger" : "primary"} loading={busy} disabled={reason.trim().length < 3} onClick={async () => { setBusy(true); try { await onSubmit(reason.trim()); } finally { setBusy(false); } }}>{confirmLabel}</Button></>}>
      <div className="space-y-4">
        {children}
        <Textarea label="السبب (إجباري، يُسجَّل في سجل المراجعة)" value={reason} onChange={(e) => setReason(e.target.value)} />
      </div>
    </Modal>
  );
}

export default function AdminClinicDetail() {
  const { id } = useParams<{ id: string }>();
  const { show } = useToast();
  const { data, loading, error, reload } = useLoad(() => getClinicDetail(id), [id]);
  const plans = useLoad(() => getPlans(), []);

  const [edit, setEdit] = useState({ name: "", phone: "", email: "", address: "" });
  const [saving, setSaving] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [newStatus, setNewStatus] = useState<ClinicStatus>("active");
  const [subOpen, setSubOpen] = useState(false);
  const [sub, setSub] = useState({ planId: "", startsAt: toInputDate(new Date()), endsAt: "", note: "" });
  const [subEdit, setSubEdit] = useState<{ s: Subscription; mode: "dates" | "cancel" } | null>(null);
  const [dates, setDates] = useState({ startsAt: "", endsAt: "" });
  const [payOpen, setPayOpen] = useState(false);
  const [pay, setPay] = useState({ amount: "", currency: "EGP", paidAt: toInputDate(new Date()), method: "", reference: "", subscriptionId: "", note: "", status: "confirmed" as "confirmed" | "pending" });
  const [payBusy, setPayBusy] = useState(false);
  const [payAction, setPayAction] = useState<{ p: Payment; status: "confirmed" | "void" } | null>(null);

  useEffect(() => { if (data) setEdit({ name: data.clinic.name, phone: data.clinic.phone, email: data.clinic.email, address: data.clinic.address }); }, [data]);

  if (loading) return <ListSkeleton rows={4} />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return null;
  const c = data.clinic;
  const ok = (m: string) => { show("success", m); reload(); };
  const fail = (e: unknown) => show("error", friendlyError(e));

  const saveInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try { await updateClinicAdmin(id, edit); ok("تم حفظ بيانات العيادة."); } catch (err) { fail(err); } finally { setSaving(false); }
  };

  const saveSub = async () => {
    try {
      await addSubscription(id, { planId: sub.planId, startsAt: sub.startsAt, endsAt: sub.endsAt || undefined, note: sub.note });
      setSubOpen(false);
      ok("تم تسجيل الاشتراك.");
    } catch (err) { fail(err); }
  };

  const savePay = async () => {
    const amount = Number(pay.amount);
    if (!(amount > 0) || pay.method.trim().length < 2) return show("error", "اكتب المبلغ وطريقة الدفع.");
    setPayBusy(true);
    try {
      await addPayment(id, { amount, currency: pay.currency || "EGP", paidAt: pay.paidAt, method: pay.method.trim(), reference: pay.reference, subscriptionId: pay.subscriptionId || undefined, note: pay.note, status: pay.status });
      setPayOpen(false);
      ok("تم تسجيل الدفعة.");
    } catch (err) { fail(err); } finally { setPayBusy(false); }
  };

  const confirmed = data.payments.filter((p) => p.status === "confirmed").reduce<Record<string, number>>((a, p) => ({ ...a, [p.currency]: (a[p.currency] ?? 0) + p.amount }), {});
  const activePlans = (plans.data ?? []).filter((p) => p.active);
  const members = [...data.managers, ...data.doctors];

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <PageHeader title={c.name || "(بدون اسم)"} breadcrumbs={[{ label: "لوحة المنصة", href: "/admin" }, { label: "العيادات", href: "/admin/clinics" }, { label: c.name }]} actions={<Button variant="outline" onClick={() => { setNewStatus(c.status); setStatusOpen(true); }}>تغيير الحالة</Button>} />

      <div className="flex flex-wrap items-center gap-3 text-sm">
        <Badge tone={CLINIC_STATUS_TONE[c.status]}>{CLINIC_STATUS_LABEL[c.status]}</Badge>
        <Badge tone={data.subscriptionState.state === "active" ? "success" : data.subscriptionState.state === "expired" ? "danger" : "neutral"}>اشتراك: {SUB_STATE_LABEL[data.subscriptionState.state]}</Badge>
        {data.subscriptionState.daysLeft !== null && data.subscriptionState.state === "active" && <span className="text-muted">متبقي {data.subscriptionState.daysLeft} يوم</span>}
        <span className="text-muted">سُجّلت {formatDate(toDate(c.createdAt))}</span>
      </div>
      <p className="rounded-xl bg-canvas p-3 text-xs leading-6 text-muted">الحالة والاشتراك هنا تسجيل إداري وتنبيه فقط. <b>لا تغيّر صلاحيات العيادة ولا تمنع دخولها</b>، والعيادة تعمل كالمعتاد حتى لو كانت منتهية أو بانتظار الدفع.{c.statusIsDefault && " هذه عيادة قديمة بلا حالة مسجّلة، وتُعرض نشطة ولم يتغيّر فيها شيء."}</p>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[["الدكاترة", data.doctors.length], ["المرضى", data.stats.patients], ["الجلسات", data.stats.sessions], ["المواعيد", data.stats.appointments]].map(([l, v]) => (
          <div key={l as string} className="card p-4"><p className="text-2xl font-bold text-primary">{v}</p><p className="text-xs text-muted">{l}</p></div>
        ))}
      </div>

      <Card title="بيانات العيادة">
        <form onSubmit={saveInfo} className="grid gap-4 md:grid-cols-2">
          <TextInput label="الاسم" required value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
          <TextInput label="الهاتف" dir="ltr" value={edit.phone} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} />
          <TextInput label="البريد" dir="ltr" value={edit.email} onChange={(e) => setEdit({ ...edit, email: e.target.value })} />
          <TextInput label="العنوان" value={edit.address} onChange={(e) => setEdit({ ...edit, address: e.target.value })} />
          <div className="md:col-span-2"><Button type="submit" loading={saving}>حفظ</Button></div>
        </form>
      </Card>

      <Card title="المدير والدكاترة">
        {members.length === 0 ? <p className="py-4 text-center text-sm text-muted">لا يوجد أعضاء.</p> : (
          <ul className="divide-y divide-line">
            {members.map((m) => (
              <li key={m.uid} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                <span><b className="text-ink">{m.fullName || "—"}</b> <span className="text-muted" dir="ltr">{m.email}</span>{m.specialty && <span className="text-muted"> · {m.specialty}</span>}</span>
                <span className="flex items-center gap-2"><Badge tone={m.role === "manager" ? "info" : "neutral"}>{m.role === "manager" ? "مدير" : "دكتور"}</Badge>{m.status === "disabled" && <Badge tone="danger">معطّل</Badge>}<span className="text-xs text-muted">انضم {formatDate(toDate(m.createdAt))}</span></span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="الاشتراكات" action={<Button size="sm" onClick={() => { setSub({ planId: activePlans[0]?.id ?? "", startsAt: toInputDate(new Date()), endsAt: "", note: "" }); setSubOpen(true); }} disabled={activePlans.length === 0}>تسجيل اشتراك</Button>}>
        {activePlans.length === 0 && <p className="mb-3 text-sm text-warning">أنشئ باقة أولًا من صفحة «الباقات».</p>}
        {data.subscriptions.length === 0 ? <p className="py-4 text-center text-sm text-muted">لا توجد اشتراكات مسجّلة.</p> : (
          <ul className="divide-y divide-line">
            {data.subscriptions.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                <span>
                  <b className="text-ink">{s.planName}</b> · {money(s.price, s.currency)}
                  <span className="block text-xs text-muted">{formatDate(toDate(s.startsAt))} ← {formatDate(toDate(s.endsAt))}{s.maxDoctors ? ` · حتى ${s.maxDoctors} دكتور` : ""}{s.note ? ` · ${s.note}` : ""}</span>
                </span>
                <span className="flex items-center gap-2">
                  {s.cancelledAt ? <Badge tone="neutral">ملغى</Badge> : s.id === data.currentSubscriptionId && <Badge tone="info">الحالي</Badge>}
                  {!s.cancelledAt && <>
                    <Button size="sm" variant="outline" onClick={() => { setDates({ startsAt: toInputDate(toDate(s.startsAt)), endsAt: toInputDate(toDate(s.endsAt)) }); setSubEdit({ s, mode: "dates" }); }}>تعديل التواريخ</Button>
                    <Button size="sm" variant="outline" onClick={() => setSubEdit({ s, mode: "cancel" })}>إلغاء السجل</Button>
                  </>}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title={`المدفوعات (المؤكدة: ${Object.keys(confirmed).length ? Object.entries(confirmed).map(([k, v]) => money(v, k)).join(" + ") : money(0)})`} action={<Button size="sm" onClick={() => setPayOpen(true)}>تسجيل دفعة</Button>}>
        {data.payments.length === 0 ? <p className="py-4 text-center text-sm text-muted">لا توجد مدفوعات.</p> : (
          <ul className="divide-y divide-line">
            {data.payments.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                <span>
                  <b className="text-ink">{money(p.amount, p.currency)}</b> · {p.method}{p.reference && <span className="text-muted" dir="ltr"> · {p.reference}</span>}
                  <span className="block text-xs text-muted">{formatDate(toDate(p.paidAt))}{p.note ? ` · ${p.note}` : ""}{p.statusReason ? ` · ${p.statusReason}` : ""}</span>
                </span>
                <span className="flex items-center gap-2">
                  <Badge tone={PAY_TONE[p.status]}>{PAY_LABEL[p.status]}</Badge>
                  {p.status === "pending" && <Button size="sm" variant="outline" onClick={() => setPayAction({ p, status: "confirmed" })}>تأكيد</Button>}
                  {p.status !== "void" && <Button size="sm" variant="outline" onClick={() => setPayAction({ p, status: "void" })}>إلغاء</Button>}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="سجل المراجعة (Audit Log)">
        {data.audit.length === 0 ? <p className="py-4 text-center text-sm text-muted">لا توجد إجراءات مسجّلة.</p> : (
          <ul className="divide-y divide-line text-sm">
            {data.audit.map((a) => (
              <li key={a.id} className="py-2.5"><span className="font-semibold text-ink">{a.summary}</span>{a.reason && <span className="text-muted"> — {a.reason}</span>}<span className="block text-xs text-muted">{a.byEmail} · {formatDateTime(toDate(a.at))}</span></li>
            ))}
          </ul>
        )}
      </Card>

      <ReasonModal open={statusOpen} title="تغيير حالة العيادة" confirmLabel="تأكيد التغيير" onClose={() => setStatusOpen(false)} onSubmit={async (reason) => { try { await updateClinicAdmin(id, { status: newStatus, reason }); setStatusOpen(false); ok("تم تغيير الحالة."); } catch (e) { fail(e); } }}>
        <Select label="الحالة الجديدة" value={newStatus} onChange={(e) => setNewStatus(e.target.value as ClinicStatus)} options={Object.entries(CLINIC_STATUS_LABEL).map(([v, l]) => ({ value: v, label: l }))} hint="تسجيل إداري فقط: لا يمنع العيادة من العمل." />
      </ReasonModal>

      <ReasonModal open={Boolean(subEdit)} title={subEdit?.mode === "cancel" ? "إلغاء سجل الاشتراك" : "تعديل تواريخ الاشتراك"} confirmLabel={subEdit?.mode === "cancel" ? "إلغاء السجل" : "حفظ"} danger={subEdit?.mode === "cancel"} onClose={() => setSubEdit(null)} onSubmit={async (reason) => { if (!subEdit) return; try { await editSubscription(id, subEdit.s.id, subEdit.mode === "cancel" ? { cancel: true, reason } : { ...dates, reason }); setSubEdit(null); ok("تم الحفظ."); } catch (e) { fail(e); } }}>
        {subEdit?.mode === "dates" && <div className="grid grid-cols-2 gap-3"><TextInput label="البداية" type="date" dir="ltr" value={dates.startsAt} onChange={(e) => setDates({ ...dates, startsAt: e.target.value })} /><TextInput label="النهاية" type="date" dir="ltr" value={dates.endsAt} onChange={(e) => setDates({ ...dates, endsAt: e.target.value })} /></div>}
      </ReasonModal>

      <ReasonModal open={Boolean(payAction)} title={payAction?.status === "void" ? "إلغاء الدفعة" : "تأكيد الدفعة"} confirmLabel={payAction?.status === "void" ? "إلغاء الدفعة" : "تأكيد"} danger={payAction?.status === "void"} onClose={() => setPayAction(null)} onSubmit={async (reason) => { if (!payAction) return; try { await setPaymentStatus(payAction.p.id, payAction.status, reason); setPayAction(null); ok("تم الحفظ."); } catch (e) { fail(e); } }} />

      <Modal open={subOpen} onClose={() => setSubOpen(false)} title="تسجيل اشتراك" footer={<><Button variant="outline" onClick={() => setSubOpen(false)}>إلغاء</Button><Button onClick={saveSub} disabled={!sub.planId || !sub.startsAt}>تسجيل</Button></>}>
        <div className="space-y-4">
          <Select label="الباقة" value={sub.planId} onChange={(e) => setSub({ ...sub, planId: e.target.value })} options={activePlans.map((p) => ({ value: p.id, label: `${p.name} — ${money(p.price, p.currency)} / ${p.durationDays} يوم` }))} />
          <div className="grid grid-cols-2 gap-3">
            <TextInput label="بداية الاشتراك" type="date" dir="ltr" value={sub.startsAt} onChange={(e) => setSub({ ...sub, startsAt: e.target.value })} />
            <TextInput label="نهاية الاشتراك" type="date" dir="ltr" value={sub.endsAt} onChange={(e) => setSub({ ...sub, endsAt: e.target.value })} hint="اتركه فارغًا لاحتسابه من مدة الباقة" />
          </div>
          <Textarea label="ملاحظة" value={sub.note} onChange={(e) => setSub({ ...sub, note: e.target.value })} />
        </div>
      </Modal>

      <Modal open={payOpen} onClose={() => setPayOpen(false)} title="تسجيل دفعة" footer={<><Button variant="outline" onClick={() => setPayOpen(false)}>إلغاء</Button><Button onClick={savePay} loading={payBusy}>تسجيل</Button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextInput label="المبلغ" type="number" inputMode="decimal" dir="ltr" min={0} value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} />
          <TextInput label="العملة" dir="ltr" value={pay.currency} onChange={(e) => setPay({ ...pay, currency: e.target.value.toUpperCase() })} />
          <TextInput label="تاريخ الدفع" type="date" dir="ltr" value={pay.paidAt} onChange={(e) => setPay({ ...pay, paidAt: e.target.value })} />
          <TextInput label="طريقة الدفع" placeholder="مثال: تحويل بنكي، إنستاباي، كاش" value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })} />
          <TextInput label="رقم مرجع العملية" dir="ltr" value={pay.reference} onChange={(e) => setPay({ ...pay, reference: e.target.value })} />
          <Select label="مرتبطة باشتراك" value={pay.subscriptionId} onChange={(e) => setPay({ ...pay, subscriptionId: e.target.value })} placeholder="بدون" options={data.subscriptions.filter((s) => !s.cancelledAt).map((s) => ({ value: s.id, label: `${s.planName} (${formatDate(toDate(s.startsAt))})` }))} />
          <Select label="حالة الدفعة" value={pay.status} onChange={(e) => setPay({ ...pay, status: e.target.value as "confirmed" | "pending" })} options={[{ value: "confirmed", label: "مؤكدة (تُحسب كإيراد)" }, { value: "pending", label: "غير مؤكدة (لا تُحسب)" }]} />
          <TextInput label="ملاحظة" value={pay.note} onChange={(e) => setPay({ ...pay, note: e.target.value })} />
        </div>
      </Modal>
    </div>
  );
}

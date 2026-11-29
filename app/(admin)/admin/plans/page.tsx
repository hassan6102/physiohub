"use client";

import { useState } from "react";
import { Package } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Select, Textarea, TextInput } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import { useLoad } from "@/hooks/use-load";
import { friendlyError } from "@/lib/utils/errors";
import { createPlan, getPlans, money, updatePlan, type Plan } from "@/services/platform.service";

const PERIOD = { monthly: "شهرية", yearly: "سنوية", custom: "مدة مخصصة" } as const;
const empty = { name: "", period: "monthly" as Plan["period"], price: "", currency: "EGP", durationDays: "", maxDoctors: "", notes: "" };

export default function AdminPlans() {
  const { data, loading, error, reload } = useLoad(() => getPlans(), []);
  const { show } = useToast();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Plan | null>(null);
  const [f, setF] = useState(empty);
  const [busy, setBusy] = useState(false);

  const openNew = () => { setEditing(null); setF(empty); setOpen(true); };
  const openEdit = (p: Plan) => { setEditing(p); setF({ name: p.name, period: p.period, price: String(p.price), currency: p.currency, durationDays: String(p.durationDays), maxDoctors: p.maxDoctors ? String(p.maxDoctors) : "", notes: p.notes }); setOpen(true); };

  const save = async () => {
    const price = Number(f.price);
    const durationDays = Number(f.durationDays);
    if (f.name.trim().length < 2 || !(price >= 0) || f.price === "" || !(durationDays >= 1)) return show("error", "اكتب الاسم والسعر والمدة بالأيام.");
    const body = { name: f.name.trim(), period: f.period, price, currency: f.currency || "EGP", durationDays: Math.floor(durationDays), maxDoctors: f.maxDoctors ? Math.floor(Number(f.maxDoctors)) : null, notes: f.notes, active: editing?.active ?? true };
    setBusy(true);
    try {
      if (editing) await updatePlan(editing.id, body); else await createPlan(body);
      setOpen(false);
      show("success", "تم حفظ الباقة.");
      reload();
    } catch (e) { show("error", friendlyError(e)); } finally { setBusy(false); }
  };

  const toggle = async (p: Plan) => {
    try { await updatePlan(p.id, { active: !p.active }); reload(); } catch (e) { show("error", friendlyError(e)); }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <PageHeader title="الباقات" description="أنت من يحدد الاسم والسعر والمدة والحدود. لا توجد باقات أو أسعار افتراضية. تعديل الباقة لا يغيّر الاشتراكات المسجلة سابقًا." actions={<Button onClick={openNew}>باقة جديدة</Button>} />
      {loading ? <ListSkeleton /> : error ? <ErrorState message={error} onRetry={reload} /> : (data ?? []).length === 0 ? (
        <EmptyState icon={Package} title="لا توجد باقات بعد" description="أنشئ أول باقة لتتمكن من تسجيل اشتراكات العيادات." />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {(data ?? []).map((p) => (
            <li key={p.id} className="card space-y-2 p-4">
              <div className="flex items-center justify-between gap-2"><h2 className="font-bold text-primary">{p.name}</h2><Badge tone={p.active ? "success" : "neutral"}>{p.active ? "متاحة" : "غير متاحة"}</Badge></div>
              <p className="text-2xl font-bold text-ink">{money(p.price, p.currency)}</p>
              <p className="text-sm text-muted">{PERIOD[p.period]} · {p.durationDays} يوم · {p.maxDoctors ? `حتى ${p.maxDoctors} دكتور` : "بدون حد للدكاترة"}</p>
              {p.notes && <p className="text-sm text-muted">{p.notes}</p>}
              <div className="flex gap-2"><Button size="sm" variant="outline" onClick={() => openEdit(p)}>تعديل</Button><Button size="sm" variant="outline" onClick={() => toggle(p)}>{p.active ? "إيقاف الباقة" : "إتاحة"}</Button></div>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-muted">الموظفون والفروع غير موجودين في المنتج حاليًا فلا توجد لهم حدود. حد الدكاترة مسجّل مع الاشتراك للعلم، ولا يمنع أي إجراء تلقائيًا.</p>

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? "تعديل الباقة" : "باقة جديدة"} footer={<><Button variant="outline" onClick={() => setOpen(false)}>إلغاء</Button><Button onClick={save} loading={busy}>حفظ</Button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextInput label="اسم الباقة" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          <Select label="النوع" value={f.period} onChange={(e) => setF({ ...f, period: e.target.value as Plan["period"] })} options={Object.entries(PERIOD).map(([v, l]) => ({ value: v, label: l }))} />
          <TextInput label="السعر" type="number" inputMode="decimal" dir="ltr" min={0} value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} />
          <TextInput label="العملة" dir="ltr" value={f.currency} onChange={(e) => setF({ ...f, currency: e.target.value.toUpperCase() })} />
          <TextInput label="المدة (أيام)" type="number" inputMode="numeric" dir="ltr" min={1} value={f.durationDays} onChange={(e) => setF({ ...f, durationDays: e.target.value })} />
          <TextInput label="حد الدكاترة (اختياري)" type="number" inputMode="numeric" dir="ltr" min={1} value={f.maxDoctors} onChange={(e) => setF({ ...f, maxDoctors: e.target.value })} />
          <div className="sm:col-span-2"><Textarea label="ملاحظات" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></div>
        </div>
      </Modal>
    </div>
  );
}

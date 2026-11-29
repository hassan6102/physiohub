"use client";

import Link from "next/link";
import { useState } from "react";
import { Wallet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { ResponsiveTable } from "@/components/ui/responsive-table";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/ui/states";
import { Select } from "@/components/ui/form";
import { useLoad } from "@/hooks/use-load";
import { formatDate } from "@/lib/utils/date";
import { getPayments, money, moneyMap, toDate } from "@/services/platform.service";

const PAY_LABEL = { pending: "غير مؤكدة", confirmed: "مؤكدة", void: "ملغاة" } as const;
const PAY_TONE = { pending: "warning", confirmed: "success", void: "neutral" } as const;

export default function AdminPayments() {
  const { data, loading, error, reload } = useLoad(() => getPayments(), []);
  const [status, setStatus] = useState("");
  const rows = (data?.payments ?? []).filter((p) => !status || p.status === status);
  const months = Object.entries(data?.monthly ?? {}).sort().reverse();

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <PageHeader title="المدفوعات والإيرادات" description="الإيراد = مجموع الدفعات المؤكدة فقط. التسجيل والتأكيد والإلغاء من صفحة كل عيادة." />
      {loading ? <ListSkeleton /> : error ? <ErrorState message={error} onRetry={reload} /> : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="card p-4"><p className="text-2xl font-bold text-primary">{moneyMap(data?.total ?? {})}</p><p className="text-xs text-muted">إجمالي الإيرادات المؤكدة</p></div>
            <div className="card p-4"><p className="text-2xl font-bold text-primary">{(data?.payments ?? []).filter((p) => p.status === "pending").length}</p><p className="text-xs text-muted">دفعات غير مؤكدة (لا تُحسب)</p></div>
            <div className="card p-4"><p className="text-2xl font-bold text-primary">{(data?.payments ?? []).length}</p><p className="text-xs text-muted">إجمالي السجلات</p></div>
          </div>
          {months.length > 0 && (
            <section className="card p-4 sm:p-5">
              <h2 className="mb-2 font-bold text-primary">حسب الشهر</h2>
              <ul className="divide-y divide-line text-sm">{months.map(([m, byCur]) => <li key={m} className="flex justify-between py-2"><span dir="ltr" className="text-muted">{m}</span><b className="text-ink">{moneyMap(byCur)}</b></li>)}</ul>
            </section>
          )}
          <Select aria-label="الحالة" value={status} onChange={(e) => setStatus(e.target.value)} placeholder="كل الحالات" options={Object.entries(PAY_LABEL).map(([v, l]) => ({ value: v, label: l }))} className="sm:max-w-xs" />
          {rows.length === 0 ? <EmptyState icon={Wallet} title="لا توجد مدفوعات" /> : (
            <ResponsiveTable
              rows={rows}
              columns={[
                { key: "c", header: "العيادة", primary: true, cell: (p) => <Link href={`/admin/clinics/${p.clinicId}`} className="font-semibold text-secondary hover:underline">{p.clinicName}</Link> },
                { key: "a", header: "المبلغ", cell: (p) => money(p.amount, p.currency) },
                { key: "d", header: "التاريخ", cell: (p) => formatDate(toDate(p.paidAt)) },
                { key: "m", header: "الطريقة", cell: (p) => p.method },
                { key: "r", header: "المرجع", cell: (p) => <span dir="ltr">{p.reference || "—"}</span> },
                { key: "s", header: "الحالة", cell: (p) => <Badge tone={PAY_TONE[p.status]}>{PAY_LABEL[p.status]}</Badge> },
              ]}
            />
          )}
        </>
      )}
    </div>
  );
}

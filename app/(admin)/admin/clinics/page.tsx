"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Building2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { ResponsiveTable } from "@/components/ui/responsive-table";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/ui/states";
import { Select } from "@/components/ui/form";
import { useLoad } from "@/hooks/use-load";
import { formatDate } from "@/lib/utils/date";
import { matchesQuery } from "@/lib/utils/misc";
import { CLINIC_STATUS_LABEL, CLINIC_STATUS_TONE, SUB_STATE_LABEL, getClinics, toDate, type ClinicStatus } from "@/services/platform.service";

function ClinicsList() {
  const router = useRouter();
  const params = useSearchParams();
  const { data, loading, error, reload } = useLoad(() => getClinics(), []);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState(params.get("status") ?? "");
  const [sub, setSub] = useState("");
  const rows = (data ?? [])
    .filter((c) => !status || c.status === status)
    .filter((c) => !sub || (c.subscription?.state ?? "none") === sub)
    .filter((c) => matchesQuery(q, c.name, c.email, c.phone, c.managers.map((m) => m.fullName + " " + m.email).join(" ")));

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <PageHeader title="العيادات" description="كل العيادات المسجلة. الأرقام أعداد فقط بدون أي بيانات طبية." />
      <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto]">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="بحث باسم العيادة أو المدير أو البريد" aria-label="بحث" className="h-11 rounded-xl border border-line bg-surface px-3.5" />
        <Select aria-label="الحالة" value={status} onChange={(e) => setStatus(e.target.value)} placeholder="كل الحالات" options={Object.entries(CLINIC_STATUS_LABEL).map(([v, l]) => ({ value: v, label: l }))} />
        <Select aria-label="الاشتراك" value={sub} onChange={(e) => setSub(e.target.value)} placeholder="كل الاشتراكات" options={Object.entries(SUB_STATE_LABEL).map(([v, l]) => ({ value: v, label: l }))} />
      </div>
      {loading ? (
        <ListSkeleton />
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : rows.length === 0 ? (
        <EmptyState icon={Building2} title="لا توجد عيادات مطابقة" />
      ) : (
        <ResponsiveTable
          rows={rows}
          columns={[
            { key: "n", header: "العيادة", primary: true, cell: (c) => <Link href={`/admin/clinics/${c.id}`} className="font-semibold text-secondary hover:underline" onClick={(e) => e.stopPropagation()}>{c.name || "(بدون اسم)"}</Link> },
            { key: "m", header: "المدير", cell: (c) => (c.managers.length ? c.managers.map((m) => m.fullName || m.email).join("، ") : "—") },
            { key: "r", header: "التسجيل", cell: (c) => formatDate(toDate(c.createdAt)) },
            { key: "d", header: "الدكاترة", cell: (c) => c.doctorsCount },
            { key: "p", header: "المرضى", cell: (c) => c.patients },
            { key: "s", header: "الجلسات", cell: (c) => c.sessions },
            { key: "a", header: "المواعيد", cell: (c) => c.appointments },
            { key: "sub", header: "الاشتراك", cell: (c) => (c.subscription ? <span>{c.subscription.planName}<br /><span className="text-xs text-muted">{formatDate(toDate(c.subscription.startsAt))} ← {formatDate(toDate(c.subscription.endsAt))}</span></span> : "—") },
            { key: "ss", header: "حالة الاشتراك", cell: (c) => { const st = c.subscription?.state ?? "none"; return <Badge tone={st === "active" ? "success" : st === "expired" ? "danger" : "neutral"}>{SUB_STATE_LABEL[st]}</Badge>; } },
            { key: "st", header: "حالة العيادة", cell: (c) => <Badge tone={CLINIC_STATUS_TONE[c.status as ClinicStatus]}>{CLINIC_STATUS_LABEL[c.status as ClinicStatus]}</Badge> },
          ]}
          onRowClick={(c) => router.push(`/admin/clinics/${c.id}`)}
        />
      )}
    </div>
  );
}

export default function AdminClinics() {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <ClinicsList />
    </Suspense>
  );
}

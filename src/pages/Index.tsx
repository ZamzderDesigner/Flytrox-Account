import { useEffect, useState, useMemo, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Plane, Plus, LogOut, Pencil, Trash2, TrendingUp, DollarSign, Receipt, Wallet, FileDown, FileSpreadsheet, Upload } from "lucide-react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { toast } from "sonner";
import BookingForm, { Booking } from "@/components/BookingForm";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

const statusColor = (s: string) => {
  switch (s) {
    case "paid": return "bg-success text-success-foreground";
    case "pending": return "bg-warning text-warning-foreground";
    case "partial": return "bg-accent text-accent-foreground";
    case "cancelled": return "bg-destructive text-destructive-foreground";
    default: return "bg-muted text-muted-foreground";
  }
};

export default function Index() {
  const { user, loading, signOut } = useAuth();
  const navigate = useNavigate();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Booking | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && !user) navigate("/auth");
  }, [user, loading, navigate]);

  const load = async () => {
    const { data, error } = await supabase
      .from("bookings").select("*").order("issued_date", { ascending: false });
    if (error) return toast.error(error.message);
    setBookings(data as Booking[]);
  };

  useEffect(() => { if (user) load(); }, [user]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return bookings.filter(b => {
      const matchQ = !q || b.pax_name.toLowerCase().includes(q) || b.supplier.toLowerCase().includes(q) ||
        b.service.toLowerCase().includes(q) || (b.sector ?? "").toLowerCase().includes(q);
      const matchFrom = !dateFrom || b.issued_date >= dateFrom;
      const matchTo = !dateTo || b.issued_date <= dateTo;
      return matchQ && matchFrom && matchTo;
    });
  }, [bookings, search, dateFrom, dateTo]);

  const stats = useMemo(() => {
    const total = filtered.reduce((s, b) => s + Number(b.amount), 0);
    const net = filtered.reduce((s, b) => s + Number(b.net), 0);
    const profit = filtered.reduce((s, b) => s + Number(b.profit ?? 0), 0);
    const pending = filtered.filter(b => b.payment_status === "pending")
      .reduce((s, b) => s + Number(b.amount), 0);
    return { total, net, profit, pending, count: filtered.length };
  }, [filtered]);

  const handleDelete = async () => {
    if (!deleteId) return;
    const { error } = await supabase.from("bookings").delete().eq("id", deleteId);
    if (error) return toast.error(error.message);
    toast.success("Booking deleted");
    setDeleteId(null);
    load();
  };

  const fmt = (n: number) => n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const exportPDF = () => {
    if (filtered.length === 0) return toast.error("No records to export");
    const doc = new jsPDF({ orientation: "landscape" });
    const today = new Date().toISOString().slice(0, 10);
    doc.setFontSize(16);
    doc.text("Travel Accounts Report", 14, 15);
    doc.setFontSize(10);
    doc.setTextColor(100);
    let sub = `Generated: ${today}`;
    if (dateFrom || dateTo) sub += `  |  Range: ${dateFrom || "…"} to ${dateTo || "…"}`;
    if (search) sub += `  |  Search: "${search}"`;
    doc.text(sub, 14, 21);

    autoTable(doc, {
      startY: 26,
      head: [["Date", "Service", "Supplier", "Pax Name", "Pax #", "Sector", "Amount", "Net", "Profit", "Status"]],
      body: filtered.map(b => [
        b.issued_date, b.service, b.supplier, b.pax_name, b.pax_number ?? "—",
        b.sector ?? "—", fmt(Number(b.amount)), fmt(Number(b.net)),
        fmt(Number(b.profit ?? 0)), b.payment_status,
      ]),
      foot: [["", "", "", "", "", "Totals", fmt(stats.total), fmt(stats.net), fmt(stats.profit), ""]],
      styles: { fontSize: 8, cellPadding: 2 },
      headStyles: { fillColor: [37, 99, 235] },
      footStyles: { fillColor: [241, 245, 249], textColor: 20, fontStyle: "bold" },
      columnStyles: {
        6: { halign: "right" }, 7: { halign: "right" }, 8: { halign: "right" },
      },
    });
    doc.save(`travel-accounts-${today}.pdf`);
    toast.success("PDF exported");
  };

  const csvEscape = (v: any) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };

  const exportCSV = () => {
    if (filtered.length === 0) return toast.error("No records to export");
    const headers = ["issued_date", "service", "supplier", "pax_name", "pax_number", "sector", "amount", "net", "profit", "payment_status"];
    const rows = filtered.map(b => [
      b.issued_date, b.service, b.supplier, b.pax_name, b.pax_number ?? "",
      b.sector ?? "", b.amount, b.net, b.profit ?? 0, b.payment_status,
    ]);
    const csv = [headers, ...rows].map(r => r.map(csvEscape).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `travel-accounts-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("CSV exported");
  };

  const fileInputRef = useRef<HTMLInputElement>(null);

  const parseCSV = (text: string): string[][] => {
    const rows: string[][] = [];
    let row: string[] = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (inQuotes) {
        if (c === '"') {
          if (text[i + 1] === '"') { cur += '"'; i++; } else { inQuotes = false; }
        } else cur += c;
      } else {
        if (c === '"') inQuotes = true;
        else if (c === ",") { row.push(cur); cur = ""; }
        else if (c === "\n" || c === "\r") {
          if (c === "\r" && text[i + 1] === "\n") i++;
          row.push(cur); cur = "";
          if (row.some(v => v !== "")) rows.push(row);
          row = [];
        } else cur += c;
      }
    }
    if (cur !== "" || row.length) { row.push(cur); if (row.some(v => v !== "")) rows.push(row); }
    return rows;
  };

  const handleImportCSV = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !user) return;
    try {
      const text = await file.text();
      const rows = parseCSV(text);
      if (rows.length < 2) return toast.error("CSV is empty");
      const headers = rows[0].map(h => h.trim().toLowerCase());
      const idx = (k: string) => headers.indexOf(k);
      const required = ["issued_date", "service", "supplier", "pax_name", "amount", "net"];
      for (const r of required) if (idx(r) === -1) return toast.error(`Missing column: ${r}`);

      const records = rows.slice(1).map(r => ({
        user_id: user.id,
        issued_date: r[idx("issued_date")]?.trim(),
        service: r[idx("service")]?.trim() || "Other",
        supplier: r[idx("supplier")]?.trim() || "",
        pax_name: r[idx("pax_name")]?.trim() || "",
        pax_number: idx("pax_number") > -1 ? (r[idx("pax_number")]?.trim() || null) : null,
        sector: idx("sector") > -1 ? (r[idx("sector")]?.trim() || null) : null,
        amount: parseFloat(r[idx("amount")]) || 0,
        net: parseFloat(r[idx("net")]) || 0,
        payment_status: idx("payment_status") > -1 ? (r[idx("payment_status")]?.trim() || "pending") : "pending",
      })).filter(r => r.issued_date && r.pax_name);

      if (records.length === 0) return toast.error("No valid rows found");
      const { error } = await supabase.from("bookings").insert(records);
      if (error) return toast.error(error.message);
      toast.success(`Imported ${records.length} booking(s)`);
      load();
    } catch (err: any) {
      toast.error("Failed to import CSV: " + err.message);
    }
  };

  if (loading) return <div className="min-h-screen flex items-center justify-center">Loading...</div>;
  if (!user) return null;

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card sticky top-0 z-10 shadow-sm">
        <div className="container flex items-center justify-between py-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg flex items-center justify-center" style={{ background: "var(--gradient-primary)" }}>
              <Plane className="w-5 h-5 text-primary-foreground" />
            </div>
            <div>
              <h1 className="font-bold text-lg leading-tight">Travel Accounts</h1>
              <p className="text-xs text-muted-foreground">{user.email}</p>
            </div>
          </div>
          <Button variant="ghost" size="sm" onClick={signOut}><LogOut className="w-4 h-4 mr-2" />Sign Out</Button>
        </div>
      </header>

      <main className="container py-6 space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard icon={<Receipt className="w-4 h-4" />} label="Total Sales" value={fmt(stats.total)} />
          <StatCard icon={<DollarSign className="w-4 h-4" />} label="Total Net" value={fmt(stats.net)} />
          <StatCard icon={<TrendingUp className="w-4 h-4" />} label="Total Profit" value={fmt(stats.profit)} accent />
          <StatCard icon={<Wallet className="w-4 h-4" />} label="Pending" value={fmt(stats.pending)} />
        </div>

        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between flex-wrap">
          <div className="flex flex-col sm:flex-row gap-2 flex-1">
            <Input placeholder="Search pax, service, supplier, sector..." value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-xs" />
            <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="max-w-[160px]" title="From date" />
            <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="max-w-[160px]" title="To date" />
            {(dateFrom || dateTo || search) && (
              <Button variant="ghost" size="sm" onClick={() => { setSearch(""); setDateFrom(""); setDateTo(""); }}>Clear</Button>
            )}
          </div>
          <div className="flex gap-2 flex-wrap">
            <input ref={fileInputRef} type="file" accept=".csv,text/csv" onChange={handleImportCSV} className="hidden" />
            <Button variant="outline" onClick={() => fileInputRef.current?.click()} className="gap-2">
              <Upload className="w-4 h-4" /> Import CSV
            </Button>
            <Button variant="outline" onClick={exportCSV} className="gap-2">
              <FileSpreadsheet className="w-4 h-4" /> Export CSV
            </Button>
            <Button variant="outline" onClick={exportPDF} className="gap-2">
              <FileDown className="w-4 h-4" /> Export PDF
            </Button>
            <Button onClick={() => { setEditing(null); setFormOpen(true); }} className="gap-2">
              <Plus className="w-4 h-4" /> New Booking
            </Button>
          </div>
        </div>

        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead>Date</TableHead>
                  <TableHead>Service</TableHead>
                  <TableHead>Supplier</TableHead>
                  <TableHead>Pax Name</TableHead>
                  <TableHead>Pax #</TableHead>
                  <TableHead>Sector</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead className="text-right">Net</TableHead>
                  <TableHead className="text-right">Profit</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 ? (
                  <TableRow><TableCell colSpan={11} className="text-center py-12 text-muted-foreground">
                    No bookings yet. Click "New Booking" to add your first record.
                  </TableCell></TableRow>
                ) : filtered.map(b => (
                  <TableRow key={b.id}>
                    <TableCell className="whitespace-nowrap">{b.issued_date}</TableCell>
                    <TableCell>{b.service}</TableCell>
                    <TableCell>{b.supplier}</TableCell>
                    <TableCell className="font-medium">{b.pax_name}</TableCell>
                    <TableCell>{b.pax_number ?? "—"}</TableCell>
                    <TableCell>{b.sector ?? "—"}</TableCell>
                    <TableCell className="text-right tabular-nums">{fmt(Number(b.amount))}</TableCell>
                    <TableCell className="text-right tabular-nums">{fmt(Number(b.net))}</TableCell>
                    <TableCell className="text-right tabular-nums font-semibold text-accent">{fmt(Number(b.profit ?? 0))}</TableCell>
                    <TableCell><Badge className={statusColor(b.payment_status)}>{b.payment_status}</Badge></TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button size="icon" variant="ghost" onClick={() => { setEditing(b); setFormOpen(true); }}><Pencil className="w-4 h-4" /></Button>
                        <Button size="icon" variant="ghost" onClick={() => setDeleteId(b.id)}><Trash2 className="w-4 h-4 text-destructive" /></Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </Card>
      </main>

      <BookingForm open={formOpen} onOpenChange={setFormOpen} editing={editing} onSaved={load} />

      <AlertDialog open={!!deleteId} onOpenChange={(o) => !o && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this booking?</AlertDialogTitle>
            <AlertDialogDescription>This action cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function StatCard({ icon, label, value, accent }: { icon: React.ReactNode; label: string; value: string; accent?: boolean }) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center gap-2 text-muted-foreground text-xs mb-1">{icon}{label}</div>
        <div className={`text-2xl font-bold tabular-nums ${accent ? "text-accent" : ""}`}>{value}</div>
      </CardContent>
    </Card>
  );
}

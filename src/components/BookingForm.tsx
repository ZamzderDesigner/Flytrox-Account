import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";

export type Booking = {
  id: string;
  service: string;
  issued_date: string;
  supplier: string;
  pax_name: string;
  pax_number: string | null;
  sector: string | null;
  amount: number;
  net: number;
  profit: number | null;
  payment_status: string;
};

const SERVICES = ["Air Ticket", "Hotel", "Visa", "Tour Package", "Other"];
const STATUSES = ["pending", "paid", "partial", "cancelled"];

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  editing?: Booking | null;
  onSaved: () => void;
}

export default function BookingForm({ open, onOpenChange, editing, onSaved }: Props) {
  const { user } = useAuth();
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    service: "Air Ticket",
    issued_date: new Date().toISOString().slice(0, 10),
    supplier: "",
    pax_name: "",
    pax_number: "",
    sector: "",
    amount: "",
    net: "",
    payment_status: "pending",
  });

  useEffect(() => {
    if (editing) {
      setForm({
        service: editing.service,
        issued_date: editing.issued_date,
        supplier: editing.supplier,
        pax_name: editing.pax_name,
        pax_number: editing.pax_number ?? "",
        sector: editing.sector ?? "",
        amount: String(editing.amount),
        net: String(editing.net),
        payment_status: editing.payment_status,
      });
    } else {
      setForm({
        service: "Air Ticket",
        issued_date: new Date().toISOString().slice(0, 10),
        supplier: "", pax_name: "", pax_number: "", sector: "",
        amount: "", net: "", payment_status: "pending",
      });
    }
  }, [editing, open]);

  const profit = (parseFloat(form.amount) || 0) - (parseFloat(form.net) || 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    const payload = {
      user_id: user.id,
      service: form.service,
      issued_date: form.issued_date,
      supplier: form.supplier.trim(),
      pax_name: form.pax_name.trim(),
      pax_number: form.pax_number.trim() || null,
      sector: form.sector.trim() || null,
      amount: parseFloat(form.amount) || 0,
      net: parseFloat(form.net) || 0,
      payment_status: form.payment_status,
    };
    const { error } = editing
      ? await supabase.from("bookings").update(payload).eq("id", editing.id)
      : await supabase.from("bookings").insert(payload);
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success(editing ? "Booking updated" : "Booking added");
    onSaved();
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{editing ? "Edit Booking" : "New Booking"}</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label>Service</Label>
            <Select value={form.service} onValueChange={(v) => setForm({ ...form, service: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{SERVICES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Issued Date</Label>
            <Input type="date" required value={form.issued_date} onChange={(e) => setForm({ ...form, issued_date: e.target.value })} />
          </div>
          <div className="space-y-2">
            <Label>Supplier</Label>
            <Input required maxLength={100} value={form.supplier} onChange={(e) => setForm({ ...form, supplier: e.target.value })} />
          </div>
          <div className="space-y-2">
            <Label>Pax Name</Label>
            <Input required maxLength={100} value={form.pax_name} onChange={(e) => setForm({ ...form, pax_name: e.target.value })} />
          </div>
          <div className="space-y-2">
            <Label>Pax Number</Label>
            <Input maxLength={50} value={form.pax_number} onChange={(e) => setForm({ ...form, pax_number: e.target.value })} />
          </div>
          <div className="space-y-2">
            <Label>Sector</Label>
            <Input maxLength={100} placeholder="e.g. CMB-DXB" value={form.sector} onChange={(e) => setForm({ ...form, sector: e.target.value })} />
          </div>
          <div className="space-y-2">
            <Label>Amount (Sale)</Label>
            <Input type="number" step="0.01" min="0" required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
          </div>
          <div className="space-y-2">
            <Label>Net (Cost)</Label>
            <Input type="number" step="0.01" min="0" required value={form.net} onChange={(e) => setForm({ ...form, net: e.target.value })} />
          </div>
          <div className="space-y-2">
            <Label>Profit (auto)</Label>
            <Input value={profit.toFixed(2)} disabled className="font-semibold" />
          </div>
          <div className="space-y-2">
            <Label>Payment Status</Label>
            <Select value={form.payment_status} onValueChange={(v) => setForm({ ...form, payment_status: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{STATUSES.map(s => <SelectItem key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <DialogFooter className="md:col-span-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving ? "Saving..." : "Save Booking"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

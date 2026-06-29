import React from "react";
import { Plus, Trash2, AlertCircle, CheckCircle2 } from "lucide-react";

const fmt = (n) =>
  (n || 0).toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 });

/**
 * PaymentScheduleEditor — edit milestones for a quote.
 * Props:
 *  - value: [{id, label, percent, due_label, order}]
 *  - onChange(newSchedule)
 *  - salesPrice: number — used to compute amounts and as the dollar source of truth
 */
export default function PaymentScheduleEditor({ value, onChange, salesPrice }) {
  const items = value || [];
  const totalPct = items.reduce((s, m) => s + (parseFloat(m.percent) || 0), 0);
  const totalAmt = items.reduce((s, m) => s + ((parseFloat(m.percent) || 0) / 100) * (salesPrice || 0), 0);
  const balanced = Math.abs(totalPct - 100) < 0.01;

  const updateMilestone = (idx, patch) => {
    onChange(items.map((m, i) => (i === idx ? { ...m, ...patch } : m)));
  };

  const removeMilestone = (idx) => {
    onChange(items.filter((_, i) => i !== idx).map((m, i) => ({ ...m, order: i + 1 })));
  };

  const addMilestone = () => {
    onChange([
      ...items,
      {
        id: `ms-${Date.now()}`,
        label: "New Milestone",
        percent: 0,
        due_label: "",
        order: items.length + 1,
      },
    ]);
  };

  const setAmount = (idx, amount) => {
    if (!salesPrice || salesPrice <= 0) return;
    const pct = Math.round((parseFloat(amount) / salesPrice) * 10000) / 100; // 2dp
    updateMilestone(idx, { percent: pct });
  };

  return (
    <div className="space-y-3" data-testid="payment-schedule-editor">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <div className="text-[10px] uppercase tracking-[0.15em] text-[#57534E] font-bold">
            Payment Schedule
          </div>
          <div className="text-xs text-[#57534E]">
            Define when the customer pays — deposit, progress payments, final.
          </div>
        </div>
        <button
          type="button"
          onClick={addMilestone}
          data-testid="add-milestone-btn"
          className="inline-flex items-center gap-1 text-sm bg-[#F3F0EA] hover:bg-[#E5E0D8] text-[#1C1917] px-3 py-1.5 rounded-md font-medium"
        >
          <Plus size={14} /> Add Milestone
        </button>
      </div>

      <div className="space-y-2">
        {items.length === 0 && (
          <div className="text-sm text-[#57534E] text-center py-4 border border-dashed border-[#E5E0D8] rounded-md">
            No milestones — customer would owe the full sales price upfront.
          </div>
        )}
        {items.map((m, idx) => {
          const pct = parseFloat(m.percent) || 0;
          const amt = (pct / 100) * (salesPrice || 0);
          const isDeposit = idx === 0;
          return (
            <div
              key={m.id || idx}
              className="border border-[#E5E0D8] rounded-md p-3 grid grid-cols-12 gap-2 items-start"
              data-testid={`milestone-${idx}`}
            >
              <div className="col-span-12 md:col-span-4">
                <Label>{isDeposit ? "Deposit Label" : "Label"}</Label>
                <input
                  value={m.label || ""}
                  onChange={(e) => updateMilestone(idx, { label: e.target.value })}
                  data-testid={`milestone-${idx}-label`}
                  className="input"
                />
              </div>
              <div className="col-span-12 md:col-span-4">
                <Label>Due (when)</Label>
                <input
                  value={m.due_label || ""}
                  onChange={(e) => updateMilestone(idx, { due_label: e.target.value })}
                  placeholder="Upon signing / Mid-project / Completion"
                  data-testid={`milestone-${idx}-due`}
                  className="input"
                />
              </div>
              <div className="col-span-5 md:col-span-2">
                <Label>%</Label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.5"
                  value={m.percent ?? 0}
                  onChange={(e) =>
                    updateMilestone(idx, {
                      percent: Math.max(0, Math.min(100, parseFloat(e.target.value) || 0)),
                    })
                  }
                  data-testid={`milestone-${idx}-percent`}
                  className="input tabular"
                />
              </div>
              <div className="col-span-5 md:col-span-2">
                <Label>Amount</Label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={Math.round(amt * 100) / 100}
                  onChange={(e) => setAmount(idx, e.target.value)}
                  data-testid={`milestone-${idx}-amount`}
                  className="input tabular"
                  disabled={!salesPrice}
                />
              </div>
              <div className="col-span-2 md:col-span-12 md:flex md:justify-end">
                <button
                  type="button"
                  onClick={() => removeMilestone(idx)}
                  data-testid={`milestone-${idx}-remove`}
                  className="p-2 text-[#991B1B] hover:bg-[#FDECEC] rounded inline-flex md:items-center"
                  title="Remove milestone"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div
        className={`flex items-center justify-between p-3 rounded-md border ${
          balanced
            ? "bg-[#E8F0E0] border-[#3F6212]/30 text-[#3F6212]"
            : "bg-[#FFF1E5] border-[#B45309]/30 text-[#B45309]"
        }`}
      >
        <div className="flex items-center gap-2 text-sm font-semibold">
          {balanced ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          {balanced
            ? "Schedule balances to 100% of the sales price."
            : `Schedule totals ${totalPct.toFixed(2)}% — should equal 100%.`}
        </div>
        <div className="text-sm font-bold tabular" data-testid="schedule-total">
          {totalPct.toFixed(2)}% / {fmt(totalAmt)}
        </div>
      </div>
    </div>
  );
}

const Label = ({ children }) => (
  <span className="text-[10px] uppercase tracking-[0.15em] text-[#57534E] font-bold block mb-1">
    {children}
  </span>
);

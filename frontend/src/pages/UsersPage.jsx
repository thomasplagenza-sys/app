import React, { useEffect, useState } from "react";
import api, { formatApiErrorDetail } from "../lib/api";
import { useAuth } from "../lib/auth";
import { Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";

const ROLES = [
  { value: "admin", label: "Admin" },
  { value: "manager", label: "Manager" },
  { value: "sales_rep", label: "Sales Rep" },
];

const empty = { name: "", email: "", password: "", role: "sales_rep" };

export default function UsersPage() {
  const { user: current } = useAuth();
  const [users, setUsers] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(empty);

  const load = async () => {
    const r = await api.get("/users");
    setUsers(r.data);
  };
  useEffect(() => {
    load();
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    try {
      await api.post("/users", form);
      toast.success("User created");
      setShowForm(false);
      setForm(empty);
      load();
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail) || "Failed");
    }
  };

  const remove = async (u) => {
    if (u.id === current.id) {
      toast.error("Cannot delete yourself");
      return;
    }
    if (!confirm(`Delete ${u.email}?`)) return;
    await api.delete(`/users/${u.id}`);
    toast.success("Deleted");
    load();
  };

  const changeRole = async (u, role) => {
    await api.patch(`/users/${u.id}`, { role });
    toast.success("Role updated");
    load();
  };

  return (
    <div className="space-y-6" data-testid="users-page">
      <div className="flex items-end justify-between flex-wrap gap-4">
        <div>
          <div className="text-xs uppercase tracking-[0.15em] text-[#57534E] font-bold">Team</div>
          <h1 className="font-heading text-4xl font-extrabold mt-1">Users</h1>
          <p className="text-[#57534E] mt-1">
            Sales reps cap at 10% discount, managers at 20%, admins unlimited.
          </p>
        </div>
        <button
          data-testid="add-user-btn"
          onClick={() => {
            setForm(empty);
            setShowForm(true);
          }}
          className="inline-flex items-center gap-2 bg-[#2B4C3B] hover:bg-[#1F382B] text-white px-5 py-2.5 rounded-md font-medium"
        >
          <Plus size={16} /> Add User
        </button>
      </div>

      <div className="bg-white border border-[#E5E0D8] rounded-md overflow-hidden">
        <table className="w-full text-sm">
          <thead className="text-left text-[#57534E] bg-[#F9F8F6]">
            <tr className="border-b border-[#E5E0D8]">
              <th className="px-6 py-3 font-medium">Name</th>
              <th className="px-6 py-3 font-medium">Email</th>
              <th className="px-6 py-3 font-medium">Role</th>
              <th className="px-6 py-3"></th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-b border-[#E5E0D8] last:border-b-0 hover:bg-[#F9F8F6]">
                <td className="px-6 py-3 font-semibold">{u.name}</td>
                <td className="px-6 py-3 font-mono">{u.email}</td>
                <td className="px-6 py-3">
                  <select
                    value={u.role}
                    onChange={(e) => changeRole(u, e.target.value)}
                    data-testid={`role-select-${u.id}`}
                    className="bg-white border border-[#E5E0D8] rounded-md px-2 py-1 text-sm"
                  >
                    {ROLES.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="px-6 py-3 text-right">
                  <button
                    onClick={() => remove(u)}
                    disabled={u.id === current.id}
                    data-testid={`delete-user-${u.id}`}
                    className="p-2 text-[#991B1B] hover:bg-[#FDECEC] rounded disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <Trash2 size={14} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showForm && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={() => setShowForm(false)}>
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={submit}
            data-testid="user-form"
            className="bg-white rounded-md w-full max-w-md p-6 shadow-lg"
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-heading text-xl font-bold">Add User</h3>
              <button type="button" onClick={() => setShowForm(false)} className="p-1 hover:bg-[#F3F0EA] rounded">
                <X size={18} />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <Label>Name *</Label>
                <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="input" data-testid="new-user-name" />
              </div>
              <div>
                <Label>Email *</Label>
                <input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="input" data-testid="new-user-email" />
              </div>
              <div>
                <Label>Password *</Label>
                <input required type="text" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="input" data-testid="new-user-password" />
              </div>
              <div>
                <Label>Role *</Label>
                <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className="input" data-testid="new-user-role">
                  {ROLES.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-6">
              <button type="button" onClick={() => setShowForm(false)} className="bg-[#F3F0EA] hover:bg-[#E5E0D8] px-4 py-2 rounded-md font-medium">
                Cancel
              </button>
              <button data-testid="user-save-btn" type="submit" className="bg-[#2B4C3B] hover:bg-[#1F382B] text-white px-4 py-2 rounded-md font-medium">
                Create
              </button>
            </div>
          </form>
        </div>
      )}

      <style>{`.input{background:#fff;border:1px solid var(--border);border-radius:6px;padding:8px 10px;width:100%;font-size:14px}.input:focus{outline:none;box-shadow:0 0 0 2px rgba(43,76,59,.2);border-color:transparent}`}</style>
    </div>
  );
}

const Label = ({ children }) => (
  <span className="text-[10px] uppercase tracking-[0.15em] text-[#57534E] font-bold block mb-1">
    {children}
  </span>
);

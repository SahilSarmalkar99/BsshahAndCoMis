
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  Check,
  ChevronDown,
  KeyRound,
  Plus,
  Search,
  ShieldCheck,
  UserRound,
  X,
  Trash2,
  Power,
} from "lucide-react";

import api from "../services/api";
import { MODULES, ACTIONS } from "../utils/modules";

const emptyForm = {
  name: "",
  email: "",
  password: "",
  permissions: [],
};

export default function Employees() {
  const [users, setUsers] = useState([]);
  const [catalog, setCatalog] = useState(MODULES);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");

  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);

  const [saving, setSaving] = useState(false);
  const [busyUserId, setBusyUserId] = useState(null);
  const [error, setError] = useState("");

  // LOAD EMPLOYEES AND PERMISSION CATALOG
  const load = async () => {
    setLoading(true);
    setError("");

    try {
      const [usersRes, catalogRes] = await Promise.all([
        api.get("/auth/users"),
        api.get("/auth/permissions/catalog"),
      ]);

      setUsers(usersRes.data.data || []);
      setCatalog(catalogRes.data.modules || MODULES);
    } catch (e) {
      setError(
        e.response?.data?.message ||
        "Unable to load employees."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  // PREVENT BACKGROUND SCROLL WHEN MODAL IS OPEN
  useEffect(() => {
    if (!modal) return;

    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previous;
    };
  }, [modal]);

  // SEARCH EMPLOYEES
  const filtered = useMemo(
    () =>
      users.filter((u) =>
        `${u.name} ${u.email}`
          .toLowerCase()
          .includes(query.toLowerCase())
      ),
    [users, query]
  );

  // CHECK PERMISSION
  const selected = (module, action) =>
    Boolean(
      form.permissions
        .find((p) => p.module === module)
        ?.actions.includes(action)
    );

  // TOGGLE PERMISSION CHECKBOX
  const toggle = (module, action, checked) => {
    setForm((current) => {
      const map = new Map(
        current.permissions.map((p) => [
          p.module,
          [...p.actions],
        ])
      );

      const actions = map.get(module) || [];

      const next = checked
        ? [...new Set([...actions, action])]
        : actions.filter((a) => a !== action);

      if (next.length) {
        map.set(module, next);
      } else {
        map.delete(module);
      }

      return {
        ...current,
        permissions: [...map.entries()].map(
          ([key, values]) => ({
            module: key,
            actions: values,
          })
        ),
      };
    });
  };

  // OPEN CREATE MODAL
  const openCreate = () => {
    setEditing(null);
    setForm({ ...emptyForm, permissions: [] });
    setError("");
    setModal(true);
  };

  // OPEN EDIT MODAL
  const openEdit = (user) => {
    setEditing(user);

    setForm({
      name: user.name,
      email: user.email,
      password: "",
      permissions: user.permissions || [],
    });

    setError("");
    setModal(true);
  };

  // CREATE / UPDATE EMPLOYEE
  const save = async (e) => {
    e.preventDefault();

    setError("");
    setSaving(true);

    try {
      if (editing) {
        // UPDATE SECTION PERMISSIONS
        await api.patch(
          `/auth/users/${editing.id}/permissions`,
          {
            permissions: form.permissions,
          }
        );

        // UPDATE EMPLOYEE DETAILS
        await api.patch(
          `/auth/users/${editing.id}`,
          {
            name: form.name.trim(),
            email: form.email.trim(),
            ...(form.password
              ? { password: form.password }
              : {}),
          }
        );
      } else {
        // CREATE NEW EMPLOYEE
        await api.post("/auth/users", form);
      }

      setModal(false);
      setForm({ ...emptyForm, permissions: [] });

      await load();
    } catch (e) {
      setError(
        e.response?.data?.message ||
        "Could not save employee."
      );
    } finally {
      setSaving(false);
    }
  };

  // ENABLE / DISABLE EMPLOYEE ACCOUNT
  const toggleActive = async (user) => {
    if (user.role === "ADMIN") return;

    setError("");
    setBusyUserId(user.id);

    try {
      await api.patch(
        `/auth/users/${user.id}`,
        {
          isActive: !user.isActive,
        }
      );

      await load();
    } catch (e) {
      setError(
        e.response?.data?.message ||
        "Could not update account."
      );
    } finally {
      setBusyUserId(null);
    }
  };

  // DELETE EMPLOYEE LOGIN ACCOUNT ONLY
  const removeEmployee = async (user) => {
    if (user.role === "ADMIN") return;

    const confirmed = window.confirm(
      `Delete login account for ${user.name}?\n\n` +
      `This will permanently remove their login access and permissions.\n\n` +
      `The following data will NOT be deleted:\n` +
      `• Employee master record\n` +
      `• Assignments and transactions\n` +
      `• Attendance and timesheets\n` +
      `• Leave and overtime records\n` +
      `• Existing MIS history\n\n` +
      `This action cannot be undone.`
    );

    if (!confirmed) return;

    setError("");
    setBusyUserId(user.id);

    try {
      await api.delete(`/auth/users/${user.id}`);

      await load();
    } catch (e) {
      setError(
        e.response?.data?.message ||
        "Could not delete employee account."
      );
    } finally {
      setBusyUserId(null);
    }
  };

  // GROUP PERMISSIONS
  const grouped = catalog.reduce((acc, m) => {
    (acc[m.group] ||= []).push(m);
    return acc;
  }, {});

  return (
    <div className="page-enter">

      {/* PAGE HEADER */}
      <div className="page-heading">
        <div>
          <div className="eyebrow dark">
            <span /> ADMINISTRATION
          </div>

          <h1>Employee access</h1>

          <p>
            Create employee accounts and assign
            section-wise permissions.
          </p>
        </div>

        <button
          className="primary-button"
          onClick={openCreate}
        >
          <Plus size={17} />
          Add employee
        </button>
      </div>

      {/* PERMISSION EXPLANATION */}
      <div className="permission-explainer">
        <div className="banner-icon">
          <KeyRound size={20} />
        </div>

        <div>
          <strong>
            Access is controlled by section and action
          </strong>

          <p>
            Employees only see headings where they have
            Read access. Create, Update and Delete
            permissions control the available operations
            and are also enforced by the backend.
          </p>
        </div>
      </div>

      {/* SEARCH TOOLBAR */}
      <div className="table-toolbar">
        <div className="search-box">
          <Search size={17} />

          <input
            placeholder="Search employees…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <span className="count-label">
          {filtered.length} EMPLOYEES
        </span>
      </div>

      {error && !modal && (
        <div className="error-message">
          {error}
        </div>
      )}

      {/* EMPLOYEE TABLE */}
      <div className="data-table-wrap">
        <table className="data-table">

          <thead>
            <tr>
              <th>EMPLOYEE</th>
              <th>ROLE</th>
              <th>ACCESS SECTIONS</th>
              <th>STATUS</th>
              <th className="align-right">ACTIONS</th>
            </tr>
          </thead>

          <tbody>

            {loading ? (
              <tr>
                <td colSpan="5" className="table-empty">
                  Loading employees…
                </td>
              </tr>
            ) : (
              filtered.map((u) => (
                <tr key={u.id}>

                  {/* EMPLOYEE DETAILS */}
                  <td>
                    <div className="person-cell">
                      <div className="avatar small">
                        {u.name?.slice(0, 1).toUpperCase()}
                      </div>

                      <div>
                        <strong>{u.name}</strong>
                        <span>{u.email}</span>
                      </div>
                    </div>
                  </td>

                  {/* ROLE */}
                  <td>
                    <span
                      className={`role-tag ${
                        u.role === "ADMIN" ? "admin" : ""
                      }`}
                    >
                      {u.role}
                    </span>
                  </td>

                  {/* ACCESS SECTIONS */}
                  <td>
                    {u.role === "ADMIN"
                      ? "All sections"
                      : `${
                          (u.permissions || []).filter(
                            (p) => p.actions.includes("read")
                          ).length
                        } sections`}
                  </td>

                  {/* STATUS */}
                  <td>
                    <span
                      className={`status-tag ${
                        u.isActive ? "active" : "inactive"
                      }`}
                    >
                      <i />
                      {u.isActive ? "Active" : "Disabled"}
                    </span>
                  </td>

                  {/* ACTIONS */}
                  <td className="align-right">

                    {u.role !== "ADMIN" ? (
                      <div className="row-actions">

                        {/* MANAGE ACCESS */}
                        <button
                          className="text-button"
                          onClick={() => openEdit(u)}
                          disabled={busyUserId === u.id}
                        >
                          Manage access
                        </button>

                        {/* ENABLE / DISABLE */}
                        <button
                          className="subtle-button"
                          onClick={() => toggleActive(u)}
                          disabled={busyUserId === u.id}
                          title={
                            u.isActive
                              ? "Disable employee account"
                              : "Enable employee account"
                          }
                        >
                          <Power size={13} />

                          {u.isActive ? "Disable" : "Enable"}
                        </button>

                        {/* DELETE */}
                        <button
                          className="subtle-button danger-hover"
                          onClick={() => removeEmployee(u)}
                          disabled={busyUserId === u.id}
                          title="Delete login account only"
                        >
                          <Trash2 size={13} />
                          Delete
                        </button>

                      </div>
                    ) : (
                      <span className="role-tag admin">
                        <ShieldCheck size={13} />
                        Protected
                      </span>
                    )}

                  </td>
                </tr>
              ))
            )}

            {!loading && !filtered.length && (
              <tr>
                <td colSpan="5" className="table-empty">
                  No employees found.
                </td>
              </tr>
            )}

          </tbody>
        </table>
      </div>

      {/* CREATE / EDIT EMPLOYEE MODAL */}
      {modal &&
        createPortal(
          <div
            className="modal-backdrop permission-backdrop"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) {
                setModal(false);
              }
            }}
          >
            <div className="permission-modal">

              {/* MODAL HEADER */}
              <div className="modal-header">
                <div>
                  <div className="form-kicker">
                    {editing
                      ? "EMPLOYEE SETTINGS"
                      : "NEW ACCOUNT"}
                  </div>

                  <h2>
                    {editing
                      ? "Manage employee access"
                      : "Create employee"}
                  </h2>

                  <p>
                    Choose the exact sections and actions
                    this employee needs.
                  </p>
                </div>

                <button
                  className="icon-button"
                  onClick={() => setModal(false)}
                >
                  <X size={19} />
                </button>
              </div>

              <form onSubmit={save}>

                {/* EMPLOYEE FORM FIELDS */}
                <div className="form-grid">

                  <div className="form-field">
                    <label>Full name</label>

                    <input
                      value={form.name}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          name: e.target.value,
                        })
                      }
                      required
                      placeholder="Employee name"
                    />
                  </div>

                  <div className="form-field">
                    <label>Email address</label>

                    <input
                      type="email"
                      value={form.email}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          email: e.target.value,
                        })
                      }
                      required
                      placeholder="employee@company.com"
                    />
                  </div>

                  <div className="form-field full">
                    <label>
                      {editing
                        ? "Reset password (optional)"
                        : "Temporary password"}
                    </label>

                    <input
                      type="password"
                      value={form.password}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          password: e.target.value,
                        })
                      }
                      minLength="8"
                      required={!editing}
                      placeholder="At least 8 characters"
                    />
                  </div>

                </div>

                {/* PERMISSION TITLE */}
                <div className="permission-title">
                  <div>
                    <strong>Section permissions</strong>

                    <span>
                      Read access makes the section visible
                      in the employee menu.
                    </span>
                  </div>

                  <span className="count-label">
                    {form.permissions.length} SELECTED
                  </span>
                </div>

                {/* ORIGINAL PERMISSION CHECKBOX UI - PRESERVED */}
                <div className="permission-groups">

                  {Object.entries(grouped).map(
                    ([group, modules]) => (
                      <div
                        className="permission-group"
                        key={group}
                      >

                        <div className="permission-group-title">
                          {group}
                        </div>

                        {modules.map((m) => (
                          <div
                            className="permission-module"
                            key={m.key}
                          >

                            <div className="permission-module-name">
                              {m.label}
                            </div>

                            <div className="permission-actions">

                              {ACTIONS.map((action) => (
                                <label
                                  className="permission-check"
                                  key={action}
                                >

                                  {/* ORIGINAL CHECKBOX */}
                                  <input
                                    type="checkbox"
                                    checked={selected(
                                      m.key,
                                      action
                                    )}
                                    onChange={(e) =>
                                      toggle(
                                        m.key,
                                        action,
                                        e.target.checked
                                      )
                                    }
                                  />

                                  <span>{action}</span>

                                </label>
                              ))}

                            </div>
                          </div>
                        ))}

                      </div>
                    )
                  )}

                </div>

                {/* MODAL ERROR */}
                {error && (
                  <div className="error-message">
                    {error}
                  </div>
                )}

                {/* MODAL FOOTER */}
                <div className="modal-footer">

                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => setModal(false)}
                  >
                    Cancel
                  </button>

                  <button
                    className="primary-button"
                    disabled={saving}
                  >
                    {saving
                      ? "Saving…"
                      : editing
                        ? "Save permissions"
                        : "Create employee"}
                  </button>

                </div>

              </form>
            </div>
          </div>,
          document.body
        )}

    </div>
  );
}

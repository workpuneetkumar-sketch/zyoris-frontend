"use client";

import React, { useEffect, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import type { DialogField, FormValues } from "@/lib/utils/taxHelpers";

export interface DialogSpec {
  title: string;
  description?: string;
  submitLabel: string;
  fields: DialogField[];
  /** Throw to keep the dialog open with the message. */
  submit: (values: FormValues) => Promise<void>;
}

const INPUT = "w-full px-3 py-2 rounded-xl border border-gray-200 bg-white";

/** A modal form described by its fields. */
export function FormDialog({ spec, onClose }: { spec: DialogSpec | null; onClose: () => void }) {
  const [values, setValues] = useState<FormValues>({});
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setValues(Object.fromEntries((spec?.fields ?? []).map((f) => [f.name, f.value ?? ""])));
    setError("");
  }, [spec]);

  if (!spec) return null;
  const set = (name: string, value: string) => setValues((prev) => ({ ...prev, [name]: value }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      await spec.submit(values);
      onClose();
    } catch (err: any) {
      setError(err?.message || "The request failed.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={() => !saving && onClose()}
      title={spec.title}
      description={spec.description}
      className="bg-white max-w-md"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="form-dialog"
            disabled={saving}
            className="px-4 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-xl disabled:opacity-50"
          >
            {saving ? "Saving…" : spec.submitLabel}
          </button>
        </>
      }
    >
      <form id="form-dialog" onSubmit={handleSubmit} className="space-y-3 text-xs">
        {spec.fields.map((f) => {
          const common = {
            id: `fd-${f.name}`,
            required: f.required,
            value: values[f.name] ?? "",
            onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => set(f.name, e.target.value),
            className: INPUT,
          };
          return (
            <div key={f.name}>
              <label htmlFor={common.id} className="block font-semibold text-gray-700 mb-1">
                {f.label}
                {f.required && " *"}
              </label>
              {f.type === "select" ? (
                <select {...common}>
                  <option value="">Select…</option>
                  {(f.options ?? []).map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              ) : f.type === "textarea" ? (
                <textarea rows={3} {...common} />
              ) : f.type === "file" ? (
                <input
                  id={common.id}
                  type="file"
                  accept=".csv,text/csv"
                  required={f.required}
                  className={INPUT}
                  onChange={async (e) => set(f.name, (await e.target.files?.[0]?.text()) ?? "")}
                />
              ) : (
                <input type={f.type ?? "text"} {...(f.type === "number" ? { min: 0, step: "any" } : {})} {...common} />
              )}
              {f.hint && <p className="text-[10px] text-gray-500 mt-1">{f.hint}</p>}
            </div>
          );
        })}
        {error && (
          <p role="alert" className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700">
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}

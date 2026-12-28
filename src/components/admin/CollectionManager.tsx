"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

export interface AdminCollection {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  bannerImage: string | null;
  sortOrder: number;
  isVisible: boolean;
  products: number;
}

const BLANK = { id: "", name: "", description: "", bannerImage: "", sortOrder: "0", isVisible: true };

/** The categories shown in the menu, on the home page and under /collections. */
export function CollectionManager({ collections }: { collections: AdminCollection[] }) {
  const router = useRouter();
  const [form, setForm] = useState<typeof BLANK | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const call = async (url: string, init: RequestInit) => {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(url, init);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error ?? "Something went wrong. Please try again.");
        return null;
      }
      return json;
    } catch {
      setError("Could not reach the server. Please try again.");
      return null;
    } finally {
      setBusy(false);
    }
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    const ok = await call(`/api/admin/collections${form.id ? `/${form.id}` : ""}`, {
      method: form.id ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: form.name,
        description: form.description.trim() || null,
        bannerImage: form.bannerImage.trim() || null,
        sortOrder: parseInt(form.sortOrder, 10) || 0,
        isVisible: form.isVisible,
      }),
    });
    if (ok) {
      setForm(null);
      router.refresh();
    }
  };

  const remove = async (collection: AdminCollection) => {
    if (!window.confirm(`Delete ${collection.name}? This cannot be undone.`)) return;
    if (await call(`/api/admin/collections/${collection.id}`, { method: "DELETE" })) router.refresh();
  };

  const upload = async (file: File | undefined) => {
    if (!file) return;
    const body = new FormData();
    body.append("file", file);
    body.append("kind", "image");
    const json = await call("/api/admin/upload", { method: "POST", body });
    if (json) setForm((f) => f && { ...f, bannerImage: json.url });
  };

  return (
    <div className="space-y-6">
      {form ? (
        <form onSubmit={save} className="max-w-xl space-y-4 border border-[#e0e0e0] bg-white p-6">
          <Input
            label="Name"
            required
            maxLength={80}
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
          <Input
            label="Description"
            maxLength={600}
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />
          <Input
            label="Banner image"
            type="file"
            accept="image/*"
            onChange={(e) => void upload(e.target.files?.[0])}
          />
          {form.bannerImage && (
            <p className="truncate text-[11px] font-sans text-[#888888]">
              {form.bannerImage}{" "}
              <button
                type="button"
                className="underline"
                onClick={() => setForm({ ...form, bannerImage: "" })}
              >
                Remove
              </button>
            </p>
          )}
          <Input
            label="Position (lowest first)"
            type="number"
            min={0}
            max={999}
            value={form.sortOrder}
            onChange={(e) => setForm({ ...form, sortOrder: e.target.value })}
          />
          <label className="flex items-center gap-2 text-[12px] font-sans text-black">
            <input
              type="checkbox"
              className="accent-black"
              checked={form.isVisible}
              onChange={(e) => setForm({ ...form, isVisible: e.target.checked })}
            />
            Show on the website
          </label>
          <div className="flex gap-3">
            <Button type="submit" size="sm" loading={busy}>
              {form.id ? "Save" : "Create collection"}
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => setForm(null)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <Button size="sm" onClick={() => setForm(BLANK)}>
          New collection
        </Button>
      )}

      {error && (
        <p role="alert" className="text-[12px] font-sans text-brand-wine">
          {error}
        </p>
      )}

      <div className="divide-y divide-[#f2f2f2] border border-[#e0e0e0] bg-white">
        {collections.map((c) => (
          <div key={c.id} className="flex flex-wrap items-center justify-between gap-4 p-4">
            <div className="min-w-0">
              <p className="text-[13px] font-sans font-medium text-black">
                {c.name} {!c.isVisible && <Badge variant="outline">Hidden</Badge>}
              </p>
              <p className="text-[11px] font-sans text-[#888888]">
                /collections/{c.slug} · {c.products} piece{c.products === 1 ? "" : "s"}
              </p>
            </div>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  setForm({
                    id: c.id,
                    name: c.name,
                    description: c.description ?? "",
                    bannerImage: c.bannerImage ?? "",
                    sortOrder: String(c.sortOrder),
                    isVisible: c.isVisible,
                  })
                }
              >
                Edit
              </Button>
              {c.products === 0 && (
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => remove(c)}>
                  Delete
                </Button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

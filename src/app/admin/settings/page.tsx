import { readStoreConfig } from "@/lib/settings";
import { StoreSettingsForm } from "@/components/admin/StoreSettingsForm";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";

export default async function AdminSettingsPage() {
  // Throws rather than show defaults, which one click on Save would make real.
  const settings = await readStoreConfig();

  return (
    <div className="p-4 sm:p-8">
      <AdminPageHeader
        kicker="Store"
        title="Tax, shipping & cash"
        description="Applies to every new quote. Past orders keep the figures they were placed with."
      />

      <StoreSettingsForm initial={settings} />
    </div>
  );
}

import { getStoreConfig } from "@/lib/settings";
import { StoreSettingsForm } from "@/components/admin/StoreSettingsForm";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";

export default async function AdminSettingsPage() {
  const settings = await getStoreConfig();

  return (
    <div className="p-4 sm:p-8">
      <AdminPageHeader
        kicker="Store"
        title="Tax & shipping"
        description="Applies to every new quote. Past orders keep the figures they were placed with."
      />

      <StoreSettingsForm initial={settings} />
    </div>
  );
}

import { GuestList } from "@/components/admin/GuestList";
import { PageHeader } from "@/components/ui/PageHeader";

export default function AdminGuests() {
  return (
    <section className="space-y-6">
      <PageHeader title="Guests" />
      <GuestList />
    </section>
  );
}

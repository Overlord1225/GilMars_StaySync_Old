import {
  Fragment,
  useCallback,
  useEffect,
  useState,
  type FormEvent,
} from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Checkbox } from "@/components/ui/Checkbox";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Input";
import { PageHeader } from "@/components/ui/PageHeader";
import { Skeleton } from "@/components/ui/Skeleton";
import { Textarea } from "@/components/ui/Textarea";
import { useToast } from "@/components/ui/useToast";
import {
  deleteStorageObjects,
  getAllUnits,
  getUnitStayInfo,
  saveUnit,
  saveUnitStayInfo,
} from "@/lib/db";
import { formatCurrency } from "@/lib/format";
import { supabase } from "@/lib/supabase";
import type { Unit } from "@/lib/types";
import { X } from "lucide-react";

const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
const PHOTO_BUCKET = "unit-images";

function photoObjectPath(publicUrl: string): string | null {
  return publicUrl.split(`/${PHOTO_BUCKET}/`)[1] ?? null;
}

type UnitForm = {
  id?: string;
  name: string;
  description: string;
  capacity: string;
  price: string;
  price3: string;
  price4: string;
  extraFee: string;
  dayPrice: string;
  dayPrice3: string;
  dayPrice4: string;
  dayExtraFee: string;
  amenities: string;
  active: boolean;
  imageUrls: string[];
  /** null until loaded, so a failed load never overwrites saved details. */
  stayInfo: string | null;
};
export default function AdminUnits() {
  const { showToast } = useToast();
  const [units, setUnits] = useState<Unit[]>([]);
  const [form, setForm] = useState<UnitForm | null>(null);
  const [photos, setPhotos] = useState<File[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [deleteTarget, setDeleteTarget] = useState<Unit | null>(null);
  const [photoToRemove, setPhotoToRemove] = useState<string | null>(null);
  // Photos taken off the form; their files are deleted only after Save succeeds.
  const [removedPhotos, setRemovedPhotos] = useState<string[]>([]);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    try {
      setUnits(await getAllUnits());
      setError("");
    } catch {
      setError("We could not load units. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load, reload]);

  // The form renders above the list, so move focus into it when it opens.
  const [formOpenCount, setFormOpenCount] = useState(0);
  useEffect(() => {
    if (formOpenCount > 0) document.getElementById("unit-name")?.focus();
  }, [formOpenCount]);

  function add() {
    setFormOpenCount((count) => count + 1);
    setPhotos([]);
    setRemovedPhotos([]);
    setError("");
    setForm({
      name: "",
      description: "",
      capacity: "",
      price: "",
      price3: "",
      price4: "",
      extraFee: "",
      dayPrice: "",
      dayPrice3: "",
      dayPrice4: "",
      dayExtraFee: "",
      amenities: "",
      active: true,
      imageUrls: [],
      stayInfo: "",
    });
  }

  function edit(unit: Unit) {
    setFormOpenCount((count) => count + 1);
    setPhotos([]);
    setRemovedPhotos([]);
    setForm({
      id: unit.id,
      name: unit.name,
      description: unit.description ?? "",
      capacity: String(unit.capacity),
      price: String(unit.price_per_night),
      price3: unit.price_3_guests?.toString() ?? "",
      price4: unit.price_4_guests?.toString() ?? "",
      extraFee: unit.extra_guest_fee?.toString() ?? "",
      dayPrice: unit.day_tour_price?.toString() ?? "",
      dayPrice3: unit.day_tour_price_3_guests?.toString() ?? "",
      dayPrice4: unit.day_tour_price_4_guests?.toString() ?? "",
      dayExtraFee: unit.day_tour_extra_guest_fee?.toString() ?? "",
      amenities: unit.amenities.join(", "),
      active: unit.is_active,
      imageUrls: unit.image_urls,
      stayInfo: null,
    });
    getUnitStayInfo()
      .then((all) =>
        setForm((current) =>
          current?.id === unit.id
            ? { ...current, stayInfo: all.get(unit.id) ?? "" }
            : current,
        ),
      )
      .catch(() => {
        // Stays null: the field is disabled and saving leaves the details alone.
      });
  }

  async function deleteUnit(unit: Unit): Promise<void> {
    setDeleting(true);
    try {
      // Delete the row first: if it is blocked (reservations), keep the photos.
      const { error: deleteError } = await supabase
        .from("units")
        .delete()
        .eq("id", unit.id);
      if (deleteError) {
        showToast(
          "We couldn’t delete this stay. If it has reservations, turn off “Accepting requests” instead.",
          "error",
        );
        return;
      }
      // Best effort: the stay is already deleted.
      await deleteStorageObjects(
        PHOTO_BUCKET,
        unit.image_urls.flatMap((url) => photoObjectPath(url) ?? []),
      ).catch(() => undefined);
      showToast("Stay deleted.", "success");
      setReload((value) => value + 1);
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form || saving) return;
    setSaving(true);
    setError("");
    const uploadedPaths: string[] = [];
    try {
      const imageUrls = [...form.imageUrls];
      if (
        photos.some(
          (file) =>
            !PHOTO_TYPES.includes(file.type) || file.size > PHOTO_MAX_BYTES,
        )
      ) {
        throw new Error("Photos must be JPEG, PNG or WebP images under 5 MB.");
      }
      for (const photo of photos) {
        const objectPath = `${crypto.randomUUID()}-${photo.name.replace(/[^a-zA-Z0-9._-]/g, "-")}`;
        const { error: uploadError } = await supabase.storage
          .from("unit-images")
          .upload(objectPath, photo, { upsert: false });
        if (uploadError) throw uploadError;
        uploadedPaths.push(objectPath);
        const { data } = supabase.storage
          .from("unit-images")
          .getPublicUrl(objectPath);
        imageUrls.push(data.publicUrl);
      }
      const unitId = await saveUnit({
        ...(form.id ? { id: form.id } : {}),
        name: form.name.trim(),
        description: form.description.trim() || null,
        capacity: Number(form.capacity),
        price_per_night: Number(form.price),
        price_3_guests: form.price3 === "" ? null : Number(form.price3),
        price_4_guests: form.price4 === "" ? null : Number(form.price4),
        extra_guest_fee: form.extraFee === "" ? null : Number(form.extraFee),
        day_tour_price: form.dayPrice === "" ? null : Number(form.dayPrice),
        day_tour_price_3_guests:
          form.dayPrice === "" || form.dayPrice3 === ""
            ? null
            : Number(form.dayPrice3),
        day_tour_price_4_guests:
          form.dayPrice === "" || form.dayPrice4 === ""
            ? null
            : Number(form.dayPrice4),
        day_tour_extra_guest_fee:
          form.dayPrice === "" || form.dayExtraFee === ""
            ? null
            : Number(form.dayExtraFee),
        amenities: form.amenities
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean),
        image_urls: imageUrls,
        is_active: form.active,
      });
      // Remember the new row, so a retry updates it instead of adding another.
      setForm({ ...form, id: unitId, imageUrls });
      setPhotos([]);
      uploadedPaths.length = 0;
      if (form.stayInfo !== null) {
        await saveUnitStayInfo(unitId, form.stayInfo);
      }
      // The saved stay no longer points at these files, so they can go now.
      await deleteStorageObjects(
        PHOTO_BUCKET,
        removedPhotos.flatMap((url) => photoObjectPath(url) ?? []),
      ).catch(() => undefined);
      setForm(null);
      showToast("Stay details saved.", "success");
      setReload((value) => value + 1);
    } catch {
      // Do not leave this attempt's uploads behind in the bucket.
      await deleteStorageObjects(PHOTO_BUCKET, uploadedPaths).catch(
        () => undefined,
      );
      setError(
        "Stay details could not be saved. Check the fields and photo permissions, then try again.",
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading)
    return (
      <div className="space-y-5">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-40 w-full rounded-card" />
      </div>
    );
  if (error && !form && !units.length)
    return (
      <EmptyState
        title="Units did not load"
        description={error}
        action={
          <Button
            variant="outline"
            onClick={() => setReload((value) => value + 1)}
          >
            Try again
          </Button>
        }
      />
    );

  return (
    <section className="space-y-6">
      <PageHeader
        title="Manage stays"
        actions={<Button onClick={add}>Add unit</Button>}
      />
      {error && (
        <p
          role="alert"
          className="rounded-control bg-danger-50 p-3 text-sm text-danger-700"
        >
          {error}
        </p>
      )}
      {form && (
        <Card>
          <form
            onSubmit={(event) => void submit(event)}
            className="grid gap-4 sm:grid-cols-2"
          >
            <h2 className="mt-2 border-b border-rule pb-1 font-heading text-lg text-brand-dark sm:col-span-2">
              Basics
            </h2>
            <Input
              id="unit-name"
              label="Name"
              required
              value={form.name}
              onChange={(event) =>
                setForm({ ...form, name: event.target.value })
              }
            />
            <Input
              id="unit-capacity"
              label="Capacity"
              type="number"
              min="1"
              required
              value={form.capacity}
              onChange={(event) =>
                setForm({ ...form, capacity: event.target.value })
              }
            />
            <h2 className="mt-2 border-b border-rule pb-1 font-heading text-lg text-brand-dark sm:col-span-2">
              Overnight rates
            </h2>
            <Input
              id="unit-price"
              label="Price per night, 1-2 guests (PHP)"
              type="number"
              min="0.01"
              step="0.01"
              required
              value={form.price}
              onChange={(event) =>
                setForm({ ...form, price: event.target.value })
              }
            />
            {(
              [
                [
                  "unit-price3",
                  "Price per night, 3 guests (PHP, optional)",
                  "price3",
                ],
                [
                  "unit-price4",
                  "Price per night, 4 guests (PHP, optional)",
                  "price4",
                ],
                [
                  "unit-extra-fee",
                  "Fee per guest beyond 4 (PHP, optional)",
                  "extraFee",
                ],
                [
                  "unit-day-price",
                  "Day tour price, 1-2 guests (PHP, leave empty if not offered)",
                  "dayPrice",
                ],
                [
                  "unit-day-price3",
                  "Day tour price, 3 guests (PHP, optional)",
                  "dayPrice3",
                ],
                [
                  "unit-day-price4",
                  "Day tour price, 4 guests (PHP, optional)",
                  "dayPrice4",
                ],
                [
                  "unit-day-extra-fee",
                  "Day tour fee per guest beyond 4 (PHP, optional)",
                  "dayExtraFee",
                ],
              ] as const
            ).map(([id, label, key]) => (
              <Fragment key={id}>
                {key === "dayPrice" && (
                  <h2 className="mt-2 border-b border-rule pb-1 font-heading text-lg text-brand-dark sm:col-span-2">
                    Day tour rates
                  </h2>
                )}
                <Input
                  id={id}
                  label={label}
                  type="number"
                  min="0"
                  step="0.01"
                  value={form[key]}
                  onChange={(event) =>
                    setForm({ ...form, [key]: event.target.value })
                  }
                />
              </Fragment>
            ))}
            <h2 className="mt-2 border-b border-rule pb-1 font-heading text-lg text-brand-dark sm:col-span-2">
              Details
            </h2>
            <div className="sm:col-span-2">
              <Input
                id="unit-amenities"
                label="Amenities (comma separated)"
                value={form.amenities}
                onChange={(event) =>
                  setForm({ ...form, amenities: event.target.value })
                }
              />
            </div>
            <div className="sm:col-span-2">
              <Textarea
                id="unit-description"
                label="Description"
                value={form.description}
                onChange={(event) =>
                  setForm({ ...form, description: event.target.value })
                }
              />
            </div>
            <h2 className="mt-2 border-b border-rule pb-1 font-heading text-lg text-brand-dark sm:col-span-2">
              Check-in instructions
            </h2>
            <div className="sm:col-span-2">
              <Textarea
                id="unit-stay-info"
                label="Check-in instructions (private)"
                hint="Directions, gate or door codes and Wi-Fi. Guests see this only after their booking is confirmed."
                maxLength={3000}
                disabled={form.stayInfo === null}
                value={form.stayInfo ?? ""}
                onChange={(event) =>
                  setForm({ ...form, stayInfo: event.target.value })
                }
              />
            </div>
            <h2 className="mt-2 border-b border-rule pb-1 font-heading text-lg text-brand-dark sm:col-span-2">
              Photos and availability
            </h2>
            <Input
              id="unit-photos"
              label="Add photos"
              className="p-2"
              type="file"
              multiple
              accept={PHOTO_TYPES.join(",")}
              onChange={(event) =>
                setPhotos(Array.from(event.target.files ?? []))
              }
            />
            <Checkbox
              id="unit-active"
              label="Accepting requests"
              checked={form.active}
              onChange={(event) =>
                setForm({ ...form, active: event.target.checked })
              }
            />
            {form.imageUrls.length > 0 && (
              <div className="flex flex-wrap gap-2 sm:col-span-2">
                {form.imageUrls.map((url, index) => (
                  <div className="relative" key={url}>
                    <img
                      src={url}
                      alt={`${form.name || "Stay"} photo ${index + 1}`}
                      className="size-20 rounded-control object-cover"
                    />
                    <button
                      type="button"
                      className="group/remove absolute -right-3 -top-3 grid size-11 place-items-center"
                      aria-label="Remove photo"
                      onClick={() => setPhotoToRemove(url)}
                    >
                      <span className="grid size-7 place-items-center rounded-full bg-brand-dark text-on-fill shadow-raised ring-2 ring-surface transition-[background-color,transform] duration-ui ease-ui group-hover/remove:scale-110 group-hover/remove:bg-danger-700 group-active/remove:scale-95 motion-reduce:transform-none">
                        <X className="size-3.5" strokeWidth={2} />
                      </span>
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="flex gap-2 sm:col-span-2">
              <Button type="submit" loading={saving}>
                Save stay
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={saving}
                onClick={() => setForm(null)}
              >
                Cancel
              </Button>
            </div>
          </form>
        </Card>
      )}
      {units.length === 0 ? (
        <EmptyState
          title="No stays yet"
          description="Use Add unit to create the first one."
        />
      ) : (
        <div className="grid gap-5 md:grid-cols-2 2xl:grid-cols-3">
          {units.map((unit) => (
            <Card
              key={unit.id}
              padded={false}
              className="flex flex-col overflow-hidden"
            >
              <div className="w-full">
                {unit.image_urls[0] ? (
                  <img
                    src={unit.image_urls[0]}
                    alt=""
                    className="aspect-thumb w-full object-cover"
                  />
                ) : (
                  <div className="grid aspect-thumb place-items-center bg-brand-light text-sm text-ink-muted">
                    No photo
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1 p-5">
                <div className="flex justify-between gap-3">
                  <h2 className="font-heading text-lg text-brand-dark">
                    {unit.name}
                  </h2>
                  <Badge variant={unit.is_active ? "success" : "default"}>
                    {unit.is_active ? "Active" : "Inactive"}
                  </Badge>
                </div>
                <p className="mt-1 text-sm text-ink-muted">
                  {unit.capacity} guests · from{" "}
                  {formatCurrency(unit.price_per_night)} / night
                </p>
                <p className="mt-2 line-clamp-2 text-sm text-ink-muted">
                  {unit.description}
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button variant="outline" onClick={() => edit(unit)}>
                    Edit stay
                  </Button>
                  {unit.is_protected ? (
                    <p className="self-center text-sm text-ink-muted">
                      Core unit: cannot be deleted.
                    </p>
                  ) : (
                    <Button
                      variant="ghost"
                      className="text-danger-700 enabled:hover:bg-danger-50"
                      onClick={() => setDeleteTarget(unit)}
                    >
                      Delete unit
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
      <ConfirmDialog
        open={Boolean(photoToRemove)}
        onClose={() => setPhotoToRemove(null)}
        onConfirm={() => {
          const url = photoToRemove;
          setPhotoToRemove(null);
          if (!url || !form) return;
          setRemovedPhotos((current) => [...current, url]);
          setForm({
            ...form,
            imageUrls: form.imageUrls.filter((image) => image !== url),
          });
        }}
        title="Remove this photo?"
        consequence="The photo is removed when you save this stay, and the file cannot be recovered after that."
        confirmLabel="Remove photo"
        cancelLabel="Cancel"
      />
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) void deleteUnit(deleteTarget);
        }}
        loading={deleting}
        title={`Delete "${deleteTarget?.name ?? ""}"?`}
        consequence="This will permanently delete the stay and all its photos. This action cannot be undone."
        confirmLabel="Delete unit"
        cancelLabel="Cancel"
      />
    </section>
  );
}

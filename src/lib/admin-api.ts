import { z } from "zod";
import { ActivityPageSchema, type ActivityPage, type ActivityQuery } from "./admin-activity";
import {
  AdminSettingsResponseSchema,
  type AdminSettings,
  type PinChange,
  type SettingsUpdate,
} from "./admin-settings";
import {
  AdminSuggestionListSchema,
  ApproveResponseSchema,
  type AdminSuggestion,
} from "./admin-suggestions";
import { AnonymiseResponseSchema, type AnonymiseCounts } from "./guest-deletion";
import { AdminGuestListSchema, AdminLinkResponseSchema, type AdminGuest } from "./admin-guests";
import {
  AdminCategoryListSchema,
  AdminCategoryResponseSchema,
  AdminItemListSchema,
  AdminItemResponseSchema,
  FieldErrorsSchema,
  type AdminCategory,
  type AdminItem,
  type CategoryInput,
  type CategoryUpdate,
  type FieldErrors,
  type ItemInput,
  type ItemStatus,
  type ItemUpdate,
} from "./admin-items";

export type SaveResult = { ok: true; item: AdminItem } | { ok: false; errors: FieldErrors };

async function getJson<T extends z.ZodType>(path: string, schema: T): Promise<z.infer<T>> {
  const response = await fetch(path, { credentials: "same-origin" });
  if (!response.ok) throw new Error(`The admin request failed with ${response.status}`);
  return schema.parse(await response.json());
}

async function sendJson(
  method: "POST" | "PATCH",
  path: string,
  body?: unknown,
): Promise<SaveResult> {
  const response = await fetch(path, {
    method,
    credentials: "same-origin",
    ...(body === undefined
      ? {}
      : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  });
  if (response.status === 400 || response.status === 404) {
    const parsed = FieldErrorsSchema.parse(await response.json());
    return { ok: false, errors: parsed.errors };
  }
  if (!response.ok) throw new Error(`The admin request failed with ${response.status}`);
  return { ok: true, item: AdminItemResponseSchema.parse(await response.json()).item };
}

export async function fetchAdminItems(): Promise<AdminItem[]> {
  return (await getJson("/api/admin/items", AdminItemListSchema)).items;
}

export async function fetchAdminCategories(): Promise<AdminCategory[]> {
  return (await getJson("/api/admin/categories", AdminCategoryListSchema)).categories;
}

export async function fetchAdminItem(id: number): Promise<AdminItem> {
  return (await getJson(`/api/admin/items/${id}`, AdminItemResponseSchema)).item;
}

export function updateAdminItem(id: number, input: ItemUpdate): Promise<SaveResult> {
  return sendJson("PATCH", `/api/admin/items/${id}`, input);
}

export function duplicateAdminItem(id: number): Promise<SaveResult> {
  return sendJson("POST", `/api/admin/items/${id}/duplicate`);
}

export function createAdminItem(input: ItemInput): Promise<SaveResult> {
  return sendJson("POST", "/api/admin/items", input);
}

export function setAdminItemStatus(id: number, status: ItemStatus): Promise<SaveResult> {
  return sendJson("POST", `/api/admin/items/${id}/status`, { status });
}

export type DeleteResult = { ok: true } | { ok: false; reserved: boolean; message: string };

export async function deleteAdminItem(id: number): Promise<DeleteResult> {
  const response = await fetch(`/api/admin/items/${id}`, {
    method: "DELETE",
    credentials: "same-origin",
  });
  if (response.status === 409 || response.status === 404) {
    const parsed = FieldErrorsSchema.parse(await response.json());
    return {
      ok: false,
      reserved: response.status === 409,
      message: parsed.errors["form"] ?? "The item was not deleted",
    };
  }
  if (!response.ok) throw new Error(`The admin request failed with ${response.status}`);
  return { ok: true };
}

export type OrderResult = { ok: true } | { ok: false; message: string };

async function putOrder(path: string, body: unknown): Promise<OrderResult> {
  const response = await fetch(path, {
    method: "PUT",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (response.status === 400 || response.status === 404) {
    const parsed = FieldErrorsSchema.parse(await response.json());
    return { ok: false, message: Object.values(parsed.errors)[0] ?? "The order was not saved" };
  }
  if (!response.ok) throw new Error(`The admin request failed with ${response.status}`);
  return { ok: true };
}

export function reorderAdminItems(categoryId: number, itemIds: number[]): Promise<OrderResult> {
  return putOrder(`/api/admin/categories/${categoryId}/order`, { itemIds });
}

export function reorderAdminCategories(categoryIds: number[]): Promise<OrderResult> {
  return putOrder("/api/admin/categories/order", { categoryIds });
}

export type CategorySaveResult =
  | { ok: true; category: AdminCategory }
  | { ok: false; errors: FieldErrors };

async function sendCategory(
  method: "POST" | "PATCH",
  path: string,
  body: CategoryInput | CategoryUpdate,
): Promise<CategorySaveResult> {
  const response = await fetch(path, {
    method,
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (response.status === 400 || response.status === 404) {
    return { ok: false, errors: FieldErrorsSchema.parse(await response.json()).errors };
  }
  if (!response.ok) throw new Error(`The admin request failed with ${response.status}`);
  return {
    ok: true,
    category: AdminCategoryResponseSchema.parse(await response.json()).category,
  };
}

export function createAdminCategory(input: CategoryInput): Promise<CategorySaveResult> {
  return sendCategory("POST", "/api/admin/categories", input);
}

export function updateAdminCategory(
  id: number,
  input: CategoryUpdate,
): Promise<CategorySaveResult> {
  return sendCategory("PATCH", `/api/admin/categories/${id}`, input);
}

export async function deleteAdminCategory(id: number): Promise<OrderResult> {
  const response = await fetch(`/api/admin/categories/${id}`, {
    method: "DELETE",
    credentials: "same-origin",
  });
  if (response.status === 409 || response.status === 404) {
    const parsed = FieldErrorsSchema.parse(await response.json());
    return { ok: false, message: parsed.errors["form"] ?? "The category was not deleted" };
  }
  if (!response.ok) throw new Error(`The admin request failed with ${response.status}`);
  return { ok: true };
}

export async function uploadAdminPhoto(id: number, photo: Blob): Promise<SaveResult> {
  const response = await fetch(`/api/admin/items/${id}/photo`, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": photo.type },
    body: photo,
  });
  return readPhotoResponse(response);
}

export async function removeAdminPhoto(id: number): Promise<SaveResult> {
  const response = await fetch(`/api/admin/items/${id}/photo`, {
    method: "DELETE",
    credentials: "same-origin",
  });
  return readPhotoResponse(response);
}

async function readPhotoResponse(response: Response): Promise<SaveResult> {
  if (response.status === 400 || response.status === 404) {
    return { ok: false, errors: FieldErrorsSchema.parse(await response.json()).errors };
  }
  if (!response.ok) throw new Error(`The admin request failed with ${response.status}`);
  return { ok: true, item: AdminItemResponseSchema.parse(await response.json()).item };
}

export async function fetchAdminGuests(): Promise<AdminGuest[]> {
  return (await getJson("/api/admin/guests", AdminGuestListSchema)).guests;
}

export async function releaseAdminChoice(
  kind: "claim" | "cash-gift",
  id: number,
): Promise<"released" | "not-found"> {
  const path = kind === "claim" ? "claims" : "cash-gifts";
  const response = await fetch(`/api/admin/${path}/${id}`, {
    method: "DELETE",
    credentials: "same-origin",
  });
  if (response.status === 404) return "not-found";
  if (!response.ok) throw new Error(`The admin request failed with ${response.status}`);
  return "released";
}

export async function requestAdminGuestLink(id: number): Promise<string> {
  const response = await fetch(`/api/admin/guests/${id}/link`, {
    method: "POST",
    credentials: "same-origin",
  });
  if (!response.ok) throw new Error(`The admin request failed with ${response.status}`);
  return AdminLinkResponseSchema.parse(await response.json()).url;
}

export async function fetchAdminInvite(): Promise<string> {
  return (await getJson("/api/admin/invite", z.object({ text: z.string() }))).text;
}

export type SettingsSaveResult =
  | { ok: true; settings: AdminSettings }
  | { ok: false; errors: FieldErrors };

export async function fetchAdminSettings(): Promise<AdminSettings> {
  return (await getJson("/api/admin/settings", AdminSettingsResponseSchema)).settings;
}

export async function saveAdminSettings(input: SettingsUpdate): Promise<SettingsSaveResult> {
  const response = await fetch("/api/admin/settings", {
    method: "PATCH",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (response.status === 400) {
    return {
      ok: false,
      errors: FieldErrorsSchema.parse(await response.json()).errors,
    };
  }
  if (!response.ok) throw new Error(`The admin request failed with ${response.status}`);
  return {
    ok: true,
    settings: AdminSettingsResponseSchema.parse(await response.json()).settings,
  };
}

async function readStampResponse(response: Response): Promise<SettingsSaveResult> {
  if (response.status === 400) {
    return { ok: false, errors: FieldErrorsSchema.parse(await response.json()).errors };
  }
  if (!response.ok) throw new Error(`The admin request failed with ${response.status}`);
  return {
    ok: true,
    settings: AdminSettingsResponseSchema.parse(await response.json()).settings,
  };
}

export async function uploadStampPhoto(photo: Blob): Promise<SettingsSaveResult> {
  const response = await fetch("/api/admin/settings/stamp", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": photo.type },
    body: photo,
  });
  return readStampResponse(response);
}

export async function removeStampPhoto(): Promise<SettingsSaveResult> {
  const response = await fetch("/api/admin/settings/stamp", {
    method: "DELETE",
    credentials: "same-origin",
  });
  return readStampResponse(response);
}

export type PinChangeResult = { ok: true } | { ok: false; errors: FieldErrors };

export async function changeFamilyPin(input: PinChange): Promise<PinChangeResult> {
  const response = await fetch("/api/admin/settings/pin", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (response.status === 400) {
    return {
      ok: false,
      errors: FieldErrorsSchema.parse(await response.json()).errors,
    };
  }
  if (!response.ok) throw new Error(`The admin request failed with ${response.status}`);
  return { ok: true };
}

export async function fetchAdminActivity(query: ActivityQuery): Promise<ActivityPage> {
  const params = new URLSearchParams();
  if (query.entity) params.set("entity", query.entity);
  if (query.before) params.set("before", String(query.before));
  return getJson(`/api/admin/activity?${params}`, ActivityPageSchema);
}

export async function fetchPendingSuggestions(): Promise<AdminSuggestion[]> {
  return (await getJson("/api/admin/suggestions?status=pending", AdminSuggestionListSchema))
    .suggestions;
}

export type DecisionResult<T> = { ok: true; value: T } | { ok: false; message: string };

async function decide<T>(path: string, read: (body: unknown) => T): Promise<DecisionResult<T>> {
  const response = await fetch(path, { method: "POST", credentials: "same-origin" });
  if (response.status === 409 || response.status === 404) {
    const parsed = FieldErrorsSchema.parse(await response.json());
    return { ok: false, message: parsed.errors["form"] ?? "That did not work" };
  }
  if (!response.ok) throw new Error(`The admin request failed with ${response.status}`);
  return { ok: true, value: read(await response.json()) };
}

export function approveSuggestion(id: number): Promise<DecisionResult<number>> {
  return decide(
    `/api/admin/suggestions/${id}/approve`,
    (body) => ApproveResponseSchema.parse(body).itemId,
  );
}

export function rejectSuggestion(id: number): Promise<DecisionResult<null>> {
  return decide(`/api/admin/suggestions/${id}/reject`, () => null);
}

export type AnonymiseResult =
  | { ok: true; counts: AnonymiseCounts }
  | { ok: false; message: string };

export async function anonymiseAdminGuests(): Promise<AnonymiseResult> {
  const response = await fetch("/api/admin/guests/anonymise", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ confirm: "DELETE" }),
  });
  if (response.status === 400 || response.status === 409) {
    const { errors } = FieldErrorsSchema.parse(await response.json());
    return { ok: false, message: Object.values(errors)[0] ?? "The details were not deleted" };
  }
  if (!response.ok) throw new Error(`The admin request failed with ${response.status}`);
  return { ok: true, counts: AnonymiseResponseSchema.parse(await response.json()).counts };
}

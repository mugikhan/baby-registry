export type CancelOutcome = "cancelled" | "signed-out" | "failed";
export type RenameOutcome = "renamed" | "signed-out" | "failed";

export async function cancelClaim(itemId: number): Promise<CancelOutcome> {
  try {
    const response = await fetch(`/api/claims/${itemId}`, {
      method: "DELETE",
      credentials: "same-origin",
    });
    if (response.status === 401) return "signed-out";
    // 404 means the claim is already gone, which is the state the guest wanted.
    return response.ok || response.status === 404 ? "cancelled" : "failed";
  } catch {
    return "failed";
  }
}

export async function withdrawFund(itemId: number): Promise<CancelOutcome> {
  try {
    const response = await fetch(`/api/funds/${itemId}`, {
      method: "DELETE",
      credentials: "same-origin",
    });
    if (response.status === 401) return "signed-out";
    // 404 means the choice is already gone, which is the state the guest wanted.
    return response.ok || response.status === 404 ? "cancelled" : "failed";
  } catch {
    return "failed";
  }
}

export async function renameGuest(name: string): Promise<RenameOutcome> {
  try {
    const response = await fetch("/api/me", {
      method: "PATCH",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    if (response.status === 401) return "signed-out";
    return response.ok ? "renamed" : "failed";
  } catch {
    return "failed";
  }
}

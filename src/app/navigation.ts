import type { Session } from "./api";
export function navigation(s: Pick<Session, "role" | "owner">) {
  const tabs =
    s.role === "kitchen"
      ? ["Kitchen"]
      : s.role === "cashier"
        ? ["Checkout", "Receipts", "Orders"]
        : s.role === "waiter"
          ? ["Tables", "Orders"]
          : ["Tables", "Orders", "Kitchen", "Checkout", "Receipts"];
  const tools =
    s.role === "admin" || s.role === "manager"
      ? s.owner
        ? ["Team", "Manage"]
        : ["Manage"]
      : [];
  return { tabs, tools };
}

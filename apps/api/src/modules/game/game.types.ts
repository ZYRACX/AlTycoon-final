import type { Prisma } from "@prisma/client";
import type { AdminRole } from "@tycoon/shared";

// The interactive transaction client. One use case owns one transaction.
export type Tx = Prisma.TransactionClient;

// The signed-in administrator taken from the token and the user row.
export type AdminActor = {
  id: string;
  username: string;
  role: AdminRole;
};

export function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { code?: string }).code === "P2002"
  );
}

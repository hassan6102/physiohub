
import { getClientAuth } from "@/lib/firebase/client";
import { onAuthStateChanged } from "firebase/auth";

export class ApiError extends Error {
  constructor(public status: number, message: string, public data?: unknown) {
    super(message);
  }
}

async function getReadyUser() {
  const auth = getClientAuth();

  if (auth.currentUser) return auth.currentUser;

  return new Promise<NonNullable<typeof auth.currentUser>>((resolve, reject) => {
    const timeout = setTimeout(() => {
      unsubscribe();
      reject(new Error("auth/not-signed-in"));
    }, 10000);

    const unsubscribe = onAuthStateChanged(auth, (user) => {
      clearTimeout(timeout);
      unsubscribe();

      if (user) resolve(user);
      else reject(new Error("auth/not-signed-in"));
    }, (error) => {
      clearTimeout(timeout);
      unsubscribe();
      reject(error);
    });
  });
}

export async function apiFetch<T>(
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const user = await getReadyUser();
  const token = await user.getIdToken();

  const res = await fetch(path, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
      Authorization: `Bearer ${token}`,
    },
    cache: "no-store",
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new ApiError(
      res.status,
      (data as { error?: string }).error ?? "حدث خطأ غير متوقع",
      data
    );
  }

  return data as T;
}

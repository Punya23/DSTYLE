"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SessionProvider } from "next-auth/react";
import { useEffect, useState } from "react";
import { useCartStore } from "@/store/cart";

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 60 * 1000, retry: 1 },
        },
      })
  );

  // The bag is saved in localStorage but the store skips hydration, so the server
  // render and the first client render agree (both empty). Load the saved bag
  // straight after; without this a reload or a link straight to /checkout shows
  // an empty bag. Prices and stock are re-quoted by the server either way.
  useEffect(() => {
    void useCartStore.persist.rehydrate();
  }, []);

  return (
    <SessionProvider>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </SessionProvider>
  );
}

import { QueryClient } from '@tanstack/react-query';

/**
 * One client for the whole app. Metadata is cached by language and by the
 * parent's filter rules, so both changes clear it (see `main.tsx` and
 * `lib/blocking.ts`).
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

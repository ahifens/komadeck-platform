/** Claves de caché de React Query. */
export const qk = {
  works: (businessId: string) => ['works', businessId] as const,
  work: (id: string) => ['work', id] as const,
  clients: (businessId: string) => ['clients', businessId] as const,
  client: (id: string) => ['client', id] as const,
  dashboard: (businessId: string) => ['dashboard', businessId] as const,
};

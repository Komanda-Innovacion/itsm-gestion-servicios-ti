import { useQuery } from "@tanstack/react-query";
import { portalService } from "@/services/portalService";
import type { PortalIdentity } from "@/types/portal";

/**
 * Identidad de portal del usuario autenticado (contacto B2B en contacts,
 * con respaldo legacy en helpdesk_clients).
 * `data === null` significa "autenticado pero sin registro de cliente":
 * ve el Centro de Ayuda; si es staff interno se ofrece vista previa.
 */
export function usePortalIdentity() {
  return useQuery({
    queryKey: ["portal-identity"],
    queryFn: () => portalService.fetchIdentity(),
    staleTime: 10 * 60 * 1000,
    retry: false,
  });
}

export function useIsPortalClient(): {
  identity: PortalIdentity | null;
  isLoading: boolean;
  isClient: boolean;
} {
  const { data, isLoading } = usePortalIdentity();
  return {
    identity: data ?? null,
    isLoading,
    isClient: Boolean(data),
  };
}

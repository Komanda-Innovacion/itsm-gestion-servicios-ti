import { useQuery } from "@tanstack/react-query";
import { platformIdentityService } from "@/services/platformIdentityService";

export const usePlatformIdentity = () =>
  useQuery({
    queryKey: ["identidad-plataforma"],
    queryFn: () => platformIdentityService.obtener(),
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });

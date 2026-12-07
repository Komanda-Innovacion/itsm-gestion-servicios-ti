import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, ChevronsUpDown, Search, X, Laptop } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { transferService } from "@/services/transferService";
import { useDebounce } from "@/hooks/useDebounce";
import { cn } from "@/lib/utils";

export interface TransferableAsset {
  id: string;
  serial_number: string;
  brand: string;
  model: string;
  description: string;
  business_unit_id: string;
  status: string;
  is_transferable: boolean | null;
  business_units?: { name: string } | null;
  locations?: { name: string } | null;
}

interface AssetSearchComboboxProps {
  selected: TransferableAsset[];
  onSelectedChange: (assets: TransferableAsset[]) => void;
  disabled?: boolean;
  className?: string;
}

export function AssetSearchCombobox({
  selected,
  onSelectedChange,
  disabled,
  className,
}: AssetSearchComboboxProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 300);

  const { data: results = [], isLoading } = useQuery({
    queryKey: ["transferableAssets", debouncedSearch],
    queryFn: () => transferService.searchTransferableAssets(debouncedSearch),
    enabled: open,
    staleTime: 1000 * 30,
  });

  const filtered = useMemo(() => {
    if (!debouncedSearch.trim()) return results;
    return results;
  }, [results, debouncedSearch]);

  const selectedIds = new Set(selected.map((a) => a.id));

  const toggle = (asset: TransferableAsset) => {
    if (selectedIds.has(asset.id)) {
      onSelectedChange(selected.filter((a) => a.id !== asset.id));
    } else {
      onSelectedChange([...selected, asset]);
    }
  };

  const remove = (id: string) => {
    onSelectedChange(selected.filter((a) => a.id !== id));
  };

  return (
    <div className={cn("space-y-3", className)}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            disabled={disabled}
            className="h-12 w-full justify-between bg-background"
          >
            <span className="flex items-center gap-2 text-muted-foreground">
              <Search className="h-4 w-4" />
              Buscar por número de serie, descripción, marca o modelo...
            </span>
            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[min(92vw,560px)] p-0" align="start">
          <div className="flex items-center border-b px-3">
            <Search className="mr-2 h-4 w-4 shrink-0 opacity-50" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar activos..."
              className="border-0 shadow-none focus-visible:ring-0"
            />
          </div>
          <div className="max-h-72 overflow-y-auto p-1">
            {isLoading ? (
              <div className="space-y-2 p-2">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="h-12 w-full" />
                ))}
              </div>
            ) : filtered.length === 0 ? (
              <p className="p-4 text-sm text-muted-foreground text-center">
                No se encontraron activos transferibles.
              </p>
            ) : (
              filtered.map((asset) => {
                const isSelected = selectedIds.has(asset.id);
                return (
                  <button
                    key={asset.id}
                    type="button"
                    onClick={() => toggle(asset)}
                    className={cn(
                      "flex w-full items-start gap-3 rounded-lg px-3 py-2 text-left hover:bg-accent",
                      isSelected && "bg-accent",
                    )}
                  >
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10">
                      <Laptop className="h-4 w-4 text-primary" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {asset.description || `${asset.brand} ${asset.model}`}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        S/N: {asset.serial_number} · {asset.business_units?.name ?? "—"}
                      </p>
                    </div>
                    <div
                      className={cn(
                        "flex h-5 w-5 shrink-0 items-center justify-center rounded border",
                        isSelected
                          ? "bg-primary border-primary text-primary-foreground"
                          : "border-border",
                      )}
                    >
                      {isSelected && <Check className="h-3.5 w-3.5" />}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </PopoverContent>
      </Popover>

      {selected.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {selected.map((asset) => (
            <Badge key={asset.id} variant="secondary" className="gap-2 py-1.5 pl-2.5 pr-1.5">
              {asset.description || `${asset.brand} ${asset.model}`} · {asset.serial_number}
              <button
                type="button"
                onClick={() => remove(asset.id)}
                className="rounded-full p-0.5 hover:bg-muted-foreground/20"
                aria-label={`Quitar ${asset.serial_number}`}
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
}

export default AssetSearchCombobox;

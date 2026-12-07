import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Building2,
  Search,
  Phone,
  Mail,
  MapPin,
  Clock,
  CreditCard,
  Star,
  Users,
  FileCheck2,
  Truck,
  LayoutGrid,
  Table2,
  LifeBuoy,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Separator } from "@/components/ui/separator";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { fetchSupplierCities, fetchSuppliersDirectoryPage } from "@/services/supplierService";
import { usePaginationState } from "@/hooks/usePaginationState";
import { DataPagination } from "@/components/common/DataPagination";
import type { SupplierWithContacts } from "@/types/supplier";
import { cn } from "@/lib/utils";

function initials(name: string) {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

function SupplierDetail({ supplier }: { supplier: SupplierWithContacts }) {
  const p = supplier.principalContact;
  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3">
        <Avatar className="h-12 w-12">
          <AvatarFallback>{initials(supplier.name)}</AvatarFallback>
        </Avatar>
        <div>
          <h3 className="font-semibold leading-tight">{supplier.name}</h3>
          {supplier.razon_social && (
            <p className="text-sm text-muted-foreground">{supplier.razon_social}</p>
          )}
          <div className="mt-1 flex flex-wrap gap-1.5">
            <Badge variant={supplier.activo ? "default" : "secondary"}>
              {supplier.activo ? "Activo" : "Inactivo"}
            </Badge>
            {supplier.rfc && <Badge variant="outline">RFC {supplier.rfc}</Badge>}
            {(supplier.purchasesCount ?? 0) > 0 && (
              <Badge variant="outline">
                {supplier.purchasesCount} compra{(supplier.purchasesCount ?? 0) === 1 ? "" : "s"}
              </Badge>
            )}
          </div>
        </div>
      </div>

      <Separator />

      <div className="grid gap-3 text-sm">
        {supplier.direccion || supplier.address || supplier.ciudad ? (
          <p className="flex items-start gap-2">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
            {[
              supplier.direccion ?? supplier.address,
              supplier.ciudad,
              supplier.estado,
              supplier.codigo_postal,
            ]
              .filter(Boolean)
              .join(", ")}
          </p>
        ) : null}
        {(supplier.telefono_empresa || supplier.phone) && (
          <p className="flex items-center gap-2">
            <Phone className="h-4 w-4 shrink-0 text-muted-foreground" />
            <a
              className="hover:underline"
              href={`tel:${(supplier.telefono_empresa ?? supplier.phone ?? "").replace(/\s/g, "")}`}
            >
              {supplier.telefono_empresa ?? supplier.phone}
            </a>
          </p>
        )}
        {(supplier.email_general || supplier.email) && (
          <p className="flex items-center gap-2">
            <Mail className="h-4 w-4 shrink-0 text-muted-foreground" />
            <a
              className="hover:underline"
              href={`mailto:${supplier.email_general ?? supplier.email}`}
            >
              {supplier.email_general ?? supplier.email}
            </a>
          </p>
        )}
        {supplier.horario_atencion && (
          <p className="flex items-center gap-2">
            <Clock className="h-4 w-4 shrink-0 text-muted-foreground" />
            {supplier.horario_atencion}
          </p>
        )}
        {supplier.condiciones_pago && (
          <p className="flex items-center gap-2">
            <CreditCard className="h-4 w-4 shrink-0 text-muted-foreground" />
            {supplier.condiciones_pago}
          </p>
        )}
        {supplier.sitio_web && (
          <p className="flex items-center gap-2">
            <Building2 className="h-4 w-4 shrink-0 text-muted-foreground" />
            <a
              className="hover:underline"
              href={supplier.sitio_web}
              target="_blank"
              rel="noreferrer"
            >
              {supplier.sitio_web}
            </a>
          </p>
        )}
        {supplier.notas_soporte && (
          <p className="flex items-start gap-2">
            <LifeBuoy className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
            {supplier.notas_soporte}
          </p>
        )}
      </div>

      <Separator />

      <div>
        <h4 className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
          <Users className="h-4 w-4" />
          Contactos ({supplier.contacts.length})
        </h4>
        {supplier.contacts.length === 0 ? (
          <p className="text-sm text-muted-foreground">Sin contactos registrados.</p>
        ) : (
          <div className="space-y-2">
            {supplier.contacts.map((c) => (
              <div
                key={c.id}
                className={cn(
                  "rounded-lg border p-3",
                  c.es_principal && "border-amber-300 bg-amber-50/50 dark:bg-amber-950/10",
                )}
              >
                <div className="flex items-center gap-2">
                  <span className="font-medium">{c.nombre}</span>
                  {c.es_principal && <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />}
                  {c.id === p?.id && (
                    <Badge variant="outline" className="text-[10px]">
                      Principal
                    </Badge>
                  )}
                </div>
                {c.puesto && <p className="text-xs text-muted-foreground">{c.puesto}</p>}
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {c.email && (
                    <a href={`mailto:${c.email}`}>
                      <Badge variant="secondary" className="gap-1 hover:underline">
                        <Mail className="h-3 w-3" />
                        {c.email}
                      </Badge>
                    </a>
                  )}
                  {c.telefono && (
                    <a href={`tel:${c.telefono.replace(/\s/g, "")}`}>
                      <Badge variant="secondary" className="gap-1 hover:underline">
                        <Phone className="h-3 w-3" />
                        {c.telefono}
                        {c.extension ? ` ext. ${c.extension}` : ""}
                      </Badge>
                    </a>
                  )}
                </div>
                {c.notas && <p className="mt-1 text-xs text-muted-foreground">{c.notas}</p>}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

const SuppliersDirectory: React.FC = () => {
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [ciudad, setCiudad] = useState("all");
  const [soloActivos, setSoloActivos] = useState(true);
  const [soloConRfc, setSoloConRfc] = useState(false);
  const [view, setView] = useState<"cards" | "table">("cards");
  const [selected, setSelected] = useState<SupplierWithContacts | null>(null);
  const { page, pageSize, setPage, setPageSize, resetPage } = usePaginationState({
    storageKey: "suppliers_page_size",
  });

  React.useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  React.useEffect(() => {
    resetPage();
  }, [debounced, ciudad, soloActivos, soloConRfc, resetPage]);

  const { data: cities = [] } = useQuery({
    queryKey: ["supplier-cities"],
    queryFn: fetchSupplierCities,
    staleTime: 5 * 60 * 1000,
  });

  const { data: suppliersPage, isLoading } = useQuery({
    queryKey: [
      "suppliers-directory",
      debounced,
      ciudad,
      soloActivos,
      soloConRfc,
      page,
      pageSize,
    ],
    queryFn: () =>
      fetchSuppliersDirectoryPage(
        { search: debounced, ciudad, soloActivos, soloConRfc },
        { page, pageSize },
      ),
    staleTime: 60 * 1000,
  });

  const suppliers = suppliersPage?.data ?? [];
  const totalCount = suppliersPage?.totalCount ?? 0;
  const totalPages = suppliersPage?.totalPages ?? 0;

  const kpis = useMemo(
    () => ({
      total: totalCount,
      activos: suppliers.filter((s) => s.activo).length,
      conRfc: suppliers.filter((s) => s.rfc).length,
      contactos: suppliers.reduce((a, s) => a + s.contacts.length, 0),
    }),
    [suppliers, totalCount],
  );

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <Truck className="h-6 w-6" />
            Directorio de proveedores
          </h1>
          <p className="text-sm text-muted-foreground">
            Busca datos fiscales, domicilios y personas de contacto.
          </p>
        </div>
        <div className="ml-auto flex gap-1 rounded-lg border p-1">
          <Button
            variant={view === "cards" ? "secondary" : "ghost"}
            size="sm"
            onClick={() => setView("cards")}
          >
            <LayoutGrid className="h-4 w-4" />
          </Button>
          <Button
            variant={view === "table" ? "secondary" : "ghost"}
            size="sm"
            onClick={() => setView("table")}
          >
            <Table2 className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { icon: Building2, label: "Proveedores", value: kpis.total },
          { icon: FileCheck2, label: "Activos", value: kpis.activos },
          { icon: FileCheck2, label: "Con RFC", value: kpis.conRfc },
          { icon: Users, label: "Contactos", value: kpis.contactos },
        ].map((k) => (
          <Card key={k.label}>
            <CardContent className="flex items-center gap-3 p-4">
              <k.icon className="h-5 w-5 text-muted-foreground" />
              <div>
                <p className="text-2xl font-bold">{k.value}</p>
                <p className="text-xs text-muted-foreground">{k.label}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardContent className="flex flex-col gap-3 p-4 lg:flex-row lg:items-end">
          <div className="flex-1">
            <Label htmlFor="search">Buscar</Label>
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                id="search"
                className="pl-8"
                placeholder="Nombre, RFC, ciudad, contacto, email, teléfono..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>
          <div className="w-full lg:w-48">
            <Label>Ciudad</Label>
            <Select value={ciudad} onValueChange={setCiudad}>
              <SelectTrigger>
                <SelectValue placeholder="Todas" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas</SelectItem>
                {cities.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={soloActivos} onCheckedChange={setSoloActivos} />
            Solo activos
          </label>
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={soloConRfc} onCheckedChange={setSoloConRfc} />
            Con RFC
          </label>
        </CardContent>
      </Card>

      {isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-40" />
          ))}
        </div>
      ) : suppliers.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            Sin resultados para los filtros actuales.
          </CardContent>
        </Card>
      ) : view === "cards" ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {suppliers.map((s) => (
            <Card
              key={s.id}
              className={cn("cursor-pointer transition hover:shadow-md", !s.activo && "opacity-70")}
              onClick={() => setSelected(s)}
            >
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Avatar className="h-8 w-8">
                    <AvatarFallback className="text-xs">{initials(s.name)}</AvatarFallback>
                  </Avatar>
                  <span className="truncate">{s.name}</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <div className="flex flex-wrap gap-1.5">
                  <Badge variant={s.activo ? "default" : "secondary"}>
                    {s.activo ? "Activo" : "Inactivo"}
                  </Badge>
                  {s.rfc && <Badge variant="outline">{s.rfc}</Badge>}
                  {s.ciudad && (
                    <Badge variant="outline" className="gap-1">
                      <MapPin className="h-3 w-3" />
                      {s.ciudad}
                    </Badge>
                  )}
                </div>
                {s.principalContact ? (
                  <p className="flex items-center gap-1.5 text-muted-foreground">
                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                    {s.principalContact.nombre}
                    {s.principalContact.puesto ? ` · ${s.principalContact.puesto}` : ""}
                  </p>
                ) : (
                  <p className="text-muted-foreground">Sin contacto principal</p>
                )}
                <p className="text-xs text-muted-foreground">
                  {s.contacts.length} contacto{s.contacts.length === 1 ? "" : "s"} ·{" "}
                  {s.purchasesCount ?? 0} compra{(s.purchasesCount ?? 0) === 1 ? "" : "s"}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Proveedor</TableHead>
                <TableHead>RFC</TableHead>
                <TableHead>Ciudad</TableHead>
                <TableHead>Contacto principal</TableHead>
                <TableHead>Teléfono / Email</TableHead>
                <TableHead className="text-right">Estado</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {suppliers.map((s) => (
                <TableRow key={s.id} className="cursor-pointer" onClick={() => setSelected(s)}>
                  <TableCell className="font-medium">{s.name}</TableCell>
                  <TableCell className="text-muted-foreground">{s.rfc ?? "—"}</TableCell>
                  <TableCell className="text-muted-foreground">{s.ciudad ?? "—"}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {s.principalContact
                      ? `${s.principalContact.nombre}${s.principalContact.puesto ? ` (${s.principalContact.puesto})` : ""}`
                      : "—"}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {[s.principalContact?.telefono, s.principalContact?.email]
                      .filter(Boolean)
                      .join(" · ") ||
                      s.telefono_empresa ||
                      s.email_general ||
                      "—"}
                  </TableCell>
                  <TableCell className="text-right">
                    <Badge variant={s.activo ? "default" : "secondary"}>
                      {s.activo ? "Activo" : "Inactivo"}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      {!isLoading && totalCount > 0 && (
        <Card>
          <CardContent className="p-4">
            <DataPagination
              currentPage={page}
              totalPages={totalPages}
              totalCount={totalCount}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
              itemLabel="proveedores"
            />
          </CardContent>
        </Card>
      )}

      <Sheet
        open={!!selected}
        onOpenChange={(o) => {
          if (!o) setSelected(null);
        }}
      >
        <SheetContent className="overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>Ficha del proveedor</SheetTitle>
            <SheetDescription>
              Datos corporativos y contactos. Para editar, vaya a Configuración → Proveedores.
            </SheetDescription>
          </SheetHeader>
          <div className="mt-4">{selected && <SupplierDetail supplier={selected} />}</div>
        </SheetContent>
      </Sheet>
    </div>
  );
};

export default SuppliersDirectory;

import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Building2,
  Loader2,
  Mail,
  Phone,
  Search,
  User,
  UserPlus,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { contactService } from "@/services/contactService";
import { useDebounce } from "@/hooks/useDebounce";
import { QuickCreateContactForm } from "./QuickCreateContactForm";
import { Contact } from "@/types/helpdesk";
import { cn } from "@/lib/utils";

const ROLE_LABELS: Record<Contact["role"], string> = {
  operator: "Operador",
  manager: "Gerente",
  corporate: "Corporativo",
  billing_approver: "Aprobador de facturación",
};

export const MIN_SEARCH_LENGTH = 2;
const SEARCH_DEBOUNCE_MS = 300;

function contactSummaryLine(contact: Contact): string {
  return [
    contact.phone,
    contact.email,
    contact.accounts?.commercial_name,
    ROLE_LABELS[contact.role] ?? contact.role,
  ]
    .filter(Boolean)
    .join(" · ");
}

interface ContactLookupComboboxProps {
  /** ID del contacto seleccionado (controlado por el formulario padre). */
  value: string;
  /** Se llama al elegir un contacto existente o al crear uno al vuelo. */
  onContactSelected: (contact: Contact, branchId?: string | null) => void;
  /** Se llama al quitar el contacto seleccionado. */
  onClear?: () => void;
  disabled?: boolean;
  inputId?: string;
  placeholder?: string;
}

/**
 * Autocomplete with Lookup (typeahead) de contactos con búsqueda remota:
 * al escribir nombre, teléfono, correo o cuenta consulta la base de datos,
 * muestra coincidencias con sus datos relacionados y, al seleccionar una,
 * completa el formulario con nombre, correo, teléfono, cuenta y rol.
 *
 * Si no hay coincidencias (o la persona no está en la lista), ofrece
 * "Crear nuevo contacto" al vuelo (Create on the fly): el alta ocurre dentro
 * del mismo formulario y el contacto queda seleccionado sin perder lo ya capturado.
 */
export function ContactLookupCombobox({
  value,
  onContactSelected,
  onClear,
  disabled,
  inputId,
  placeholder = "Buscar por nombre, teléfono, correo o cuenta...",
}: ContactLookupComboboxProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [selectedContact, setSelectedContact] = useState<Contact | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [createInitialQuery, setCreateInitialQuery] = useState("");

  const debouncedQuery = useDebounce(query, SEARCH_DEBOUNCE_MS);
  const trimmedQuery = debouncedQuery.trim();
  const canSearch =
    MIN_SEARCH_LENGTH <= trimmedQuery.length && !selectedContact && !showCreateForm;

  const {
    data: results = [],
    isFetching: isSearching,
    isError: searchError,
    isSuccess: searchSuccess,
  } = useQuery({
    queryKey: ["contact-lookup", trimmedQuery],
    queryFn: () => contactService.searchRemote(trimmedQuery),
    enabled: canSearch,
    staleTime: 1000 * 30,
  });

  // Si el padre limpia el valor (p. ej. al crear el ticket), se limpia la selección local
  useEffect(() => {
    if (!value && selectedContact) {
      setSelectedContact(null);
      setQuery("");
      setShowCreateForm(false);
      setIsOpen(false);
    }
  }, [value, selectedContact]);

  // Cierre al hacer clic fuera del componente
  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [isOpen]);

  const handleSelect = (contact: Contact) => {
    setSelectedContact(contact);
    setIsOpen(false);
    setQuery("");
    onContactSelected(contact, null);
  };

  const handleClear = () => {
    setSelectedContact(null);
    setQuery("");
    setShowCreateForm(false);
    setIsOpen(false);
    onClear?.();
  };

  const handleOpenCreateForm = () => {
    setCreateInitialQuery(query.trim());
    setIsOpen(false);
    setShowCreateForm(true);
  };

  const handleCreated = (contact: Contact, branchId: string | null) => {
    setSelectedContact(contact);
    setShowCreateForm(false);
    setQuery("");
    setIsOpen(false);
    onContactSelected(contact, branchId);
  };

  const handleQueryChange = (nextQuery: string) => {
    setQuery(nextQuery);
    setHighlightedIndex(0);
    setIsOpen(true);
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (!isOpen) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setHighlightedIndex((prev) => Math.min(prev + 1, results.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setHighlightedIndex((prev) => Math.max(prev - 1, 0));
    } else if (event.key === "Enter") {
      const contact = results[highlightedIndex] ?? results[0];
      if (contact) {
        event.preventDefault();
        handleSelect(contact);
      }
    } else if (event.key === "Escape") {
      setIsOpen(false);
    }
  };

  if (selectedContact) {
    return (
      <div className="flex items-start justify-between gap-2 rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-2.5 text-slate-100">
        <div className="min-w-0 space-y-0.5">
          <p className="flex items-center gap-1.5 truncate text-sm font-medium text-slate-100">
            <User className="h-4 w-4 shrink-0 text-slate-400" />
            {selectedContact.full_name}
          </p>
          <p className="truncate text-xs text-slate-400">
            {contactSummaryLine(selectedContact)}
          </p>
          {(selectedContact.email || selectedContact.phone) && (
            <p className="flex flex-wrap items-center gap-x-3 text-xs text-slate-400">
              {selectedContact.email && (
                <span className="inline-flex items-center gap-1">
                  <Mail className="h-3 w-3" /> {selectedContact.email}
                </span>
              )}
              {selectedContact.phone && (
                <span className="inline-flex items-center gap-1">
                  <Phone className="h-3 w-3" /> {selectedContact.phone}
                </span>
              )}
              {selectedContact.accounts?.commercial_name && (
                <span className="inline-flex items-center gap-1">
                  <Building2 className="h-3 w-3" /> {selectedContact.accounts.commercial_name}
                </span>
              )}
            </p>
          )}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7 shrink-0 text-slate-400 hover:bg-white/[0.06] hover:text-slate-100"
          onClick={handleClear}
          disabled={disabled}
          aria-label="Quitar contacto seleccionado"
        >
          <X className="h-4 w-4" />
        </Button>
      </div>
    );
  }

  const hasSearched = canSearch && searchSuccess && !isSearching;
  const showDropdown = isOpen && !showCreateForm;

  return (
    <div className="space-y-1.5">
      <div ref={containerRef} className="relative">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <Input
            id={inputId}
            value={query}
            onChange={(e) => handleQueryChange(e.target.value)}
            onFocus={() => setIsOpen(true)}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            autoComplete="off"
            disabled={disabled}
            role="combobox"
            aria-expanded={showDropdown}
            aria-controls={inputId ? `${inputId}-listbox` : undefined}
            aria-autocomplete="list"
            className="h-9 rounded-lg border-white/[0.08] bg-[#0B0E14] pl-9 pr-9 text-sm text-slate-200 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus-visible:border-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:ring-offset-0"
          />
          {isSearching && (
            <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-slate-400" />
          )}
        </div>

        {showDropdown && trimmedQuery.length >= MIN_SEARCH_LENGTH && (
          <div className="absolute inset-x-0 top-full z-50 mt-1 max-h-72 overflow-y-auto rounded-xl border border-white/[0.08] bg-[#171C2A] text-slate-100 shadow-2xl shadow-black/60">
            {searchError ? (
              <p className="px-3 py-3 text-xs text-red-400">
                No se pudo buscar contactos. Intenta de nuevo o crea uno nuevo.
              </p>
            ) : isSearching ? (
              <p className="flex items-center gap-2 px-3 py-3 text-xs text-slate-400">
                <Loader2 className="h-4 w-4 animate-spin" /> Buscando contactos…
              </p>
            ) : hasSearched && results.length === 0 ? (
              <p className="px-3 py-3 text-xs text-slate-400">
                Sin coincidencias para «{trimmedQuery}».
              </p>
            ) : (
              <ul
                id={inputId ? `${inputId}-listbox` : undefined}
                role="listbox"
                aria-label="Contactos coincidentes"
              >
                {results.map((contact, index) => (
                  <li key={contact.id}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={index === highlightedIndex}
                      onMouseEnter={() => setHighlightedIndex(index)}
                      onClick={() => handleSelect(contact)}
                      className={cn(
                        "w-full px-3 py-2 text-left text-slate-100 transition-colors hover:bg-white/[0.08] data-[highlighted]:bg-white/[0.08]",
                        index === highlightedIndex && "bg-white/[0.08]"
                      )}
                    >
                      <span className="block truncate text-sm font-medium text-slate-100">
                        {contact.full_name}
                      </span>
                      <span className="block truncate text-xs text-slate-400">
                        {contactSummaryLine(contact)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <button
              type="button"
              onClick={handleOpenCreateForm}
              className="flex w-full items-center gap-2 border-t border-white/[0.08] px-3 py-2.5 text-left text-sm font-medium text-indigo-300 transition-colors hover:bg-white/[0.08] hover:text-indigo-200"
            >
              <UserPlus className="h-4 w-4 shrink-0" />
              {hasSearched && results.length === 0
                ? `+ Crear nuevo contacto para «${trimmedQuery}»`
                : "+ Crear nuevo contacto"}
            </button>
          </div>
        )}
      </div>

      {!showCreateForm && trimmedQuery.length === 1 && (
        <p className="text-xs text-slate-500">
          Escribe al menos {MIN_SEARCH_LENGTH} caracteres para buscar.
        </p>
      )}

      {showCreateForm ? (
        <QuickCreateContactForm
          initialQuery={createInitialQuery}
          onCancel={() => setShowCreateForm(false)}
          onCreated={handleCreated}
        />
      ) : (
        <button
          type="button"
          onClick={handleOpenCreateForm}
          disabled={disabled}
          className="text-xs font-medium text-indigo-300 transition-colors hover:text-indigo-200 hover:underline disabled:no-underline disabled:opacity-50"
        >
          + Crear nuevo contacto
        </button>
      )}
    </div>
  );
}

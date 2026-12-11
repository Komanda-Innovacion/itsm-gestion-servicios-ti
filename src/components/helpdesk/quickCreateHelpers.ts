export interface DatosCreacionAlVuelo {
  fullName: string;
  email: string;
  phone: string;
  accountId: string | null;
  newAccountName: string;
  branchId: string | null;
  newBranchName: string;
  allBranchesAccess: boolean;
}

/**
 * Clasifica el término buscado en el typeahead para precargar el alta al vuelo:
 * si parece correo va a "email", si parece teléfono (solo dígitos y símbolos)
 * va a "phone" y en cualquier otro caso se asume que es el nombre.
 */
export function clasificarTerminoBusqueda(termino: string): {
  full_name: string;
  phone: string;
  email: string;
} {
  const texto = termino.trim();
  const esCorreo = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(texto);
  const digitos = texto.replace(/\D/g, "").length;
  const esTelefono = /^\+?[\d\s\-()]+$/.test(texto) && digitos >= 7;

  if (esCorreo) return { full_name: "", phone: "", email: texto };
  if (esTelefono) return { full_name: "", phone: texto, email: "" };
  return { full_name: texto, phone: "", email: "" };
}

/** Valida el formulario de alta al vuelo. Devuelve el mensaje de error o null si es válido. */
export function validarFormularioCreacion(datos: DatosCreacionAlVuelo): string | null {
  if (!datos.fullName.trim()) return "El nombre completo del contacto es obligatorio.";

  if (datos.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(datos.email.trim())) {
    return "El correo capturado no tiene un formato válido.";
  }

  const digitosTelefono = datos.phone.replace(/\D/g, "").length;
  if (datos.phone.trim() && digitosTelefono < 7) {
    return "El teléfono debe tener al menos 7 dígitos.";
  }

  if (!datos.accountId && !datos.newAccountName.trim()) {
    return "Selecciona una cuenta existente o escribe el nombre de una cuenta nueva.";
  }

  if (!datos.allBranchesAccess && !datos.branchId && !datos.newBranchName.trim()) {
    return "Selecciona una sucursal existente o escribe el nombre de una sucursal nueva.";
  }

  return null;
}

import DOMPurify from "dompurify";

// Enhanced password validation with stricter requirements
export const validatePassword = (password: string) => {
  const errors: string[] = [];

  if (password.length < 8) {
    errors.push("La contraseña debe tener al menos 8 caracteres");
  }

  if (!/[A-Z]/.test(password)) {
    errors.push("La contraseña debe contener al menos una letra mayúscula");
  }

  if (!/[a-z]/.test(password)) {
    errors.push("La contraseña debe contener al menos una letra minúscula");
  }

  if (!/[0-9]/.test(password)) {
    errors.push("La contraseña debe contener al menos un número");
  }

  if (!/[!@#$%^&*(),.?":{}|<>]/.test(password)) {
    errors.push("La contraseña debe contener al menos un carácter especial");
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
};

// Email validation result interface
export interface EmailValidationResult {
  isValid: boolean;
  error?: string;
}

// Enhanced email validation with comprehensive checks
export const validateEmail = (email: string): EmailValidationResult => {
  if (!email || typeof email !== "string") {
    return { isValid: false, error: "Email es requerido" };
  }

  const trimmedEmail = email.trim();

  if (trimmedEmail.length === 0) {
    return { isValid: false, error: "Email no puede estar vacío" };
  }

  if (trimmedEmail.length < 5) {
    return { isValid: false, error: "Email demasiado corto" };
  }

  if (trimmedEmail.length > 254) {
    return { isValid: false, error: "Email demasiado largo" };
  }

  // Check for invalid characters
  const invalidChars = /[<>"'()[\]\\|,;:\s]/;
  if (invalidChars.test(trimmedEmail)) {
    return { isValid: false, error: "Email contiene caracteres inválidos" };
  }

  // RFC 5322 inspired regex for email validation
  const emailRegex =
    /^[a-zA-Z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-zA-Z0-9!#$%&'*+/=?^_`{|}~-]+)*@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

  if (!emailRegex.test(trimmedEmail)) {
    return { isValid: false, error: "Formato de email inválido" };
  }

  return { isValid: true };
};

// Legacy function for backward compatibility
export const isValidEmail = (email: string): boolean => {
  return validateEmail(email).isValid;
};

// Enhanced text sanitization
export const sanitizeText = (text: string): string => {
  if (!text) return "";

  // Remove potentially dangerous characters
  let sanitized = text.replace(/[<>"'&]/g, "");

  // Trim whitespace
  sanitized = sanitized.trim();

  // Limit length to prevent buffer overflow attacks
  if (sanitized.length > 1000) {
    sanitized = sanitized.substring(0, 1000);
  }

  return DOMPurify.sanitize(sanitized);
};

// File upload validation
export const validateFileUpload = (file: File) => {
  const errors: string[] = [];
  const maxSize = 10 * 1024 * 1024; // 10MB
  const allowedTypes = [
    "image/jpeg",
    "image/png",
    "image/gif",
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ];

  if (file.size > maxSize) {
    errors.push("El archivo es demasiado grande. Tamaño máximo: 10MB");
  }

  if (!allowedTypes.includes(file.type)) {
    errors.push("Tipo de archivo no permitido");
  }

  // Check for suspicious file names
  if (/[<>:"/\\|?*]/.test(file.name)) {
    errors.push("Nombre de archivo contiene caracteres no válidos");
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
};

// Input length validation
export const validateInputLength = (
  input: string,
  minLength: number = 0,
  maxLength: number = 1000,
) => {
  const trimmed = input.trim();
  return trimmed.length >= minLength && trimmed.length <= maxLength;
};

// Validate serial numbers and model numbers
export const validateSerialNumber = (serial: string): boolean => {
  // Allow alphanumeric characters, hyphens, and underscores
  const serialRegex = /^[A-Za-z0-9\-_]{1,50}$/;
  return serialRegex.test(serial);
};

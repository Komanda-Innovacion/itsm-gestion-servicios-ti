export const validarLogotipo = async (archivo: File): Promise<void> => {
  const tiposPermitidos = ["image/png", "image/jpeg", "image/webp"];
  if (!tiposPermitidos.includes(archivo.type)) {
    throw new Error("Usa una imagen PNG, JPG o WebP. No se admiten archivos SVG.");
  }
  if (archivo.size > 2 * 1024 * 1024) {
    throw new Error("El logotipo debe pesar 2 MB o menos.");
  }

  const dimensiones = await new Promise<{ ancho: number; alto: number }>((resolve, reject) => {
    const imagen = new Image();
    const url = URL.createObjectURL(archivo);
    imagen.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ ancho: imagen.naturalWidth, alto: imagen.naturalHeight });
    };
    imagen.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("No se pudo leer la imagen seleccionada."));
    };
    imagen.src = url;
  });

  if (dimensiones.ancho > 1600 || dimensiones.alto > 600) {
    throw new Error("Las dimensiones máximas permitidas son 1600 × 600 px.");
  }
};

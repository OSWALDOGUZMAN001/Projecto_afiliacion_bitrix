/*
Dirección del backend.

- Local (npm run dev): http://localhost:3000
- Servidor (npm run build): misma dirección de la página
  (con su subcarpeta, ej. /Afiliaciones/api); Apache reenvía /api al backend.
- PUBLIC_API_URL en .env la reemplaza si se necesita otra.
*/

export const API_BASE =
    import.meta.env.PUBLIC_API_URL ??
    (import.meta.env.DEV
        ? "http://localhost:3000"
        : import.meta.env.BASE_URL.replace(/\/$/, ""));

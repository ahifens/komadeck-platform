/** Errores de dominio que los handlers traducen a códigos HTTP. */
export class NotFoundError extends Error {}
export class ForbiddenError extends Error {}
export class RateLimitedError extends Error {}

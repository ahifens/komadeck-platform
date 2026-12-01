// ⚠️ ARCHIVO GENERADO desde packages/shared. No lo edites: ejecuta `pnpm sync:shared`.
import type {
  Channel,
  ClientStatus,
  ContactOrigin,
  DeliveryStatus,
  SocialNetwork,
  SocialStatus,
} from './database.ts';

/** Etiquetas en español (tuteo) para los valores de la base de datos. */
export const clientStatusLabels: Record<ClientStatus, string> = {
  new: 'Nuevo',
  in_conversation: 'En conversación',
  quote_sent: 'Presupuesto enviado',
  client: 'Cliente',
  lost: 'Perdido',
};
export const clientStatusOrder: ClientStatus[] = [
  'new',
  'in_conversation',
  'quote_sent',
  'client',
  'lost',
];

export const contactOriginLabels: Record<ContactOrigin, string> = {
  chat: 'Chat',
  form: 'Formulario',
  email: 'Correo',
  manual: 'Añadido a mano',
};

export const channelLabels: Record<Channel, string> = { chat: 'Chat', email: 'Correo' };

export const socialNetworkLabels: Record<SocialNetwork, string> = {
  instagram: 'Instagram',
  facebook: 'Facebook',
  linkedin: 'LinkedIn',
};
export const socialNetworks: SocialNetwork[] = ['instagram', 'facebook', 'linkedin'];

export const socialStatusLabels: Record<SocialStatus, string> = {
  pending: 'Pendiente',
  published: 'Publicado',
  error: 'Error',
};

/** Sectores sugeridos en el alta (el campo es libre). */
export const suggestedSectors = [
  'Fotografía',
  'Interiorismo',
  'Reformas',
  'Carpintería',
  'Diseño gráfico',
  'Peluquería y estética',
  'Tatuaje',
  'Jardinería',
  'Arquitectura',
  'Ilustración',
  'Otro',
] as const;

export const deliveryStatusLabels: Record<DeliveryStatus, string> = {
  sent: 'Enviado',
  simulated: 'Simulado (no enviado)',
  failed: 'No se pudo enviar',
};

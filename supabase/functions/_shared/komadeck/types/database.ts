// ⚠️ ARCHIVO GENERADO desde packages/shared. No lo edites: ejecuta `pnpm sync:shared`.
import type { BackgroundPreset } from './backgrounds.ts';
import type { MemberColor } from './calendar.ts';
import type { DepositStatus, InvoiceLine, InvoiceStatus, PaymentMethod } from './billing.ts';
/**
 * Tipos de la base de datos en el formato de `supabase gen types typescript`.
 * Si cambias migraciones, regénéralos con:
 *   pnpm supabase gen types typescript --local > packages/shared/src/types/database.ts
 * (y vuelve a añadir los alias del final).
 */
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

type Timestamps = { created_at: string };

type Table<Row, Required extends keyof Row, Ro extends keyof Row = never> = {
  Row: Row;
  Insert: Pick<Row, Required> & Partial<Omit<Row, Required | Ro>>;
  Update: Partial<Omit<Row, Ro>>;
  Relationships: [];
};

export type ClientStatus = 'new' | 'in_conversation' | 'quote_sent' | 'client' | 'lost';
export type ContactOrigin = 'chat' | 'form' | 'email' | 'manual';
export type Channel = 'chat' | 'email';
export type MessageAuthor = 'client' | 'business';
export type SocialNetwork = 'instagram' | 'facebook' | 'linkedin';
export type SocialStatus = 'pending' | 'published' | 'error';
export type DeliveryStatus = 'sent' | 'simulated' | 'failed';
export type BusinessRole = 'owner' | 'admin' | 'member';

export type NotificationSettings = { messages: boolean; new_clients: boolean; social: boolean };
export type SocialLinks = Partial<Record<SocialNetwork | 'tiktok' | 'x' | 'youtube', string>>;
export type Attachment = { path: string; name: string; mime: string; size: number };

export type BusinessRow = Timestamps & {
  id: string;
  owner_id: string;
  name: string;
  slug: string;
  tagline: string | null;
  description: string | null;
  logo_url: string | null;
  cover_url: string | null;
  background_preset: BackgroundPreset;
  background_url: string | null;
  sector: string | null;
  city: string | null;
  contact_email: string | null;
  phone: string | null;
  website: string | null;
  social_links: SocialLinks;
  connected_networks: SocialNetwork[];
  notification_settings: NotificationSettings;
  published: boolean;
  is_demo: boolean;
  updated_at: string;
};

export type PublicBusinessRow = Pick<
  BusinessRow,
  | 'id'
  | 'name'
  | 'slug'
  | 'tagline'
  | 'description'
  | 'logo_url'
  | 'cover_url'
  | 'sector'
  | 'city'
  | 'contact_email'
  | 'phone'
  | 'website'
  | 'social_links'
  | 'is_demo'
  | 'created_at'
  | 'background_preset'
  | 'background_url'
>;

export type DirectoryBusinessRow = Pick<
  BusinessRow,
  | 'id'
  | 'name'
  | 'slug'
  | 'tagline'
  | 'logo_url'
  | 'cover_url'
  | 'sector'
  | 'city'
  | 'is_demo'
  | 'created_at'
> & { total_count: number };

export type WorkRow = Timestamps & {
  id: string;
  business_id: string;
  title: string;
  slug: string;
  description: string | null;
  category: string | null;
  published: boolean;
  published_at: string | null;
  publish_to_social: boolean;
  social_text: string | null;
  updated_at: string;
};

export type WorkImageRow = Timestamps & {
  id: string;
  work_id: string;
  business_id: string;
  storage_path: string;
  width: number | null;
  height: number | null;
  alt: string | null;
  position: number;
};

export type ClientRow = Timestamps & {
  id: string;
  business_id: string;
  name: string;
  email: string | null;
  phone: string | null;
  status: ClientStatus;
  notes: string | null;
  origin: ContactOrigin;
  last_contact_at: string | null;
  tax_id: string | null;
  billing_address: string | null;
  updated_at: string;
};

export type ClientWorkRow = Timestamps & {
  client_id: string;
  work_id: string;
  business_id: string;
};

export type ConversationRow = Timestamps & {
  id: string;
  business_id: string;
  client_id: string;
  channel: Channel;
  subject: string | null;
  visitor_id: string | null;
  reply_token: string;
  last_message_at: string;
  last_message_preview: string | null;
  unread_count: number;
};

export type MessageRow = Timestamps & {
  id: string;
  conversation_id: string;
  business_id: string;
  author: MessageAuthor;
  body: string;
  attachments: Attachment[];
  email_message_id: string | null;
  read_at: string | null;
  /** Solo en correos enviados por el empresario. */
  delivery_status: DeliveryStatus | null;
  delivery_error: string | null;
};

export type SocialPostRow = Timestamps & {
  id: string;
  work_id: string;
  business_id: string;
  network: SocialNetwork;
  status: SocialStatus;
  text: string | null;
  url: string | null;
  external_id: string | null;
  error: string | null;
  updated_at: string;
};

export type PushTokenRow = Timestamps & {
  id: string;
  user_id: string;
  business_id: string;
  token: string;
  platform: 'ios' | 'android' | 'web' | null;
  last_seen_at: string;
};

export type BusinessMemberRow = Timestamps & {
  business_id: string;
  user_id: string;
  role: BusinessRole;
  email: string | null;
  full_name: string | null;
  color: MemberColor;
};

export type BillingProfileRow = {
  business_id: string;
  legal_name: string;
  tax_id: string;
  address: string;
  postal_code: string;
  city: string;
  province: string | null;
  iban: string | null;
  invoice_prefix: string;
  default_vat: number;
  default_irpf: number;
  deposit_percent: number;
  payment_terms: string | null;
  stripe_account_id: string | null;
  stripe_charges_enabled: boolean;
  updated_at: string;
};

export type DepositRow = Timestamps & {
  id: string;
  business_id: string;
  client_id: string;
  concept: string;
  total_cents: number;
  percent: number;
  amount_cents: number;
  status: DepositStatus;
  payment_method: PaymentMethod | null;
  stripe_session_id: string | null;
  checkout_url: string | null;
  checkout_expires_at: string | null;
  stripe_payment_intent: string | null;
  paid_at: string | null;
  invoice_id: string | null;
  created_by: string | null;
  updated_at: string;
};

export type InvoiceRow = Timestamps & {
  id: string;
  business_id: string;
  client_id: string;
  number: string;
  year: number;
  seq: number;
  issue_date: string;
  due_date: string | null;
  lines: (InvoiceLine & { total_cents: number })[];
  vat_rate: number;
  irpf_rate: number;
  vat_exempt_reason: string | null;
  subtotal_cents: number;
  vat_cents: number;
  irpf_cents: number;
  total_cents: number;
  deposit_cents: number;
  due_cents: number;
  issuer: {
    legal_name: string;
    tax_id: string;
    address: string;
    postal_code: string;
    city: string;
    province: string | null;
    iban: string | null;
    payment_terms: string | null;
  };
  customer: { name: string; tax_id: string | null; address: string | null; email: string | null };
  notes: string | null;
  status: InvoiceStatus;
  sent_at: string | null;
  sent_to: string | null;
  paid_at: string | null;
  payment_method: PaymentMethod | null;
  created_by: string | null;
};

export type AdminPinResult = { ok: boolean; message: string; unlocked_until: string | null };

export type DeadlineRow = Timestamps & {
  id: string;
  business_id: string;
  title: string;
  due_date: string;
  notes: string | null;
  assignee_id: string | null;
  client_id: string | null;
  done: boolean;
  created_by: string | null;
  updated_at: string;
};

export type BusinessInvitationRow = Timestamps & {
  id: string;
  business_id: string;
  email: string;
  role: BusinessRole;
  invited_by: string | null;
  expires_at: string;
  accepted_at: string | null;
};

export type PricingRow = {
  id: boolean;
  included_members: number;
  extra_member_cents: number;
  base_plan_cents: number;
  currency: string;
  period: 'month' | 'year';
};

export type TeamUsage = {
  members: number;
  pending_invitations: number;
  included_members: number;
  extra_members: number;
  extra_member_cents: number;
  extra_total_cents: number;
  /** Cuota fija del plan base (céntimos). */
  base_plan_cents: number;
  /** Plan base + miembros extra (céntimos). */
  total_cents: number;
  currency: string;
  period: 'month' | 'year';
};

export type MyInvitation = {
  id: string;
  business_id: string;
  business_name: string;
  role: BusinessRole;
  invited_by_name: string | null;
  expires_at: string;
};

export type Database = {
  public: {
    Tables: {
      businesses: Table<
        BusinessRow,
        'owner_id' | 'name' | 'slug',
        'id' | 'created_at' | 'updated_at'
      >;
      works: Table<WorkRow, 'business_id' | 'title' | 'slug', 'id' | 'created_at' | 'updated_at'>;
      work_images: Table<
        WorkImageRow,
        'work_id' | 'business_id' | 'storage_path',
        'id' | 'created_at'
      >;
      clients: Table<ClientRow, 'business_id' | 'name', 'id' | 'created_at' | 'updated_at'>;
      client_works: Table<ClientWorkRow, 'client_id' | 'work_id' | 'business_id', 'created_at'>;
      conversations: Table<
        ConversationRow,
        'business_id' | 'client_id' | 'channel',
        'id' | 'created_at' | 'reply_token'
      >;
      messages: Table<MessageRow, 'conversation_id' | 'author' | 'body', 'id' | 'created_at'> & {
        // business_id lo rellena un trigger; se puede omitir al insertar.
        Insert: { business_id?: string };
      };
      social_posts: Table<
        SocialPostRow,
        'work_id' | 'business_id' | 'network',
        'id' | 'created_at' | 'updated_at'
      >;
      push_tokens: Table<PushTokenRow, 'user_id' | 'business_id' | 'token', 'id' | 'created_at'>;
      business_members: Table<BusinessMemberRow, 'business_id' | 'user_id', 'created_at'>;
      business_invitations: Table<
        BusinessInvitationRow,
        'business_id' | 'email',
        'id' | 'created_at'
      >;
      pricing: Table<PricingRow, never>;
      deadlines: Table<
        DeadlineRow,
        'business_id' | 'title' | 'due_date',
        'id' | 'created_at' | 'updated_at'
      >;
      billing_profiles: Table<
        BillingProfileRow,
        'business_id' | 'legal_name' | 'tax_id' | 'address' | 'postal_code' | 'city',
        'updated_at'
      >;
      deposits: Table<DepositRow, never>;
      invoices: Table<InvoiceRow, never>;
    };
    Views: {
      public_businesses: { Row: PublicBusinessRow; Relationships: [] };
    };
    Functions: {
      create_deposit: {
        Args: { p_client_id: string; p_concept: string; p_total_cents: number; p_percent: number };
        Returns: DepositRow;
      };
      mark_deposit_paid: {
        Args: { p_deposit_id: string; p_method: PaymentMethod };
        Returns: DepositRow;
      };
      cancel_deposit: { Args: { p_deposit_id: string }; Returns: DepositRow };
      issue_invoice: {
        Args: {
          p_client_id: string;
          p_lines: InvoiceLine[];
          p_vat_rate: number;
          p_irpf_rate: number;
          p_vat_exempt_reason?: string | null;
          p_due_date?: string | null;
          p_notes?: string | null;
          p_deposit_ids?: string[];
        };
        Returns: InvoiceRow;
      };
      mark_invoice_sent: { Args: { p_invoice_id: string; p_to: string }; Returns: InvoiceRow };
      mark_invoice_paid: {
        Args: { p_invoice_id: string; p_method: PaymentMethod };
        Returns: InvoiceRow;
      };
      admin_pin_status: {
        Args: Record<string, never>;
        Returns: {
          has_pin: boolean;
          unlocked_until: string | null;
          locked_until: string | null;
          can_reset: boolean;
        }[];
      };
      unlock_admin: { Args: { p_pin: string }; Returns: AdminPinResult[] };
      set_admin_pin: {
        Args: { p_new: string; p_current?: string | null };
        Returns: AdminPinResult[];
      };
      lock_admin: { Args: Record<string, never>; Returns: undefined };
      set_member_color: { Args: { p_user_id: string; p_color: MemberColor }; Returns: undefined };
      mark_conversation_read: { Args: { p_conversation_id: string }; Returns: undefined };
      hit_rate_limit: {
        Args: { p_key: string; p_max: number; p_window_seconds: number };
        Returns: boolean;
      };
      submit_contact: {
        Args: {
          p_business_slug: string;
          p_name: string;
          p_email: string;
          p_message: string;
          p_phone?: string | null;
          p_origin?: ContactOrigin;
          p_visitor_id?: string | null;
        };
        Returns: {
          business_id: string;
          client_id: string;
          conversation_id: string;
          message_id: string;
          is_new_client: boolean;
        }[];
      };
      search_businesses: {
        Args: {
          p_query?: string | null;
          p_sector?: string | null;
          p_city?: string | null;
          p_limit?: number;
          p_offset?: number;
        };
        Returns: DirectoryBusinessRow[];
      };
      visitor_send_message: {
        Args: { p_conversation_id: string; p_visitor_id: string; p_body: string };
        Returns: { business_id: string; client_id: string; message_id: string }[];
      };
      receive_email_reply: {
        Args: {
          p_reply_token: string;
          p_from_email: string;
          p_body: string;
          p_email_message_id: string;
        };
        Returns: {
          business_id: string;
          client_id: string;
          conversation_id: string;
          message_id: string;
          duplicate: boolean;
        }[];
      };
      invite_member: {
        Args: { p_email: string; p_role?: BusinessRole };
        Returns: BusinessInvitationRow;
      };
      my_invitations: { Args: Record<string, never>; Returns: MyInvitation[] };
      accept_invitation: { Args: { p_invitation_id: string }; Returns: string };
      remove_member: { Args: { p_user_id: string }; Returns: number };
      set_member_role: { Args: { p_user_id: string; p_role: BusinessRole }; Returns: undefined };
      leave_business: { Args: Record<string, never>; Returns: undefined };
      team_usage: { Args: Record<string, never>; Returns: TeamUsage[] };
      register_push_token: { Args: { p_token: string; p_platform: string }; Returns: undefined };
      unregister_push_token: { Args: { p_token: string }; Returns: undefined };
      directory_facets: {
        Args: Record<string, never>;
        Returns: { kind: 'sector' | 'city'; value: string; total: number }[];
      };
    };
    Enums: {
      client_status: ClientStatus;
      contact_origin: ContactOrigin;
      channel: Channel;
      message_author: MessageAuthor;
      social_network: SocialNetwork;
      social_status: SocialStatus;
      business_role: BusinessRole;
    };
    CompositeTypes: Record<string, never>;
  };
};

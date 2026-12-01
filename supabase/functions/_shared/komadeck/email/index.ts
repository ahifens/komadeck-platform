// ⚠️ ARCHIVO GENERADO desde packages/shared. No lo edites: ejecuta `pnpm sync:shared`.
/** Utilidades de correo compartidas (Edge Functions y tests). */

/** Dirección de respuesta única por conversación: reply+<token>@<dominio de recepción>. */
export function replyAddress(token: string, inboundDomain: string): string {
  return `reply+${token}@${inboundDomain}`;
}

/** Busca el token en una lista de destinatarios ("Nombre <reply+abc@x>" o "reply+abc@x"). */
export function extractReplyToken(recipients: string[]): string | null {
  for (const r of recipients) {
    const m = /reply\+([a-f0-9]{16,64})@/i.exec(r);
    if (m?.[1]) return m[1].toLowerCase();
  }
  return null;
}

/** "Marta <marta@example.com>" → "marta@example.com" */
export function parseEmailAddress(value: string): string {
  const m = /<([^>]+)>/.exec(value);
  return (m?.[1] ?? value).trim().toLowerCase();
}

const QUOTE_MARKERS = [
  /^\s*El .{3,120}(escribió|escribio)\s*:\s*$/i, // Gmail/Apple en español
  /^\s*On .{3,160}wrote\s*:\s*$/i, // inglés
  /^\s*-{2,}\s*(Mensaje original|Original Message)\s*-{2,}\s*$/i,
  /^\s*_{5,}\s*$/, // separador de Outlook
  /^\s*(De|From)\s*:\s.+$/i, // cabeceras citadas de Outlook
  /^\s*Enviado desde mi (iPhone|Android|móvil)/i,
  /^\s*Sent from my /i,
];

/** Quita la parte citada de una respuesta de email para guardar solo lo nuevo. */
export function stripQuotedReply(text: string): string {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    // Gmail parte "El lun, 1 dic 2026 a las 10:00, X <x@y>\nescribió:" en dos líneas.
    const joined = i + 1 < lines.length ? `${line} ${lines[i + 1]}` : line;
    if (QUOTE_MARKERS.some((re) => re.test(line) || re.test(joined))) break;
    if (/^\s*>/.test(line)) continue;
    out.push(line);
  }
  const cleaned = out
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return cleaned || text.trim();
}

/** Texto plano a partir de HTML (por si el email no trae versión de texto). */
export function htmlToText(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function escapeHtml(s: string): string {
  return s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );
}

/** Correo de respuesta del empresario (texto y HTML sencillo, sin seguimiento). */
export function buildReplyEmail(opts: { businessName: string; body: string; publicUrl: string }) {
  const text = `${opts.body}\n\n—\n${opts.businessName}\n${opts.publicUrl}`;
  const paragraphs = escapeHtml(opts.body)
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 14px">${p.replace(/\n/g, '<br>')}</p>`)
    .join('');
  const html = `<!doctype html><html lang="es"><body style="margin:0;padding:24px;background:#F8F9FA;font-family:Arial,Helvetica,sans-serif;color:#140E2E;font-size:16px;line-height:1.5">
<div style="max-width:560px;margin:0 auto;background:#FFFFFF;border-radius:20px;padding:28px">${paragraphs}
<p style="margin:24px 0 0;color:#646075;font-size:14px">—<br><strong style="color:#140E2E">${escapeHtml(opts.businessName)}</strong><br><a href="${escapeHtml(opts.publicUrl)}" style="color:#D4006F">${escapeHtml(opts.publicUrl.replace(/^https?:\/\//, ''))}</a></p>
</div></body></html>`;
  return { text, html };
}

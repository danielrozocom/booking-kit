/**
 * Plantilla de correo genérica y personalizable. El kit no impone marca:
 * cada proyecto pasa su nombre, logo y color de acento.
 */

export type EmailBranding = {
  name: string;
  logoUrl?: string;
  accentColor?: string;
  footer?: string;
};

export type EmailRow = { label: string; value: string };
export type EmailAction = { label: string; href: string };

export type EmailShellOptions = {
  branding: EmailBranding;
  eyebrow?: string;
  title: string;
  intro: string;
  rows?: EmailRow[];
  cta?: EmailAction;
  secondaryCta?: EmailAction;
  note?: string;
  recipient?: string;
};

export const escapeHtml = (value: string): string =>
  value.replace(/[&<>"']/g, (char) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char,
  );

/** Arma el HTML del correo con estilos en línea compatibles con los clientes de correo. */
export function emailShell(options: EmailShellOptions): string {
  const accent = options.branding.accentColor ?? "#18181b";
  const rows = (options.rows ?? [])
    .map(
      (row) =>
        `<tr><td style="padding:6px 0;font-size:13px;color:#71717a;width:38%">${escapeHtml(row.label)}</td><td style="padding:6px 0;font-size:13px;color:#18181b;font-weight:500">${escapeHtml(row.value)}</td></tr>`,
    )
    .join("");

  const actions = [options.cta, options.secondaryCta].filter(Boolean) as EmailAction[];
  const buttons = actions
    .map(
      (action, index) =>
        `<div style="margin:0 0 10px">${
          index === 0
            ? `<a href="${escapeHtml(action.href)}" style="display:inline-block;background:${escapeHtml(accent)};color:#fff;text-decoration:none;font-size:14px;font-weight:600;padding:12px 20px;border-radius:10px">${escapeHtml(action.label)}</a>`
            : `<a href="${escapeHtml(action.href)}" style="display:inline-block;background:#fff;color:#18181b;border:1px solid #e4e4e7;text-decoration:none;font-size:14px;font-weight:600;padding:11px 20px;border-radius:10px">${escapeHtml(action.label)}</a>`
        }</div>`,
    )
    .join("");

  const logo = options.branding.logoUrl
    ? `<div style="margin:0 0 14px"><img src="${escapeHtml(options.branding.logoUrl)}" width="44" height="44" alt="${escapeHtml(options.branding.name)}" style="display:block;border-radius:50%;border:1px solid #e4e4e7" /></div>`
    : "";

  const footer = options.branding.footer
    ? `<p style="margin:18px 0 0;font-size:11px;color:#a1a1aa">${escapeHtml(options.branding.footer)}</p>`
    : "";

  return `<!doctype html>
<html lang="es">
  <body style="margin:0;background:#f4f4f5;font-family:system-ui,-apple-system,'Segoe UI',sans-serif;padding:28px;color:#18181b">
    <div style="max-width:540px;margin:0 auto;background:#fff;border:1px solid #e4e4e7;border-radius:16px;padding:28px">
      ${logo}
      <p style="margin:0 0 4px;font-size:11px;letter-spacing:.18em;text-transform:uppercase;color:#71717a">${escapeHtml(options.eyebrow ?? options.branding.name)}</p>
      <h1 style="margin:0 0 10px;font-size:22px;line-height:1.25">${escapeHtml(options.title)}</h1>
      <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#52525b">${escapeHtml(options.intro)}</p>
      ${rows ? `<table style="width:100%;border-collapse:collapse;border-top:1px solid #f4f4f5;border-bottom:1px solid #f4f4f5;margin-bottom:18px">${rows}</table>` : ""}
      ${buttons}
      ${options.note ? `<p style="margin:18px 0 0;font-size:12px;line-height:1.6;color:#71717a">${escapeHtml(options.note)}</p>` : ""}
      ${
        options.recipient
          ? `<p style="margin:22px 0 0;padding-top:16px;border-top:1px solid #f4f4f5;font-size:11px;line-height:1.6;color:#a1a1aa">Este correo fue enviado a ${escapeHtml(options.recipient)}.</p>`
          : ""
      }
      ${footer}
    </div>
  </body>
</html>`;
}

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
export type EmailRow = {
    label: string;
    value: string;
};
export type EmailAction = {
    label: string;
    href: string;
};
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
export declare const escapeHtml: (value: string) => string;
/** Arma el HTML del correo con estilos en línea compatibles con los clientes de correo. */
export declare function emailShell(options: EmailShellOptions): string;
//# sourceMappingURL=email.d.ts.map
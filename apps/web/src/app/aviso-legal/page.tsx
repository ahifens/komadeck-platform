import type { Metadata } from 'next';
import { LegalPage } from '@/components/LegalPage';
import { legal } from '@/config/legal';
import { canonical } from '@/lib/seo';

export const metadata: Metadata = { title: 'Aviso legal', alternates: canonical('/aviso-legal') };

export default function LegalNoticePage() {
  return (
    <LegalPage title="Aviso legal">
      <h2>1. Datos identificativos</h2>
      <p>
        En cumplimiento de la Ley 34/2002, de servicios de la sociedad de la información y de
        comercio electrónico (LSSI-CE):
      </p>
      <ul>
        <li>Titular: {legal.owner}</li>
        <li>NIF/CIF: {legal.taxId}</li>
        <li>Domicilio: {legal.address}</li>
        <li>Email: {legal.email}</li>
        <li>{legal.registry}</li>
      </ul>

      <h2>2. Objeto</h2>
      <p>
        {legal.domain} es una plataforma donde profesionales y pequeños negocios publican sus
        trabajos y reciben consultas. Cada profesional es responsable de los contenidos que publica
        y de los servicios que ofrece.
      </p>

      <h2>3. Uso de la web</h2>
      <p>
        Te comprometes a usar la web de forma lícita y a no enviar mensajes masivos, ofensivos o que
        infrinjan derechos de terceros. Podemos bloquear envíos abusivos.
      </p>

      <h2>4. Propiedad intelectual</h2>
      <p>
        La marca KomaDeck, su diseño y su código pertenecen a su titular. Las fotos y textos de cada
        trabajo pertenecen a su profesional. No está permitido reutilizarlos sin su permiso.
      </p>

      <h2>5. Responsabilidad</h2>
      <p>
        No nos hacemos responsables de los acuerdos entre profesionales y clientes ni de los
        contenidos publicados por los profesionales, aunque los retiraremos en cuanto tengamos
        conocimiento de que son ilícitos.
      </p>

      <h2>6. Ley aplicable</h2>
      <p>Este aviso se rige por la legislación española.</p>
    </LegalPage>
  );
}

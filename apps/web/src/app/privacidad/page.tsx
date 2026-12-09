import type { Metadata } from 'next';
import { LegalPage } from '@/components/LegalPage';
import { legal } from '@/config/legal';
import { canonical } from '@/lib/seo';

export const metadata: Metadata = {
  title: 'Política de privacidad',
  alternates: canonical('/privacidad'),
};

export default function PrivacyPage() {
  return (
    <LegalPage title="Política de privacidad">
      <p>
        En esta página te explicamos qué datos personales tratamos cuando usas {legal.domain} y
        cuáles son tus derechos, de acuerdo con el Reglamento (UE) 2016/679 (RGPD) y la Ley Orgánica
        3/2018 (LOPDGDD).
      </p>

      <h2>1. Quién es el responsable</h2>
      <ul>
        <li>Titular: {legal.owner}</li>
        <li>NIF/CIF: {legal.taxId}</li>
        <li>Domicilio: {legal.address}</li>
        <li>Email: {legal.email}</li>
      </ul>
      <p>
        Cuando escribes a un profesional desde su página, ese profesional es el{' '}
        <strong>responsable</strong> de tus datos para atender tu consulta, y {legal.owner} actúa
        como <strong>encargado del tratamiento</strong> que le presta el servicio.
      </p>

      <h2>2. Qué datos tratamos</h2>
      <ul>
        <li>
          Formulario de contacto y chat: nombre, email, teléfono (opcional) y el contenido de tu
          mensaje.
        </li>
        <li>
          Datos técnicos mínimos para evitar abusos: un identificador cifrado (hash) de tu dirección
          IP, que no permite identificarte directamente.
        </li>
        <li>
          Chat: un identificador anónimo guardado en tu navegador para que puedas volver a tu
          conversación.
        </li>
      </ul>

      <h2>3. Para qué y con qué base legal</h2>
      <ul>
        <li>
          Atender tu consulta y responderte: tu consentimiento (art. 6.1.a RGPD) y la aplicación de
          medidas precontractuales a petición tuya (art. 6.1.b).
        </li>
        <li>Proteger el servicio frente a spam y abusos: interés legítimo (art. 6.1.f).</li>
      </ul>
      <p>No usamos tus datos para publicidad ni los vendemos a terceros.</p>

      <h2>4. Cuánto tiempo los guardamos</h2>
      <p>
        Mientras el profesional los necesite para atender tu consulta y, después, durante los plazos
        legales aplicables. Los registros antiabuso se borran en 24 horas.
      </p>

      <h2>5. Con quién los compartimos</h2>
      <p>
        Con el profesional al que escribes y con proveedores que nos ayudan a prestar el servicio,
        con contrato de encargo de tratamiento:
      </p>
      <ul>
        <li>
          Supabase (base de datos y alojamiento), con servidores en [región del proyecto, p. ej.
          Unión Europea (Fráncfort)].
        </li>
        <li>Resend (envío de correos).</li>
        <li>
          Stripe (pago de señales con tarjeta). El pago se hace en la página de Stripe y el dinero
          va a la cuenta de Stripe del profesional; KomaDeck no ve ni guarda los datos de tu
          tarjeta.
        </li>
        <li>Vercel (alojamiento de la web).</li>
      </ul>
      <p>
        Si algún proveedor trata datos fuera del Espacio Económico Europeo, lo hace con las
        garantías del RGPD (cláusulas contractuales tipo o decisión de adecuación).
      </p>

      <h2>6. Tus derechos</h2>
      <p>
        Puedes pedir acceso, rectificación, supresión, oposición, limitación y portabilidad de tus
        datos, y retirar tu consentimiento, escribiendo a {legal.email}. Si crees que no hemos
        atendido bien tu solicitud, puedes reclamar ante la Agencia Española de Protección de Datos
        (www.aepd.es).
      </p>

      <h2>7. Cookies</h2>
      <p>
        Esta web no usa cookies de publicidad ni de analítica. Solo guarda en tu navegador lo
        necesario para que el chat funcione (almacenamiento técnico exento de consentimiento).
      </p>
    </LegalPage>
  );
}

import { expect, test } from '@playwright/test';

test.describe('directorio', () => {
  test('lista los profesionales y busca sin tildes', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText(
      'Encuentra ilustradores y artesanos',
    );
    await expect(page.getByRole('link', { name: 'Estudio Lumen (demo)' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Taller Roble (demo)' })).toBeVisible();

    await page.getByLabel('¿Qué buscas?').fill('carpinteria');
    await page.getByRole('button', { name: 'Buscar' }).click();
    await expect(page).toHaveURL(/q=carpinteria/);
    await expect(page.getByText('1 resultado')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Estudio Lumen (demo)' })).toHaveCount(0);
  });

  test('muestra un estado vacío útil', async ({ page }) => {
    await page.goto('/?q=astronauta');
    await expect(page.getByText('No hemos encontrado a nadie con esos filtros')).toBeVisible();
    await page.getByRole('link', { name: 'Quitar filtros' }).click();
    await expect(page.getByText('2 resultados')).toBeVisible();
  });
});

test.describe('página del profesional', () => {
  test('tiene metadatos SEO y Open Graph', async ({ page }) => {
    await page.goto('/estudio-lumen-demo');
    await expect(page).toHaveTitle(/Estudio Lumen \(demo\) · Ilustración · Valencia · KomaDeck/);
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      'content',
      /opengraph-image/,
    );
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      /\/estudio-lumen-demo$/,
    );
    // Los negocios demo no se indexan.
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    await expect(page.getByRole('note')).toContainText('demostración');
  });

  test('aplica el fondo elegido por el negocio', async ({ page }) => {
    await page.goto('/estudio-lumen-demo');
    const bg = page.getByTestId('page-background');
    await expect(bg).toHaveAttribute('data-background', 'papel');
    await expect(bg).toHaveCSS('background-color', 'rgb(246, 241, 231)');
    await page.goto('/taller-roble-demo');
    await expect(page.getByTestId('page-background')).toHaveCSS(
      'background-color',
      'rgb(248, 249, 250)',
    );
  });

  test('envía el formulario de contacto', async ({ page }) => {
    let payload: Record<string, unknown> | null = null;
    await page.route('https://contacto.test/**', async (route) => {
      payload = route.request().postDataJSON();
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: '{"ok":true}',
        headers: { 'access-control-allow-origin': '*' },
      });
    });
    await page.goto('/estudio-lumen-demo');
    await page.getByRole('link', { name: 'Contactar' }).click();
    const form = page.getByRole('form', { name: /Contactar con/ });
    await form.getByLabel('Nombre').fill('Marta');
    await form.getByLabel('Email').fill('marta@example.com');
    await form.getByLabel('Mensaje').fill('Hola, quiero encargar un retrato de mi gato.');
    await form.getByRole('button', { name: 'Enviar mensaje' }).click();
    await expect(form.getByText('Tienes que aceptar la política de privacidad')).toBeVisible();
    await page.waitForTimeout(2600); // antispam: tiempo mínimo de relleno
    await form.getByRole('checkbox').check();
    await form.getByRole('button', { name: 'Enviar mensaje' }).click();
    await expect(page.getByText('¡Mensaje enviado!')).toBeVisible();
    expect(payload).toMatchObject({
      businessSlug: 'estudio-lumen-demo',
      acceptPrivacy: true,
      website_url: '',
    });
  });
});

test.describe('detalle de trabajo', () => {
  test('lightbox accesible con teclado y foto real en Open Graph', async ({ page }) => {
    await page.goto('/estudio-lumen-demo/trabajos/retrato-ilustrado-de-luna');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Retrato ilustrado de Luna');
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      'content',
      /\/demo\/lumen-1\.jpg$/,
    );

    await page.getByRole('button', { name: /Ampliar imagen 1 de 2/ }).click();
    const dialog = page.getByRole('dialog', { name: /Imágenes de Retrato ilustrado de Luna/ });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('1 de 2')).toBeVisible();
    await page.keyboard.press('ArrowRight');
    await expect(dialog.getByText('2 de 2')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });
});

test.describe('SEO global', () => {
  test('sitemap, robots y 404', async ({ request, page }) => {
    const sitemap = await (await request.get('/sitemap.xml')).text();
    expect(sitemap).toContain('/privacidad');
    expect(sitemap).not.toContain('estudio-lumen-demo'); // demo: noindex
    expect(await (await request.get('/robots.txt')).text()).toContain('Sitemap:');
    const res = await page.goto('/no-existe');
    expect(res?.status()).toBe(404);
    await expect(page.getByText('No encontramos esta página')).toBeVisible();
  });

  test('páginas legales', async ({ page }) => {
    await page.goto('/privacidad');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Política de privacidad');
    await page.goto('/aviso-legal');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Aviso legal');
  });
});

test.describe('Vuelta desde Stripe', () => {
  test('confirma el pago de la señal y vuelve al profesional', async ({ page }) => {
    await page.goto('/pago?estado=ok&negocio=estudio-lumen-demo');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('¡Pago recibido!');
    await expect(
      page.getByRole('link', { name: 'Volver a la página del profesional' }),
    ).toHaveAttribute('href', '/estudio-lumen-demo');
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  });

  test('pago cancelado y negocio no válido', async ({ page }) => {
    await page.goto('/pago?estado=cancelado&negocio=<script>');
    await expect(page.getByText('No se ha hecho ningún cargo')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Ir a KomaDeck' })).toBeVisible();
  });
});

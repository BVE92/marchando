import { expect, test, type Browser, type Page } from '@playwright/test'

/** Signs in through the public demo picker, each role in its own browser context. */
async function signIn(browser: Browser, role: 'waiter' | 'kitchen'): Promise<Page> {
  const context = await browser.newContext()
  const page = await context.newPage()
  await page.goto('/')
  await page.locator(`.login-role.role-${role}`).click()
  await expect(page.locator('.topbar')).toBeVisible()
  return page
}

test('a table goes from order to kitchen to the pass and is paid by card', async ({ browser }) => {
  const waiter = await signIn(browser, 'waiter')
  const kitchen = await signIn(browser, 'kitchen')

  // Floor: seat two at a free table and order a starter.
  await waiter.getByRole('button', { name: /^Mesa 07, Libre/ }).click()
  await waiter.locator('.covers-grid').getByRole('button', { name: '2', exact: true }).click()
  await waiter.locator('.product-card', { hasText: 'Croqueta de jamón' }).click()
  await expect(waiter.locator('.ticket-line', { hasText: 'Croqueta de jamón' })).toContainText('sin marchar')
  await waiter.getByRole('button', { name: /^Marchar 1 artículo/ }).click()

  // Kitchen: the ticket appears in real time; cook it and put it on the pass.
  const ticket = kitchen.locator('.kds-ticket', { hasText: 'Mesa 07' })
  await expect(ticket).toContainText('Croqueta de jamón')
  await ticket.getByRole('button', { name: 'Marchar' }).click()
  await kitchen.locator('.kds-ticket', { hasText: 'Mesa 07' }).getByRole('button', { name: 'Al pase' }).click()

  // Floor: the table lights up and the waiter is told.
  await expect(waiter.locator('.toast', { hasText: 'Mesa 07' })).toBeVisible()
  await expect(waiter.getByRole('button', { name: /^Mesa 07, Ocupada, Pase/ })).toBeVisible()

  // Charge it on the simulated card terminal before the dish is collected...
  await waiter.locator('.charge-order').click()
  await waiter.getByRole('button', { name: 'Importe libre' }).click()
  await waiter.getByRole('button', { name: 'Todo', exact: true }).click()
  await waiter.locator('.confirm-payment').click()
  await waiter.getByRole('button', { name: 'Simular tarjeta' }).click()
  await expect(waiter.locator('.terminal')).toContainText('Operación aprobada')
  await expect(waiter.locator('.charge-order')).toHaveText('Pagada · esperando cocina')

  // ...so the table only frees itself once the last dish leaves the pass.
  await waiter.getByRole('button', { name: 'Recoger del pase' }).click()
  await expect(waiter.getByRole('button', { name: /^Mesa 07, Libre/ })).toBeVisible()
})

test('the kitchen cannot charge and the waiter cannot close the till', async ({ browser }) => {
  const kitchen = await signIn(browser, 'kitchen')
  await expect(kitchen.locator('.mode-nav')).not.toContainText('Sala')
  await expect(kitchen.locator('.mode-nav')).not.toContainText('Caja')
  const waiter = await signIn(browser, 'waiter')
  await expect(waiter.locator('.mode-nav')).not.toContainText('Caja')
})

test('the /demo page shows floor and kitchen side by side', async ({ page }) => {
  await page.goto('/demo')
  await expect(page.frameLocator('iframe[title="Vista de sala"]').locator('.topbar')).toBeVisible()
  await expect(page.frameLocator('iframe[title="Vista de cocina"]').locator('.kds')).toBeVisible()
})

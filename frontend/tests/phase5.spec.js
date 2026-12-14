import { test, expect } from '@playwright/test'
import { createRequire } from 'node:module'
import { execFile, spawn } from 'node:child_process'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'
import net from 'node:net'
import { setTimeout as delay } from 'node:timers/promises'

const require = createRequire(new URL('../../backend/package.json', import.meta.url))
const mongoose = require('mongoose')
const { startMongo } = require('./tests/helpers/mongo')
const run = promisify(execFile)
let mongo, server, vite, baseURL

async function freePort() {
  const listener = net.createServer()
  await new Promise((resolve) => listener.listen(0, '127.0.0.1', resolve))
  const port = listener.address().port
  await new Promise((resolve) => listener.close(resolve))
  return port
}

test.beforeAll(async () => {
  mongo = await startMongo()
  process.env.MONGO_URI = mongo.uri
  process.env.JWT_SECRET = 'phase5-disposable-browser-tests-only'
  await run(process.execPath, ['seed/seed.js'], {
    cwd: fileURLToPath(new URL('../../backend/', import.meta.url)),
    env: process.env,
    windowsHide: true,
  })
  const app = require('./server')
  await mongoose.connect(mongo.uri)
  server = app.listen(0, '127.0.0.1')
  await new Promise((resolve) => server.once('listening', resolve))
  const port = await freePort()
  baseURL = `http://127.0.0.1:${port}`
  vite = spawn(
    process.execPath,
    [
      'node_modules/vite/bin/vite.js',
      '--host',
      '127.0.0.1',
      '--port',
      String(port),
      '--strictPort',
    ],
    {
      cwd: fileURLToPath(new URL('../', import.meta.url)),
      env: { ...process.env, VITE_API_URL: `http://127.0.0.1:${server.address().port}/api` },
      windowsHide: true,
      stdio: 'ignore',
    }
  )
  for (let attempt = 0; attempt < 50; attempt++) {
    try {
      if ((await fetch(baseURL)).ok) break
    } catch {
      /* Wait for Vite to listen. */
    }
    if (vite.exitCode !== null) throw new Error('Test frontend failed to start')
    if (attempt === 49) throw new Error('Test frontend did not become ready')
    await delay(100)
  }
})

test.afterAll(async () => {
  if (vite && vite.exitCode === null) {
    const exited = new Promise((resolve) => vite.once('exit', resolve))
    vite.kill()
    await exited
  }
  server?.closeAllConnections()
  if (server) await new Promise((resolve) => server.close(resolve))
  await mongoose.disconnect()
  if (mongo) await mongo.stop()
})

async function login(page, email = 'client1@geoassist.ma') {
  await page.goto(baseURL + '/login')
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByLabel('Password', { exact: true }).fill('Demo123456!')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible()
}

test('authentication: protected routes, invalid login, client session restore and logout', async ({
  page,
}) => {
  await page.goto(baseURL + '/client')
  await expect(page).toHaveURL(baseURL + '/login')
  await page.getByLabel('Email', { exact: true }).fill('client1@geoassist.ma')
  await page.getByLabel('Password', { exact: true }).fill('wrong-password')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText('Invalid credentials')
  await login(page)
  await expect(page).toHaveURL(baseURL + '/client')
  await page.reload()
  await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible()
  await page.getByRole('link', { name: 'My sites', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Registered sites' })).toBeVisible()
  await page.getByRole('button', { name: 'Log out' }).click()
  await expect(page).toHaveURL(baseURL + '/login')
  expect(await page.evaluate(() => localStorage.getItem('geoassist-token'))).toBeNull()
  await page.goBack()
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible()
  await page.goto(baseURL + '/client')
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible()
})

test('routing: technician dashboard, role rejection, client role rejection and not found', async ({
  page,
}) => {
  await login(page, 'tech1@geoassist.ma')
  await expect(page).toHaveURL(baseURL + '/technicien')
  await expect(page.getByRole('heading', { name: 'Hello, Technicien 1' })).toBeVisible()
  await page.goto(baseURL + '/client')
  await expect(page).toHaveURL(baseURL + '/unauthorized')
  await expect(page.getByRole('heading', { name: 'Access restricted' })).toBeVisible()
  await page.getByRole('link', { name: 'Go to my workspace' }).click()
  await expect(page).toHaveURL(baseURL + '/technicien')
  await page.getByRole('button', { name: 'Log out' }).click()
  await login(page)
  await page.goto(baseURL + '/technicien')
  await expect(page).toHaveURL(baseURL + '/unauthorized')
  await page.goto(baseURL + '/missing-page')
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
})

test('authentication: invalid saved token is removed and server failure is explained', async ({
  page,
}) => {
  await page.goto(baseURL + '/login')
  await page.evaluate(() => localStorage.setItem('geoassist-token', 'invalid-token'))
  await page.goto(baseURL + '/client')
  await expect(page).toHaveURL(baseURL + '/login')
  await expect(page.getByRole('alert')).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('geoassist-token'))).toBeNull()
  await page.route('**/api/auth/login', (route) => route.abort())
  await page.getByLabel('Email', { exact: true }).fill('client1@geoassist.ma')
  await page.getByLabel('Password', { exact: true }).fill('Demo123456!')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Cannot reach the server')
})

test('sites: map selection, create and edit an unlocked site using the real API', async ({
  page,
}) => {
  await login(page)
  await page.getByRole('link', { name: 'My sites', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Registered sites' })).toBeVisible()
  await page.getByRole('link', { name: '+ Add a site' }).click()
  await page.getByLabel('Site name', { exact: true }).fill('Browser Nador workshop')
  await page.getByLabel('Address', { exact: true }).fill('Demonstration address, Nador')
  await page.getByLabel('Sector', { exact: true }).selectOption({ label: 'Centre-ville' })
  await page.locator('.leaflet-container').click({ position: { x: 220, y: 180 } })
  await expect(page.getByLabel('Longitude', { exact: true })).not.toHaveValue('')
  expect(Number(await page.getByLabel('Longitude', { exact: true }).inputValue())).toBeLessThan(
    -2.8
  )
  expect(Number(await page.getByLabel('Latitude', { exact: true }).inputValue())).toBeGreaterThan(
    35
  )
  await page.getByLabel('Longitude', { exact: true }).fill('-2.9273164')
  await page.getByLabel('Latitude', { exact: true }).fill('35.1778755')
  await page.getByRole('button', { name: 'Save site', exact: true }).click()
  await expect(page.getByText('Site created successfully.', { exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'Edit Browser Nador workshop', exact: true }).click()
  await expect(page.getByLabel('Sector', { exact: true })).toBeEnabled()
  await page.getByLabel('Site name', { exact: true }).fill('Browser Nador workshop updated')
  await page.getByLabel('Sector', { exact: true }).selectOption({ label: 'Corniche' })
  await page.getByLabel('Longitude', { exact: true }).fill('-2.915287')
  await page.getByLabel('Latitude', { exact: true }).fill('35.172191')
  await page.getByRole('button', { name: 'Save site', exact: true }).click()
  await expect(page.getByText('Site updated successfully.', { exact: true })).toBeVisible()
  const row = page.getByRole('row').filter({ hasText: 'Browser Nador workshop updated' })
  await expect(row).toContainText('Corniche')
  await expect(row).toContainText('-2.91529, 35.17219')
})

test('sites: reported sites lock geography but allow name and address updates', async ({
  page,
}) => {
  await login(page)
  await page.goto(baseURL + '/client/sites')
  const edit = page.getByRole('link', { name: /^Edit / }).first()
  await edit.click()
  await expect(
    page.getByText('Its sector and position are locked.', { exact: false })
  ).toBeVisible()
  await expect(page.getByLabel('Sector', { exact: true })).toBeDisabled()
  await expect(page.getByLabel('Longitude', { exact: true })).toBeDisabled()
  await expect(page.getByLabel('Latitude', { exact: true })).toBeDisabled()
  await page.getByLabel('Address', { exact: true }).fill('Updated demonstration address, Nador')
  await page.getByRole('button', { name: 'Save site', exact: true }).click()
  await expect(page.getByText('Site updated successfully.', { exact: true })).toBeVisible()
  await expect(
    page.getByRole('cell', { name: /Updated demonstration address, Nador/ })
  ).toBeVisible()
})

test('interventions: report, list, status filters and details with real initial history', async ({
  page,
}) => {
  await login(page)
  await page.getByRole('link', { name: 'Interventions', exact: true }).click()
  await page.getByRole('link', { name: '+ Report a breakdown' }).click()
  await expect(page.getByLabel('Site', { exact: true })).toBeVisible()
  const firstSiteId = await page.locator('#report-site option').nth(1).getAttribute('value')
  await page.getByLabel('Site', { exact: true }).selectOption(firstSiteId)
  await page.getByLabel('Title', { exact: true }).fill('Browser test: Nador pump failure')
  await page
    .getByLabel('Description', { exact: true })
    .fill('The water pump stops after starting. Please inspect the power supply.')
  await page.getByRole('button', { name: 'Submit report' }).click()
  await expect(page.getByText('Breakdown reported successfully.', { exact: true })).toBeVisible()
  await page
    .getByRole('link', { name: 'View Browser test: Nador pump failure', exact: true })
    .click()
  await expect(
    page.getByRole('heading', { name: 'Browser test: Nador pump failure' })
  ).toBeVisible()
  await expect(
    page.getByText('The water pump stops after starting. Please inspect the power supply.', {
      exact: true,
    })
  ).toBeVisible()
  await expect(page.locator('.timeline li')).toHaveCount(1)
  await expect(page.locator('.timeline')).toContainText('Awaiting assignment')
  await expect(page.locator('.timeline')).toContainText('You')
  await expect(page.getByText('No notes yet.', { exact: true })).toBeVisible()
  const reportId = page.url().split('/').pop()
  const report = await require('./models/Intervention').findById(reportId)
  const site = await require('./models/Site').findById(firstSiteId)
  expect(report.location.coordinates).toEqual(site.location.coordinates)
  expect(String(report.secteur)).toBe(String(site.secteur))
  expect(String(report.client)).toBe(String(site.client))
  await page.getByRole('link', { name: 'Back to interventions' }).click()
  await page.getByLabel('Filter by status', { exact: true }).selectOption('terminee')
  await expect(page.locator('tbody tr')).not.toHaveCount(0)
  for (const row of await page.locator('tbody tr').all())
    await expect(row.locator('.status')).toHaveText('Completed')
  await expect(
    page.getByRole('link', { name: 'View Browser test: Nador pump failure', exact: true })
  ).toHaveCount(0)
  await page
    .getByRole('link', { name: /^View / })
    .first()
    .click()
  await expect(page.locator('.timeline li')).toHaveCount(4)
  await expect(page.getByText('No notes yet.', { exact: true })).toHaveCount(0)
  await page.getByRole('link', { name: 'Back to interventions' }).click()
  await page.getByLabel('Filter by status', { exact: true }).selectOption('a_prendre_en_charge')
  await expect(
    page.getByRole('link', { name: 'View Browser test: Nador pump failure', exact: true })
  ).toBeVisible()
  for (const row of await page.locator('tbody tr').all())
    await expect(row.locator('.status')).toHaveText('Awaiting assignment')
  await page.getByLabel('Filter by status', { exact: true }).selectOption('')
  await expect(page.locator('tbody .status-terminee').first()).toBeVisible()
  for (const [status, label] of [
    ['affectee', 'Assigned'],
    ['en_cours', 'In progress'],
  ]) {
    await page.getByLabel('Filter by status', { exact: true }).selectOption(status)
    const count = await require('./models/Intervention').countDocuments({
      client: site.client,
      status,
    })
    if (count === 0)
      await expect(page.getByText('No interventions found.', { exact: true })).toBeVisible()
    else {
      await expect(page.locator('tbody tr')).toHaveCount(count)
      for (const row of await page.locator('tbody tr').all())
        await expect(row.locator('.status')).toHaveText(label)
    }
  }
})

test('sites: stale unlocked form cannot bypass the backend first-intervention lock', async ({
  page,
}) => {
  await login(page)
  const token = await page.evaluate(() => localStorage.getItem('geoassist-token'))
  const apiURL = `http://127.0.0.1:${server.address().port}/api`
  const headers = { Authorization: `Bearer ${token}` }
  const sector = await require('./models/Secteur').findOne({ code: 'NDR-AREA-007' })
  const response = await page.request.post(apiURL + '/sites', {
    headers,
    data: {
      name: 'Concurrent Nador site',
      address: 'Fictional Nador address',
      secteur: String(sector._id),
      location: { type: 'Point', coordinates: [-2.9273164, 35.1778755] },
    },
  })
  expect(response.status()).toBe(201)
  const site = await response.json()
  await page.goto(baseURL + '/client/sites/' + site._id + '/edit')
  await expect(page.getByLabel('Longitude', { exact: true })).toBeEnabled()
  await page.getByLabel('Longitude', { exact: true }).fill('-2.928')
  const report = await page.request.post(apiURL + '/interventions', {
    headers,
    data: {
      title: 'Concurrent first report',
      description: 'Report created while edit form is open.',
      site: site._id,
    },
  })
  expect(report.status()).toBe(201)
  await page.getByRole('button', { name: 'Save site', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText(
    'Sector and location cannot be changed after an intervention'
  )
  const saved = await require('./models/Site').findById(site._id)
  expect(saved.location.coordinates).toEqual([-2.9273164, 35.1778755])
  await page.reload()
  await expect(page.getByLabel('Longitude', { exact: true })).toBeDisabled()
})

test('security: foreign intervention and site IDs remain inaccessible through direct URLs', async ({
  page,
}) => {
  await login(page)
  const otherClient = await require('./models/User').findOne({ email: 'client2@geoassist.ma' })
  const report = await require('./models/Intervention').findOne({ client: otherClient._id })
  const site = await require('./models/Site').findOne({ client: otherClient._id })
  await page.goto(baseURL + '/client/interventions/' + report._id)
  await expect(page.getByRole('alert')).toHaveText('Intervention not found')
  await expect(page.getByRole('heading', { name: 'Breakdown summary' })).toHaveCount(0)
  await page.goto(baseURL + '/client/sites/' + site._id + '/edit')
  await expect(page.getByRole('alert')).toHaveText('Site not found in your account.')
  await expect(page.getByRole('button', { name: 'Save site' })).toHaveCount(0)
})

test('forms: blank text and invalid coordinates are rejected; only active sectors are offered', async ({
  page,
}) => {
  await login(page)
  await page.goto(baseURL + '/client/sites/new')
  await page.getByLabel('Site name', { exact: true }).fill('   ')
  await page.getByLabel('Address', { exact: true }).fill('Nador demo address')
  await page.getByLabel('Sector', { exact: true }).selectOption({ label: 'Centre-ville' })
  await page.getByLabel('Longitude', { exact: true }).fill('181')
  await page.getByLabel('Latitude', { exact: true }).fill('35.17')
  await page.getByRole('button', { name: 'Save site' }).click()
  expect(
    await page
      .getByLabel('Longitude', { exact: true })
      .evaluate((input) => input.validity.rangeOverflow)
  ).toBe(true)
  await page.getByLabel('Longitude', { exact: true }).fill('-2.92')
  await page.getByRole('button', { name: 'Save site' }).click()
  await expect(page.getByRole('alert')).toHaveText('Name and address cannot be blank.')
  const sector = await require('./models/Secteur').findOne({ code: 'NDR-AREA-001' })
  try {
    await require('./models/Secteur').updateOne({ _id: sector._id }, { $set: { active: false } })
    await page.reload()
    await expect(page.getByLabel('Sector', { exact: true })).toBeVisible()
    await expect(page.locator('#site-sector option').filter({ hasText: 'Atalayoun' })).toHaveCount(
      0
    )
    await page.goto(baseURL + '/client/interventions/new')
    await expect(page.getByLabel('Site', { exact: true })).toBeVisible()
    await expect(page.locator('#report-site option').filter({ hasText: 'Atalayoun' })).toHaveCount(
      0
    )
  } finally {
    await require('./models/Secteur').updateOne({ _id: sector._id }, { $set: { active: true } })
  }
})

test('feedback: server failure, loading, empty sites and empty intervention results', async ({
  page,
}) => {
  await login(page)
  await page.route('**/api/sites', (route) => route.abort())
  await page.goto(baseURL + '/client/sites')
  await expect(page.getByRole('alert')).toContainText('Cannot reach the server')
  await page.unroute('**/api/sites')
  let pending = []
  await page.route('**/api/sites', (route) => {
    pending.push(route)
  })
  await page.goto(baseURL + '/client/sites')
  await expect(page.getByRole('status')).toHaveText('Loading...')
  await expect.poll(() => pending.length).toBeGreaterThan(0)
  for (const route of pending) await route.fulfill({ json: [] })
  pending = []
  await expect(
    page.getByText('No sites yet. Add your first site in Nador.', { exact: true })
  ).toBeVisible()
  await page.unroute('**/api/sites')
  await page.route('**/api/interventions*', (route) => route.fulfill({ json: [] }))
  await page.goto(baseURL + '/client/interventions')
  await expect(page.getByText('No interventions found.', { exact: true })).toBeVisible()
})

test('layout: desktop and mobile remain usable with Nador polygons and site markers', async ({
  page,
}) => {
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto(baseURL + '/login')
  await page.screenshot({ path: 'test-results/phase5-login.png', fullPage: true })
  await login(page)
  await expect(page.getByRole('heading', { name: 'Your sites in Nador' })).toBeVisible()
  const client = await require('./models/User').findOne({ email: 'client1@geoassist.ma' })
  const siteCount = await require('./models/Site').countDocuments({ client: client._id })
  await expect(page.locator('.leaflet-overlay-pane path')).toHaveCount(13 + siteCount)
  // Tiles are an external service. Core polygon/marker checks do not depend on them.
  const tileLoaded = await page
    .waitForFunction(
      () =>
        [...document.querySelectorAll('.leaflet-tile')].some(
          (tile) => tile.complete && tile.naturalWidth > 0
        ),
      null,
      { timeout: 10000 }
    )
    .then(() => true)
    .catch(() => false)
  console.log('At least one live OpenStreetMap tile loaded:', tileLoaded)
  await page.screenshot({ path: 'test-results/phase5-desktop.png', fullPage: true })
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.getByRole('link', { name: 'My sites', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true
  )
  await page.screenshot({ path: 'test-results/phase5-mobile.png', fullPage: true })
  await page.getByRole('link', { name: 'My sites', exact: true }).click()
  await page.getByRole('link', { name: '+ Add a site' }).click()
  await expect(page.getByLabel('Site name', { exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true
  )
  await page.screenshot({ path: 'test-results/phase5-mobile-form.png', fullPage: true })
  expect(errors).toEqual([])
})

// Trips: plan → driver load scans (API) → depart → complete (409 → warehouse), deliver path, cancel path.
import { apiAs, BASE, createRunner, ensureSeed, MANAGER, uniq } from './lib.mjs'

export async function run() {
  await ensureSeed()
  const u = uniq()
  const manager = await apiAs(MANAGER)
  const driverEmail = `driver${u}@test.ua`
  await manager.post('/api/users', { email: driverEmail, password: 'driver123', firstName: 'Водій', lastName: u, roles: ['DRIVER'], phone: '38063' + u + '9' })
  const coDriverLast = 'Напарник' + u
  await manager.post('/api/users', { email: `codriver${u}@test.ua`, password: 'driver123', firstName: 'Другий', lastName: coDriverLast, roles: ['DRIVER'], phone: '38063' + u + '8' })
  const plate = 'KA' + u.slice(0, 4) + 'XX'
  const car = await manager.post('/api/cars', { plateNumber: plate, brand: 'Ford', model: 'Transit', active: true })
  const warehouse = await manager.post('/api/warehouses', { name: 'Склад ' + u, address: 'вул. Складська, 1' })
  // The car and warehouse pickers load one page of rows, so what every run adds is retired again — otherwise
  // the newest car eventually falls off the end of the list and cannot be picked.
  const retireFixtures = async () => {
    await manager.put(`/api/cars/${car.id}`, { plateNumber: plate, brand: 'Ford', model: 'Transit', active: false }).catch(() => {})
    await manager.put(`/api/warehouses/${warehouse.id}`, { name: warehouse.name, address: warehouse.address, active: false }).catch(() => {})
  }
  const p1 = await manager.post('/api/parcels', { description: 'Для рейсу A ' + u, senderName: 'Відправник A' })
  const p2 = await manager.post('/api/parcels', { description: 'Для рейсу B ' + u, senderName: 'Відправник B' })
  const p3 = await manager.post('/api/parcels', { description: 'Для рейсу C ' + u, senderName: 'Відправник C', deliveryPrice: 450 })
  const driver = await apiAs({ email: driverEmail, password: 'driver123' })

  const r = await createRunner('trips')
  const { page, ok, shot, dialog } = r
  const pickParcel = async (barcode) => {
    await page.fill('[data-slot=dialog-content] input[placeholder*="Штрих-код"]', barcode)
    await page.waitForSelector(`[data-slot=dialog-content] label:has-text("${barcode}")`)
    await page.locator(`[data-slot=dialog-content] label:has-text("${barcode}")`).click()
  }
  const createTrip = async () => {
    await page.goto(BASE + '/trips')
    await page.waitForSelector('[data-slot=page-header]:has-text("Рейси")')
    await page.getByRole('button', { name: 'Додати' }).click()
    await dialog().waitFor()
    await page.fill('#tr-departure', '2026-10-05T08:00')
    await r.pickSelect('tr-car', plate)
    await r.pickSelect('tr-driver', u)
    await page.click('[data-slot=dialog-content] button[type=submit]')
    await page.waitForURL(/\/trips\/\d+$/)
    await page.waitForSelector('[data-slot=page-header]:has-text("Рейс №")')
    return Number(page.url().split('/').pop())
  }

  try {
    await r.login(MANAGER)

    // --- trip 1: validation, plan, load, depart, 409 on complete ---
    await page.goto(BASE + '/trips')
    await page.waitForSelector('[data-slot=page-header]:has-text("Рейси")')
    await page.getByRole('button', { name: 'Додати' }).click()
    await dialog().waitFor()
    await page.click('[data-slot=dialog-content] button[type=submit]')
    await page.waitForTimeout(300)
    ok('departure required', (await dialog().locator('[data-slot=field-error]').count()) >= 1)
    await page.fill('#tr-departure', '2026-10-05T08:00')
    await page.fill('#tr-arrival', '2026-10-05T07:00')
    await page.click('[data-slot=dialog-content] button[type=submit]')
    await page.waitForTimeout(300)
    ok('arrival before departure rejected', (await dialog().textContent()).includes('Прибуття не може бути раніше'))
    await page.fill('#tr-arrival', '2026-10-05T18:00')
    await page.fill('#tr-origin', 'Київ')
    await page.fill('#tr-destination', 'Львів')
    await page.click('[data-slot=dialog-content] button[type=submit]')
    await page.waitForURL(/\/trips\/\d+$/)
    await page.waitForSelector('[data-slot=page-header]:has-text("Рейс №")')
    const trip1 = Number(page.url().split('/').pop())
    // The UI names a trip by its number within the company, not by the database id.
    const no1 = (await manager.get(`/api/trips/${trip1}`)).number
    ok('trip created as PLANNED', (await page.textContent('[data-slot=page-header]')).includes('Запланований'))
    ok('depart disabled without car/driver', await page.getByRole('button', { name: 'Виїхав' }).isDisabled())
    ok('start loading disabled without car/driver', await page.getByRole('button', { name: 'Почати завантаження' }).isDisabled())
    await shot('01-trip-planned')

    await page.getByRole('button', { name: 'Редагувати план' }).click()
    await dialog().waitFor()
    await r.pickSelect('tr-car', plate)
    await r.pickSelect('tr-driver', u)
    // The second driver is optional and must not offer the main driver, or the backend rejects the save.
    await page.click('#tr-co-driver')
    await page.waitForSelector('[data-slot=select-item]:visible')
    const coOptions = await r.selectOptions()
    ok('main driver left out of the second driver list', !coOptions.some((o) => o.includes(`${u} Водій`)) && coOptions.some((o) => o.includes(coDriverLast)))
    await page.locator('[data-slot=select-item]:visible', { hasText: coDriverLast }).first().click()
    await page.click('[data-slot=dialog-content] button[type=submit]')
    await page.waitForTimeout(600)
    ok('car and driver assigned', !(await page.getByRole('button', { name: 'Виїхав' }).isDisabled()))
    ok('second driver shown on the trip', (await page.textContent('body')).includes(coDriverLast))
    ok('second driver saved on the trip', (await manager.get(`/api/trips/${trip1}`)).coDriverName.includes(coDriverLast))
    await shot('01b-co-driver')

    // Loading can be started without a scan; the button is gone once the trip is being prepared.
    await page.getByRole('button', { name: 'Почати завантаження' }).click()
    await page.waitForSelector('[data-slot=page-badges]:has-text("Завантаження")')
    ok('loading started without a scan', (await manager.get(`/api/trips/${trip1}`)).status === 'PREPARING')
    ok('start loading button gone while preparing', (await page.getByRole('button', { name: 'Почати завантаження' }).count()) === 0)

    await page.getByRole('button', { name: 'Запланувати посилки' }).click()
    await dialog().waitFor()
    await pickParcel(p1.barcode)
    await pickParcel(p2.barcode)
    await dialog().getByRole('button', { name: 'Додати' }).click()
    await page.waitForSelector(`table tbody tr:has-text("${p2.barcode}")`)
    ok('two parcels planned', (await page.textContent('body')).includes('План (2)'))
    await shot('02-trip-plan')

    // The general list has to say the parcel is already in a plan, or it looks free to plan elsewhere.
    await page.goto(BASE + `/parcels?tab=company&query=${p1.barcode}`)
    await page.waitForSelector(`table tbody tr:has-text("${p1.barcode}")`)
    ok('planned parcel marked in the general list', (await page.locator(`table tbody tr:has-text("${p1.barcode}")`).textContent()).includes(`У плані рейсу №${no1}`))
    await shot('02b-planned-marked')
    await page.goto(BASE + `/trips/${trip1}`)
    await page.waitForSelector(`table tbody tr:has-text("${p2.barcode}")`)
    ok('trip page does not repeat the plan badge', !(await page.textContent('body')).includes(`У плані рейсу №${no1}`))

    await page.locator(`table tbody tr:has-text("${p2.barcode}")`).getByRole('button', { name: 'Прибрати з плану' }).click()
    await page.waitForSelector('text=План (1)')
    ok('parcel unplanned', true)
    await page.getByRole('button', { name: 'Запланувати посилки' }).click()
    await dialog().waitFor()
    await pickParcel(p2.barcode)
    await dialog().getByRole('button', { name: 'Додати' }).click()
    await page.waitForSelector('text=План (2)')

    // driver loads p1 (in plan) and p3 (outside the plan) via scan API
    const load1 = await driver.post('/api/scan/load', { code: p1.barcode, tripId: trip1 })
    const load3 = await driver.post('/api/scan/load', { code: p3.barcode, tripId: trip1 })
    ok('driver load scans accepted', load1.status === 'IN_CAR' && load3.status === 'IN_CAR', JSON.stringify(load1).slice(0, 120))
    await page.reload()
    await page.waitForSelector('[data-slot=page-header]:has-text("Завантаження")')
    const body1 = await page.textContent('body')
    ok('trip is PREPARING with loaded section', body1.includes('У машині / видано (2)') && body1.includes('План (1)'))
    ok('outside-plan badge shown', body1.includes('поза планом'))
    ok('seat progress shown', body1.includes('Завантажено місць: 2 з 2'))
    ok('trip page does not repeat the trip badge', !body1.includes(`Рейс №${no1}` + ' '))
    await shot('03-trip-preparing')

    // «У машині» in the general list has to say which car, or a parcel looks loaded into nothing.
    await page.goto(BASE + `/parcels?tab=company&query=${p1.barcode}`)
    await page.waitForSelector(`table tbody tr:has-text("${p1.barcode}")`)
    ok('loaded parcel names its trip in the general list', (await page.locator(`table tbody tr:has-text("${p1.barcode}")`).textContent()).includes(`Рейс №${no1}`))
    await shot('03b-loaded-trip-marked')
    await page.goto(BASE + `/trips/${trip1}`)
    await page.waitForSelector('[data-slot=page-header]:has-text("Завантаження")')

    await page.getByRole('button', { name: 'Редагувати план' }).click()
    await dialog().waitFor()
    ok('car/driver locked while preparing', (await dialog().textContent()).includes('Після початку завантаження'))
    await dialog().getByRole('button', { name: 'Скасувати' }).click()

    await page.getByRole('button', { name: 'Виїхав' }).click()
    await dialog().waitFor()
    await page.fill('#dp-odo', '120000')
    // one planned parcel is still not in the car: the dialog says so and the button says what it does
    ok('departure warns about the plan not loaded', (await dialog().textContent()).includes('Не все з плану відскановано'))
    await dialog().getByRole('button', { name: 'Виїхати без них' }).click()
    await page.waitForSelector('[data-slot=page-header]:has-text("У дорозі")')
    const body2 = await page.textContent('body')
    ok('departed: plan section gone', !body2.includes('План ('))
    ok('history records unplanned parcel', body2.includes('Прибрано з плану') && body2.includes(p2.barcode))
    ok('history shows depart', body2.includes('Статус змінено'))
    await shot('04-trip-in-progress')

    // deliver p3, keep p1 in the car → complete must 409
    const deliver = await driver.post('/api/scan/deliver', { code: p3.barcode, paymentMethod: 'CASH' })
    ok('driver deliver scan accepted', deliver.status === 'DELIVERED_TO_CLIENT')
    ok('delivery payment method recorded', deliver.paymentStatus === 'PAID' && deliver.paymentMethod === 'CASH')
    await page.getByRole('button', { name: 'Завершити' }).click()
    await dialog().waitFor()
    await page.fill('#cp-odo', '100')
    await page.click('[data-slot=dialog-content] button[type=submit]')
    await page.waitForTimeout(300)
    ok('end odometer < start rejected', (await dialog().textContent()).includes('Не може бути менше'))
    await page.fill('#cp-odo', '120350')
    await page.click('[data-slot=dialog-content] button[type=submit]')
    await dialog().getByText('У машині ще є посилки').waitFor()
    const conflictText = await dialog().textContent()
    ok('409 shows undelivered parcels', conflictText.includes(p1.barcode))
    // The driver settles up at the end of the trip, so the takings are in front of them while completing.
    ok('409 shows the trip takings', conflictText.includes('Готівка') && conflictText.includes('450'))
    await shot('05-complete-409')
    await r.pickSelect('cp-warehouse', 'Склад ' + u)
    await dialog().getByRole('button', { name: 'Перемістити на склад і завершити' }).click()
    await page.waitForSelector('[data-slot=page-header]:has-text("Завершений")')
    const done = await page.textContent('body')
    ok('trip completed after moving to warehouse', done.includes('120350'))
    ok('no actions after completion', (await page.getByRole('button', { name: 'Завершити' }).count()) === 0)
    ok('trip card shows the money', done.includes('Гроші по рейсу') && done.includes('Готівка'))
    await shot('06-trip-completed')
    const p1Now = await manager.get(`/api/parcels/${p1.id}`)
    ok('undelivered parcel is at warehouse', p1Now.status === 'AT_WAREHOUSE' && p1Now.warehouseId === warehouse.id)

    // parcel page links to trip
    await page.goto(BASE + `/parcels/${p3.id}`)
    await page.waitForSelector('[data-slot=page-header]:has-text("PT")')
    ok('parcel page links to trip', (await page.textContent('body')).includes(`Рейс №${no1}`))

    // --- trip 2: plan from warehouse, load, depart, cancel to warehouse ---
    const trip2 = await createTrip()
    const no2 = (await manager.get(`/api/trips/${trip2}`)).number
    await page.getByRole('button', { name: 'Запланувати посилки' }).click()
    await dialog().waitFor()
    await pickParcel(p1.barcode)
    ok('warehouse parcel offered with warehouse name', (await dialog().textContent()).includes('Склад ' + u))
    await dialog().getByRole('button', { name: 'Додати' }).click()
    await page.waitForSelector('text=План (1)')
    await driver.post('/api/scan/load', { code: p1.barcode, tripId: trip2 })
    await page.reload()
    await page.waitForSelector('[data-slot=page-header]:has-text("Завантаження")')
    await page.getByRole('button', { name: 'Скасувати рейс' }).click()
    await dialog().waitFor()
    await page.getByText('На склад', { exact: true }).click()
    await r.pickSelect('cn-warehouse', 'Склад ' + u)
    await dialog().getByRole('button', { name: 'Скасувати рейс' }).click()
    await page.waitForSelector('[data-slot=page-header]:has-text("Скасований")')
    const p1After = await manager.get(`/api/parcels/${p1.id}`)
    ok('cancelled trip moved loaded parcel to warehouse', p1After.status === 'AT_WAREHOUSE' && p1After.tripId == null)
    await shot('07-trip-cancelled')

    // list filter
    // Runs accumulate trips and this one's departure date is fixed, so it is not on the first page any more.
    await page.goto(BASE + '/trips?status=COMPLETED&size=100')
    await page.locator('table tbody tr').filter({ has: page.locator('td:first-child', { hasText: new RegExp(`^${no1}$`) }) }).waitFor()
    ok('status filter lists completed trip', !(await page.textContent('body')).includes(`Рейс №${no2}`))
    await shot('08-trips-list')
    ok('trip counters column shown', (await page.locator('table tbody tr').first().textContent()).includes(' / '))
    await page.goto(BASE + '/trips?open=true')
    await page.waitForTimeout(500)
    const openRows = await page.locator('table tbody tr').allTextContents()
    ok('open filter lists only unfinished trips', openRows.every((r) => !r.includes('Завершений') && !r.includes('Скасований')), `${openRows.length} rows`)

    // register download + soft delete / restore of the cancelled trip
    await page.goto(BASE + `/trips/${trip2}`)
    await page.waitForSelector('[data-slot=page-header]:has-text("Скасований")')
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Реєстр (Excel)' }).click()])
    ok('trip register downloads an xlsx', download.suggestedFilename().endsWith('.xlsx'), download.suggestedFilename())
    // the deleted trip's page must not ask for its data again (404 on its expenses in prod)
    const afterDelete = []
    const watch404 = (r) => r.status() === 404 && r.url().includes(`/api/trips/${trip2}`) && afterDelete.push(r.url())
    await page.getByRole('button', { name: 'Видалити рейс' }).click()
    await dialog().waitFor()
    page.on('response', watch404)
    await dialog().getByRole('button', { name: 'Видалити' }).click()
    await page.waitForURL('**/trips')
    await page.waitForTimeout(800)
    page.off('response', watch404)
    ok('deleted trip is not asked for again', afterDelete.length === 0, afterDelete.join(', '))
    ok('cancelled trip deleted (soft)', (await manager.get(`/api/trips/${trip2}`)).status === 404 || (await manager.get(`/api/trips/${trip2}`)).title === 'Not Found')
    await page.goto(BASE + '/trash?entity=trips')
    await page.locator('table tbody tr').filter({ has: page.locator('td:first-child', { hasText: new RegExp(`№${no2}$`) }) }).waitFor()
    await shot('09-trash-trips')
    await page.locator('table tbody tr').filter({ has: page.locator('td:first-child', { hasText: new RegExp(`№${no2}$`) }) }).getByRole('button', { name: 'Відновити' }).click()
    await page.waitForTimeout(800)
    const restored = await manager.get(`/api/trips/${trip2}`)
    ok('trip restored from trash', restored.id === trip2 && restored.status === 'CANCELLED')

    // --- a manager puts a parcel in a car from the parcel page: the trip is what names the car ---
    const d2 = `driver${u}b@test.ua`
    // Take the id from the create response: runs accumulate drivers and a new one no longer fits on a listing page.
    const driver2 = await manager.post('/api/users', { email: d2, password: 'driver123', firstName: 'Водій', lastName: u + 'Б', roles: ['DRIVER'] })
    // Reuse a car instead of adding one on every run; only the driver has to be free of other trips.
    const car2 = (await manager.get('/api/cars?active=true&size=1')).content[0]
    const trip3 = await manager.post('/api/trips', {
      carId: car2.id,
      driverId: driver2.id,
      plannedDepartureAt: '2026-10-06T08:00:00Z',
    })
    const bareTrip = await manager.post('/api/trips', { plannedDepartureAt: '2026-10-07T08:00:00Z' })
    const p4 = await manager.post('/api/parcels', { description: 'Вручну в машину ' + u, seatsAmount: 2 })
    await manager.post(`/api/parcels/${p4.id}/status`, { status: 'RECEIVED_BY_REPRESENTATIVE' })

    await page.goto(BASE + `/parcels/${p4.id}`)
    await page.waitForSelector('[data-slot=page-header]')
    await page.getByRole('button', { name: 'Змінити статус' }).click()
    await dialog().waitFor()
    await r.pickSelect('status', 'У машині')
    await page.waitForTimeout(300)
    await page.click('[data-slot=dialog-content] button[type=submit]')
    await page.waitForTimeout(400)
    ok('trip required for "in the car"', (await dialog().locator('[data-slot=field-error]').count()) >= 1)
    // the select re-renders with the validation error: open it once that settled, again if the first click was lost
    await page.waitForTimeout(300)
    await page.click('#st-trip')
    if (!(await page.locator('[data-slot=select-item]:visible').first().isVisible().catch(() => false))) {
      await page.waitForTimeout(500)
      if (!(await page.locator('[data-slot=select-item]:visible').count())) await page.click('#st-trip')
    }
    const bareItem = page.locator('[data-slot=select-item]:visible', { hasText: new RegExp(`№${bareTrip.number}(?!\\d)`) }).first()
    await bareItem.waitFor({ state: 'visible' })
    ok('trip without car and driver cannot be picked', (await bareItem.getAttribute('data-disabled')) != null)
    await page.locator('[data-slot=select-item]:visible', { hasText: new RegExp(`№${trip3.number}(?!\\d)`) }).first().click()
    await page.click('[data-slot=dialog-content] button[type=submit]')
    await page.waitForTimeout(2000)
    const p4After = await manager.get(`/api/parcels/${p4.id}`)
    ok('both seats loaded into the chosen trip', p4After.status === 'IN_CAR' && p4After.tripId === trip3.id, p4After.status)
    const trip3After = await manager.get(`/api/trips/${trip3.id}`)
    ok('trip started preparing and counts the parcel', trip3After.status === 'PREPARING' && trip3After.loadedCount === 1)
    await shot('10-manual-load')
    await retireFixtures()
    return r.finish()
  } catch (e) {
    await retireFixtures()
    return r.finish(e)
  }
}

if (import.meta.url === `file://${process.argv[1]}`) process.exit((await run()) ? 0 : 1)

import type { ComponentType } from 'react'
import { createBrowserRouter, Navigate } from 'react-router'
import { AppShell } from '@/components/layout/AppShell'
import { LoginPage } from '@/features/auth/LoginPage'
import { MobileOnlyPage, NotFoundPage } from './ErrorPages'
import { RedirectIfAuthenticated, RequireAuth, RequireCompanyAccess, RequireInboxAccess, RequireParcelsModule, RequirePlatform, RootPage } from './guards'

type PageModule = Record<string, unknown>

const RELOADED = 'tb24.chunkReload'

/**
 * Code-splits a page: `page(() => import('...'), 'ExportName')`.
 * A deploy replaces the hashed chunks, so a tab left open asks for a file that is gone. Reload once to pick up
 * the new build; the flag stops a reload loop when the import fails for any other reason.
 */
const page = (load: () => Promise<PageModule>, name: string) => async () => {
  try {
    const module = await load()
    sessionStorage.removeItem(RELOADED)
    return { Component: module[name] as ComponentType }
  } catch (e) {
    if (!sessionStorage.getItem(RELOADED)) {
      sessionStorage.setItem(RELOADED, '1')
      window.location.reload()
      await new Promise(() => {}) // the reload is on its way; never resolve
    }
    throw e
  }
}

export const router = createBrowserRouter([
  { index: true, element: <RootPage /> },
  { path: '/terms', lazy: page(() => import('@/features/landing/legal/TermsPage'), 'TermsPage') },
  { path: '/privacy', lazy: page(() => import('@/features/landing/legal/PrivacyPage'), 'PrivacyPage') },
  { path: '/dpa', lazy: page(() => import('@/features/landing/legal/DpaPage'), 'DpaPage') },
  { path: '/track/:code?', lazy: page(() => import('@/features/tracking/TrackingPage'), 'TrackingPage') },
  {
    element: <RedirectIfAuthenticated />,
    children: [{ path: '/login', element: <LoginPage /> }],
  },
  {
    element: <RequireAuth />,
    children: [
      { path: 'mobile-only', element: <MobileOnlyPage /> },
      {
        element: <RequireCompanyAccess />,
        children: [
          { path: 'parcels/:id/labels', lazy: page(() => import('@/features/parcels/LabelsPage'), 'LabelsPage') },
          { path: 'moves/:id/invoice', lazy: page(() => import('@/features/moves/MoveInvoicePage'), 'MoveInvoicePage') },
        ],
      },
      // the platform team's invoice to a carrier, to print; the backend lets only ADMIN and SALES read it
      { path: 'crm/invoices/:id/print', lazy: page(() => import('@/features/billing/InvoicePrintPage'), 'InvoicePrintPage') },
      {
        element: <AppShell />,
        children: [
          {
            element: <RequireInboxAccess />,
            children: [{ path: 'inbox/:id?', lazy: page(() => import('@/features/inbox/InboxPage'), 'InboxPage') }],
          },
          {
            element: <RequireCompanyAccess />,
            children: [
              {
                element: <RequireParcelsModule />,
                children: [
                  { path: 'parcels', lazy: page(() => import('@/features/parcels/ParcelsListPage'), 'ParcelsListPage') },
                  { path: 'parcels/new', lazy: page(() => import('@/features/parcels/ParcelCreatePage'), 'ParcelCreatePage') },
                ],
              },
              { path: 'parcels/:id', lazy: page(() => import('@/features/parcels/ParcelPage'), 'ParcelPage') },
              { path: 'moves', lazy: page(() => import('@/features/moves/MovesListPage'), 'MovesListPage') },
              { path: 'moves/new', lazy: page(() => import('@/features/moves/MoveCreatePage'), 'MoveCreatePage') },
              { path: 'moves/:id', lazy: page(() => import('@/features/parcels/ParcelPage'), 'ParcelPage') },
              { path: 'clients', lazy: page(() => import('@/features/clients/ClientsListPage'), 'ClientsListPage') },
              { path: 'clients/new', lazy: page(() => import('@/features/clients/ClientCreatePage'), 'ClientCreatePage') },
              { path: 'clients/:id', lazy: page(() => import('@/features/clients/ClientPage'), 'ClientPage') },
              { path: 'users', lazy: page(() => import('@/features/users/UsersListPage'), 'UsersListPage') },
              { path: 'cars', lazy: page(() => import('@/features/cars/CarsListPage'), 'CarsListPage') },
              { path: 'company', lazy: page(() => import('@/features/companies/MyCompanyPage'), 'MyCompanyPage') },
              { path: 'trips', lazy: page(() => import('@/features/trips/TripsListPage'), 'TripsListPage') },
              { path: 'routes', element: <Navigate to="/trips" replace /> },
              { path: 'loaders', lazy: page(() => import('@/features/loaders/LoadersListPage'), 'LoadersListPage') },
              { path: 'routes/:id', lazy: page(() => import('@/features/routes/RoutePage'), 'RoutePage') },
              { path: 'trips/:id', lazy: page(() => import('@/features/trips/TripPage'), 'TripPage') },
              { path: 'warehouses', lazy: page(() => import('@/features/warehouses/WarehousesListPage'), 'WarehousesListPage') },
              { path: 'rates', lazy: page(() => import('@/features/currency/RatesPage'), 'RatesPage') },
              { path: 'reports', lazy: page(() => import('@/features/reports/ReportsPage'), 'ReportsPage') },
              { path: 'trash', lazy: page(() => import('@/features/trash/TrashPage'), 'TrashPage') },
            ],
          },
          {
            element: <RequirePlatform />,
            children: [
              { path: 'companies', lazy: page(() => import('@/features/companies/CompaniesListPage'), 'CompaniesListPage') },
              { path: 'companies/:id', lazy: page(() => import('@/features/companies/CompanyPage'), 'CompanyPage') },
              { path: 'crm/deals', lazy: page(() => import('@/features/crm/DealsBoardPage'), 'DealsBoardPage') },
              { path: 'crm/deals/:id', lazy: page(() => import('@/features/crm/DealPage'), 'DealPage') },
              { path: 'crm/tasks', lazy: page(() => import('@/features/crm/TasksBoardPage'), 'TasksBoardPage') },
              { path: 'crm/invoices', lazy: page(() => import('@/features/billing/InvoicesPage'), 'InvoicesPage') },
              { path: 'crm/payments', lazy: page(() => import('@/features/billing/PaymentsPage'), 'PaymentsPage') },
              { path: 'crm/team', lazy: page(() => import('@/features/crm/TeamPage'), 'TeamPage') },
            ],
          },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
])

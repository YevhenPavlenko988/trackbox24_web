import { Boxes, Building2, Inbox, ChartColumn, Coins, Contact, Eye, Handshake, HardHat, KeyRound, ListTodo, LogOut, Package, Receipt, Route, Trash2, Truck, Users, UsersRound, Wallet, Warehouse, X, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { Button } from '@/components/ui/button'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from '@/components/ui/sidebar'
import { useAccess, type Access } from '@/features/auth/access'
import { useInboxLive } from '@/features/inbox/live'
import { useInboxUnread } from '@/features/inbox/queries'
import { useUnreadTitle } from '@/features/inbox/useUnreadTitle'
import { useClaimedCount } from '@/features/payments/queries'
import { ChangePasswordDialog } from '@/features/auth/ChangePasswordDialog'
import { useCompanyView } from '@/features/auth/companyView'
import { useAuth } from '@/features/auth/useAuth'
import { useCurrentCompany } from '@/features/companies/queries'
import { RatesChip } from '@/features/currency/RatesChip'
import { HolidayToggle, Sleigh, useHoliday } from '@/features/theme/holiday'
import { ThemeToggle } from '@/features/theme/theme'

/** {@code module}: shown only when the company has that paid module on. */
type NavItem = { to: string; labelKey: string; icon: LucideIcon; show: (a: Access) => boolean; module?: 'parcels' | 'moves' | 'currency' | 'reports' | 'messengers' }


/** The blinking tab title: «💬 3 нових повідомлення» (Ukrainian plural forms). */
function unreadTabText(n: number) {
  const mod10 = n % 10
  const mod100 = n % 100
  const word = mod10 === 1 && mod100 !== 11 ? 'нове повідомлення' : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? 'нових повідомлення' : 'нових повідомлень'
  return `💬 ${n} ${word}`
}
const NAV: NavItem[] = [
  { to: '/inbox', labelKey: 'nav.inbox', icon: Inbox, show: (a) => a.canUseInbox, module: 'messengers' },
  { to: '/parcels', labelKey: 'nav.parcels', icon: Package, show: (a) => a.hasCompanyAccess, module: 'parcels' },
  { to: '/moves', labelKey: 'nav.moves', icon: Boxes, show: (a) => a.hasCompanyAccess, module: 'moves' },
  { to: '/clients', labelKey: 'nav.clients', icon: UsersRound, show: (a) => a.hasCompanyAccess },
  { to: '/trips', labelKey: 'nav.trips', icon: Route, show: (a) => a.hasCompanyAccess },
  { to: '/loaders', labelKey: 'nav.loaders', icon: HardHat, show: (a) => a.hasCompanyAccess, module: 'moves' },
  { to: '/warehouses', labelKey: 'nav.warehouses', icon: Warehouse, show: (a) => a.hasCompanyAccess },
  { to: '/rates', labelKey: 'nav.rates', icon: Coins, show: (a) => a.hasCompanyAccess, module: 'currency' },
  { to: '/reports', labelKey: 'nav.reports', icon: ChartColumn, show: (a) => a.fullAccess, module: 'reports' },
  { to: '/users', labelKey: 'nav.users', icon: Users, show: (a) => a.fullAccess },
  { to: '/cars', labelKey: 'nav.cars', icon: Truck, show: (a) => a.fullAccess },
  { to: '/company', labelKey: 'nav.company', icon: Building2, show: (a) => a.fullAccess },
  { to: '/trash', labelKey: 'nav.trash', icon: Trash2, show: (a) => a.fullAccess },
  { to: '/crm/deals', labelKey: 'nav.crmDeals', icon: Handshake, show: (a) => a.isPlatform && !a.companyMode },
  { to: '/crm/tasks', labelKey: 'nav.crmTasks', icon: ListTodo, show: (a) => a.isPlatform && !a.companyMode },
  { to: '/crm/invoices', labelKey: 'nav.crmInvoices', icon: Receipt, show: (a) => a.isPlatform && !a.companyMode },
  { to: '/crm/payments', labelKey: 'nav.crmPayments', icon: Wallet, show: (a) => a.isPlatform && !a.companyMode },
  { to: '/companies', labelKey: 'nav.companies', icon: Building2, show: (a) => a.isPlatform },
  { to: '/crm/team', labelKey: 'nav.crmTeam', icon: Contact, show: (a) => a.isPlatform && !a.companyMode },
]

export function AppShell() {
  const { t } = useTranslation()
  const { user, roles, logout } = useAuth()
  const access = useAccess()
  const companyView = useCompanyView()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [changingPassword, setChangingPassword] = useState(false)
  const holiday = useHoliday()

  const company = useCurrentCompany(access.canUseInbox)
  const moduleOn = (module: NavItem['module']) =>
    module === 'moves'
      ? company.data?.movesEnabled === true
      : module === 'parcels'
        ? company.data?.parcelsEnabled !== false
        : module === 'currency'
          ? company.data?.currencyEnabled === true
          : module === 'reports'
            ? company.data?.reportsEnabled === true
            : module === 'messengers'
              ? company.data?.messengersEnabled === true
              : true
  const items = NAV.filter((item) => item.show(access) && moduleOn(item.module))
  // «Онлайн-оплата»: clients who said they transferred, waiting for the manager to find the money
  const claimed = useClaimedCount(access.hasCompanyAccess && access.canSeeMoney && company.data?.onlinePaymentsEnabled === true).data
  const claimedOf = (to: string) => (to === '/parcels' ? (claimed?.parcels ?? 0) : to === '/moves' ? (claimed?.moves ?? 0) : 0)
  // «Вхідні»: conversations with messages nobody has read yet
  const inboxOn = access.canUseInbox && company.data?.messengersEnabled === true
  useInboxLive(inboxOn)
  const unreadCount = useInboxUnread(inboxOn).data
  const unread = unreadCount?.conversations ?? 0
  useUnreadTitle(inboxOn ? (unreadCount?.messages ?? unread) : 0, unreadTabText)
  const fullName = [user?.firstName, user?.lastName].filter(Boolean).join(' ') || user?.email

  const exitCompanyMode = () => {
    companyView.exit()
    navigate('/companies')
  }

  return (
    <SidebarProvider>
      <Sidebar>
        <SidebarHeader className="flex-row items-center gap-2.5 px-4 py-4 text-lg font-bold text-white">
          <img src="/logo.png" alt="" className="size-8 shrink-0 rounded-lg bg-white object-contain p-0.5" />
          <span>
            Trackbox<span className="text-brand">24</span>
          </span>
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupContent>
              <SidebarMenu>
                {items.map((item) => (
                  <SidebarMenuItem key={item.to}>
                    <SidebarMenuButton
                      isActive={pathname === item.to || pathname.startsWith(item.to + '/')}
                      className="h-9 data-active:[&_svg]:text-brand"
                      render={<NavLink to={item.to} />}
                    >
                      <item.icon />
                      <span>{t(item.labelKey)}</span>
                    </SidebarMenuButton>
                    {item.to === '/inbox' && unread > 0 && (
                      <SidebarMenuBadge
                        className="bg-brand text-white peer-hover/menu-button:text-white peer-data-active/menu-button:text-white"
                        title={t('nav.inboxUnread', { count: unread })}
                        data-testid="inbox-unread"
                      >
                        {unread}
                      </SidebarMenuBadge>
                    )}
                    {claimedOf(item.to) > 0 && (
                      <SidebarMenuBadge
                        className="bg-amber-400 text-amber-950 peer-hover/menu-button:text-amber-950 peer-data-active/menu-button:text-amber-950"
                        title={t('nav.paymentClaimed', { count: claimedOf(item.to) })}
                      >
                        {claimedOf(item.to)}
                      </SidebarMenuBadge>
                    )}
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
        {holiday && <Sleigh small className="mx-auto w-full max-w-56 px-3" />}
        <SidebarFooter className="gap-2 px-4 py-3">
          <div className="min-w-0 text-sm">
            <p className="truncate font-medium text-white">{fullName}</p>
            <p className="truncate text-xs text-white/60">{roles.map((r) => t(`roles.${r}`)).join(', ')}</p>
          </div>
          <Button variant="ghost" size="sm" className="text-white/80 hover:bg-white/10 hover:text-white" onClick={() => setChangingPassword(true)}>
            <KeyRound />
            {t('nav.changePassword')}
          </Button>
          <Button variant="outline" size="sm" className="border-white/25 bg-transparent text-white hover:bg-white/10 hover:text-white" onClick={logout}>
            <LogOut />
            {t('nav.logout')}
          </Button>
        </SidebarFooter>
      </Sidebar>
      {/* min-w-0: without it this flex child grows to the widest table and the whole page scrolls sideways. */}
      <SidebarInset className="min-w-0">
        <header className="sticky top-0 z-10 flex h-12 items-center gap-2 border-b bg-white/90 px-4 backdrop-blur dark:bg-background/90">
          <SidebarTrigger />
          {access.companyMode && (
            <div className="ml-2 flex flex-1 items-center justify-between gap-3 rounded-md bg-amber-100 px-3 py-1 text-sm text-amber-900 dark:bg-amber-900/40 dark:text-amber-100">
              <span className="flex items-center gap-2">
                <Eye className="size-4" />
                {t('companyMode.banner', { name: access.companyName })}
              </span>
              <Button variant="ghost" size="xs" onClick={exitCompanyMode}>
                <X />
                {t('companyMode.exit')}
              </Button>
            </div>
          )}
          {/* the company's rates on every page, «Курси валют» only */}
          <div className="ml-auto flex items-center gap-2">
            {company.data?.currencyEnabled && <RatesChip />}
            <HolidayToggle />
            <ThemeToggle />
          </div>
        </header>
        <main className="min-w-0 flex-1 p-6">
          <Outlet />
        </main>
      </SidebarInset>
      <ChangePasswordDialog open={changingPassword} onOpenChange={setChangingPassword} />
    </SidebarProvider>
  )
}

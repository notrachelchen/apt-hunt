import { Suspense } from "react"

import { AppSidebar } from "@/components/app-sidebar"
import { CommandMenu } from "@/components/command-menu"
import { SidebarInset, SidebarMenuBadge, SidebarProvider } from "@/components/ui/sidebar"
import { Skeleton } from "@/components/ui/skeleton"
import { UserMenu } from "@/components/user-menu"
import { getUnreadThreadCount } from "@/lib/data/email"
import { getListingOptions, listingLabel } from "@/lib/data/listings"
import { STATUS_LABELS } from "@/lib/listing-fields"
import { requireUser } from "@/lib/session"

async function SidebarUser() {
  const user = await requireUser()
  return <UserMenu user={user} />
}

async function InboxBadge() {
  const { unread, suggested } = await getUnreadThreadCount()
  const count = unread + suggested
  return count ? <SidebarMenuBadge>{count}</SidebarMenuBadge> : null
}

async function Search() {
  const options = await getListingOptions()
  return (
    <CommandMenu
      listings={options.map((o) => ({ id: o.id, label: listingLabel(o), detail: STATUS_LABELS[o.status] }))}
    />
  )
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <SidebarProvider>
      <AppSidebar
        search={
          <Suspense fallback={null}>
            <Search />
          </Suspense>
        }
        inboxBadge={
          <Suspense fallback={null}>
            <InboxBadge />
          </Suspense>
        }
        userMenu={
          <Suspense fallback={<Skeleton className="h-12 w-full rounded-lg" />}>
            <SidebarUser />
          </Suspense>
        }
      />
      <SidebarInset>{children}</SidebarInset>
    </SidebarProvider>
  )
}

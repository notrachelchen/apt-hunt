"use client"

import {
  Building2Icon,
  ColumnsIcon,
  InboxIcon,
  LayoutGridIcon,
  MapIcon,
  SettingsIcon,
} from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { Suspense } from "react"

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar"

const NAV = [
  { href: "/listings", label: "Listings", icon: LayoutGridIcon },
  { href: "/map", label: "Map", icon: MapIcon },
  { href: "/inbox", label: "Inbox", icon: InboxIcon },
  { href: "/compare", label: "Compare", icon: ColumnsIcon },
  { href: "/settings", label: "Settings", icon: SettingsIcon },
] as const

export function AppSidebar({
  search,
  inboxBadge,
  userMenu,
}: {
  search?: React.ReactNode
  inboxBadge?: React.ReactNode
  userMenu?: React.ReactNode
}) {
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" render={<Link href="/listings" />}>
              <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
                <Building2Icon className="size-4" />
              </div>
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-semibold">AptHunt</span>
                <span className="truncate text-xs text-muted-foreground">NYC apartment search</span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        {search}
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {/* The active route is only known at request time; render plain links in the static shell. */}
              <Suspense fallback={<NavItems active={null} inboxBadge={inboxBadge} />}>
                <ActiveNavItems inboxBadge={inboxBadge} />
              </Suspense>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>{userMenu}</SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}

function ActiveNavItems({ inboxBadge }: { inboxBadge?: React.ReactNode }) {
  const pathname = usePathname()
  return <NavItems active={pathname} inboxBadge={inboxBadge} />
}

function NavItems({ active, inboxBadge }: { active: string | null; inboxBadge?: React.ReactNode }) {
  return NAV.map((item) => (
    <SidebarMenuItem key={item.href}>
      <SidebarMenuButton
        isActive={active?.startsWith(item.href) ?? false}
        tooltip={item.label}
        render={<Link href={item.href} />}
      >
        <item.icon />
        <span>{item.label}</span>
      </SidebarMenuButton>
      {item.href === "/inbox" ? inboxBadge : null}
    </SidebarMenuItem>
  ))
}

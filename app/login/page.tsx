import type { Metadata } from "next"
import { Building2Icon } from "lucide-react"

import { SignInButton } from "@/app/login/sign-in-button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

export const metadata: Metadata = { title: "Sign in" }

export default function LoginPage() {
  return (
    <main className="flex min-h-svh items-center justify-center bg-muted/40 p-4">
      <Card className="w-full max-w-sm">
        <CardHeader className="items-center text-center">
          <div className="mx-auto mb-2 flex size-10 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Building2Icon className="size-5" />
          </div>
          <CardTitle className="text-xl">AptHunt</CardTitle>
          <CardDescription>Your NYC apartment search, emails and commutes in one place.</CardDescription>
        </CardHeader>
        <CardContent>
          <SignInButton />
        </CardContent>
      </Card>
    </main>
  )
}

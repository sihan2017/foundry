import { type createFoundryApp, mountFoundryApp } from '@/host'

const { router } = mountFoundryApp()

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createFoundryApp>['router']
  }
}

void router

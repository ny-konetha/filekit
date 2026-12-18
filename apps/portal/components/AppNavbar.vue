<script setup lang="ts">
import { Menu } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
} from '@/components/ui/navigation-menu'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'
import { localePath, t } from '@/lib/i18n'
import { navigation } from '@/lib/navigation'

const route = useRoute()
const mobileOpen = ref(false)

// Close the mobile menu after navigating
watch(() => route.path, () => {
  mobileOpen.value = false
})
</script>

<template>
  <header class="sticky top-0 z-40 border-b bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/60">
    <div class="container mx-auto flex h-14 items-center gap-6 px-4">
      <AppLogo />

      <!-- Desktop -->
      <NavigationMenu :viewport="false" class="hidden md:flex">
        <NavigationMenuList>
          <NavigationMenuItem v-for="group in navigation" :key="group.title">
            <NavigationMenuTrigger>
              <component :is="group.icon" class="mr-1.5 size-4" />
              {{ t(group.title) }}
            </NavigationMenuTrigger>
            <NavigationMenuContent>
              <ul class="grid gap-1 p-1" :class="group.items.length > 4 ? 'w-[36rem] grid-cols-2' : 'w-80'">
                <li v-for="item in group.items" :key="item.to">
                  <NavigationMenuLink as-child :active="route.path === localePath(item.to)">
                    <NuxtLink :to="localePath(item.to)" class="flex-row items-start gap-3">
                      <component :is="item.icon" class="mt-0.5 shrink-0" />
                      <div class="space-y-1">
                        <div class="font-medium leading-none">{{ t(item.title) }}</div>
                        <p class="text-muted-foreground line-clamp-2 text-xs leading-snug">
                          {{ t(item.description) }}
                        </p>
                      </div>
                    </NuxtLink>
                  </NavigationMenuLink>
                </li>
              </ul>
            </NavigationMenuContent>
          </NavigationMenuItem>
        </NavigationMenuList>
      </NavigationMenu>

      <LanguageSwitcher class="ml-auto" />

      <!-- Mobile -->
      <Sheet v-model:open="mobileOpen">
        <SheetTrigger as-child>
          <Button variant="ghost" size="icon" class="-ml-3 md:hidden" :aria-label="t('Open menu')">
            <Menu />
          </Button>
        </SheetTrigger>
        <SheetContent side="left" class="w-72">
          <SheetHeader>
            <SheetTitle><AppLogo /></SheetTitle>
            <SheetDescription class="sr-only">{{ t('Site navigation') }}</SheetDescription>
          </SheetHeader>
          <nav class="space-y-6 px-4">
            <div v-for="group in navigation" :key="group.title" class="space-y-1">
              <div class="text-muted-foreground flex items-center gap-2 px-2 text-xs font-medium uppercase tracking-wide">
                <component :is="group.icon" class="size-3.5" />
                {{ t(group.title) }}
              </div>
              <NuxtLink
                v-for="item in group.items"
                :key="item.to"
                :to="localePath(item.to)"
                class="hover:bg-accent flex items-center gap-2 rounded-md px-2 py-2 text-sm"
                active-class="bg-accent font-medium"
              >
                <component :is="item.icon" class="text-muted-foreground size-4" />
                {{ t(item.title) }}
              </NuxtLink>
            </div>
          </nav>
        </SheetContent>
      </Sheet>
    </div>
  </header>
</template>

<script setup lang="ts">
import { FileSearch, Menu } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
  navigationMenuTriggerStyle,
} from '@/components/ui/navigation-menu'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'
import { localePath, splitPath, t } from '@/lib/i18n'
import { menus } from '@/lib/navigation'

const route = useRoute()
const mobileOpen = ref(false)
// The home page has its own search box
const isHome = computed(() => splitPath(route.path).path === '/')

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
          <NavigationMenuItem v-for="menu in menus" :key="menu.title">
            <NavigationMenuTrigger>
              <component :is="menu.icon" class="mr-1.5 size-4" />
              {{ t(menu.title) }}
            </NavigationMenuTrigger>
            <NavigationMenuContent>
              <div class="grid w-[24rem] grid-cols-2 lg:w-[30rem] gap-x-2 gap-y-4 p-2">
                <div v-for="section in menu.sections" :key="section.title">
                  <p class="text-muted-foreground px-2 pb-1 text-xs font-medium">{{ t(section.title) }}</p>
                  <ul>
                    <li v-for="item in section.items" :key="item.to">
                      <NavigationMenuLink as-child :active="route.path === localePath(item.to)">
                        <NuxtLink :to="localePath(item.to)" class="flex-row items-center gap-2.5">
                          <component :is="item.icon" class="shrink-0" />
                          {{ t(item.title) }}
                        </NuxtLink>
                      </NavigationMenuLink>
                    </li>
                  </ul>
                </div>
              </div>
            </NavigationMenuContent>
          </NavigationMenuItem>
          <NavigationMenuItem>
            <NuxtLink :to="localePath('/open')" :class="navigationMenuTriggerStyle()" active-class="bg-accent/50">
              <FileSearch class="mr-1.5 size-4" />
              {{ t('Open Any File') }}
            </NuxtLink>
          </NavigationMenuItem>
        </NavigationMenuList>
      </NavigationMenu>

      <div class="ml-auto flex items-center gap-2 sm:gap-4">
        <ToolSearch v-if="!isHome" />
        <LanguageSwitcher />
      </div>

      <!-- Mobile -->
      <Sheet v-model:open="mobileOpen">
        <SheetTrigger as-child>
          <Button variant="ghost" size="icon" class="-ml-3 md:hidden" :aria-label="t('Open menu')">
            <Menu />
          </Button>
        </SheetTrigger>
        <SheetContent side="left" class="w-72 gap-0">
          <SheetHeader>
            <SheetTitle><AppLogo /></SheetTitle>
            <SheetDescription class="sr-only">{{ t('Site navigation') }}</SheetDescription>
          </SheetHeader>
          <nav class="space-y-6 overflow-y-auto px-4 pb-6">
            <NuxtLink
              :to="localePath('/open')"
              class="hover:bg-accent flex items-center gap-2 rounded-md px-2 py-2 font-semibold"
              active-class="bg-accent"
            >
              <FileSearch class="size-4" />
              {{ t('Open Any File') }}
            </NuxtLink>
            <div v-for="menu in menus" :key="menu.title" class="space-y-3">
              <div class="flex items-center gap-2 px-2 font-semibold">
                <component :is="menu.icon" class="size-4" />
                {{ t(menu.title) }}
              </div>
              <div v-for="section in menu.sections" :key="section.title">
                <p class="text-muted-foreground px-2 pb-1 text-xs font-medium">{{ t(section.title) }}</p>
                <NuxtLink
                  v-for="item in section.items"
                  :key="item.to"
                  :to="localePath(item.to)"
                  class="hover:bg-accent flex items-center gap-2 rounded-md px-2 py-2 text-sm"
                  active-class="bg-accent font-medium"
                >
                  <component :is="item.icon" class="text-muted-foreground size-4" />
                  {{ t(item.title) }}
                </NuxtLink>
              </div>
            </div>
          </nav>
        </SheetContent>
      </Sheet>
    </div>
  </header>
</template>

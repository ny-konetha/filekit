<template>
  <div class="flex min-h-svh flex-col">
    <AppNavbar />
    <main class="container mx-auto flex-1 px-4 py-10">
      <slot />
    </main>
    <footer class="border-t">
      <div class="text-muted-foreground container mx-auto px-4 py-6 text-sm">
        © {{ new Date().getFullYear() }} Filekit
      </div>
    </footer>
  </div>
</template>

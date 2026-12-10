<template>
  <div class="flex min-h-svh flex-col">
    <AppNavbar />
    <main class="container mx-auto flex-1 px-4 py-10">
      <slot />
    </main>
    <AppFooter />
  </div>
</template>

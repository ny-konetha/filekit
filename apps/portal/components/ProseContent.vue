<script setup lang="ts">
// Readable long-form text (About, Privacy Policy): headings, paragraphs,
// lists and links styled without a typography plugin.
</script>

<template>
  <div
    class="text-foreground/90 space-y-4 leading-7
      [&_a]:text-primary [&_a]:font-medium [&_a]:underline [&_a]:underline-offset-4
      [&_h2]:text-foreground [&_h2]:pt-6 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:tracking-tight
      [&_h3]:text-foreground [&_h3]:pt-2 [&_h3]:font-semibold
      [&_li]:pl-1 [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:space-y-1.5 [&_ol]:pl-6
      [&_code]:bg-muted [&_code]:rounded [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-sm
      [&_strong]:text-foreground [&_strong]:font-semibold"
  >
    <slot />
  </div>
</template>

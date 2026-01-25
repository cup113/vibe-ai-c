<script setup lang="ts">
const props = defineProps<{ id: string }>()
</script>

<template>
  <div>{{ props.id }}</div>
</template>

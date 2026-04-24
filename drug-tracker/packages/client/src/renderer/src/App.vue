<script setup lang="ts">
import AppToast from '@/shared/components/AppToast.vue'
import ConfirmDialog from '@/shared/components/ConfirmDialog.vue'
import VersionBlockOverlay from '@/features/version/VersionBlockOverlay.vue'
</script>

<template>
  <router-view />
  <AppToast />
  <ConfirmDialog />
  <VersionBlockOverlay />
</template>

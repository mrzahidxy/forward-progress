<script lang="ts">
  import '../style.css'
  import type { LayoutProps } from './$types'

  let { children }: LayoutProps = $props()
</script>

<svelte:head><title>Forward</title></svelte:head>

{@render children()}

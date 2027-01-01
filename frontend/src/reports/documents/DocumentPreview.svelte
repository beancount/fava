<!--
  @component
  A component to show PDFs, text, images, and HTML files.
-->
<script lang="ts" module>
  /** For these file extensions we show a plain-text read-only editor. */
  const plainTextExtensions = ["csv", "json", "qfx", "txt", "xml"];
  /** For these file extensions we try to show the file as an `<img>` */
  const imageExtensions = [
    "gif",
    "jpg",
    "jpeg",
    "png",
    "svg",
    "webp",
    "bmp",
    "ico",
  ];
</script>

<script lang="ts">
  import DocumentPreviewEditor from "../../editor/DocumentPreviewEditor.svelte";
  import { url_for_raw } from "../../helpers.ts";
  import { basename, ext } from "../../lib/paths.ts";

  interface Props {
    filename: string;
  }

  let { filename }: Props = $props();

  let extension = $derived(ext(filename).toLowerCase());
  let url = $derived($url_for_raw("document/", { filename }));
</script>

{#if extension === "pdf"}
  <object title={filename} data={url}>
    <p class="fallback">
      <a href={url} target="_blank" rel="noopener">{basename(filename)}</a>
    </p>
  </object>
{:else if plainTextExtensions.includes(extension)}
  {#await import("../../codemirror/bql.ts") then codemirror_bql}
    <DocumentPreviewEditor {url} {codemirror_bql} />
  {/await}
{:else if imageExtensions.includes(extension)}
  <img src={url} alt={filename} />
{:else if ["html", "htm"].includes(extension)}
  <iframe src={url} title={filename} sandbox=""></iframe>
{:else}
  Preview for file `{filename}` with file type `{extension}` is not implemented
{/if}

<style>
  object,
  img,
  iframe {
    display: block;
    width: 100%;
    height: 100%;
  }

  img {
    object-fit: contain;
  }

  .fallback {
    padding: 1rem;
    overflow-wrap: anywhere;
  }
</style>

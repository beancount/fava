<script lang="ts">
  import type { BeancountError } from "../../api/validators.ts";
  import { url_for_account } from "../../helpers.ts";
  import { _, format } from "../../i18n.ts";
  import SourceLink from "../../SourceLink.svelte";
  import { NumberColumn, Sorter, StringColumn } from "../../sort/index.ts";
  import SortHeader from "../../sort/SortHeader.svelte";
  import { accounts, errors } from "../../stores/index.ts";

  let account_re = $derived(new RegExp(`(${$accounts.join("|")})`));

  /** Split and extract account names to replace them with links to the account page. */
  function extract_accounts(msg: string): ["text" | "account", string][] {
    return msg
      .split(account_re)
      .map((text, index) =>
        index % 2 === 0 ? ["text", text] : ["account", text],
      );
  }

  type T = BeancountError;
  const columns = [
    new StringColumn<T>(_("File"), (d) => d.source?.filename ?? ""),
    new NumberColumn<T>(_("Line"), (d) => d.source?.lineno ?? 0),
    new StringColumn<T>(_("Error"), (d) => d.message),
  ] as const;
  let sorter = $state(new Sorter(columns[0], "desc"));

  let sorted_errors = $derived(sorter.sort($errors));
</script>

{#if $errors.length}
  <table>
    <thead>
      <tr>
        {#each columns as column (column)}
          <SortHeader bind:sorter {column} />
        {/each}
      </tr>
    </thead>
    <tbody>
      <!-- eslint-disable-next-line svelte/require-each-key There could be duplicate errors -->
      {#each sorted_errors as { message, source }}
        <tr>
          {#if source}
            {const title = $derived(
              format(_("Show source %(file)s:%(lineno)s"), {
                file: source.filename,
                lineno: source.lineno.toString(),
              }),
            )}
            <td>{source.filename}</td>
            <td class="num">
              <SourceLink
                class_name="source"
                file_path={source.filename}
                line={source.lineno.toString()}
                {title}
                label={source.lineno.toString()}
              />
            </td>
          {:else}
            <td></td>
            <td class="num"></td>
          {/if}
          <td class="pre">
            <!-- eslint-disable-next-line svelte/require-each-key The same account might occur multiple times -->
            {#each extract_accounts(message) as [type, text]}
              {#if type === "text"}
                {text}
              {:else}
                <a href={$url_for_account(text)}>{text}</a>
              {/if}
            {/each}
          </td>
        </tr>
      {/each}
    </tbody>
  </table>
{:else}
  <p>
    {_("No errors.")}
  </p>
{/if}

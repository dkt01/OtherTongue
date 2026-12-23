<!--
  The headings, paragraphs, lists and tables of the reviewer notice. A table keeps its column and
  row headers. On a narrow screen each row becomes a block, so the page reflows at 320 px. The
  roles are explicit because some browsers drop the table roles when the layout changes.
-->
<script lang="ts">
  import type { Block } from './notice';

  let { blocks }: { blocks: readonly Block[] } = $props();
</script>

{#each blocks as block, at (at)}
  {#if block.kind === 'heading'}
    <h2>{block.text}</h2>
  {:else if block.kind === 'text'}
    <p>{block.text}</p>
  {:else if block.kind === 'list'}
    <ul>
      {#each block.items as item, at (at)}<li>{item}</li>{/each}
    </ul>
  {:else}
    <!-- svelte-ignore a11y_no_redundant_roles -->
    <table role="table">
      <thead role="rowgroup">
        <tr role="row">
          {#each block.columns as column, at (at)}
            <th role="columnheader" scope="col">{column}</th>
          {/each}
        </tr>
      </thead>
      <tbody role="rowgroup">
        {#each block.rows as row, at (at)}
          <tr role="row">
            <th role="rowheader" scope="row">{row[0]}</th>
            {#each row.slice(1) as cell, column (column)}
              <td role="cell">
                {#if block.columns.length > 2}
                  <!-- With one column header for each cell, a screen reader reads it already. -->
                  <span class="label" aria-hidden="true">{block.columns[column + 1]}:</span>
                {/if}
                {cell}
              </td>
            {/each}
          </tr>
        {/each}
      </tbody>
    </table>
  {/if}
{/each}

<style>
  ul {
    padding-left: 1.25rem;
    margin: 0.5rem 0;
  }
  li {
    margin: 0.25rem 0;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    margin: 0.5rem 0;
    /* `.path` breaks a word anywhere, which makes the first column narrower than its words. */
    overflow-wrap: break-word;
  }
  th,
  td {
    border: 1px solid var(--s-color-line-soft);
    padding: 0.375rem 0.5rem;
    text-align: left;
    vertical-align: top;
  }
  thead th {
    background: var(--s-color-surface);
  }
  .label {
    display: none;
    font-weight: 600;
  }
  @media (max-width: 30rem) {
    table,
    tbody,
    tr,
    th,
    td {
      display: block;
    }
    /* The column headers stay for a screen reader. */
    thead {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
    tbody tr {
      border: 1px solid var(--s-color-line-soft);
      margin: 0 0 0.5rem;
    }
    th,
    td {
      border: 0;
    }
    tbody th {
      background: var(--s-color-surface);
    }
    .label {
      display: inline;
    }
  }
</style>

<script lang="ts">
    import { activePopup, outLocked, popupData } from "../../../stores"
    import { createStrongsShow, getStrongsEntries, presentStrongs, type StrongsEntry } from "../../drawer/bible/strongsDictionary"
    import Icon from "../../helpers/Icon.svelte"
    import T from "../../helpers/T.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import Loader from "../Loader.svelte"

    const { strongs = "", word = "", reference = "" } = $popupData

    function present(entry: StrongsEntry) {
        presentStrongs(entry)
        activePopup.set(null)
    }

    function createShow(entry: StrongsEntry) {
        createStrongsShow(entry)
        activePopup.set(null)
    }
</script>

<p class="source"><b>{word}</b> {reference}</p>

{#await getStrongsEntries(strongs)}
    <Loader />
{:then entries}
    {#each entries as entry}
        <div class="entry">
            <p class="word">
                <span class="original">{entry.word || entry.id}</span>
                {#if entry.transliteration}<span>{entry.transliteration}</span>{/if}
                {#if entry.pronunciation}<span class="faded">({entry.pronunciation})</span>{/if}
                <span class="faded id">{entry.id}</span>
            </p>

            {#if entry.definition || entry.usage}
                {#if entry.definition}<p>{entry.definition}</p>{/if}
                {#if entry.usage}<p class="faded"><T id="scripture.strongs_usage" />: {entry.usage}</p>{/if}
                {#if entry.derivation}<p class="faded"><T id="scripture.strongs_derivation" />: {entry.derivation}</p>{/if}

                <div class="buttons">
                    <MaterialButton variant="contained" disabled={$outLocked} on:click={() => present(entry)} small>
                        <Icon id="play" white />
                        <T id="menu._title_display" />
                    </MaterialButton>
                    <MaterialButton variant="outlined" on:click={() => createShow(entry)} small>
                        <Icon id="add" white />
                        <T id="new.show" />
                    </MaterialButton>
                </div>
            {:else}
                <p class="faded"><T id="scripture.strongs_missing" /></p>
            {/if}
        </div>
    {/each}
{:catch}
    <p class="faded"><T id="scripture.strongs_missing" /></p>
{/await}

<style>
    p {
        white-space: normal;
        user-select: text;
    }
    .source {
        margin-bottom: 10px;
    }

    .entry {
        display: flex;
        flex-direction: column;
        gap: 8px;

        max-width: 650px;
        padding: 12px 0;
        border-top: 1px solid var(--primary-lighter);
    }

    .word {
        display: flex;
        align-items: baseline;
        gap: 10px;
    }
    .original {
        font-size: 1.8em;
        font-weight: bold;
    }
    .id {
        margin-inline-start: auto;
    }
    .faded {
        opacity: 0.7;
    }

    .buttons {
        display: flex;
        gap: 8px;
    }
</style>

<script lang="ts">
    import { activeEdit, activePage, activePopup, outLocked, outputs, popupData, scriptureSettings, styles, templates } from "../../../stores"
    import { addDefaultStrongsTemplates } from "../../../utils/createData"
    import Card from "../../drawer/Card.svelte"
    import { createStrongsShow, duplicateStrongsTemplate, getStrongsEntries, getStrongsTargets, getStrongsValues, getStyleStrongsTemplateId, presentStrongs, setStrongsTemplate, type StrongsContext, type StrongsEntry } from "../../drawer/bible/strongsDictionary"
    import { fillStrongsItems, getMainStrongsEntry, getStrongsTemplate, isStrongsTemplate, type StrongsValues } from "../../drawer/bible/strongsTemplates"
    import TemplateSlide from "../../drawer/pages/TemplateSlide.svelte"
    import { keysToID, sortByName } from "../../helpers/array"
    import Icon from "../../helpers/Icon.svelte"
    import { getAllNormalOutputs } from "../../helpers/output"
    import T from "../../helpers/T.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import MaterialTextarea from "../../inputs/MaterialTextarea.svelte"
    import Loader from "../Loader.svelte"

    const { strongs = "", ...context }: { strongs?: string } & StrongsContext = $popupData

    // WORDS

    const hasContent = (entry: StrongsEntry) => !!(entry.definition || entry.usage)
    let entries: StrongsEntry[] | null = null
    let selected: StrongsEntry | null = null
    let definition = ""

    getStrongsEntries(strongs)
        .catch(() => [])
        .then((loaded) => {
            entries = loaded
            const main = getMainStrongsEntry(loaded, context.word || "")
            if (main) select(main)
        })

    function select(entry: StrongsEntry) {
        if (!hasContent(entry)) return
        selected = entry
        definition = entry.definition || entry.usage
    }

    $: values = selected ? getStrongsValues(selected, context, definition) : null

    // TEMPLATES

    addDefaultStrongsTemplates()

    $: targets = $outputs && $styles && getStrongsTargets(getAllNormalOutputs())
    let targetIndex = 0
    $: styleId = targets[targetIndex]?.styleId || ""
    $: templateId = $styles && $templates && $scriptureSettings && getStyleStrongsTemplateId(styleId)
    $: templatesList = sortByName(keysToID($templates).filter((a) => isStrongsTemplate(a)))

    // the preview is created again when anything in it changes, so the text size is correct
    const getPreview = (id: string, values: StrongsValues, templatesList: typeof $templates) => {
        const template = getStrongsTemplate(id, templatesList)
        return { ...template, items: fillStrongsItems(template.items, values) }
    }

    function editTemplate(id: string) {
        activeEdit.set({ type: "template", id, items: [] })
        activePage.set("edit")
        activePopup.set(null)
    }

    function newTemplate() {
        const id = duplicateStrongsTemplate(templateId)
        setStrongsTemplate(styleId, id)
        editTemplate(id)
    }

    // PRESENT

    function present() {
        if (!values) return
        presentStrongs(values)
        activePopup.set(null)
    }

    function createShow() {
        if (!values) return
        createStrongsShow(values)
        activePopup.set(null)
    }
</script>

<p class="source"><b>{context.word || ""}</b> {context.reference || ""}</p>

{#if !entries}
    <Loader />
{:else if !entries.length}
    <p class="faded"><T id="scripture.strongs_missing" /></p>
{:else}
    <div class="content">
        <div class="entries">
            {#each entries as entry}
                <!-- svelte-ignore a11y-click-events-have-key-events -->
                <div class="entry" class:selectable={entries.length > 1 && hasContent(entry)} class:selected={entries.length > 1 && selected === entry} on:click={() => selected !== entry && select(entry)} role="none">
                    <p class="word">
                        <span class="original">{entry.word || entry.id}</span>
                        {#if entry.transliteration}<span>{entry.transliteration}</span>{/if}
                        {#if entry.pronunciation}<span class="faded">({entry.pronunciation})</span>{/if}
                        <span class="faded id">{entry.id}</span>
                    </p>

                    {#if hasContent(entry)}
                        {#if entry.definition}<p>{entry.definition}</p>{/if}
                        {#if entry.usage}<p class="faded"><T id="scripture.strongs_usage" />: {entry.usage}</p>{/if}
                        {#if entry.derivation}<p class="faded"><T id="scripture.strongs_derivation" />: {entry.derivation}</p>{/if}
                        {#if entry.root}<p class="faded"><T id="scripture.strongs_root" />: {entry.root}</p>{/if}
                    {:else}
                        <p class="faded"><T id="scripture.strongs_missing" /></p>
                    {/if}
                </div>
            {/each}
        </div>

        {#if selected && values}
            <div class="slide">
                {#if targets.length > 1}
                    <div class="targets">
                        {#each targets as target, i}
                            <MaterialButton variant="outlined" isActive={targetIndex === i} on:click={() => (targetIndex = i)} small>{target.name}</MaterialButton>
                        {/each}
                    </div>
                {/if}

                <div class="preview">
                    {#key JSON.stringify(values) + templateId}
                        <TemplateSlide {templateId} template={getPreview(templateId, values, $templates)} preview />
                    {/key}
                </div>

                <div class="templates">
                    {#each templatesList as template (template.id)}
                        <Card width={25} active={template.id === templateId} label={template.name} color={template.color} on:click={() => setStrongsTemplate(styleId, template.id)}>
                            {#key selected}
                                <TemplateSlide templateId={template.id} template={getPreview(template.id, values, $templates)} preview />
                            {/key}
                        </Card>
                    {/each}
                </div>

                <MaterialTextarea label="scripture.strongs_text" value={definition} rows={2} on:input={(e) => (definition = e.detail)} />

                <div class="buttons">
                    <MaterialButton variant="contained" disabled={$outLocked} on:click={present} small>
                        <Icon id="play" white />
                        <T id="menu._title_display" />
                    </MaterialButton>
                    <MaterialButton variant="outlined" on:click={createShow} small>
                        <Icon id="add" white />
                        <T id="new.show" />
                    </MaterialButton>

                    <span class="space" />

                    <MaterialButton variant="outlined" icon="edit" title="titlebar.edit" on:click={() => editTemplate(templateId)} small />
                    <MaterialButton variant="outlined" icon="duplicate" title="scripture.strongs_new_template" on:click={newTemplate} small />
                </div>
            </div>
        {/if}
    </div>
{/if}

<style>
    p {
        white-space: normal;
        user-select: text;
    }
    .source {
        margin-bottom: 10px;
    }

    .content {
        display: flex;
        align-items: flex-start;
        gap: 20px;

        width: min(1150px, calc(100vw - (var(--navigation-width) + 20px) * 2));
        border-top: 1px solid var(--primary-lighter);
        padding-top: 12px;
    }
    .entries {
        flex: 2;
        min-width: 0;

        display: flex;
        flex-direction: column;
        gap: 8px;
    }
    .slide {
        flex: 3;
        min-width: 0;

        display: flex;
        flex-direction: column;
        gap: 10px;
    }

    .entry {
        display: flex;
        flex-direction: column;
        gap: 8px;

        padding: 12px;
        border: 1px solid transparent;
        border-radius: 8px;
    }
    .entry.selectable {
        cursor: pointer;
        border-color: var(--primary-lighter);
    }
    .entry.selected {
        border-color: var(--secondary);
    }

    .word {
        display: flex;
        flex-wrap: wrap;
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

    .preview {
        border-radius: 8px;
        overflow: hidden;
    }

    .targets,
    .buttons {
        display: flex;
        gap: 8px;
    }
    .templates {
        display: flex;
        flex-wrap: wrap;

        max-height: 230px;
        overflow-y: auto;
    }
    .space {
        flex: 1;
    }
</style>
